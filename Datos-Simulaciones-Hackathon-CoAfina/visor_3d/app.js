import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const CSV_DIR = "../Cascadas/DATOS_CSV/seguimiento/muestras_100GeV";
const PRIMARIES = [
  { key: "gamma", label: "fotón", file: `${CSV_DIR}/gamma_E00100GeV_Z00_A000.csv` },
  { key: "proton", label: "protón", file: `${CSV_DIR}/proton_E00100GeV_Z00_A000.csv` },
  { key: "helio", label: "He-4", file: `${CSV_DIR}/helio_E00100GeV_Z00_A000.csv` },
  { key: "carbono", label: "C-12", file: `${CSV_DIR}/carbono_E00100GeV_Z00_A000.csv` },
  { key: "oxigeno", label: "O-16", file: `${CSV_DIR}/oxigeno_E00100GeV_Z00_A000.csv` },
  { key: "silicio", label: "Si-28", file: `${CSV_DIR}/silicio_E00100GeV_Z00_A000.csv` },
  { key: "hierro", label: "Fe-56", file: `${CSV_DIR}/hierro_E00100GeV_Z00_A000.csv` },
];

const PRIMARY_MAP = Object.fromEntries(PRIMARIES.map(p => [p.key, p]));
const FAMILY_ORDER = ["em", "mu", "hd"];
const FAMILY_INDEX = { em: 0, mu: 1, hd: 2 };
const Q_LOW = 0.01;
const Q_HIGH = 0.99;
const PAD_FRAC = 0.05;
const BASE_DURATION_SEC = 10.0;

const E_MIN_REF = 0.003;
const E_MAX_REF = 100.0;
const LOG_E_MIN = Math.log10(E_MIN_REF);
const LOG_E_SPAN = Math.log10(E_MAX_REF) - LOG_E_MIN;
const C_M_US = 299.792458;

const N_Z_BINS = 36;
const N_T_SLICES = 64;

const cv = document.getElementById("cv");
const wrap = document.getElementById("wrap");
const primarySel = document.getElementById("primarySel");
const compareSel = document.getElementById("compareSel");
const scopeSel = document.getElementById("scopeSel");
const colorModeSel = document.getElementById("colorModeSel");
const speedSel = document.getElementById("speedSel");
const timeline = document.getElementById("timeline");
const timeReadout = document.getElementById("timeReadout");
const btnPlay = document.getElementById("btnPlay");
const btnLoadCsv = document.getElementById("btnLoadCsv");
const csvInput = document.getElementById("csvInput");
const chkLiveFront = document.getElementById("chkLiveFront");
const chkFadeTrail = document.getElementById("chkFadeTrail");
const chkReverse = document.getElementById("chkReverse");
const chkLoop = document.getElementById("chkLoop");
const chkSparks = document.getElementById("chkSparks");
const chkEnv = document.getElementById("chkEnv");
const chkFollow = document.getElementById("chkFollow");
const chkOrbit = document.getElementById("chkOrbit");
const bloomSlider = document.getElementById("bloomSlider");
const statsEl = document.getElementById("stats");
const energyLegend = document.getElementById("energyLegend");
const speciesLegend = document.getElementById("speciesLegend");
const delayLegend = document.getElementById("delayLegend");
const delayLegendMode = document.getElementById("delayLegendMode");
const delayTicks = document.getElementById("delayTicks");
const legendTicks = document.getElementById("legendTicks");
const statusBanner = document.getElementById("statusBanner");
const profileCv = document.getElementById("profileCv");
const profileCtx = profileCv.getContext("2d");
const profilePeak = document.getElementById("profilePeak");
const btnToggleHud = document.getElementById("btnToggleHud");
const hudRestoreBtn = document.getElementById("hudRestoreBtn");

for (const p of PRIMARIES) {
  const opt1 = document.createElement("option");
  opt1.value = p.key;
  opt1.textContent = p.label;
  primarySel.appendChild(opt1);

  const opt2 = document.createElement("option");
  opt2.value = p.key;
  opt2.textContent = p.label;
  compareSel.appendChild(opt2);
}
primarySel.value = "gamma";
compareSel.value = "none";

function formatEnergy(gev) {
  if (gev < 0.1) return `${(gev * 1000).toFixed(0)} MeV`;
  if (gev < 1.0) return `${gev.toFixed(2)} GeV`;
  if (gev < 10.0) return `${gev.toFixed(1)} GeV`;
  return `${gev.toFixed(0)} GeV`;
}

function formatMeters(m) {
  const abs = Math.abs(m);
  if (abs >= 1000) {
    const km = m / 1000;
    return `${Math.abs(km - Math.round(km)) < 0.05 ? km.toFixed(0) : km.toFixed(1)} km`;
  }
  if (abs >= 10) return `${Math.round(m)} m`;
  return `${m.toFixed(1)} m`;
}

function formatDeltaTime(us) {
  if (us <= 0) return "0";
  const ns = us * 1000;
  if (ns < 10) return `${ns.toFixed(1)} ns`;
  if (ns < 1000) return `${Math.round(ns)} ns`;
  if (us < 10) return `${us.toFixed(2)} µs`;
  return `${us.toFixed(1)} µs`;
}

for (const frac of [0, 0.25, 0.5, 0.75, 1.0]) {
  const val = Math.pow(10, LOG_E_MIN + frac * LOG_E_SPAN);
  const sp = document.createElement("span");
  sp.textContent = formatEnergy(val);
  legendTicks.appendChild(sp);
}

function quantileSorted(sortedArr, q) {
  const n = sortedArr.length;
  if (n === 0) return 0;
  if (n === 1) return sortedArr[0];
  const pos = q * (n - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sortedArr[lo];
  return sortedArr[lo] + (sortedArr[hi] - sortedArr[lo]) * (pos - lo);
}

function paddedLimits(values, qLow, qHigh, padFrac) {
  const sorted = Float64Array.from(values).sort();
  let lo, hi;
  if (sorted.length < 20) {
    lo = sorted[0];
    hi = sorted[sorted.length - 1];
  } else {
    lo = quantileSorted(sorted, qLow);
    hi = quantileSorted(sorted, qHigh);
  }
  const span = hi - lo;
  const pad = span === 0 ? 1.0 : padFrac * span;
  return [lo - pad, hi + pad];
}

function splitCsvFields(line) {
  const fields = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      fields.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

function upperBound(arr, target) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid] <= target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function lowerBound(arr, target) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function mapSpeciesIndex(fam, code) {
  if (code === 1) return 0; // photon
  if (code === 3) return 1; // e-
  if (code === 2) return 2; // e+
  if (code === 5 || code === 6 || fam === "mu") return 3; // mu+-
  return 4; // hadrons / nuclei
}

function parseCsvToDataset(csvText, label) {
  const clean = csvText.charCodeAt(0) === 0xFEFF ? csvText.slice(1) : csvText;
  const lines = clean.split(/\r?\n/);
  if (lines.length < 2) throw new Error("CSV vacío o sin filas.");

  const headers = splitCsvFields(lines[0]).map(h => h.trim());
  const col = name => headers.indexOf(name);
  const iFam = col("familia_archivo");
  const iCode = col("codigo_corsika");
  const iX0 = col("x_inicio_cm");
  const iY0 = col("y_inicio_cm");
  const iZ0 = col("z_inicio_cm");
  const iX1 = col("x_fin_cm");
  const iY1 = col("y_fin_cm");
  const iZ1 = col("z_fin_cm");
  const iT0 = col("t_inicio_s");
  const iT1 = col("t_fin_s");
  const iE = col("energia_segmento_GeV");

  if ([iFam, iX0, iY0, iZ0, iX1, iY1, iZ1].some(idx => idx < 0)) {
    throw new Error("El CSV no contiene las columnas 3D esperadas.");
  }

  const byFam = { em: [], mu: [], hd: [] };
  const allX = [];
  const allY = [];
  const allZ = [];
  const allT0 = [];
  let tAllMax = 0;
  let xMin = Infinity, xMax = -Infinity;
  let yMin = Infinity, yMax = -Infinity;
  let zMin = Infinity, zMax = -Infinity;
  let totalRows = 0;

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const cols = splitCsvFields(line);
    const fam = cols[iFam];
    if (!byFam[fam]) continue;

    const x0 = Number(cols[iX0]) * 0.01;
    const y0 = Number(cols[iY0]) * 0.01;
    const z0 = Number(cols[iZ0]) * 0.01;
    const x1 = Number(cols[iX1]) * 0.01;
    const y1 = Number(cols[iY1]) * 0.01;
    const z1 = Number(cols[iZ1]) * 0.01;
    const t0 = iT0 >= 0 ? Number(cols[iT0]) * 1e6 : 0;
    const t1 = iT1 >= 0 ? Number(cols[iT1]) * 1e6 : 0;
    const e = iE >= 0 ? Number(cols[iE]) : 1.0;
    const code = iCode >= 0 ? Number(cols[iCode]) : 0;
    if (Number.isNaN(x0) || Number.isNaN(y0) || Number.isNaN(z0) ||
        Number.isNaN(x1) || Number.isNaN(y1) || Number.isNaN(z1)) {
      continue;
    }

    const spIdx = mapSpeciesIndex(fam, code);
    byFam[fam].push([x0, y0, z0, x1, y1, z1, t0, t1, e, spIdx]);
    totalRows++;

    allX.push(x0, x1);
    allY.push(y0, y1);
    allZ.push(z0, z1);
    allT0.push(t0);
    if (t1 > tAllMax) tAllMax = t1;

    if (x0 < xMin) xMin = x0;
    if (x1 < xMin) xMin = x1;
    if (x0 > xMax) xMax = x0;
    if (x1 > xMax) xMax = x1;
    if (y0 < yMin) yMin = y0;
    if (y1 < yMin) yMin = y1;
    if (y0 > yMax) yMax = y0;
    if (y1 > yMax) yMax = y1;
    if (z0 < zMin) zMin = z0;
    if (z1 < zMin) zMin = z1;
    if (z0 > zMax) zMax = z0;
    if (z1 > zMax) zMax = z1;
  }

  const boundsCore = {
    x: paddedLimits(allX, Q_LOW, Q_HIGH, PAD_FRAC),
    y: paddedLimits(allY, Q_LOW, Q_HIGH, PAD_FRAC),
    z: paddedLimits(allZ, Q_LOW, Q_HIGH, PAD_FRAC),
  };
  const boundsFull = {
    x: [xMin, xMax],
    y: [yMin, yMax],
    z: [zMin, zMax],
  };

  const coreT0 = [];
  const coreT1 = [];
  const groundImpacts = [];
  const allStarts = [];
  const startKeys = new Set();
  for (const fam of FAMILY_ORDER) {
    byFam[fam].sort((a, b) => a[6] - b[6]);
    for (const s of byFam[fam]) {
      allStarts.push(s);
      startKeys.add(`${Math.round(s[0] * 100)}_${Math.round(s[1] * 100)}_${Math.round(s[2] * 100)}`);
      if (s[5] <= 115.0) {
        groundImpacts.push([s[3], s[4], 110.0, s[7], s[8], FAMILY_INDEX[fam], s[9]]);
      }
      const inX = Math.max(s[0], s[3]) >= boundsCore.x[0] && Math.min(s[0], s[3]) <= boundsCore.x[1];
      const inY = Math.max(s[1], s[4]) >= boundsCore.y[0] && Math.min(s[1], s[4]) <= boundsCore.y[1];
      const inZ = Math.max(s[2], s[5]) >= boundsCore.z[0] && Math.min(s[2], s[5]) <= boundsCore.z[1];
      if (inX && inY && inZ) {
        coreT0.push(s[6]);
        coreT1.push(s[7]);
      }
    }
  }

  const terminals = [];
  for (const fam of FAMILY_ORDER) {
    const famIdx = FAMILY_INDEX[fam];
    const arr = byFam[fam];
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      const endKey = `${Math.round(s[3] * 100)}_${Math.round(s[4] * 100)}_${Math.round(s[5] * 100)}`;
      if (!startKeys.has(endKey)) {
        terminals.push([s[3], s[4], s[5], s[7], s[8], famIdx, s[9]]);
      }
    }
  }
  terminals.sort((a, b) => a[3] - b[3]);

  allStarts.sort((a, b) => a[6] - b[6]);
  let firstInteraction = null;
  for (let i = 0; i < allStarts.length - 1; i++) {
    const cur = allStarts[i];
    if (cur[6] > 0 && Math.abs(allStarts[i + 1][6] - cur[6]) <= 1e-4) {
      firstInteraction = { x: cur[0], y: cur[1], z: cur[2], t: cur[6] };
      break;
    }
  }
  if (!firstInteraction && allStarts.length > 0) {
    const s0 = allStarts[0];
    firstInteraction = { x: s0[3], y: s0[4], z: s0[5], t: s0[7] };
  }

  const t0CoreSrc = coreT0.length ? coreT0 : allT0;
  const t1CoreSrc = coreT1.length ? coreT1 : allT0;
  const sortedCoreT0 = Float64Array.from(t0CoreSrc).sort();
  const sortedCoreT1 = Float64Array.from(t1CoreSrc).sort();
  const tCoreStart = quantileSorted(sortedCoreT0, 0.005);
  const tCoreEnd = Math.max(quantileSorted(sortedCoreT1, 0.995), tCoreStart + 0.1);

  allT0.sort((a, b) => a - b);
  const tBranch = allT0.length > 1 ? allT0[1] : 0;

  const counts = {};
  const famMeta = {};
  for (const fam of FAMILY_ORDER) {
    const arr = byFam[fam];
    const n = arr.length;
    counts[fam] = n;
    const t0Arr = new Float32Array(n);
    const t1Arr = new Float32Array(n);
    const prefixMaxE = new Float32Array(n);
    const prefixCoreCount = new Int32Array(n);
    const prefixCoreMaxE = new Float32Array(n);
    const isCoreArr = new Uint8Array(n);

    let maxE = 0;
    let coreCount = 0;
    let coreMaxE = 0;
    for (let i = 0; i < n; i++) {
      const s = arr[i];
      t0Arr[i] = s[6];
      t1Arr[i] = s[7];
      if (s[8] > maxE) maxE = s[8];
      prefixMaxE[i] = maxE;

      const inCore =
        Math.max(s[0], s[3]) >= boundsCore.x[0] && Math.min(s[0], s[3]) <= boundsCore.x[1] &&
        Math.max(s[1], s[4]) >= boundsCore.y[0] && Math.min(s[1], s[4]) <= boundsCore.y[1] &&
        Math.max(s[2], s[5]) >= boundsCore.z[0] && Math.min(s[2], s[5]) <= boundsCore.z[1];
      if (inCore) {
        isCoreArr[i] = 1;
        coreCount++;
        if (s[8] > coreMaxE) coreMaxE = s[8];
      }
      prefixCoreCount[i] = coreCount;
      prefixCoreMaxE[i] = coreMaxE;
    }

    const t1Order = new Int32Array(n);
    for (let i = 0; i < n; i++) t1Order[i] = i;
    t1Order.sort((a, b) => t1Arr[a] - t1Arr[b]);

    const t1Sorted = new Float32Array(n);
    const suffixMaxE = new Float32Array(n);
    const suffixCoreCount = new Int32Array(n);
    const suffixCoreMaxE = new Float32Array(n);
    let revMaxE = 0;
    let revCoreCount = 0;
    let revCoreMaxE = 0;
    for (let i = n - 1; i >= 0; i--) {
      const idx = t1Order[i];
      const s = arr[idx];
      t1Sorted[i] = s[7];
      if (s[8] > revMaxE) revMaxE = s[8];
      suffixMaxE[i] = revMaxE;
      if (isCoreArr[idx]) {
        revCoreCount++;
        if (s[8] > revCoreMaxE) revCoreMaxE = s[8];
      }
      suffixCoreCount[i] = revCoreCount;
      suffixCoreMaxE[i] = revCoreMaxE;
    }

    famMeta[fam] = {
      t0Arr,
      t1Arr,
      prefixMaxE,
      prefixCoreCount,
      prefixCoreMaxE,
      t1Sorted,
      suffixMaxE,
      suffixCoreCount,
      suffixCoreMaxE,
    };
  }

  return {
    label,
    total: totalRows,
    counts,
    zMax,
    bounds_core: boundsCore,
    bounds_full: boundsFull,
    t_full: [0.0, tBranch, Math.max(0.1, tAllMax)],
    t_core: [tCoreStart, tCoreEnd],
    segments: byFam,
    famMeta,
    firstInteraction,
    groundImpacts,
    terminals,
    longitudinalCache: {},
  };
}

