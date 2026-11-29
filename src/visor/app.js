// ============================================================
// app.js — Entry point del Observatorio 3D (Dentro y Fuera del Domo)
// ============================================================
import * as THREE from "three";
import {
  PRIMARIES, PRIMARY_MAP, ENERGY_LABELS,
  FAMILY_ORDER, BASE_DURATION_SEC, LIVE_FWD_SPLIT,
  LOG_E_MIN, LOG_E_SPAN,
  cacheKey, c3dUrl,
} from "./modules/config.js";
import { formatEnergy, formatDeltaTime } from "./modules/utils.js";
import { initScene, resizeScene }        from "./modules/scene.js";
import { createCascadeMaterials }        from "./modules/materials.js";
import { buildGpuGeometriesForDataset, disposeCachedGeometries } from "./modules/geometry.js";
import {
  createStarField, createColumnEnvironment, configureColumnEnvironment,
} from "./modules/environment.js";
import { fetchDatasetIfNeeded, loadCsvFiles } from "./modules/loader.js";
import {
  progressToTimeUs, getLivePhase, getCompareTimes,
  computeWavefrontWorld, sampleColumnStats,
} from "./modules/simulation.js";
import { drawLongitudinalProfile } from "./modules/profile.js";
import {
  createObservatoryDome, updateObservatoryDome, computeDomeCrossings,
  patchCascadeMaterialForDome, DOME_RADIUS,
} from "./modules/dome.js";
import { createObservatoryNavigation } from "./modules/navigation.js";
import { STORY_STATIONS, STORY_MAP } from "./modules/story.js";
import { createSpatialCardsController } from "./modules/cards.js";

// ── Referencias DOM ───────────────────────────────────────────
const cv                   = document.getElementById("cv");
const wrap                 = document.getElementById("wrap");
const primarySel           = document.getElementById("primarySel");
const compareSel           = document.getElementById("compareSel");
const scopeSel             = document.getElementById("scopeSel");
const colorModeSel         = document.getElementById("colorModeSel");
const speedSel             = document.getElementById("speedSel");
const timeline             = document.getElementById("timeline");
const timeReadout          = document.getElementById("timeReadout");
const btnPlay              = document.getElementById("btnPlay");
const btnLoadCsv           = document.getElementById("btnLoadCsv");
const csvInput             = document.getElementById("csvInput");
const chkLiveFront         = document.getElementById("chkLiveFront");
const chkSparks            = document.getElementById("chkSparks");
const chkEnv               = document.getElementById("chkEnv");
const chkFollow            = document.getElementById("chkFollow");
const chkOrbit             = document.getElementById("chkOrbit");
const bloomSlider          = document.getElementById("bloomSlider");
const statsEl              = document.getElementById("stats");
const energyLegend         = document.getElementById("energyLegend");
const speciesLegend        = document.getElementById("speciesLegend");
const delayLegend          = document.getElementById("delayLegend");
const delayLegendMode      = document.getElementById("delayLegendMode");
const delayTicks           = document.getElementById("delayTicks");
const legendTicks          = document.getElementById("legendTicks");
const statusBanner         = document.getElementById("statusBanner");
const profileCv            = document.getElementById("profileCv");
const profileCtx           = profileCv.getContext("2d");
const profilePeak          = document.getElementById("profilePeak");
const btnToggleHud         = document.getElementById("btnToggleHud");
const hudRestoreBtn        = document.getElementById("hudRestoreBtn");
const btnPerspectiveSwitch = document.getElementById("btnPerspectiveSwitch");
const modeBadge            = document.getElementById("modeBadge");
const energySel            = document.getElementById("energySel");
const energySelB           = document.getElementById("energySelB");
const energyTitle          = document.getElementById("energyTitle");
const chkEm                = document.getElementById("chk_em");
const chkMu                = document.getElementById("chk_mu");
const chkHd                = document.getElementById("chk_hd");
const spatialCardsEl       = document.getElementById("spatialCardsLayer");
const spatialSvgEl         = document.getElementById("spatialConnectors");
const storyStepsEl         = document.getElementById("storySteps");
const welcomeOverlay       = document.getElementById("welcomeOverlay");
const btnResetCam          = document.getElementById("btnResetCam");
const btnTop               = document.getElementById("btnTop");
const btnSide              = document.getElementById("btnSide");

// ── Poblar selects de primaria ────────────────────────────────
for (const p of PRIMARIES) {
  for (const sel of [primarySel, compareSel]) {
    const opt = document.createElement("option");
    opt.value = p.key;
    opt.textContent = p.label;
    sel.appendChild(opt);
  }
}
primarySel.value = "gamma";
compareSel.value = "none";

// ── Ticks de la leyenda de energía ────────────────────────────
for (const frac of [0, 0.25, 0.5, 0.75, 1.0]) {
  const val = Math.pow(10, LOG_E_MIN + frac * LOG_E_SPAN);
  const sp = document.createElement("span");
  sp.textContent = formatEnergy(val);
  legendTicks.appendChild(sp);
}

// ── Inicializar Three.js ──────────────────────────────────────
const { renderer, scene, camera, controls, composer, bloomPass } =
  initScene(cv, wrap, Number(bloomSlider.value));

controls.maxPolarAngle = Math.PI * 0.94;
controls.maxDistance   = 15.0;

const matSetA = createCascadeMaterials(renderer, wrap);
const matSetB = createCascadeMaterials(renderer, wrap);
patchCascadeMaterialForDome(matSetA, DOME_RADIUS);
patchCascadeMaterialForDome(matSetB, DOME_RADIUS);

const starField = createStarField(matSetA.uniforms.uPixelRatio);
scene.add(starField);

const envGroup = new THREE.Group();
scene.add(envGroup);

const observatoryDome = createObservatoryDome(renderer, wrap);
scene.add(observatoryDome.root);

const cascadeGroupA = new THREE.Group();
const cascadeGroupB = new THREE.Group();
scene.add(cascadeGroupA);
scene.add(cascadeGroupB);

const colEnvA = createColumnEnvironment(matSetA, envGroup);
const colEnvB = createColumnEnvironment(matSetB, envGroup);
colEnvB.group.visible = false;

// ── Estado global ─────────────────────────────────────────────
const datasetCache = {};
const geoCache     = {};
let crossingsA     = [];
let crossingsB     = [];
let selectedEnergy = 100;
let selectedEnergyB = 100;   // energía de la cascada B (comparación), independiente de la de A
let activeKey      = "gamma";
let compareKey     = "none";
let progress       = 0.0;
let playing        = true;
let lastFrameTs    = null;
let lastTickTs     = null;
let lastEnvBlend   = -1;
const followSmoothed = new THREE.Vector3();
let hasFollowPos   = false;
let isScrubbing    = false;   // el usuario está arrastrando la barra de tiempo
let domeElapsedSec = 0.0;     // reloj de las cascadas envolventes (solo avanza en reproducción)
let loadToken      = 0;       // invalida cargas/precargas obsoletas al cambiar de selección
let progressMode   = "dome";  // modo para el que está expresado `progress`

// ── Tarjetas evanescentes 3D → 2D y dock de estaciones ─────────
const cardsCtrl = createSpatialCardsController(spatialCardsEl, spatialSvgEl, {
  onNavigateNext: id => visitStation(id),
});

const stepButtons = new Map();
for (const st of STORY_STATIONS) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "story-step-btn";
  btn.textContent = `${st.num} · ${st.shortTitle}`;
  btn.onclick = () => visitStation(st.id);
  storyStepsEl.appendChild(btn);
  stepButtons.set(st.id, btn);
}

function syncStoryDockHighlight(activeId) {
  for (const [id, btn] of stepButtons) {
    btn.classList.toggle("is-active", id === activeId);
  }
}

// ── Navegación dual: Dentro del Domo (1ª Persona) ↔ Vista 3D ──
function syncPerspectiveUi(currentMode) {
  const inDome = currentMode === "dome";
  document.body.classList.toggle("in-dome", inDome);
  if (inDome) {
    modeBadge.textContent = "DENTRO DEL DOMO · 1ª PERSONA";
    modeBadge.classList.add("dome-badge");
    btnPerspectiveSwitch.textContent = "Salir del Domo · Vista 3D";
  } else {
    modeBadge.textContent = "VISTA 3D EXTERNA · MODO CIENTÍFICO";
    modeBadge.classList.remove("dome-badge");
    btnPerspectiveSwitch.textContent = "Entrar al Domo · 1ª Persona";
  }
  // Los controles exclusivos de la vista orbital se desactivan dentro del domo
  for (const el of [btnResetCam, btnTop, btnSide, chkFollow, chkOrbit]) el.disabled = inDome;
  if (inDome && chkFollow.checked) {
    chkFollow.checked = false;
    hasFollowPos = false;
  }
  lastEnvBlend = -1;
  updateSpatialUniforms(inDome ? 1.0 : 0.0);
}

/**
 * La fase de reversa del "Frente vivo" solo existe en la vista científica.
 * Al cambiar de modo reexpresamos `progress` para que la barra no salte.
 */
function rescaleProgressForMode(nextMode) {
  if (nextMode === progressMode) return;
  progressMode = nextMode;
  if (!chkLiveFront.checked) return;
  if (nextMode === "dome") {
    progress = progress <= LIVE_FWD_SPLIT ? progress / LIVE_FWD_SPLIT : 0.0;
  } else {
    progress = Math.min(LIVE_FWD_SPLIT, progress * LIVE_FWD_SPLIT);
  }
  timeline.value = String(Math.round(progress * 1000));
}

/** ¿Se debe usar el ciclo avance + reversa? Nunca dentro del domo. */
const useReverseCycle = () => chkLiveFront.checked && nav.getMode() !== "dome";

const nav = createObservatoryNavigation(camera, controls, wrap, {
  onManualMove: () => {
    if (chkFollow.checked) {
      chkFollow.checked = false;
      hasFollowPos = false;
    }
    cardsCtrl.clearForcedStation();
  },
  onModeChange: nextMode => {
    rescaleProgressForMode(nextMode);
    syncPerspectiveUi(nextMode);
  },
});

btnPerspectiveSwitch.onclick = () => {
  if (chkFollow.checked) {
    chkFollow.checked = false;
    hasFollowPos = false;
  }
  const next = nav.getMode() === "dome" ? "orbit" : "dome";
  nav.setMode(next, compareKey !== "none", 1100);
};