function getLongitudinalGrid(d, scope, zMin, zMax) {
  const cacheKey = `${scope}:${zMin.toFixed(1)}:${zMax.toFixed(1)}`;
  if (d.longitudinalCache[cacheKey]) return d.longitudinalCache[cacheKey];

  const tMin = scope === "core" ? d.t_core[0] : 0.0;
  const tMax = Math.max(tMin + 0.1, scope === "core" ? d.t_core[1] : d.t_full[2]);
  const zSpan = Math.max(1.0, zMax - zMin);
  const tSpan = tMax - tMin;
  const bins = new Int32Array(N_T_SLICES * N_Z_BINS * 3);
  const b = d.bounds_core;

  for (const fam of FAMILY_ORDER) {
    const fIdx = FAMILY_INDEX[fam];
    const segs = d.segments[fam];
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (scope === "core") {
        if (Math.max(s[0], s[3]) < b.x[0] || Math.min(s[0], s[3]) > b.x[1]) continue;
        if (Math.max(s[1], s[4]) < b.y[0] || Math.min(s[1], s[4]) > b.y[1]) continue;
        if (Math.max(s[2], s[5]) < b.z[0] || Math.min(s[2], s[5]) > b.z[1]) continue;
      }
      const zMid = 0.5 * (s[2] + s[5]);
      const zBin = Math.max(0, Math.min(N_Z_BINS - 1, Math.floor(((zMid - zMin) / zSpan) * N_Z_BINS)));
      const tSlice = Math.max(0, Math.min(N_T_SLICES - 1, Math.ceil(((s[6] - tMin) / tSpan) * (N_T_SLICES - 1))));
      bins[(tSlice * N_Z_BINS + zBin) * 3 + fIdx] += 1;
    }
  }

  // Cumulative prefix sum over time slices
  for (let t = 1; t < N_T_SLICES; t++) {
    const curOff = t * N_Z_BINS * 3;
    const prevOff = (t - 1) * N_Z_BINS * 3;
    for (let j = 0; j < N_Z_BINS * 3; j++) {
      bins[curOff + j] += bins[prevOff + j];
    }
  }

  const res = { tMin, tMax, zMin, zMax, bins };
  d.longitudinalCache[cacheKey] = res;
  return res;
}

// ---------- Three.js + MSAA Postprocessing (UnrealBloomPass) ----------
const renderer = new THREE.WebGLRenderer({
  canvas: cv,
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070e);

const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 90);
camera.position.set(2.65, 1.32, 2.65);

const controls = new OrbitControls(camera, cv);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.minDistance = 0.25;
controls.maxDistance = 20;
controls.autoRotate = false;
controls.autoRotateSpeed = 1.15;
controls.target.set(0, -0.04, 0);

const initW = wrap.clientWidth || 800;
const initH = wrap.clientHeight || 600;
const initDpr = Math.min(window.devicePixelRatio || 1, 2);
const maxSamples = renderer.capabilities.maxSamples || 0;
const composerTarget = new THREE.WebGLRenderTarget(
  Math.max(1, Math.floor(initW * initDpr)),
  Math.max(1, Math.floor(initH * initDpr)),
  {
    type: THREE.HalfFloatType,
    samples: Math.min(4, maxSamples),
  }
);

const composer = new EffectComposer(renderer, composerTarget);
composer.setPixelRatio(initDpr);
composer.setSize(initW, initH);

const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(initW, initH),
  Number(bloomSlider.value),
  0.48,
  0.55
);
composer.addPass(bloomPass);

const outputPass = new OutputPass();
composer.addPass(outputPass);

const COLOR_HELPERS_GLSL = /* glsl */ `
  vec3 energyPalette(float gev) {
    float logE = log(max(${E_MIN_REF.toFixed(4)}, gev)) / log(10.0);
    float u = clamp((logE - (${LOG_E_MIN.toFixed(6)})) / (${LOG_E_SPAN.toFixed(6)}), 0.0, 1.0);
    vec3 c0 = vec3(52.0,  82.0, 168.0) / 255.0;
    vec3 c1 = vec3(128.0, 48.0, 152.0) / 255.0;
    vec3 c2 = vec3(204.0, 58.0,  92.0) / 255.0;
    vec3 c3 = vec3(246.0, 136.0, 38.0) / 255.0;
    vec3 c4 = vec3(255.0, 245.0, 165.0) / 255.0;
    if (u < 0.25) return mix(c0, c1, u / 0.25);
    if (u < 0.50) return mix(c1, c2, (u - 0.25) / 0.25);
    if (u < 0.75) return mix(c2, c3, (u - 0.50) / 0.25);
    return mix(c3, c4, (u - 0.75) / 0.25);
  }

  float energyNorm(float gev) {
    float logE = log(max(${E_MIN_REF.toFixed(4)}, gev)) / log(10.0);
    return clamp((logE - (${LOG_E_MIN.toFixed(6)})) / (${LOG_E_SPAN.toFixed(6)}), 0.0, 1.0);
  }

  vec3 familyPalette(float famIdx) {
    if (famIdx < 0.5) return vec3(0.92, 0.48, 0.24); // em
    if (famIdx < 1.5) return vec3(0.31, 0.55, 1.00); // mu
    return vec3(0.40, 0.76, 0.42);                   // hd
  }

  vec3 speciesPalette(float spIdx) {
    if (spIdx < 0.5) return vec3(1.00, 0.80, 0.24); // gamma
    if (spIdx < 1.5) return vec3(0.22, 0.84, 1.00); // e-
    if (spIdx < 2.5) return vec3(0.98, 0.36, 0.74); // e+
    if (spIdx < 3.5) return vec3(0.38, 0.56, 1.00); // mu+-
    return vec3(0.38, 0.92, 0.50);                  // hd
  }

  vec3 pickColor(float mode, float gev, float famIdx, float spIdx) {
    if (mode < 0.5) return energyPalette(gev);
    if (mode < 1.5) return familyPalette(famIdx);
    return speciesPalette(spIdx);
  }

  vec3 delayPalette(float u) {
    float t = clamp(u, 0.0, 1.0);
    vec3 c0 = vec3(1.00, 0.93, 0.68); // pale gold (earliest arrivals)
    vec3 c1 = vec3(0.94, 0.66, 0.31); // warm amber
    vec3 c2 = vec3(0.29, 0.53, 0.86); // cerulean blue
    vec3 c3 = vec3(0.10, 0.21, 0.54); // deep blue (lagging arrivals)
    if (t < 0.32) return mix(c0, c1, t / 0.32);
    if (t < 0.66) return mix(c1, c2, (t - 0.32) / 0.34);
    return mix(c2, c3, (t - 0.66) / 0.34);
  }
`;