function setPresetView(preset) {
  if (chkFollow.checked) {
    chkFollow.checked = false;
    hasFollowPos = false;
  }
  cardsCtrl.clearForcedStation();
  nav.setPresetView(preset, compareKey !== "none");
}

// ── Helpers de caché y estado UI ──────────────────────────────
const getDataset  = key => datasetCache[cacheKey(key, selectedEnergy)];
const getGeoCache = key => geoCache[cacheKey(key, selectedEnergy)];
// cascada B: su propia energía (los CSV propios se guardan con la energía de A)
const energyOfB    = () => (compareKey.startsWith("custom_") ? selectedEnergy : selectedEnergyB);
const getDatasetB  = () => (compareKey === "none" ? undefined : datasetCache[cacheKey(compareKey, energyOfB())]);
const energyLabel  = e => ENERGY_LABELS[e] || `${e} GeV`;
function updateEnergyTitle() {
  const a = energyLabel(selectedEnergy), b = energyLabel(energyOfB());
  energyTitle.textContent = compareKey !== "none" && b !== a ? `${a} vs ${b}` : a;
  document.title = `Observatorio 3D de Cascadas · ${energyTitle.textContent}`;
}
const getEnabledFamMap = () => ({ em: chkEm.checked, mu: chkMu.checked, hd: chkHd.checked });

function showBanner(html) { statusBanner.innerHTML = html; statusBanner.hidden = false; }
function hideBanner()     { statusBanner.hidden = true; }

function setPlaying(state) {
  playing = state;
  btnPlay.textContent = playing ? "Pausar" : "Reproducir";
  if (playing) {
    if (progress >= 0.998) {
      progress = 0.0;
      timeline.value = "0";
    }
    lastFrameTs = null;
  }
}

function restartAnim() {
  progress = 0.0;
  timeline.value = "0";
  hasFollowPos = false;
  setPlaying(true);
}

function applyColorMode(mode) {
  colorModeSel.value = mode;
  const modeVal = mode === "energy" ? 0.0 : (mode === "family" ? 1.0 : 2.0);
  energyLegend.style.display = mode === "energy" ? "block" : "none";
  speciesLegend.hidden = mode !== "species";
  matSetA.uniforms.uColorMode.value = modeVal;
  matSetB.uniforms.uColorMode.value = modeVal;
}

function applyLiveFront(active) {
  chkLiveFront.checked = active;
  matSetA.uniforms.uLiveFront.value = matSetB.uniforms.uLiveFront.value = active ? 1.0 : 0.0;
}

/** Viaja narrativamente a una estación dentro del domo y aplica su física */
async function visitStation(stationId) {
  const st = STORY_MAP[stationId];
  if (!st) return;

  if (chkFollow.checked) {
    chkFollow.checked = false;
    hasFollowPos = false;
  }

  cardsCtrl.setFocusedStation(stationId);
  syncStoryDockHighlight(stationId);

  if (nav.getMode() !== "dome") {
    nav.setMode("dome", compareKey !== "none", 950);
  }
  if (st.lookAt) {
    nav.lookAtPointInDome(new THREE.Vector3(st.lookAt[0], st.lookAt[1], st.lookAt[2]), 750);
  }

  const p = st.preset;
  const needReload =
    selectedEnergy !== p.energy ||
    activeKey !== p.primary ||
    compareKey !== p.compare ||
    (p.compare !== "none" && selectedEnergyB !== p.energy);

  const needReloadB = selectedEnergyB !== p.energy;
  selectedEnergy = p.energy;
  energySel.value = String(p.energy);
  selectedEnergyB = p.energy;
  if (energySelB) energySelB.value = String(p.energy);

  activeKey = p.primary;
  primarySel.value = p.primary;

  compareKey = p.compare;
  compareSel.value = p.compare;
  updateEnergyTitle();

  scopeSel.value = p.scope;
  applyColorMode(p.colorMode);
  applyLiveFront(p.liveFront);

  chkSparks.checked = p.sparks;
  matSetA.uniforms.uShowSparks.value = matSetB.uniforms.uShowSparks.value = p.sparks ? 1.0 : 0.0;

  chkEnv.checked = p.env;
  envGroup.visible = p.env;
  observatoryDome.root.visible = p.env;
  delayLegend.hidden = !p.env;

  chkEm.checked = true;
  chkMu.checked = true;
  chkHd.checked = true;

  if (needReload || needReloadB || !getDataset(activeKey) || (compareKey !== "none" && !getDatasetB())) {
    await loadActiveSelection();
  } else {
    attachAllActiveDatasets();
    restartAnim();
  }
}

function updateDelayLegend(mode, dtP95) {
  delayLegendMode.textContent = mode === "arrivals" ? "llegadas en base" : "proyectada (Δt vs c)";
  const spans = delayTicks.querySelectorAll("span");
  if (spans.length >= 3) {
    spans[0].textContent = "0 (oro)";
    spans[1].textContent = formatDeltaTime(dtP95 * 0.25);
    spans[2].textContent = `≥ ${formatDeltaTime(dtP95)}`;
  }
}

// ── Visibilidad de familias ───────────────────────────────────
function syncVisibility() {
  const fams = getEnabledFamMap();
  const emVis = fams.em ? 1.0 : 0.0;
  const muVis = fams.mu ? 1.0 : 0.0;
  const hdVis = fams.hd ? 1.0 : 0.0;
  for (const ms of [matSetA, matSetB]) ms.uniforms.uFamilyMask.value.set(emVis, muVis, hdVis);

  for (const group of [cascadeGroupA, cascadeGroupB]) {
    const map = group.userData.meshMap;
    if (!map) continue;
    for (const fam of FAMILY_ORDER) {
      if (!map[fam]) continue;
      map[fam].lines.visible  = fams[fam];
      map[fam].sparks.visible = fams[fam];
    }
    if (map.subMu) {
      map.subMu.lines.visible  = fams.mu;
      map.subMu.sparks.visible = fams.mu;
    }
  }
}

// ── Adjuntar dataset a grupo de cascada ───────────────────────
function attachDatasetToColumn(key, targetGroup, matSet, energy = selectedEnergy) {
  targetGroup.clear();
  const ck   = cacheKey(key, energy);
  const geos = geoCache[ck] || buildGpuGeometriesForDataset(ck, datasetCache[ck], geoCache);
  const meshMap = {};

  for (const fam of FAMILY_ORDER) {
    if (!geos[fam]) { meshMap[fam] = null; continue; }
    const lines  = new THREE.LineSegments(geos[fam].lineGeo,  matSet.segmentMaterial);
    const sparks = new THREE.Points(geos[fam].sparkGeo, matSet.sparkMaterial);
    lines.frustumCulled  = false;
    sparks.frustumCulled = false;
    targetGroup.add(lines);
    targetGroup.add(sparks);
    meshMap[fam] = { lines, sparks };
  }

  const subKey = scopeSel.value === "core" ? "subMuCore" : "subMuFull";
  if (geos[subKey]) {
    const lines  = new THREE.LineSegments(geos[subKey].lineGeo,  matSet.segmentMaterial);
    const sparks = new THREE.Points(geos[subKey].sparkGeo, matSet.sparkMaterial);
    lines.frustumCulled  = false;
    sparks.frustumCulled = false;
    targetGroup.add(lines);
    targetGroup.add(sparks);
    meshMap.subMu = { lines, sparks };
  }

  targetGroup.userData.meshMap = meshMap;
}

function attachAllActiveDatasets() {
  if (!getDataset(activeKey)) return;
  attachDatasetToColumn(activeKey, cascadeGroupA, matSetA);
  const isComparing = compareKey !== "none" && getDatasetB();
  if (isComparing) {
    attachDatasetToColumn(compareKey, cascadeGroupB, matSetB, energyOfB());
    cascadeGroupB.visible = true;
    colEnvB.group.visible = true;
  } else {
    cascadeGroupB.clear();
    cascadeGroupB.userData.meshMap = null;
    cascadeGroupB.visible = false;
    colEnvB.group.visible = false;
  }
  syncVisibility();
  lastEnvBlend = -1;
  updateSpatialUniforms(nav.getDomeAlpha());
}

// ── Uniforms espaciales, entorno y cruces con la cúpula ───────
function updateSpatialUniforms(inDomeBlend = nav.getDomeAlpha()) {
  const dA = getDataset(activeKey);
  if (!dA) return;
  const scope       = scopeSel.value;
  const isComparing = compareKey !== "none" && getDatasetB();
  const compOff     = THREE.MathUtils.lerp(1.55, 0.72, inDomeBlend);

  if (!isComparing) {
    configureColumnEnvironment(colEnvA, dA, scope, 0.0, null, null, null, inDomeBlend);
    crossingsA = computeDomeCrossings(dA, scope, 0.0, null, null);
    crossingsB = [];

    const infoA = colEnvA.footprintInfo;
    matSetA.uniforms.uDelaySpan.value = infoA ? infoA.dtP95 : 1.0;
    updateDelayLegend(infoA ? infoA.mode : "projected", infoA ? infoA.dtP95 : 1.0);
  } else {
    const dB = getDatasetB();
    const bA = scope === "core" ? dA.bounds_core : dA.bounds_full;
    const bB = scope === "core" ? dB.bounds_core : dB.bounds_full;
    const sharedSpanXY = Math.max(1, bA.x[1] - bA.x[0], bA.y[1] - bA.y[0], bB.x[1] - bB.x[0], bB.y[1] - bB.y[0]);
    const sharedZ = [Math.min(bA.z[0], bB.z[0]), Math.max(bA.z[1], bB.z[1])];

    configureColumnEnvironment(colEnvA, dA, scope, -compOff, sharedSpanXY, sharedZ, `A · ${dA.label}`, inDomeBlend);
    configureColumnEnvironment(colEnvB, dB, scope,  compOff, sharedSpanXY, sharedZ, `B · ${dB.label}`, inDomeBlend);
    crossingsA = computeDomeCrossings(dA, scope, -compOff, sharedSpanXY, sharedZ);
    crossingsB = computeDomeCrossings(dB, scope,  compOff, sharedSpanXY, sharedZ);

    const dtA = colEnvA.footprintInfo?.dtP95 ?? 0.1;
    const dtB = colEnvB.footprintInfo?.dtP95 ?? 0.1;
    const sharedDt = Math.max(dtA, dtB, 1e-3);
    matSetA.uniforms.uDelaySpan.value = sharedDt;
    matSetB.uniforms.uDelaySpan.value = sharedDt;
    const modeA = colEnvA.footprintInfo?.mode === "arrivals" && colEnvB.footprintInfo?.mode === "arrivals"
      ? "arrivals" : "projected";
    updateDelayLegend(modeA, sharedDt);
  }
}