function createCascadeMaterials() {
  const uniforms = {
    uTime: { value: 0.0 },
    uTrailDecay: { value: 1.0 },
    uLiveFront: { value: 0.0 },
    uFrontWindow: { value: 1.5 },
    uFadeTrail: { value: 0.0 },
    uFadeWindow: { value: 1.0 },
    uReverse: { value: 0.0 },
    uSparkTail: { value: 0.2 },
    uImpactDur: { value: 1.4 },
    uDelaySpan: { value: 1.0 },
    uFamilyMask: { value: new THREE.Vector3(1, 1, 1) },
    uProgress: { value: 0.0 },
    uShowSparks: { value: 1.0 },
    uColorMode: { value: 0.0 },
    uCenter: { value: new THREE.Vector3() },
    uScale: { value: new THREE.Vector3(1, 1, 1) },
    uOffsetX: { value: 0.0 },
    uDoClip: { value: 1.0 },
    uClipMin: { value: new THREE.Vector3(-1, -1.2, -1) },
    uClipMax: { value: new THREE.Vector3(1, 1.2, 1) },
    uAltBounds: { value: new THREE.Vector2(110, 112829) },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uResolution: { value: new THREE.Vector2((wrap.clientWidth || 800) * initDpr, (wrap.clientHeight || 600) * initDpr) },
  };

  const segmentMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aStartPos;
      attribute vec3 aEndPos;
      attribute vec2 aTimes;
      attribute float aEnergy;
      attribute float aIsEnd;
      attribute float aFamily;
      attribute float aSpecies;

      uniform float uTime;
      uniform float uTrailDecay;
      uniform float uReverse;
      uniform float uColorMode;
      uniform vec3 uCenter;
      uniform vec3 uScale;
      uniform float uOffsetX;

      varying vec3 vColor;
      varying float vAlpha;
      varying vec3 vNormPos;
      varying float vPointTime;

      ${COLOR_HELPERS_GLSL}

      vec3 toLocalWorld(vec3 corsikaPos) {
        vec3 d = (corsikaPos - uCenter) * uScale;
        return vec3(d.x, d.z, -d.y);
      }

      void main() {
        float t0 = aTimes.x;
        float t1 = aTimes.y;

        if ((uReverse < 0.5 && uTime < t0) || (uReverse >= 0.5 && uTime > t1)) {
          vAlpha = 0.0;
          vColor = vec3(0.0);
          vNormPos = vec3(0.0);
          vPointTime = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        float dt = t1 - t0;
        vec3 corsikaPos;
        float activeBoost;
        if (uReverse < 0.5) {
          float frac = dt <= 1e-6 ? 1.0 : clamp((uTime - t0) / dt, 0.0, 1.0);
          float tHead = mix(t0, t1, frac);
          corsikaPos = aIsEnd > 0.5 ? mix(aStartPos, aEndPos, frac) : aStartPos;
          vPointTime = aIsEnd > 0.5 ? tHead : t0;
          float age = max(0.0, uTime - t1);
          activeBoost = uTime <= t1 ? 1.0 : exp(-age / max(1e-4, uTrailDecay));
        } else {
          float revFrac = dt <= 1e-6 ? 1.0 : clamp((t1 - uTime) / dt, 0.0, 1.0);
          float tHead = mix(t1, t0, revFrac);
          corsikaPos = aIsEnd > 0.5 ? aEndPos : mix(aEndPos, aStartPos, revFrac);
          vPointTime = aIsEnd > 0.5 ? t1 : tHead;
          float age = max(0.0, t0 - uTime);
          activeBoost = uTime >= t0 ? 1.0 : exp(-age / max(1e-4, uTrailDecay));
        }

        vec3 localPos = toLocalWorld(corsikaPos);
        vNormPos = localPos;
        vec3 worldPos = localPos + vec3(uOffsetX, 0.0, 0.0);

        float eU = energyNorm(aEnergy);
        vec3 baseCol = pickColor(uColorMode, aEnergy, aFamily, aSpecies);

        float skelBoost = smoothstep(0.46, 0.68, eU);
        float famBaseAlpha = aFamily < 0.5 ? (0.14 + 0.36 * eU) : 0.72;
        float hdrGain = 0.85 + 1.15 * eU + 0.25 * skelBoost + 1.45 * activeBoost;

        vColor = baseCol * hdrGain;
        vAlpha = clamp(famBaseAlpha + 0.45 * activeBoost, 0.08, 1.0);

        gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uLiveFront;
      uniform float uFrontWindow;
      uniform float uFadeTrail;
      uniform float uFadeWindow;
      uniform float uReverse;
      uniform float uDoClip;
      uniform vec3 uClipMin;
      uniform vec3 uClipMax;

      varying vec3 vColor;
      varying float vAlpha;
      varying vec3 vNormPos;
      varying float vPointTime;

      void main() {
        if (vAlpha <= 0.001) discard;
        if (uDoClip > 0.5) {
          if (any(lessThan(vNormPos, uClipMin)) || any(greaterThan(vNormPos, uClipMax))) {
            discard;
          }
        }

        float fragAge = uReverse > 0.5 ? max(0.0, vPointTime - uTime) : max(0.0, uTime - vPointTime);
        float liveAlphaScale = 1.0;
        float liveGain = 1.0;
        if (uLiveFront > 0.5) {
          float frontMask = exp(-pow(fragAge / max(1e-4, uFrontWindow), 1.65));
          // Active speed-of-light front shines crisp; traversed trail decays to ~5% ghost wake
          liveAlphaScale = mix(0.052, 1.12, frontMask);
          liveGain = mix(0.95, 1.35, frontMask);
        }
        if (uFadeTrail > 0.5) {
          float fadeNorm = fragAge / max(1e-4, uFadeWindow);
          float fadeMask = exp(-pow(fadeNorm, 1.6)) * (1.0 - smoothstep(1.35, 2.25, fadeNorm));
          liveAlphaScale *= fadeMask;
          liveGain *= mix(0.85, 1.35, fadeMask);
        }

        float outAlpha = vAlpha * liveAlphaScale;
        if (outAlpha <= 0.002) discard;
        gl_FragColor = vec4(vColor * liveGain * outAlpha, outAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const sparkMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aStartPos;
      attribute vec2 aTimes;
      attribute float aEnergy;
      attribute float aFamily;
      attribute float aSpecies;

      uniform float uTime;
      uniform float uSparkTail;
      uniform float uLiveFront;
      uniform float uFadeTrail;
      uniform float uReverse;
      uniform float uProgress;
      uniform float uShowSparks;
      uniform float uColorMode;
      uniform vec3 uCenter;
      uniform vec3 uScale;
      uniform float uOffsetX;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vAlpha;
      varying vec3 vNormPos;

      ${COLOR_HELPERS_GLSL}

      vec3 toLocalWorld(vec3 corsikaPos) {
        vec3 d = (corsikaPos - uCenter) * uScale;
        return vec3(d.x, d.z, -d.y);
      }

      void main() {
        bool atEnd = uReverse > 0.5 ? (uProgress <= 0.001) : (uProgress >= 0.999);
        if (uShowSparks < 0.5 || (uLiveFront < 0.5 && uFadeTrail < 0.5 && atEnd)) {
          vAlpha = 0.0;
          gl_PointSize = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        float t0 = aTimes.x;
        float t1 = aTimes.y;
        float dt = t1 - t0;
        vec3 corsikaPos;
        float tailFade;

        if (uReverse < 0.5) {
          if (uTime < t0 || uTime > t1 + uSparkTail) {
            vAlpha = 0.0;
            gl_PointSize = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float frac = dt <= 1e-6 ? 1.0 : clamp((uTime - t0) / dt, 0.0, 1.0);
          corsikaPos = mix(aStartPos, position, frac);
          tailFade = uTime <= t1 ? 1.0 : 1.0 - clamp((uTime - t1) / max(1e-4, uSparkTail), 0.0, 1.0);
        } else {
          if (uTime > t1 || uTime < t0 - uSparkTail) {
            vAlpha = 0.0;
            gl_PointSize = 0.0;
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }
          float revFrac = dt <= 1e-6 ? 1.0 : clamp((t1 - uTime) / dt, 0.0, 1.0);
          corsikaPos = mix(position, aStartPos, revFrac);
          tailFade = uTime >= t0 ? 1.0 : 1.0 - clamp((t0 - uTime) / max(1e-4, uSparkTail), 0.0, 1.0);
        }

        vec3 localPos = toLocalWorld(corsikaPos);
        vNormPos = localPos;
        vec3 worldPos = localPos + vec3(uOffsetX, 0.0, 0.0);

        float eU = energyNorm(aEnergy);
        vec3 baseCol = pickColor(uColorMode, aEnergy, aFamily, aSpecies);
        vColor = mix(baseCol, vec3(1.0, 0.97, 0.88), 0.38) * (1.25 + 1.0 * eU);
        vAlpha = tailFade;

        vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
        float baseSize = (aFamily < 0.5 ? 3.2 : 5.0) + 3.8 * eU;
        gl_PointSize = clamp(baseSize * uPixelRatio * (3.0 / max(0.45, -mvPos.z)), 2.0, 14.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDoClip;
      uniform vec3 uClipMin;
      uniform vec3 uClipMax;

      varying vec3 vColor;
      varying float vAlpha;
      varying vec3 vNormPos;

      void main() {
        if (vAlpha <= 0.001) discard;
        if (uDoClip > 0.5) {
          if (any(lessThan(vNormPos, uClipMin)) || any(greaterThan(vNormPos, uClipMax))) {
            discard;
          }
        }
        vec2 uv = gl_PointCoord - 0.5;
        float r2 = dot(uv, uv) * 4.0;
        if (r2 > 1.0) discard;
        float glow = exp(-r2 * 5.5) * smoothstep(1.0, 0.15, r2);
        gl_FragColor = vec4(vColor * glow * vAlpha, glow * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const footprintMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aAppearTime;
      attribute float aDeltaT;
      attribute float aEnergy;
      attribute float aFamily;

      uniform float uTime;
      uniform float uImpactDur;
      uniform float uFadeTrail;
      uniform float uFadeWindow;
      uniform float uReverse;
      uniform float uDelaySpan;
      uniform vec3 uFamilyMask;
      uniform vec3 uCenter;
      uniform vec3 uScale;
      uniform float uOffsetX;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vPulse;
      varying float vAlpha;

      ${COLOR_HELPERS_GLSL}

      void main() {
        float famVis = aFamily < 0.5 ? uFamilyMask.x : (aFamily < 1.5 ? uFamilyMask.y : uFamilyMask.z);
        bool hidden = famVis < 0.5 || (uReverse > 0.5 ? (uTime > aAppearTime) : (uTime < aAppearTime));
        if (hidden) {
          vAlpha = 0.0;
          gl_PointSize = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        vec3 d = (position - uCenter) * uScale;
        vec3 worldPos = vec3(d.x + uOffsetX, d.z + 0.003, -d.y);

        float age = uReverse > 0.5 ? max(0.0, aAppearTime - uTime) : max(0.0, uTime - aAppearTime);
        float pulse = exp(-age / max(0.05, uImpactDur * 0.40));
        float fadeAlpha = 1.0;
        if (uFadeTrail > 0.5) {
          float fadeNorm = age / max(1e-4, uFadeWindow);
          fadeAlpha = exp(-pow(fadeNorm, 1.6)) * (1.0 - smoothstep(1.35, 2.25, fadeNorm));
        }
        float uDt = sqrt(clamp(aDeltaT / max(1e-4, uDelaySpan), 0.0, 1.0));
        vec3 baseCol = delayPalette(uDt);
        float eU = energyNorm(aEnergy);

        vColor = mix(baseCol, vec3(1.0, 0.98, 0.90), pulse * 0.35) * (1.0 + 0.65 * pulse);
        vPulse = pulse;
        vAlpha = (0.76 + 0.22 * pulse) * fadeAlpha;

        vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
        float sz = (3.4 + 2.0 * eU + 4.5 * pulse) * uPixelRatio * clamp(2.6 / max(0.45, -mvPos.z), 0.7, 1.65);
        gl_PointSize = clamp(sz, 2.2, 15.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vPulse;
      varying float vAlpha;

      void main() {
        if (vAlpha <= 0.005) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float r = length(uv) * 2.0;
        if (r > 1.0) discard;

        float dotCore = smoothstep(0.68, 0.16, r);
        float waveR = mix(0.32, 0.92, 1.0 - vPulse);
        float ring = exp(-pow((r - waveR) * 8.0, 2.0)) * vPulse * 0.75 * smoothstep(1.0, 0.65, r);
        float a = clamp((dotCore * 0.85 + ring) * vAlpha, 0.0, 1.0);
        gl_FragColor = vec4(vColor, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  return { uniforms, segmentMaterial, sparkMaterial, footprintMaterial };
}

const matSetA = createCascadeMaterials();
const matSetB = createCascadeMaterials();

function createStarField() {
  const count = 750;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  let seed = 1337;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const u = rnd();
    const v = rnd();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = 24 + rnd() * 18;
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi);
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const tint = rnd();
    const bright = 0.28 + 0.45 * rnd();
    col[i * 3] = bright * (tint > 0.75 ? 1.0 : 0.78);
    col[i * 3 + 1] = bright * (tint > 0.75 ? 0.90 : 0.86);
    col[i * 3 + 2] = bright * (tint > 0.75 ? 0.76 : 1.0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uPixelRatio: matSetA.uniforms.uPixelRatio,
    },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      uniform float uPixelRatio;
      varying vec3 vColor;
      void main() {
        vColor = color;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(3.2 * uPixelRatio, 1.5, 6.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float r2 = dot(uv, uv) * 4.0;
        if (r2 > 1.0) discard;
        float a = exp(-r2 * 4.5) * 0.72;
        gl_FragColor = vec4(vColor, a);
      }
    `,
    transparent: true,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}

const starField = createStarField();
scene.add(starField);

const envGroup = new THREE.Group();
scene.add(envGroup);

function createColumnEnvironment(matSet) {
  const group = new THREE.Group();
  const dynamicGroup = new THREE.Group();
  group.add(dynamicGroup);

  envGroup.add(group);
  return {
    group,
    dynamicGroup,
    matSet,
    activeFirstInt: null,
    firstIntGroup: null,
    firstIntRing: null,
    footprintInfo: null,
  };
}

const colEnvA = createColumnEnvironment(matSetA);
const colEnvB = createColumnEnvironment(matSetB);
colEnvB.group.visible = false;

const cascadeGroupA = new THREE.Group();
const cascadeGroupB = new THREE.Group();
scene.add(cascadeGroupA);
scene.add(cascadeGroupB);

const datasetCache = {};
const geoCache = {};
let activeKey = "gamma";
let compareKey = "none";
let progress = 0.0;
let playing = true;
let lastFrameTs = null;
let lastTickTs = null;
let needsRender = true;
let camAnim = null;
const followSmoothed = new THREE.Vector3();
let hasFollowPos = false;

function niceStep(target) {
  if (!(target > 0) || !Number.isFinite(target)) return 100;
  const exp = Math.floor(Math.log10(target));
  const base = Math.pow(10, exp);
  const f = target / base;
  if (f <= 1.5) return base;
  if (f <= 3.5) return 2 * base;
  if (f <= 7.5) return 5 * base;
  return 10 * base;
}

function makeTextSprite(text, color = "#cbd6eb", fontPx = 26, worldHeight = 0.075) {
  const canvas = document.createElement("canvas");
  const ctx2d = canvas.getContext("2d");
  const font = `500 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  ctx2d.font = font;
  const metrics = ctx2d.measureText(text);
  const padX = 12;
  const padY = 8;
  canvas.width = Math.ceil(metrics.width + padX * 2);
  canvas.height = Math.ceil(fontPx + padY * 2);

  ctx2d.font = font;
  ctx2d.textBaseline = "middle";
  ctx2d.textAlign = "center";
  ctx2d.shadowColor = "rgba(3, 5, 12, 0.95)";
  ctx2d.shadowBlur = 8;
  ctx2d.fillStyle = color;
  ctx2d.fillText(text, canvas.width * 0.5, canvas.height * 0.52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.88, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  const aspect = canvas.width / canvas.height;
  sprite.scale.set(worldHeight * aspect, worldHeight, 1);
  return sprite;
}

function disposeGroup(group) {
  group.traverse(obj => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m.map) m.map.dispose();
        if (
          m !== matSetA.footprintMaterial && m !== matSetA.segmentMaterial && m !== matSetA.sparkMaterial &&
          m !== matSetB.footprintMaterial && m !== matSetB.segmentMaterial && m !== matSetB.sparkMaterial
        ) {
          m.dispose();
        }
      }
    }
  });
  group.clear();
}

function buildGpuGeometriesForDataset(key, d) {
  const famGeos = {};

  for (const fam of FAMILY_ORDER) {
    const segs = d.segments[fam];
    const n = segs.length;
    if (n === 0) {
      famGeos[fam] = null;
      continue;
    }
    const famIdx = FAMILY_INDEX[fam];

    const pos = new Float32Array(n * 2 * 3);
    const startPos = new Float32Array(n * 2 * 3);
    const endPos = new Float32Array(n * 2 * 3);
    const times = new Float32Array(n * 2 * 2);
    const energy = new Float32Array(n * 2);
    const isEnd = new Float32Array(n * 2);
    const famAttr = new Float32Array(n * 2);
    const spAttr = new Float32Array(n * 2);

    const sPos = new Float32Array(n * 3);
    const sStart = new Float32Array(n * 3);
    const sTimes = new Float32Array(n * 2);
    const sEnergy = new Float32Array(n);
    const sFam = new Float32Array(n);
    const sSp = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      const s = segs[i];
      const [x0, y0, z0, x1, y1, z1, t0, t1, e, spIdx] = s;
      const v0 = i * 6;
      const v1 = v0 + 3;

      pos[v0] = x0; pos[v0 + 1] = y0; pos[v0 + 2] = z0;
      startPos[v0] = x0; startPos[v0 + 1] = y0; startPos[v0 + 2] = z0;
      endPos[v0] = x1; endPos[v0 + 1] = y1; endPos[v0 + 2] = z1;
      pos[v1] = x1; pos[v1 + 1] = y1; pos[v1 + 2] = z1;
      startPos[v1] = x0; startPos[v1 + 1] = y0; startPos[v1 + 2] = z0;
      endPos[v1] = x1; endPos[v1 + 1] = y1; endPos[v1 + 2] = z1;

      const tOff = i * 4;
      times[tOff] = t0; times[tOff + 1] = t1;
      times[tOff + 2] = t0; times[tOff + 3] = t1;

      const eOff = i * 2;
      energy[eOff] = e; energy[eOff + 1] = e;
      isEnd[eOff] = 0.0; isEnd[eOff + 1] = 1.0;
      famAttr[eOff] = famIdx; famAttr[eOff + 1] = famIdx;
      spAttr[eOff] = spIdx; spAttr[eOff + 1] = spIdx;

      const p3 = i * 3;
      const p2 = i * 2;
      sPos[p3] = x1; sPos[p3 + 1] = y1; sPos[p3 + 2] = z1;
      sStart[p3] = x0; sStart[p3 + 1] = y0; sStart[p3 + 2] = z0;
      sTimes[p2] = t0; sTimes[p2 + 1] = t1;
      sEnergy[i] = e;
      sFam[i] = famIdx;
      sSp[i] = spIdx;
    }

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    lineGeo.setAttribute("aStartPos", new THREE.BufferAttribute(startPos, 3));
    lineGeo.setAttribute("aEndPos", new THREE.BufferAttribute(endPos, 3));
    lineGeo.setAttribute("aTimes", new THREE.BufferAttribute(times, 2));
    lineGeo.setAttribute("aEnergy", new THREE.BufferAttribute(energy, 1));
    lineGeo.setAttribute("aIsEnd", new THREE.BufferAttribute(isEnd, 1));
    lineGeo.setAttribute("aFamily", new THREE.BufferAttribute(famAttr, 1));
    lineGeo.setAttribute("aSpecies", new THREE.BufferAttribute(spAttr, 1));
    lineGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute("position", new THREE.BufferAttribute(sPos, 3));
    sparkGeo.setAttribute("aStartPos", new THREE.BufferAttribute(sStart, 3));
    sparkGeo.setAttribute("aTimes", new THREE.BufferAttribute(sTimes, 2));
    sparkGeo.setAttribute("aEnergy", new THREE.BufferAttribute(sEnergy, 1));
    sparkGeo.setAttribute("aFamily", new THREE.BufferAttribute(sFam, 1));
    sparkGeo.setAttribute("aSpecies", new THREE.BufferAttribute(sSp, 1));
    sparkGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

    famGeos[fam] = { lineGeo, sparkGeo };
  }

  geoCache[key] = famGeos;
  return famGeos;
}

function attachDatasetToColumn(key, targetGroup, matSet) {
  targetGroup.clear();
  const geos = geoCache[key] || buildGpuGeometriesForDataset(key, datasetCache[key]);
  const meshMap = {};
  for (const fam of FAMILY_ORDER) {
    if (!geos[fam]) {
      meshMap[fam] = null;
      continue;
    }
    const lines = new THREE.LineSegments(geos[fam].lineGeo, matSet.segmentMaterial);
    lines.frustumCulled = false;
    const sparks = new THREE.Points(geos[fam].sparkGeo, matSet.sparkMaterial);
    sparks.frustumCulled = false;
    targetGroup.add(lines);
    targetGroup.add(sparks);
    meshMap[fam] = { lines, sparks };
  }
  targetGroup.userData.meshMap = meshMap;
}

function attachAllActiveDatasets() {
  if (!datasetCache[activeKey]) return;
  attachDatasetToColumn(activeKey, cascadeGroupA, matSetA);

  const isComparing = compareKey !== "none" && datasetCache[compareKey];
  if (isComparing) {
    attachDatasetToColumn(compareKey, cascadeGroupB, matSetB);
    cascadeGroupB.visible = true;
    colEnvB.group.visible = true;
  } else {
    cascadeGroupB.clear();
    cascadeGroupB.userData.meshMap = null;
    cascadeGroupB.visible = false;
    colEnvB.group.visible = false;
  }

  syncVisibility();
  updateSpatialUniforms();
}

function syncVisibility() {
  const emVis = document.getElementById("chk_em").checked ? 1.0 : 0.0;
  const muVis = document.getElementById("chk_mu").checked ? 1.0 : 0.0;
  const hdVis = document.getElementById("chk_hd").checked ? 1.0 : 0.0;
  matSetA.uniforms.uFamilyMask.value.set(emVis, muVis, hdVis);
  matSetB.uniforms.uFamilyMask.value.set(emVis, muVis, hdVis);

  for (const group of [cascadeGroupA, cascadeGroupB]) {
    const map = group.userData.meshMap;
    if (!map) continue;
    for (const fam of FAMILY_ORDER) {
      if (!map[fam]) continue;
      const visible = document.getElementById("chk_" + fam).checked;
      map[fam].lines.visible = visible;
      map[fam].sparks.visible = visible;
    }
  }
  needsRender = true;
}

function buildFootprintData(d, scope, zBase, axisX, axisY, discRadiusM) {
  const crossings = [];
  const bCore = d.bounds_core;
  const maxR = discRadiusM * 1.01;

  for (const fam of FAMILY_ORDER) {
    const famIdx = FAMILY_INDEX[fam];
    const segs = d.segments[fam];
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const z0 = s[2];
      const z1 = s[5];
      const crosses = (z0 >= zBase && z1 <= zBase) || (z0 <= zBase && z1 >= zBase);
      const nearObs = zBase <= 115.0 && z1 <= zBase + 5.0;
      if (!crosses && !nearObs) continue;

      let frac = 1.0;
      if (crosses && Math.abs(z0 - z1) > 1e-5) {
        frac = Math.max(0, Math.min(1, (zBase - z0) / (z1 - z0)));
      }
      const xh = s[0] + (s[3] - s[0]) * frac;
      const yh = s[1] + (s[4] - s[1]) * frac;
      const th = s[6] + (s[7] - s[6]) * frac;
      if (scope === "core") {
        if (xh < bCore.x[0] || xh > bCore.x[1] || yh < bCore.y[0] || yh > bCore.y[1]) continue;
      }
      if (Math.hypot(xh - axisX, yh - axisY) > maxR) continue;
      crossings.push([xh, yh, zBase, th, s[8], famIdx]);
    }
  }

  let pts = [];
  let mode = "arrivals";
  if (crossings.length >= 12) {
    crossings.sort((a, b) => a[3] - b[3]);
    const tFirst = crossings[0][3];
    for (let i = 0; i < crossings.length; i++) {
      const p = crossings[i];
      pts.push([p[0], p[1], zBase, p[3], Math.max(0, p[3] - tFirst), p[4], p[5]]);
    }
  } else {
    mode = "projected";
    const src = d.terminals && d.terminals.length >= 20 ? d.terminals : [];
    const candidates = [];
    if (src.length > 0) {
      for (let i = 0; i < src.length; i++) {
        const p = src[i];
        if (scope === "core") {
          if (p[0] < bCore.x[0] || p[0] > bCore.x[1] || p[1] < bCore.y[0] || p[1] > bCore.y[1] ||
              p[2] < bCore.z[0] || p[2] > bCore.z[1]) continue;
        }
        if (Math.hypot(p[0] - axisX, p[1] - axisY) > maxR) continue;
        candidates.push(p);
      }
    }
    if (candidates.length < 12) {
      for (const fam of FAMILY_ORDER) {
        const famIdx = FAMILY_INDEX[fam];
        const segs = d.segments[fam];
        for (let i = 0; i < segs.length; i++) {
          const s = segs[i];
          if (scope === "core") {
            if (s[3] < bCore.x[0] || s[3] > bCore.x[1] || s[4] < bCore.y[0] || s[4] > bCore.y[1] ||
                s[5] < bCore.z[0] || s[5] > bCore.z[1]) continue;
          }
          if (Math.hypot(s[3] - axisX, s[4] - axisY) > maxR) continue;
          candidates.push([s[3], s[4], s[5], s[7], s[8], famIdx, s[9]]);
        }
      }
    }
    if (candidates.length > 0) {
      let minRawDt = Infinity;
      const rawDts = new Float64Array(candidates.length);
      for (let i = 0; i < candidates.length; i++) {
        const p = candidates[i];
        const raw = p[3] - (d.zMax - p[2]) / C_M_US;
        rawDts[i] = raw;
        if (raw < minRawDt) minRawDt = raw;
      }
      for (let i = 0; i < candidates.length; i++) {
        const p = candidates[i];
        pts.push([p[0], p[1], zBase, p[3], Math.max(0, rawDts[i] - minRawDt), p[4], p[5]]);
      }
    }
  }

  const n = pts.length;
  const positions = new Float32Array(n * 3);
  const appearTimes = new Float32Array(n);
  const deltaTs = new Float32Array(n);
  const energies = new Float32Array(n);
  const families = new Float32Array(n);
  const sortedDts = new Float64Array(n);

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    positions[i * 3] = p[0];
    positions[i * 3 + 1] = p[1];
    positions[i * 3 + 2] = p[2];
    appearTimes[i] = p[3];
    deltaTs[i] = p[4];
    sortedDts[i] = p[4];
    energies[i] = p[5];
    families[i] = p[6];
  }
  sortedDts.sort();
  const dtP95 = n > 0 ? Math.max(1e-3, quantileSorted(sortedDts, 0.95)) : 1.0;

  return { positions, appearTimes, deltaTs, energies, families, mode, dtP95, count: n };
}

function configureColumnEnvironment(colEnv, d, scope, offsetX, sharedSpanXY, sharedZBounds, tagTitle) {
  const bRaw = scope === "core" ? d.bounds_core : d.bounds_full;
  const zMin = sharedZBounds ? sharedZBounds[0] : bRaw.z[0];
  const zMax = sharedZBounds ? sharedZBounds[1] : bRaw.z[1];
  const b = { x: bRaw.x, y: bRaw.y, z: [zMin, zMax] };

  const cx = 0.5 * (b.x[0] + b.x[1]);
  const cy = 0.5 * (b.y[0] + b.y[1]);
  const cz = 0.5 * (zMin + zMax);
  const spanXY = sharedSpanXY || Math.max(1, b.x[1] - b.x[0], b.y[1] - b.y[0]);
  const spanZ = Math.max(1, zMax - zMin);
  const scaleXY = 2.0 / spanXY;
  const scaleZ = 2.4 / spanZ;

  const u = colEnv.matSet.uniforms;
  u.uCenter.value.set(cx, cy, cz);
  u.uScale.value.set(scaleXY, scaleXY, scaleZ);
  u.uOffsetX.value = offsetX;
  u.uDoClip.value = scope === "core" ? 1.0 : 0.0;
  u.uAltBounds.value.set(zMin, zMax);

  const bxMin = (b.x[0] - cx) * scaleXY;
  const bxMax = (b.x[1] - cx) * scaleXY;
  const byMin = (bRaw.z[0] - cz) * scaleZ;
  const byMax = (bRaw.z[1] - cz) * scaleZ;
  const bzMin = -(b.y[1] - cy) * scaleXY;
  const bzMax = -(b.y[0] - cy) * scaleXY;

  u.uClipMin.value.set(bxMin, byMin, bzMin);
  u.uClipMax.value.set(bxMax, byMax, bzMax);

  // Rebuild clean scientific instrument (central axis, vertical ruler, polar base disc)
  disposeGroup(colEnv.dynamicGroup);
  colEnv.activeFirstInt = null;
  colEnv.firstIntGroup = null;
  colEnv.firstIntRing = null;
  colEnv.footprintInfo = null;

  const dyn = colEnv.dynamicGroup;
  const widthX = Math.max(0.02, bxMax - bxMin);
  const depthZ = Math.max(0.02, bzMax - bzMin);
  const midX = offsetX + 0.5 * (bxMin + bxMax);
  const midZ = 0.5 * (bzMin + bzMax);

  const isObsPlane = scope === "full" || zMin <= 2000;
  const zBase = isObsPlane ? 110.0 : zMin;
  const wyBase = (zBase - cz) * scaleZ;
  const wyTop = (zMax - cz) * scaleZ;

  const axisX = (0 >= b.x[0] && 0 <= b.x[1]) ? 0 : cx;
  const axisY = (0 >= b.y[0] && 0 <= b.y[1]) ? 0 : cy;
  const axWx = offsetX + (axisX - cx) * scaleXY;
  const axWz = -(axisY - cy) * scaleXY;

  const discR = Math.min(1.04, Math.max(0.78, 0.52 * Math.max(widthX, depthZ)));
  const discRadiusM = discR / scaleXY;

  // 1) Subtle central axis along the primary trajectory
  const axisPts = new Float32Array([
    axWx, wyBase, axWz, axWx, wyTop, axWz,
    axWx - 0.035, wyTop, axWz, axWx + 0.035, wyTop, axWz,
    axWx, wyTop, axWz - 0.035, axWx, wyTop, axWz + 0.035,
  ]);
  const axisGeo = new THREE.BufferGeometry();
  axisGeo.setAttribute("position", new THREE.BufferAttribute(axisPts, 3));
  dyn.add(new THREE.LineSegments(axisGeo, new THREE.LineBasicMaterial({
    color: 0x7fa2d6,
    transparent: true,
    opacity: 0.22,
  })));

  // 2) Graduated polar base disc (z = 110 m or core base)
  const discPlateGeo = new THREE.CircleGeometry(discR, 96);
  discPlateGeo.rotateX(-Math.PI / 2);
  const discPlate = new THREE.Mesh(discPlateGeo, new THREE.MeshBasicMaterial({
    color: isObsPlane ? 0x101829 : 0x0d1524,
    transparent: true,
    opacity: isObsPlane ? 0.52 : 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
  discPlate.position.set(axWx, wyBase, axWz);
  dyn.add(discPlate);

  const rimSegs = 96;
  const rimPts = [];
  for (let s = 0; s < rimSegs; s++) {
    const a0 = (s / rimSegs) * Math.PI * 2;
    const a1 = ((s + 1) / rimSegs) * Math.PI * 2;
    rimPts.push(
      axWx + Math.cos(a0) * discR, wyBase + 0.001, axWz + Math.sin(a0) * discR,
      axWx + Math.cos(a1) * discR, wyBase + 0.001, axWz + Math.sin(a1) * discR
    );
  }
  const rimGeo = new THREE.BufferGeometry();
  rimGeo.setAttribute("position", new THREE.Float32BufferAttribute(rimPts, 3));
  dyn.add(new THREE.LineSegments(rimGeo, new THREE.LineBasicMaterial({
    color: isObsPlane ? 0xd99b52 : 0x5c82b8,
    transparent: true,
    opacity: isObsPlane ? 0.56 : 0.45,
  })));

  // Azimuthal spokes and degree ticks around the polar disc
  const spokePts = [];
  const cardinalPts = [];
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const isCardinal = deg % 90 === 0;
    const isMajor = deg % 30 === 0;
    const tickIn = discR - (isCardinal ? 0.055 : (isMajor ? 0.036 : 0.02));
    cardinalPts.push(
      axWx + c * tickIn, wyBase + 0.0014, axWz + s * tickIn,
      axWx + c * discR, wyBase + 0.0014, axWz + s * discR
    );
    if (isMajor) {
      const targetArr = isCardinal ? cardinalPts : spokePts;
      targetArr.push(
        axWx, wyBase + 0.0012, axWz,
        axWx + c * discR, wyBase + 0.0012, axWz + s * discR
      );
    }
  }
  if (spokePts.length > 0) {
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute("position", new THREE.Float32BufferAttribute(spokePts, 3));
    dyn.add(new THREE.LineSegments(spGeo, new THREE.LineBasicMaterial({
      color: isObsPlane ? 0x6ea6d9 : 0x4b6a99,
      transparent: true,
      opacity: 0.14,
    })));
  }
  if (cardinalPts.length > 0) {
    const cardGeo = new THREE.BufferGeometry();
    cardGeo.setAttribute("position", new THREE.Float32BufferAttribute(cardinalPts, 3));
    dyn.add(new THREE.LineSegments(cardGeo, new THREE.LineBasicMaterial({
      color: isObsPlane ? 0x8ec0ec : 0x688bc0,
      transparent: true,
      opacity: 0.28,
    })));
  }

  // Concentric radial graduations
  const ringStepM = niceStep(discRadiusM / 4.2);
  const ringSegments = 80;
  const ringPositions = [];
  const labeledRings = [];
  for (let k = 1; k <= 6; k++) {
    const rM = ringStepM * k;
    const rW = rM * scaleXY;
    if (rW > discR * 0.94) break;
    for (let s = 0; s < ringSegments; s++) {
      const a0 = (s / ringSegments) * Math.PI * 2;
      const a1 = ((s + 1) / ringSegments) * Math.PI * 2;
      ringPositions.push(
        axWx + Math.cos(a0) * rW, wyBase + 0.0016, axWz + Math.sin(a0) * rW,
        axWx + Math.cos(a1) * rW, wyBase + 0.0016, axWz + Math.sin(a1) * rW
      );
    }
    labeledRings.push({ rM, rW });
  }
  if (ringPositions.length > 0) {
    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute("position", new THREE.Float32BufferAttribute(ringPositions, 3));
    dyn.add(new THREE.LineSegments(ringGeo, new THREE.LineBasicMaterial({
      color: isObsPlane ? 0x76b4e8 : 0x567aa8,
      transparent: true,
      opacity: 0.30,
    })));
    const labelIdx = labeledRings.length > 1 ? [0, labeledRings.length - 1] : [0];
    for (const idx of labelIdx) {
      const { rM, rW } = labeledRings[idx];
      const sp = makeTextSprite(`r = ${formatMeters(rM)}`, "#8ec5f5", 22, 0.062);
      sp.position.set(axWx + rW * 0.82, wyBase + 0.042, axWz - rW * 0.57);
      dyn.add(sp);
    }
  }

  const baseLabel = makeTextSprite(
    isObsPlane ? "Nivel obs. · z = 110 m" : `Base núcleo · ${formatMeters(zBase)}`,
    isObsPlane ? "#f5c27a" : "#9db8e0",
    22,
    0.066
  );
  baseLabel.position.set(axWx + discR * 0.96, wyBase + 0.052, axWz - discR * 0.72);
  dyn.add(baseLabel);

  if (tagTitle) {
    const topTag = makeTextSprite(tagTitle, "#ffe08a", 25, 0.088);
    topTag.position.set(midX, 1.32, midZ);
    dyn.add(topTag);
  }

  // 3) Minimalist vertical ruler on the left side (column A or single column)
  if (!sharedZBounds || offsetX <= 0) {
    const rulerX = axWx - discR * 1.12;
    const rulerZ = axWz - discR * 0.18;
    const altStep = niceStep(spanZ / 4.5);
    const rulerPts = [rulerX, wyBase, rulerZ, rulerX, wyTop, rulerZ];
    const zFirstTick = Math.ceil(zMin / altStep) * altStep;
    for (let zM = zFirstTick; zM <= zMax + 1e-3; zM += altStep) {
      const wy = (zM - cz) * scaleZ;
      if (wy < wyBase - 0.01 || wy > wyTop + 0.01) continue;
      rulerPts.push(rulerX, wy, rulerZ, rulerX + 0.055, wy, rulerZ);
      const lbl = makeTextSprite(formatMeters(zM), "#9bb4dc", 22, 0.066);
      lbl.position.set(rulerX - 0.14, wy, rulerZ);
      dyn.add(lbl);
    }
    const rulerGeo = new THREE.BufferGeometry();
    rulerGeo.setAttribute("position", new THREE.Float32BufferAttribute(rulerPts, 3));
    dyn.add(new THREE.LineSegments(rulerGeo, new THREE.LineBasicMaterial({
      color: 0x7b98c4,
      transparent: true,
      opacity: 0.44,
    })));
  }

  // 4) First interaction marker
  if (d.firstInteraction) {
    const fi = d.firstInteraction;
    const inView =
      scope === "full" ||
      (fi.x >= bRaw.x[0] && fi.x <= bRaw.x[1] && fi.y >= bRaw.y[0] && fi.y <= bRaw.y[1] && fi.z >= bRaw.z[0] && fi.z <= bRaw.z[1]);
    if (inView) {
      colEnv.activeFirstInt = fi;
      const fg = new THREE.Group();
      fg.position.set(offsetX + (fi.x - cx) * scaleXY, (fi.z - cz) * scaleZ, -(fi.y - cy) * scaleXY);

      fg.add(new THREE.Mesh(
        new THREE.OctahedronGeometry(0.025, 0),
        new THREE.MeshBasicMaterial({ color: 0x9ef7ff })
      ));

      const haloGeo = new THREE.RingGeometry(0.04, 0.056, 32);
      haloGeo.rotateX(-Math.PI / 2);
      const ring = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({
        color: 0x6ce8ff,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }));
      fg.add(ring);

      const fiSprite = makeTextSprite(`1ª interacción · ${formatMeters(fi.z)}`, "#9ef7ff", 22, 0.068);
      fiSprite.position.set(0.28, 0.045, 0);
      fg.add(fiSprite);

      fg.visible = false;
      colEnv.firstIntGroup = fg;
      colEnv.firstIntRing = ring;
      dyn.add(fg);
    }
  }

  // 5) Base arrival / crossing footprint colored by time delay (Δt)
  const fp = buildFootprintData(d, scope, zBase, axisX, axisY, discRadiusM);
  colEnv.footprintInfo = { mode: fp.mode, dtP95: fp.dtP95, count: fp.count };
  if (fp.count > 0) {
    const fpGeo = new THREE.BufferGeometry();
    fpGeo.setAttribute("position", new THREE.BufferAttribute(fp.positions, 3));
    fpGeo.setAttribute("aAppearTime", new THREE.BufferAttribute(fp.appearTimes, 1));
    fpGeo.setAttribute("aDeltaT", new THREE.BufferAttribute(fp.deltaTs, 1));
    fpGeo.setAttribute("aEnergy", new THREE.BufferAttribute(fp.energies, 1));
    fpGeo.setAttribute("aFamily", new THREE.BufferAttribute(fp.families, 1));
    fpGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

    const fpPts = new THREE.Points(fpGeo, colEnv.matSet.footprintMaterial);
    fpPts.frustumCulled = false;
    fpPts.renderOrder = 2;
    dyn.add(fpPts);
  }
}

function updateSpatialUniforms() {
  const dA = datasetCache[activeKey];
  if (!dA) return;
  const scope = scopeSel.value;
  const isComparing = compareKey !== "none" && datasetCache[compareKey];

  if (!isComparing) {
    configureColumnEnvironment(colEnvA, dA, scope, 0.0, null, null, null);
    const infoA = colEnvA.footprintInfo;
    const spanDt = infoA ? infoA.dtP95 : 1.0;
    matSetA.uniforms.uDelaySpan.value = spanDt;
    updateDelayLegend(infoA ? infoA.mode : "projected", spanDt);
  } else {
    const dB = datasetCache[compareKey];
    const bA = scope === "core" ? dA.bounds_core : dA.bounds_full;
    const bB = scope === "core" ? dB.bounds_core : dB.bounds_full;
    const spanA = Math.max(1, bA.x[1] - bA.x[0], bA.y[1] - bA.y[0]);
    const spanB = Math.max(1, bB.x[1] - bB.x[0], bB.y[1] - bB.y[0]);
    const sharedSpanXY = Math.max(spanA, spanB);
    const sharedZ = [Math.min(bA.z[0], bB.z[0]), Math.max(bA.z[1], bB.z[1])];

    configureColumnEnvironment(colEnvA, dA, scope, -1.26, sharedSpanXY, sharedZ, `A · ${dA.label}`);
    configureColumnEnvironment(colEnvB, dB, scope, 1.26, sharedSpanXY, sharedZ, `B · ${dB.label}`);

    const dtA = colEnvA.footprintInfo ? colEnvA.footprintInfo.dtP95 : 0.1;
    const dtB = colEnvB.footprintInfo ? colEnvB.footprintInfo.dtP95 : 0.1;
    const sharedDt = Math.max(dtA, dtB, 1e-3);
    matSetA.uniforms.uDelaySpan.value = sharedDt;
    matSetB.uniforms.uDelaySpan.value = sharedDt;
    const modeA = colEnvA.footprintInfo && colEnvA.footprintInfo.mode === "arrivals" &&
                  colEnvB.footprintInfo && colEnvB.footprintInfo.mode === "arrivals"
      ? "arrivals" : "projected";
    updateDelayLegend(modeA, sharedDt);
  }

  needsRender = true;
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

function showBanner(html) {
  statusBanner.innerHTML = html;
  statusBanner.hidden = false;
}

function hideBanner() {
  statusBanner.hidden = true;
}

async function fetchDatasetIfNeeded(key) {
  if (datasetCache[key]) return datasetCache[key];
  const meta = PRIMARY_MAP[key];
  const resolvedUrl = new URL(meta.file, window.location.href).href;
  const resp = await fetch(meta.file);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} (${resolvedUrl})`);
  const text = await resp.text();
  const ds = parseCsvToDataset(text, meta.label);
  datasetCache[key] = ds;
  const opt1 = primarySel.querySelector(`option[value="${key}"]`);
  if (opt1) opt1.textContent = `${meta.label} (${ds.total.toLocaleString()} pasos)`;
  return ds;
}

async function loadActiveSelection() {
  setPlaying(false);
  const metaA = PRIMARY_MAP[activeKey];
  showBanner(`Cargando <code>${metaA ? metaA.file : activeKey}</code>…`);

  try {
    await fetchDatasetIfNeeded(activeKey);
    if (compareKey !== "none") {
      await fetchDatasetIfNeeded(compareKey);
    }
    hideBanner();
    attachAllActiveDatasets();
    restartAnim();
  } catch (err) {
    const isFileProto = window.location.protocol === "file:";
    showBanner(`
      <strong>No se pudo leer el CSV automáticamente</strong> (${err.message}).<br>
      ${isFileProto
        ? "Los navegadores bloquean <code>fetch()</code> al abrir archivos directamente con <code>file://</code>."
        : "Verifica que iniciaste el servidor desde la carpeta del proyecto que contiene <code>Cascadas/</code> y <code>visor_3d/</code>."}
      <div style="margin-top:8px">
        Puedes iniciar un servidor local en <code>Datos-Simulaciones-Hackathon-CoAfina/</code>:<br>
        <code>python -m http.server 8000</code> → <code>http://localhost:8000/visor_3d/</code>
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

  let firstLoadedKey = null;
  for (const f of files) {
    const lower = f.name.toLowerCase();
    const matched = PRIMARIES.find(p => lower.startsWith(p.key + "_"));
    const key = matched ? matched.key : activeKey;
    const label = matched ? matched.label : f.name.replace(/\.csv$/i, "");
    const text = await f.text();
    datasetCache[key] = parseCsvToDataset(text, label);
    delete geoCache[key];
    const opt = primarySel.querySelector(`option[value="${key}"]`);
    if (opt) opt.textContent = `${label} (${datasetCache[key].total.toLocaleString()} pasos)`;
    if (!firstLoadedKey) firstLoadedKey = key;
  }

  csvInput.value = "";
  if (firstLoadedKey) {
    primarySel.value = firstLoadedKey;
    activeKey = firstLoadedKey;
    attachAllActiveDatasets();
  }
  hideBanner();
  restartAnim();
};

btnLoadCsv.onclick = () => csvInput.click();

function progressToTimeUs(u, d, scope) {
  if (scope === "core") {
    const [t0, t1] = d.t_core;
    return t0 + u * (t1 - t0);
  }
  const [t0, tBranch, tMax] = d.t_full;
  if (tBranch <= t0 || tBranch >= tMax) return t0 + u * (tMax - t0);
  if (u <= 0.15) return t0 + (u / 0.15) * (tBranch - t0);
  return tBranch + ((u - 0.15) / 0.85) * (tMax - tBranch);
}

function syncReverseUniforms() {
  const revVal = chkReverse.checked ? 1.0 : 0.0;
  matSetA.uniforms.uReverse.value = revVal;
  matSetB.uniforms.uReverse.value = revVal;
}

function setPlaying(state) {
  playing = state;
  btnPlay.textContent = playing ? "Pausar" : "Reproducir";
  if (playing) {
    if (chkReverse.checked) {
      if (progress <= 0.0) progress = 1.0;
    } else {
      if (progress >= 1.0) progress = 0.0;
    }
    lastFrameTs = null;
  }
}

function flyToCamera(toPos, toTarget, duration = 550) {
  camAnim = {
    fromPos: camera.position.clone(),
    toPos: toPos.clone(),
    fromTarget: controls.target.clone(),
    toTarget: toTarget.clone(),
    startTs: performance.now(),
    duration,
  };
  needsRender = true;
}

function computeWavefrontWorld(d, tNow, scope, sparkTail, matSet, isReverse = false) {
  const b = d.bounds_core;
  let sumW = 0;
  let sx = 0;
  let sy = 0;
  let sz = 0;

  for (const fam of FAMILY_ORDER) {
    if (!document.getElementById("chk_" + fam).checked) continue;
    const meta = d.famMeta[fam];
    const segs = d.segments[fam];
    const endIdx = upperBound(meta.t0Arr, isReverse ? (tNow + sparkTail) : tNow);
    if (endIdx <= 0) continue;

    const minActiveT = isReverse ? tNow : (tNow - Math.max(sparkTail, 1e-4));
    const lookbackStart = Math.max(0, endIdx - 600);
    for (let k = endIdx - 1; k >= lookbackStart; k--) {
      const s = segs[k];
      if (s[7] < minActiveT) continue;
      if (isReverse && s[6] - sparkTail > tNow) continue;
      if (scope === "core") {
        if (Math.max(s[0], s[3]) < b.x[0] || Math.min(s[0], s[3]) > b.x[1]) continue;
        if (Math.max(s[1], s[4]) < b.y[0] || Math.min(s[1], s[4]) > b.y[1]) continue;
        if (Math.max(s[2], s[5]) < b.z[0] || Math.min(s[2], s[5]) > b.z[1]) continue;
      }
      const dt = s[7] - s[6];
      const frac = dt <= 1e-6 ? (isReverse ? 0.0 : 1.0) : Math.max(0, Math.min(1, (tNow - s[6]) / dt));
      const px = s[0] + (s[3] - s[0]) * frac;
      const py = s[1] + (s[4] - s[1]) * frac;
      const pz = s[2] + (s[5] - s[2]) * frac;
      const w = Math.max(0.01, Math.log10(Math.max(0.003, s[8]) / 0.003) + 0.25);
      sumW += w;
      sx += px * w;
      sy += py * w;
      sz += pz * w;
    }
  }

  if (sumW === 0) {
    let bestSeg = null;
    if (!isReverse) {
      let bestT = -1;
      for (const fam of FAMILY_ORDER) {
        if (!document.getElementById("chk_" + fam).checked) continue;
        const meta = d.famMeta[fam];
        const segs = d.segments[fam];
        const endIdx = upperBound(meta.t0Arr, tNow);
        if (endIdx > 0) {
          const s = segs[endIdx - 1];
          if (s[6] >= bestT) {
            bestT = s[6];
            bestSeg = s;
          }
        }
      }
      if (!bestSeg) return { world: new THREE.Vector3(matSet.uniforms.uOffsetX.value, 0, 0), zMeters: null };
      sx = bestSeg[3];
      sy = bestSeg[4];
      sz = bestSeg[5];
    } else {
      let bestT = Infinity;
      for (const fam of FAMILY_ORDER) {
        if (!document.getElementById("chk_" + fam).checked) continue;
        const meta = d.famMeta[fam];
        const segs = d.segments[fam];
        const startIdx = lowerBound(meta.t0Arr, tNow);
        const candIdx = Math.min(segs.length - 1, startIdx);
        if (candIdx >= 0 && segs.length > 0) {
          const s = segs[candIdx];
          if (s[6] < bestT) {
            bestT = s[6];
            bestSeg = s;
          }
        }
      }
      if (!bestSeg) return { world: new THREE.Vector3(matSet.uniforms.uOffsetX.value, 0, 0), zMeters: null };
      sx = bestSeg[0];
      sy = bestSeg[1];
      sz = bestSeg[2];
    }
    sumW = 1;
  }

  const u = matSet.uniforms;
  const wx = (sx / sumW - u.uCenter.value.x) * u.uScale.value.x + u.uOffsetX.value;
  const wy = (sz / sumW - u.uCenter.value.z) * u.uScale.value.z;
  const wz = -(sy / sumW - u.uCenter.value.y) * u.uScale.value.y;
  return { world: new THREE.Vector3(wx, wy, wz), zMeters: sz / sumW };
}

function restartAnim() {
  if (chkLoop.checked) {
    chkReverse.checked = false;
    syncReverseUniforms();
  }
  progress = chkReverse.checked ? 1.0 : 0.0;
  timeline.value = String(Math.round(progress * 1000));
  hasFollowPos = false;
  setPlaying(true);
  needsRender = true;
}

function resize() {
  const W = wrap.clientWidth || 800;
  const H = wrap.clientHeight || 600;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  composer.setPixelRatio(dpr);
  composer.setSize(W, H);
  bloomPass.resolution.set(W, H);
  matSetA.uniforms.uPixelRatio.value = dpr;
  matSetB.uniforms.uPixelRatio.value = dpr;
  matSetA.uniforms.uResolution.value.set(W * dpr, H * dpr);
  matSetB.uniforms.uResolution.value.set(W * dpr, H * dpr);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  needsRender = true;
}
window.addEventListener("resize", resize);

controls.addEventListener("start", () => {
  camAnim = null;
});
controls.addEventListener("change", () => {
  needsRender = true;
});

function setPresetView(mode) {
  if (chkFollow.checked) {
    chkFollow.checked = false;
    hasFollowPos = false;
  }
  const distScale = compareKey !== "none" ? 1.48 : 1.0;
  if (mode === "3d") {
    flyToCamera(new THREE.Vector3(2.65 * distScale, 1.32 * distScale, 2.65 * distScale), new THREE.Vector3(0, -0.04, 0), 550);
  } else if (mode === "top") {
    flyToCamera(new THREE.Vector3(0, 3.65 * distScale, 0.001), new THREE.Vector3(0, 0, 0), 550);
  } else {
    flyToCamera(new THREE.Vector3(0, 0.05, 3.65 * distScale), new THREE.Vector3(0, 0, 0), 550);
  }
}

btnPlay.onclick = () => setPlaying(!playing);
document.getElementById("btnRestart").onclick = restartAnim;
timeline.oninput = () => {
  progress = Number(timeline.value) / 1000.0;
  setPlaying(false);
  hasFollowPos = false;
  needsRender = true;
};

document.getElementById("btnResetCam").onclick = () => setPresetView("3d");
document.getElementById("btnTop").onclick = () => setPresetView("top");
document.getElementById("btnSide").onclick = () => setPresetView("side");

primarySel.onchange = () => {
  activeKey = primarySel.value;
  loadActiveSelection();
};
compareSel.onchange = () => {
  const wasComparing = compareKey !== "none";
  compareKey = compareSel.value;
  const nowComparing = compareKey !== "none";
  if (nowComparing !== wasComparing) {
    setPresetView("3d");
  }
  if (nowComparing) {
    loadActiveSelection();
  } else {
    attachAllActiveDatasets();
    restartAnim();
  }
};
scopeSel.onchange = () => {
  hasFollowPos = false;
  updateSpatialUniforms();
  restartAnim();
};
colorModeSel.onchange = () => {
  const mode = colorModeSel.value;
  const modeVal = mode === "energy" ? 0.0 : (mode === "family" ? 1.0 : 2.0);
  energyLegend.style.display = mode === "energy" ? "block" : "none";
  speciesLegend.hidden = mode !== "species";
  matSetA.uniforms.uColorMode.value = modeVal;
  matSetB.uniforms.uColorMode.value = modeVal;
  needsRender = true;
};
chkLiveFront.onchange = () => {
  const val = chkLiveFront.checked ? 1.0 : 0.0;
  matSetA.uniforms.uLiveFront.value = val;
  matSetB.uniforms.uLiveFront.value = val;
  needsRender = true;
};
chkFadeTrail.onchange = () => {
  const val = chkFadeTrail.checked ? 1.0 : 0.0;
  matSetA.uniforms.uFadeTrail.value = val;
  matSetB.uniforms.uFadeTrail.value = val;
  needsRender = true;
};
chkReverse.onchange = () => {
  syncReverseUniforms();
  if (chkReverse.checked && progress <= 0.001) {
    progress = 1.0;
    timeline.value = "1000";
  } else if (!chkReverse.checked && progress >= 0.999) {
    progress = 0.0;
    timeline.value = "0";
  }
  needsRender = true;
};
chkLoop.onchange = () => {
  if (chkLoop.checked && !playing) {
    setPlaying(true);
  }
  needsRender = true;
};
chkSparks.onchange = () => {
  const val = chkSparks.checked ? 1.0 : 0.0;
  matSetA.uniforms.uShowSparks.value = val;
  matSetB.uniforms.uShowSparks.value = val;
  needsRender = true;
};
chkEnv.onchange = () => {
  envGroup.visible = chkEnv.checked;
  delayLegend.hidden = !chkEnv.checked;
  needsRender = true;
};
chkFollow.onchange = () => {
  const d = datasetCache[activeKey];
  if (!d) return;
  if (chkFollow.checked) {
    const scope = scopeSel.value;
    const tNow = progressToTimeUs(progress, d, scope);
    const tSpan = Math.max(1e-3, scope === "core" ? (d.t_core[1] - d.t_core[0]) : d.t_full[2]);
    const wf = computeWavefrontWorld(d, tNow, scope, tSpan * 0.025, matSetA, chkReverse.checked).world;
    followSmoothed.copy(wf);
    hasFollowPos = true;
    const dir = camera.position.clone().sub(controls.target);
    const dist = Math.min(Math.max(dir.length(), 0.7), 1.65);
    if (dir.lengthSq() < 1e-6) dir.set(1, 0.45, 1);
    dir.normalize().multiplyScalar(dist);
    flyToCamera(wf.clone().add(dir), wf, 500);
  } else {
    hasFollowPos = false;
    const offset = camera.position.clone().sub(controls.target);
    const dist = Math.max(offset.length(), 2.8);
    offset.normalize().multiplyScalar(dist);
    flyToCamera(offset, new THREE.Vector3(0, 0, 0), 500);
  }
};
chkOrbit.onchange = () => {
  controls.autoRotate = chkOrbit.checked;
  needsRender = true;
};
bloomSlider.oninput = () => {
  bloomPass.strength = Number(bloomSlider.value);
  needsRender = true;
};
for (const id of ["chk_em", "chk_mu", "chk_hd"]) {
  document.getElementById(id).onchange = syncVisibility;
}

function toggleHudVisibility() {
  const hidden = document.body.classList.toggle("hud-hidden");
  hudRestoreBtn.hidden = !hidden;
}
btnToggleHud.onclick = toggleHudVisibility;
hudRestoreBtn.onclick = toggleHudVisibility;

window.addEventListener("keydown", e => {
  const tag = document.activeElement?.tagName;
  if (tag === "SELECT" || tag === "TEXTAREA" || (tag === "INPUT" && document.activeElement.type !== "checkbox")) {
    return;
  }
  if (e.code === "Space") {
    e.preventDefault();
    setPlaying(!playing);
  } else if (e.key === "r" || e.key === "R") {
    restartAnim();
  } else if (e.key === "v" || e.key === "V") {
    chkLiveFront.checked = !chkLiveFront.checked;
    chkLiveFront.onchange();
  } else if (e.key === "d" || e.key === "D") {
    chkFadeTrail.checked = !chkFadeTrail.checked;
    chkFadeTrail.onchange();
  } else if (e.key === "b" || e.key === "B") {
    chkReverse.checked = !chkReverse.checked;
    chkReverse.onchange();
  } else if (e.key === "c" || e.key === "C") {
    chkLoop.checked = !chkLoop.checked;
    chkLoop.onchange();
  } else if (e.key === "f" || e.key === "F") {
    chkFollow.checked = !chkFollow.checked;
    chkFollow.onchange();
  } else if (e.key === "o" || e.key === "O") {
    chkOrbit.checked = !chkOrbit.checked;
    chkOrbit.onchange();
  } else if (e.key === "h" || e.key === "H") {
    toggleHudVisibility();
  } else if (e.key === "1") {
    setPresetView("3d");
  } else if (e.key === "2") {
    setPresetView("top");
  } else if (e.key === "3") {
    setPresetView("side");
  }
});

function sampleColumnStats(d, tNow, scope, sparkTail, showSparks, isReverse = false) {
  let visibleSegs = 0;
  let activeTips = 0;
  let maxVisibleE = 0;

  for (const fam of FAMILY_ORDER) {
    if (!document.getElementById("chk_" + fam).checked) continue;
    const meta = d.famMeta[fam];
    const n = meta.t0Arr.length;
    if (n === 0) continue;

    if (!isReverse) {
      const endIdx = upperBound(meta.t0Arr, tNow);
      if (endIdx > 0) {
        const i = endIdx - 1;
        if (scope === "core") {
          visibleSegs += meta.prefixCoreCount[i];
          if (meta.prefixCoreMaxE[i] > maxVisibleE) maxVisibleE = meta.prefixCoreMaxE[i];
        } else {
          visibleSegs += endIdx;
          if (meta.prefixMaxE[i] > maxVisibleE) maxVisibleE = meta.prefixMaxE[i];
        }

        if (showSparks) {
          const minActiveT = tNow - sparkTail;
          const segs = d.segments[fam];
          const b = d.bounds_core;
          const lookbackStart = Math.max(0, endIdx - 4000);
          for (let k = endIdx - 1; k >= lookbackStart; k--) {
            if (meta.t1Arr[k] >= minActiveT) {
              if (scope === "core") {
                const s = segs[k];
                if (Math.max(s[0], s[3]) < b.x[0] || Math.min(s[0], s[3]) > b.x[1]) continue;
                if (Math.max(s[1], s[4]) < b.y[0] || Math.min(s[1], s[4]) > b.y[1]) continue;
                if (Math.max(s[2], s[5]) < b.z[0] || Math.min(s[2], s[5]) > b.z[1]) continue;
              }
              activeTips++;
            }
          }
        }
      }
    } else {
      const startIdx = lowerBound(meta.t1Sorted, tNow);
      if (startIdx < n) {
        if (scope === "core") {
          visibleSegs += meta.suffixCoreCount[startIdx];
          if (meta.suffixCoreMaxE[startIdx] > maxVisibleE) maxVisibleE = meta.suffixCoreMaxE[startIdx];
        } else {
          visibleSegs += n - startIdx;
          if (meta.suffixMaxE[startIdx] > maxVisibleE) maxVisibleE = meta.suffixMaxE[startIdx];
        }

        if (showSparks) {
          const endIdx = upperBound(meta.t0Arr, tNow + sparkTail);
          const segs = d.segments[fam];
          const b = d.bounds_core;
          const lookbackStart = Math.max(0, endIdx - 4000);
          for (let k = endIdx - 1; k >= lookbackStart; k--) {
            if (meta.t1Arr[k] >= tNow) {
              if (scope === "core") {
                const s = segs[k];
                if (Math.max(s[0], s[3]) < b.x[0] || Math.min(s[0], s[3]) > b.x[1]) continue;
                if (Math.max(s[1], s[4]) < b.y[0] || Math.min(s[1], s[4]) > b.y[1]) continue;
                if (Math.max(s[2], s[5]) < b.z[0] || Math.min(s[2], s[5]) > b.z[1]) continue;
              }
              activeTips++;
            }
          }
        }
      }
    }
  }
  return { visibleSegs, activeTips, maxVisibleE };
}

function getProfileTotals(grid, tNow, enabledFams, isReverse = false) {
  const sIdx = Math.max(0, Math.min(N_T_SLICES - 1, Math.floor(((tNow - grid.tMin) / (grid.tMax - grid.tMin)) * (N_T_SLICES - 1))));
  const base = sIdx * N_Z_BINS * 3;
  const lastBase = (N_T_SLICES - 1) * N_Z_BINS * 3;
  const totals = new Float32Array(N_Z_BINS);
  let maxVal = 1;
  let peakBin = -1;
  let peakVal = 0;

  for (let z = 0; z < N_Z_BINS; z++) {
    let sum = 0;
    for (let f = 0; f < 3; f++) {
      if (!enabledFams[f]) continue;
      if (!isReverse) {
        sum += grid.bins[base + z * 3 + f];
      } else if (tNow <= grid.tMin) {
        sum += grid.bins[lastBase + z * 3 + f];
      } else if (tNow >= grid.tMax) {
        sum += 0;
      } else {
        sum += Math.max(0, grid.bins[lastBase + z * 3 + f] - grid.bins[base + z * 3 + f]);
      }
    }
    totals[z] = sum;
    if (sum > maxVal) maxVal = sum;
    if (sum > peakVal) {
      peakVal = sum;
      peakBin = z;
    }
  }
  return { totals, maxVal, peakBin, peakVal };
}

function drawLongitudinalProfile(dA, tA, dB, tB, scope, frontZA, isReverse = false) {
  const W = 224;
  const H = 112;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.round(W * dpr);
  const ph = Math.round(H * dpr);
  if (profileCv.width !== pw || profileCv.height !== ph) {
    profileCv.width = pw;
    profileCv.height = ph;
  }
  profileCtx.setTransform(pw / W, 0, 0, ph / H, 0, 0);
  profileCtx.clearRect(0, 0, W, H);

  const zMin = matSetA.uniforms.uAltBounds.value.x;
  const zMax = matSetA.uniforms.uAltBounds.value.y;
  const zSpan = Math.max(1, zMax - zMin);
  const padL = 42;
  const padR = 8;
  const padT = 8;
  const padB = 10;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const enabledFams = FAMILY_ORDER.map(f => document.getElementById("chk_" + f).checked);

  // Subtle horizontal altitude guides
  profileCtx.strokeStyle = "rgba(130, 155, 200, 0.16)";
  profileCtx.lineWidth = 1;
  profileCtx.fillStyle = "#8ea3c7";
  profileCtx.font = "10px ui-monospace, SFMono-Regular, Menlo, monospace";
  profileCtx.textAlign = "right";
  profileCtx.textBaseline = "middle";
  for (const frac of [0, 0.5, 1.0]) {
    const y = padT + (1.0 - frac) * plotH;
    profileCtx.beginPath();
    profileCtx.moveTo(padL, y);
    profileCtx.lineTo(W - padR, y);
    profileCtx.stroke();
    profileCtx.fillText(formatMeters(zMin + frac * zSpan), padL - 5, y);
  }

  const gridA = getLongitudinalGrid(dA, scope, zMin, zMax);
  const resA = getProfileTotals(gridA, tA, enabledFams, isReverse);
  let resB = null;
  let globalMax = resA.maxVal;
  if (dB) {
    const gridB = getLongitudinalGrid(dB, scope, zMin, zMax);
    resB = getProfileTotals(gridB, tB, enabledFams, isReverse);
    globalMax = Math.max(globalMax, resB.maxVal);
  }

  const drawCurve = (totals, strokeColor, fillColor) => {
    profileCtx.beginPath();
    profileCtx.moveTo(padL, padT + plotH);
    for (let z = 0; z < N_Z_BINS; z++) {
      const y = padT + (1.0 - (z + 0.5) / N_Z_BINS) * plotH;
      const x = padL + (totals[z] / globalMax) * plotW;
      profileCtx.lineTo(x, y);
    }
    profileCtx.lineTo(padL, padT);
    if (fillColor) {
      profileCtx.fillStyle = fillColor;
      profileCtx.fill();
    }
    profileCtx.beginPath();
    for (let z = 0; z < N_Z_BINS; z++) {
      const y = padT + (1.0 - (z + 0.5) / N_Z_BINS) * plotH;
      const x = padL + (totals[z] / globalMax) * plotW;
      if (z === 0) profileCtx.moveTo(x, y);
      else profileCtx.lineTo(x, y);
    }
    profileCtx.strokeStyle = strokeColor;
    profileCtx.lineWidth = 1.8;
    profileCtx.stroke();
  };

  drawCurve(resA.totals, "#ffbe55", "rgba(255, 190, 85, 0.16)");
  if (resB) {
    drawCurve(resB.totals, "#4dd9ff", "rgba(77, 217, 255, 0.12)");
  }

  // Wavefront current altitude line
  if (frontZA !== null && frontZA >= zMin && frontZA <= zMax) {
    const fy = padT + (1.0 - (frontZA - zMin) / zSpan) * plotH;
    profileCtx.save();
    profileCtx.setLineDash([3, 3]);
    profileCtx.strokeStyle = "rgba(158, 247, 255, 0.8)";
    profileCtx.lineWidth = 1;
    profileCtx.beginPath();
    profileCtx.moveTo(padL, fy);
    profileCtx.lineTo(W - padR, fy);
    profileCtx.stroke();
    profileCtx.restore();
  }

  if (resA.peakVal > 0) {
    const zPeakA = zMin + ((resA.peakBin + 0.5) / N_Z_BINS) * zSpan;
    if (resB && resB.peakVal > 0) {
      const zPeakB = zMin + ((resB.peakBin + 0.5) / N_Z_BINS) * zSpan;
      profilePeak.textContent = `Xmáx: ${formatMeters(zPeakA)} / ${formatMeters(zPeakB)}`;
    } else {
      profilePeak.textContent = `Xmáx: ${formatMeters(zPeakA)}`;
    }
  } else {
    profilePeak.textContent = "";
  }
}

function updateColumnRuntime(colEnv, d, tNow, tSpan, sparkTail, showSparks) {
  const scope = scopeSel.value;
  const isReverse = chkReverse.checked;
  const frontWindow = scope === "core" ? Math.max(0.25, tSpan * 0.032) : Math.min(12.0, Math.max(1.2, tSpan * 0.020));
  const showerSpan = (d.t_full[1] > 0 && d.t_full[1] < d.t_full[2]) ? (d.t_full[2] - d.t_full[1]) : tSpan;
  const fadeWindow = scope === "core" ? Math.max(0.25, tSpan * 0.24) : Math.max(2.0, showerSpan * 0.26);
  const u = colEnv.matSet.uniforms;
  u.uTime.value = tNow;
  u.uProgress.value = progress;
  u.uFrontWindow.value = frontWindow;
  u.uFadeWindow.value = fadeWindow;
  u.uReverse.value = isReverse ? 1.0 : 0.0;
  u.uFadeTrail.value = chkFadeTrail.checked ? 1.0 : 0.0;
  u.uSparkTail.value = chkLiveFront.checked ? frontWindow * 0.78 : sparkTail;
  u.uTrailDecay.value = tSpan * 0.09;
  u.uImpactDur.value = Math.max(0.25, tSpan * 0.14);

  if (colEnv.firstIntGroup && colEnv.activeFirstInt) {
    const appeared = isReverse ? (tNow <= colEnv.activeFirstInt.t) : (tNow >= colEnv.activeFirstInt.t);
    colEnv.firstIntGroup.visible = appeared;
    if (appeared && colEnv.firstIntRing) {
      const ageFi = Math.abs(tNow - colEnv.activeFirstInt.t);
      const pulse = 1.0 + 0.25 * Math.sin(ageFi * 0.12);
      colEnv.firstIntRing.scale.set(pulse, pulse, pulse);
    }
  }
}

function getCompareTimes(dA, dB, scope) {
  if (!dB) {
    const tA = progressToTimeUs(progress, dA, scope);
    const tSpanA = Math.max(1e-3, scope === "core" ? (dA.t_core[1] - dA.t_core[0]) : dA.t_full[2]);
    return { tA, tSpanA, tB: 0, tSpanB: 1 };
  }
  if (scope === "full") {
    const tMax = Math.max(dA.t_full[2], dB.t_full[2], 0.1);
    const tBranch = Math.min(dA.t_full[1] || tMax * 0.15, dB.t_full[1] || tMax * 0.15);
    let tCommon;
    if (tBranch <= 0 || tBranch >= tMax) {
      tCommon = progress * tMax;
    } else if (progress <= 0.15) {
      tCommon = (progress / 0.15) * tBranch;
    } else {
      tCommon = tBranch + ((progress - 0.15) / 0.85) * (tMax - tBranch);
    }
    return { tA: tCommon, tSpanA: tMax, tB: tCommon, tSpanB: tMax };
  }
  const tA = progressToTimeUs(progress, dA, "core");
  const tSpanA = Math.max(1e-3, dA.t_core[1] - dA.t_core[0]);
  const tB = progressToTimeUs(progress, dB, "core");
  const tSpanB = Math.max(1e-3, dB.t_core[1] - dB.t_core[0]);
  return { tA, tSpanA, tB, tSpanB };
}

function updateFrameAndHud() {
  const dA = datasetCache[activeKey];
  if (!dA) return;
  const scope = scopeSel.value;
  const isReverse = chkReverse.checked;
  const isComparing = compareKey !== "none" && datasetCache[compareKey];
  const dB = isComparing ? datasetCache[compareKey] : null;

  const { tA, tSpanA, tB, tSpanB } = getCompareTimes(dA, dB, scope);
  const sparkTailA = tSpanA * 0.018;
  const sparkTailB = tSpanB * 0.018;
  const atEnd = isReverse ? (progress <= 0.001) : (progress >= 0.999);
  const showSparks = chkSparks.checked && (!atEnd || chkLiveFront.checked || chkFadeTrail.checked);

  updateColumnRuntime(colEnvA, dA, tA, tSpanA, sparkTailA, showSparks);
  const stA = sampleColumnStats(dA, tA, scope, sparkTailA, showSparks, isReverse);

  if (dB) {
    updateColumnRuntime(colEnvB, dB, tB, tSpanB, sparkTailB, showSparks);
    const stB = sampleColumnStats(dB, tB, scope, sparkTailB, showSparks, isReverse);
    timeReadout.textContent = scope === "full"
      ? `t = ${tA.toFixed(1)} µs`
      : `A ${tA.toFixed(1)} · B ${tB.toFixed(1)} µs`;
    statsEl.textContent = `A (${dA.label}): ${stA.visibleSegs.toLocaleString()} vs B (${dB.label}): ${stB.visibleSegs.toLocaleString()} · Puntas: ${(stA.activeTips + stB.activeTips).toLocaleString()}`;
  } else {
    timeReadout.textContent = `t = ${tA.toFixed(1)} µs`;
    const c = dA.counts;
    const eTxt = stA.maxVisibleE > 0 ? ` · E máx: ${formatEnergy(stA.maxVisibleE)}` : "";
    statsEl.textContent = `Visibles: ${stA.visibleSegs.toLocaleString()} · Puntas activas: ${stA.activeTips.toLocaleString()}${eTxt} · EM ${c.em.toLocaleString()} · μ ${c.mu.toLocaleString()} · hd ${c.hd.toLocaleString()}`;
  }

  const wfA = computeWavefrontWorld(dA, tA, scope, sparkTailA, matSetA, isReverse);
  drawLongitudinalProfile(dA, tA, dB, tB, scope, wfA.zMeters, isReverse);
}

function tick(ts) {
  const dt = lastTickTs !== null ? Math.min(0.1, (ts - lastTickTs) / 1000.0) : 0.016;
  lastTickTs = ts;

  const dA = datasetCache[activeKey];
  if (playing && dA) {
    if (lastFrameTs !== null) {
      const fdt = Math.min(0.1, (ts - lastFrameTs) / 1000.0);
      const speed = Number(speedSel.value);
      const step = (fdt * speed) / BASE_DURATION_SEC;
      if (chkReverse.checked) {
        progress -= step;
        if (progress <= 0.0) {
          if (chkLoop.checked) {
            progress = Math.min(1.0, Math.max(0.0, -progress));
            chkReverse.checked = false;
            syncReverseUniforms();
          } else {
            progress = 0.0;
            setPlaying(false);
          }
        }
      } else {
        progress += step;
        if (progress >= 1.0) {
          if (chkLoop.checked) {
            progress = Math.max(0.0, Math.min(1.0, 2.0 - progress));
            chkReverse.checked = true;
            syncReverseUniforms();
          } else {
            progress = 1.0;
            setPlaying(false);
          }
        }
      }
      timeline.value = String(Math.round(progress * 1000));
    }
    lastFrameTs = ts;
    needsRender = true;
  } else {
    lastFrameTs = null;
  }

  if (camAnim) {
    const rawT = Math.min(1.0, (ts - camAnim.startTs) / camAnim.duration);
    const ease = 1.0 - Math.pow(1.0 - rawT, 3);
    camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, ease);
    controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, ease);
    if (rawT >= 1.0) camAnim = null;
    needsRender = true;
  } else if (chkFollow.checked && dA) {
    const scope = scopeSel.value;
    const isComparing = compareKey !== "none" && datasetCache[compareKey];
    const dB = isComparing ? datasetCache[compareKey] : null;
    const { tA, tSpanA } = getCompareTimes(dA, dB, scope);
    const wf = computeWavefrontWorld(dA, tA, scope, tSpanA * 0.025, matSetA, chkReverse.checked).world;
    if (!hasFollowPos) {
      followSmoothed.copy(wf);
      hasFollowPos = true;
    } else {
      followSmoothed.lerp(wf, 1.0 - Math.exp(-8.5 * dt));
    }
    const delta = followSmoothed.clone().sub(controls.target);
    if (delta.lengthSq() > 1e-8) {
      controls.target.add(delta);
      camera.position.add(delta);
      needsRender = true;
    }
  }

  const moved = controls.update();
  if (moved) needsRender = true;

  if (needsRender) {
    updateFrameAndHud();
    composer.render();
    needsRender = false;
  }

  requestAnimationFrame(tick);
}

resize();
loadActiveSelection();
requestAnimationFrame(tick);