// ── Carga de datos ────────────────────────────────────────────
function updatePrimaryOptionLabel(key, ds, sels = [primarySel, compareSel]) {
  const baseLabel = PRIMARY_MAP[key]?.label || ds.label;
  for (const sel of sels) {
    let opt = sel.querySelector(`option[value="${key}"]`);
    if (!opt) {
      opt = document.createElement("option");
      opt.value = key;
      sel.appendChild(opt);
    }
    opt.textContent = `${baseLabel} (${ds.total.toLocaleString()} pasos)`;
  }
}

async function loadActiveSelection() {
  const token  = ++loadToken;
  const energy = selectedEnergy;
  setPlaying(false);
  showBanner(`Cargando <code>${c3dUrl(activeKey, energy)}</code>…`);
  try {
    const dA = await fetchDatasetIfNeeded(activeKey, energy, datasetCache);
    if (token !== loadToken) return;
    updatePrimaryOptionLabel(activeKey, dA, [primarySel]);
    if (compareKey !== "none") {
      const energyB = energyOfB();
      if (!compareKey.startsWith("custom_")) showBanner(`Cargando <code>${c3dUrl(compareKey, energyB)}</code>…`);
      const dB = await fetchDatasetIfNeeded(compareKey, energyB, datasetCache);
      if (token !== loadToken) return;
      updatePrimaryOptionLabel(compareKey, dB, [compareSel]);
    }
    updateEnergyTitle();
    hideBanner();
    attachAllActiveDatasets();
    restartAnim();

    // Precarga silenciosa para la lluvia envolvente (se cancela si el usuario cambia de selección)
    setTimeout(async () => {
      for (const bgKey of ["proton", "hierro", "gamma"]) {
        if (token !== loadToken) return;
        try {
          await fetchDatasetIfNeeded(bgKey, energy, datasetCache);
          if (token !== loadToken) return;
          const ck = cacheKey(bgKey, energy);
          if (!geoCache[ck]) buildGpuGeometriesForDataset(ck, datasetCache[ck], geoCache);
        } catch (_) { /* ignorar errores de precarga */ }
      }
    }, 300);
  } catch (err) {
    if (token !== loadToken) return;
    const isFileProto = window.location.protocol === "file:";
    showBanner(`
      <strong>No se pudo leer el archivo C3D automáticamente</strong> (${err.message}).<br>
      ${isFileProto
        ? "Los navegadores bloquean <code>fetch()</code> al abrir archivos directamente con <code>file://</code>."
        : "Verifica que iniciaste el servidor desde la carpeta <code>src/</code>."}
      <div style="margin-top:8px">
        <code>python -m http.server 8000</code> → <code>http://localhost:8000/visor/</code>
      </div>
      <div class="banner-actions">
        <button id="bannerPickBtn" class="primary-btn">Seleccionar CSV(s) manualmente…</button>
      </div>
    `);
    document.getElementById("bannerPickBtn").onclick = () => csvInput.click();
  }
}

csvInput.onchange = async () => {
  const files = Array.from(csvInput.files || []);
  if (files.length === 0) return;
  try {
    const results = await loadCsvFiles(files, selectedEnergy, datasetCache, PRIMARIES);
    for (const { key, dataset } of results) {
      disposeCachedGeometries(cacheKey(key, selectedEnergy), geoCache);
      updatePrimaryOptionLabel(key, dataset);
    }
    if (results.length > 0) {
      primarySel.value = results[0].key;
      activeKey = results[0].key;
      attachAllActiveDatasets();
    }
    hideBanner();
    restartAnim();
  } catch (err) {
    showBanner(`<strong>Error al leer CSV:</strong> ${err.message}`);
  } finally {
    csvInput.value = "";
  }
};
btnLoadCsv.onclick = () => csvInput.click();

// ── Runtime por columna (uniforms de animación + recorte domo) ──
function updateColumnRuntime(colEnv, tNow, tRevNow, isReversing, tSpan, sparkTail, clipRadius) {
  const scope = scopeSel.value;
  const frontWindow = scope === "core"
    ? Math.max(0.25, tSpan * 0.035)
    : Math.min(12.0, Math.max(1.2, tSpan * 0.022));
  const u = colEnv.matSet.uniforms;
  u.uDomeClipRadius.value = clipRadius;
  u.uTime.value           = tNow;
  u.uRewindTime.value     = tRevNow;
  u.uReverse.value        = isReversing ? 1.0 : 0.0;
  u.uProgress.value       = progress;
  u.uFrontWindow.value    = frontWindow;
  u.uSparkTail.value      = chkLiveFront.checked ? frontWindow * 0.78 : sparkTail;
  // Cuando Frente vivo está desactivado, conservar toda la estela acumulada en el modo científico
  u.uTrailDecay.value     = chkLiveFront.checked ? (tSpan * 0.14) : (tSpan * 10.0);
  u.uImpactDur.value      = Math.max(0.25, tSpan * 0.16);

  if (colEnv.firstIntGroup && colEnv.activeFirstInt) {
    const appeared = tNow >= colEnv.activeFirstInt.t;
    colEnv.firstIntGroup.visible = appeared;
    if (appeared && colEnv.firstIntRing) {
      const pulse = 1.0 + 0.25 * Math.sin((tNow - colEnv.activeFirstInt.t) * 0.12);
      colEnv.firstIntRing.scale.set(pulse, pulse, pulse);
    }
  }
}

// ── Frame principal ───────────────────────────────────────────
function updateFrameAndHud(clipRadius) {
  const dA = getDataset(activeKey);
  if (!dA) return { dispA: 0, tSpanA: 1, dispB: 0, tSpanB: 1 };
  const scope       = scopeSel.value;
  const isComparing = compareKey !== "none" && getDatasetB();
  const dB          = isComparing ? getDatasetB() : null;
  const enabledFams = getEnabledFamMap();

  // Dentro del domo jamás se rebobina: solo avance continuo (el frente vivo sigue siendo visual)
  const { tA, tSpanA, tB, tSpanB, tRevA, tRevB, isReversing } =
    getCompareTimes(progress, useReverseCycle(), dA, dB, scope);
  const sparkTailA = tSpanA * 0.018;
  const sparkTailB = tSpanB * 0.018;
  const showSparks = chkSparks.checked && (chkLiveFront.checked || progress < 0.999);

  updateColumnRuntime(colEnvA, tA, tRevA, isReversing, tSpanA, sparkTailA, clipRadius);
  const stA   = sampleColumnStats(dA, tA, tRevA, isReversing, scope, sparkTailA, showSparks, enabledFams);
  const dispA = isReversing ? tRevA : tA;
  const dispB = isReversing ? tRevB : tB;

  if (dB) {
    updateColumnRuntime(colEnvB, tB, tRevB, isReversing, tSpanB, sparkTailB, clipRadius);
    const stB = sampleColumnStats(dB, tB, tRevB, isReversing, scope, sparkTailB, showSparks, enabledFams);
    timeReadout.textContent = scope === "full"
      ? `t = ${dispA.toFixed(1)} µs`
      : `A ${dispA.toFixed(1)} · B ${dispB.toFixed(1)} µs`;
    statsEl.textContent = `A (${dA.label}): ${stA.visibleSegs.toLocaleString()} vs B (${dB.label}): ${stB.visibleSegs.toLocaleString()} · Puntas: ${(stA.activeTips + stB.activeTips).toLocaleString()}`;
  } else {
    timeReadout.textContent = `t = ${dispA.toFixed(1)} µs`;
    const c = dA.counts;
    const eTxt = stA.maxVisibleE > 0 ? ` · E máx: ${formatEnergy(stA.maxVisibleE)}` : "";
    statsEl.textContent = `Visibles: ${stA.visibleSegs.toLocaleString()} · Puntas activas: ${stA.activeTips.toLocaleString()}${eTxt} · EM ${c.em.toLocaleString()} · μ ${c.mu.toLocaleString()} · hd ${c.hd.toLocaleString()}`;
  }

  const wfA = computeWavefrontWorld(dA, dispA, scope, sparkTailA, matSetA, enabledFams, isReversing);
  drawLongitudinalProfile(profileCv, profileCtx, profilePeak, matSetA, dA, tA, dB, tB, scope, wfA.zMeters, enabledFams);

  return { dispA, tSpanA, dispB, tSpanB };
}

// ── Eventos de UI ─────────────────────────────────────────────
btnPlay.onclick = () => setPlaying(!playing);
document.getElementById("btnRestart").onclick = restartAnim;

const onTimelineScrub = () => {
  progress = THREE.MathUtils.clamp(Number(timeline.value) / 1000.0, 0.0, 1.0);
  setPlaying(false);
  hasFollowPos = false;
};
timeline.addEventListener("input", onTimelineScrub);
timeline.addEventListener("change", onTimelineScrub);
timeline.addEventListener("pointerdown", () => { isScrubbing = true; });
const endScrub = () => {
  if (!isScrubbing) return;
  isScrubbing = false;
  timeline.blur(); // devuelve el teclado (WASD / atajos) al visor
};
window.addEventListener("pointerup", endScrub);
window.addEventListener("pointercancel", endScrub);

// Tras usar un desplegable o un botón, soltar el foco para que WASD y los atajos sigan funcionando
document.addEventListener("change", e => {
  if (e.target instanceof HTMLSelectElement) e.target.blur();
});
document.addEventListener("click", e => {
  const b = e.target instanceof Element ? e.target.closest("button") : null;
  if (b) b.blur();
});

btnResetCam.onclick = () => setPresetView("3d");
btnTop.onclick      = () => setPresetView("top");
btnSide.onclick     = () => setPresetView("side");

primarySel.onchange = () => { activeKey = primarySel.value; loadActiveSelection(); };
energySel.onchange  = () => {
  selectedEnergy = Number(energySel.value);
  updateEnergyTitle();
  if (activeKey.startsWith("custom_") && !getDataset(activeKey)) {
    activeKey = "gamma";
    primarySel.value = "gamma";
  }
  if (compareKey.startsWith("custom_") && !getDatasetB()) {
    compareKey = "none";
    compareSel.value = "none";
  }
  for (const p of PRIMARIES) {
    for (const sel of [primarySel]) {
      const opt = sel.querySelector(`option[value="${p.key}"]`);
      if (opt) opt.textContent = p.label;
    }
  }
  loadActiveSelection();
};
// energía de la cascada B, independiente de la de A
if (energySelB) energySelB.onchange = () => {
  selectedEnergyB = Number(energySelB.value);
  for (const p of PRIMARIES) {
    const opt = compareSel.querySelector(`option[value="${p.key}"]`);
    if (opt) opt.textContent = p.label;
  }
  updateEnergyTitle();
  if (compareKey !== "none") loadActiveSelection();
};
compareSel.onchange = () => {
  const wasComparing = compareKey !== "none";
  compareKey = compareSel.value;
  if ((compareKey !== "none") !== wasComparing && nav.getMode() === "orbit") {
    setPresetView("3d");
  }
  updateEnergyTitle();
  if (compareKey !== "none") loadActiveSelection();
  else { attachAllActiveDatasets(); restartAnim(); }
};
scopeSel.onchange = () => {
  hasFollowPos = false;
  attachAllActiveDatasets();
  restartAnim();
};
colorModeSel.onchange = () => {
  applyColorMode(colorModeSel.value);
};
chkLiveFront.onchange = () => {
  const active = chkLiveFront.checked;
  applyLiveFront(active);
  // En el domo la barra siempre cubre el avance completo (0–100 %), sin fase de reversa
  if (nav.getMode() !== "dome") {
    if (active) {
      if (progress >= 0.999) { progress = 0.0; setPlaying(true); }
      else { progress = Math.min(LIVE_FWD_SPLIT, progress * LIVE_FWD_SPLIT); }
    } else {
      progress = Math.min(1.0, progress / LIVE_FWD_SPLIT);
    }
  }
  timeline.value = String(Math.round(progress * 1000));
};
chkSparks.onchange = () => {
  matSetA.uniforms.uShowSparks.value = matSetB.uniforms.uShowSparks.value = chkSparks.checked ? 1.0 : 0.0;
};
chkEnv.onchange = () => {
  envGroup.visible = chkEnv.checked;
  observatoryDome.root.visible = chkEnv.checked;
  delayLegend.hidden = !chkEnv.checked;
};
chkFollow.onchange = () => {
  const d = getDataset(activeKey);
  if (!d) return;
  if (chkFollow.checked) {
    if (nav.getMode() !== "orbit") {
      nav.setMode("orbit", compareKey !== "none", 850);
    }
    const scope   = scopeSel.value;
    const phase   = getLivePhase(progress, useReverseCycle());
    const uActive = phase.isReversing ? phase.revU : phase.fwdU;
    const tNow    = progressToTimeUs(uActive, d, scope);
    const tSpan   = Math.max(1e-3, scope === "core" ? (d.t_core[1] - d.t_core[0]) : d.t_full[2]);
    const wf = computeWavefrontWorld(d, tNow, scope, tSpan * 0.025, matSetA, getEnabledFamMap(), phase.isReversing).world;
    followSmoothed.copy(wf);
    hasFollowPos = true;
  } else {
    hasFollowPos = false;
  }
};
chkOrbit.onchange = () => {
  if (chkOrbit.checked && nav.getMode() !== "orbit") {
    nav.setMode("orbit", compareKey !== "none", 900);
  }
  controls.autoRotate = chkOrbit.checked;
};
bloomSlider.oninput = () => { bloomPass.strength = Number(bloomSlider.value); };
for (const chk of [chkEm, chkMu, chkHd]) chk.onchange = syncVisibility;

function toggleHudVisibility() {
  const hidden = document.body.classList.toggle("hud-hidden");
  hudRestoreBtn.hidden = !hidden;
}
btnToggleHud.onclick  = toggleHudVisibility;
hudRestoreBtn.onclick = toggleHudVisibility;

// ── Pantalla de bienvenida ────────────────────────────────────
document.getElementById("btnStartTour").onclick = () => {
  welcomeOverlay.hidden = true;
  visitStation("origin");
};
document.getElementById("btnExploreFree").onclick = () => {
  welcomeOverlay.hidden = true;
  cardsCtrl.clearForcedStation();
  syncPerspectiveUi("dome");
};
document.getElementById("btnJumpOrbit").onclick = () => {
  welcomeOverlay.hidden = true;
  cardsCtrl.clearForcedStation();
  nav.setMode("orbit", compareKey !== "none", 1100);
};

window.addEventListener("keydown", e => {
  const tag = document.activeElement?.tagName;
  if (tag === "SELECT" || tag === "TEXTAREA" || (tag === "INPUT" && document.activeElement.type !== "checkbox")) return;
  if (tag === "BUTTON" && e.code === "Space") return; // el propio botón gestiona la barra espaciadora
  if      (e.code === "Space")                     { e.preventDefault(); setPlaying(!playing); }
  else if (e.key === "r" || e.key === "R")         restartAnim();
  else if (e.key === "v" || e.key === "V")         { chkLiveFront.checked = !chkLiveFront.checked; chkLiveFront.onchange(); }
  else if ((e.key === "f" || e.key === "F") && nav.getMode() !== "dome") { chkFollow.checked = !chkFollow.checked; chkFollow.onchange(); }
  else if ((e.key === "o" || e.key === "O") && nav.getMode() !== "dome") { chkOrbit.checked  = !chkOrbit.checked;  chkOrbit.onchange(); }
  else if (e.key === "h" || e.key === "H")         toggleHudVisibility();
  else if (e.key === "m" || e.key === "M")         btnPerspectiveSwitch.click();
  else if (e.key === "1") nav.getMode() === "orbit" ? setPresetView("3d")   : visitStation("origin");
  else if (e.key === "2") nav.getMode() === "orbit" ? setPresetView("top")  : visitStation("cascade");
  else if (e.key === "3") nav.getMode() === "orbit" ? setPresetView("side") : visitStation("subsurface");
  else if (e.key === "4" && nav.getMode() === "dome") visitStation("duel");
  else if (e.key === "5" && nav.getMode() === "dome") visitStation("lab");
});

window.addEventListener("resize", () => {
  resizeScene({ renderer, composer, bloomPass, camera }, wrap, [matSetA, matSetB]);
});

// ── Loop de animación ─────────────────────────────────────────
function tick(ts) {
  const dt = lastTickTs !== null ? Math.min(0.1, (ts - lastTickTs) / 1000.0) : 0.016;
  lastTickTs = ts;

  const dA = getDataset(activeKey);
  if (playing && dA && !isScrubbing) {
    if (lastFrameTs !== null) {
      const fdt   = Math.min(0.1, (ts - lastFrameTs) / 1000.0);
      const speed = Number(speedSel.value);
      // En modo domo la cascada principal cae más pausada para apreciarla con detalle
      const modeSpeedScale = nav.getMode() === "dome" ? 0.75 : 1.0;
      progress += (fdt * speed * modeSpeedScale) / BASE_DURATION_SEC;

      if (progress >= 1.0) {
        if (nav.getMode() === "dome" || useReverseCycle()) {
          // Nunca detenerse en fotograma rebobinado vacío
          progress = 0.0;
        } else {
          // En modo científico sin frente vivo, mantener la cascada completa desarrollada
          progress = 1.0;
          setPlaying(false);
        }
      }
      timeline.value = String(Math.round(progress * 1000));
    }
    lastFrameTs = ts;
  } else {
    lastFrameTs = null;
  }

  // Las cascadas envolventes del domo solo avanzan mientras la simulación se reproduce
  if (playing && dA && !isScrubbing) domeElapsedSec += dt;

  nav.update(dt, ts);

  const domeAlpha  = nav.getDomeAlpha();
  const clipRadius = chkEnv.checked ? (DOME_RADIUS * domeAlpha) : 0.0;

  // Actualizar suavemente la escala de la columna al entrar o salir del domo
  if (dA && Math.abs(domeAlpha - lastEnvBlend) > 0.01) {
    lastEnvBlend = domeAlpha;
    updateSpatialUniforms(domeAlpha);
  }

  if (nav.getMode() === "orbit" && !nav.isTransitioning() && chkFollow.checked && dA) {
    const scope = scopeSel.value;
    const dB    = getDatasetB() || null;
    const { tA, tRevA, isReversing, tSpanA } = getCompareTimes(progress, useReverseCycle(), dA, dB, scope);
    const wf = computeWavefrontWorld(dA, isReversing ? tRevA : tA, scope, tSpanA * 0.025, matSetA, getEnabledFamMap(), isReversing).world;
    if (!hasFollowPos) { followSmoothed.copy(wf); hasFollowPos = true; }
    else { followSmoothed.lerp(wf, 1.0 - Math.exp(-8.5 * dt)); }
    const delta = followSmoothed.clone().sub(controls.target);
    if (delta.lengthSq() > 1e-8) {
      controls.target.add(delta);
      camera.position.add(delta);
    }
  }

  const timeInfo = updateFrameAndHud(clipRadius);

  const mode = colorModeSel.value;
  const modeVal = mode === "energy" ? 0.0 : (mode === "family" ? 1.0 : 2.0);
  const prefKeys = [
    cacheKey(activeKey, selectedEnergy),
    cacheKey("proton", selectedEnergy),
    cacheKey("hierro", selectedEnergy),
    cacheKey("gamma", selectedEnergy),
  ];

  updateObservatoryDome(
    observatoryDome, domeElapsedSec, domeAlpha,
    crossingsA, timeInfo.dispA, timeInfo.tSpanA,
    crossingsB, timeInfo.dispB, timeInfo.tSpanB,
    datasetCache, geoCache, prefKeys, getEnabledFamMap(), modeVal
  );

  // Tarjetas y textos flotantes evanescentes dentro del domo
  const showCards = nav.getMode() === "dome" && !nav.isTransitioning() && chkEnv.checked && !document.body.classList.contains("hud-hidden");
  const activeCardId = cardsCtrl.update(camera, wrap, observatoryDome, showCards, dt);
  if (activeCardId) syncStoryDockHighlight(activeCardId);

  composer.render();
  requestAnimationFrame(tick);
}

// ── Arranque ──────────────────────────────────────────────────
syncPerspectiveUi("dome");
resizeScene({ renderer, composer, bloomPass, camera }, wrap, [matSetA, matSetB]);
loadActiveSelection();
requestAnimationFrame(tick);