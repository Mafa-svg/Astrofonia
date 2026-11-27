"use strict";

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
const N_EM_MAX = 8000;
const N_EM_TRUNK = 2500;
const Q_LOW = 0.01;
const Q_HIGH = 0.99;
const PAD_FRAC = 0.05;
const BASE_DURATION_SEC = 10.0;

const E_MIN_REF = 0.003;
const E_MAX_REF = 100.0;
const LOG_E_MIN = Math.log10(E_MIN_REF);
const LOG_E_SPAN = Math.log10(E_MAX_REF) - LOG_E_MIN;
const N_EBINS = 32;

const COLOR_STOPS = [
  [0.00, 52, 82, 168],
  [0.25, 128, 48, 152],
  [0.50, 204, 58, 92],
  [0.75, 246, 136, 38],
  [1.00, 255, 245, 165],
];

const FAMILY_STYLES = {
  em: { color: "rgba(224,122,61,0.38)", spark: "rgba(255,214,102,0.92)", lw: 0.75 },
  mu: { color: "rgba(79,141,255,0.88)", spark: "rgba(155,205,255,0.95)", lw: 1.45 },
  hd: { color: "rgba(102,187,106,0.92)", spark: "rgba(180,255,180,0.95)", lw: 1.75 },
};

const cv = document.getElementById("cv");
const ctx = cv.getContext("2d");
const primarySel = document.getElementById("primarySel");
const scopeSel = document.getElementById("scopeSel");
const colorModeSel = document.getElementById("colorModeSel");
const speedSel = document.getElementById("speedSel");
const timeline = document.getElementById("timeline");
const timeReadout = document.getElementById("timeReadout");
const btnPlay = document.getElementById("btnPlay");
const btnLoadCsv = document.getElementById("btnLoadCsv");
const csvInput = document.getElementById("csvInput");
const chkSparks = document.getElementById("chkSparks");
const statsEl = document.getElementById("stats");
const energyLegend = document.getElementById("energyLegend");
const legendTicks = document.getElementById("legendTicks");
const statusBanner = document.getElementById("statusBanner");

for (const p of PRIMARIES) {
  const opt = document.createElement("option");
  opt.value = p.key;
  opt.textContent = p.label;
  primarySel.appendChild(opt);
}
primarySel.value = "gamma";

function interpColor(u) {
  const t = Math.max(0, Math.min(1, u));
  for (let i = 0; i < COLOR_STOPS.length - 1; i++) {
    const a = COLOR_STOPS[i];
    const b = COLOR_STOPS[i + 1];
    if (t <= b[0]) {
      const f = (t - a[0]) / (b[0] - a[0]);
      return [
        Math.round(a[1] + (b[1] - a[1]) * f),
        Math.round(a[2] + (b[2] - a[2]) * f),
        Math.round(a[3] + (b[3] - a[3]) * f),
      ];
    }
  }
  const last = COLOR_STOPS[COLOR_STOPS.length - 1];
  return [last[1], last[2], last[3]];
}

const ENERGY_BINS = Array.from({ length: N_EBINS }, (_, i) => {
  const u = i / (N_EBINS - 1);
  const [r, g, b] = interpColor(u);
  const alpha = (0.36 + 0.60 * u).toFixed(2);
  const lw = 0.75 + 1.45 * u * u;
  const sr = Math.min(255, Math.round(r + (255 - r) * 0.45));
  const sg = Math.min(255, Math.round(g + (255 - g) * 0.45));
  const sb = Math.min(255, Math.round(b + (255 - b) * 0.45));
  return {
    stroke: `rgba(${r},${g},${b},${alpha})`,
    spark: `rgba(${sr},${sg},${sb},0.96)`,
    lw,
    rSpark: 1.8 + 1.4 * u,
  };
});

function energyToBin(e) {
  const u = (Math.log10(Math.max(E_MIN_REF, e)) - LOG_E_MIN) / LOG_E_SPAN;
  return Math.max(0, Math.min(N_EBINS - 1, Math.round(u * (N_EBINS - 1))));
}

function formatEnergy(gev) {
  if (gev < 0.1) return `${(gev * 1000).toFixed(0)} MeV`;
  if (gev < 1.0) return `${gev.toFixed(2)} GeV`;
  if (gev < 10.0) return `${gev.toFixed(1)} GeV`;
  return `${gev.toFixed(0)} GeV`;
}

for (const frac of [0, 0.25, 0.5, 0.75, 1.0]) {
  const val = Math.pow(10, LOG_E_MIN + frac * LOG_E_SPAN);
  const sp = document.createElement("span");
  sp.textContent = formatEnergy(val);
  legendTicks.appendChild(sp);
}

// Deterministic PRNG for reproducible EM subsampling
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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

function parseCsvToDataset(csvText, label) {
  const clean = csvText.charCodeAt(0) === 0xFEFF ? csvText.slice(1) : csvText;
  const lines = clean.split(/\r?\n/);
  if (lines.length < 2) throw new Error("CSV vacío o sin filas.");

  const headers = splitCsvFields(lines[0]).map(h => h.trim());
  const col = name => headers.indexOf(name);
  const iFam = col("familia_archivo");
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
    if (Number.isNaN(x0) || Number.isNaN(y0) || Number.isNaN(z0) ||
        Number.isNaN(x1) || Number.isNaN(y1) || Number.isNaN(z1)) {
      continue;
    }

    byFam[fam].push([x0, y0, z0, x1, y1, z1, t0, t1, e]);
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

  // Core time window based on segments intersecting boundsCore
  const coreT0 = [];
  const coreT1 = [];
  for (const fam of FAMILY_ORDER) {
    for (const s of byFam[fam]) {
      const inX = Math.max(s[0], s[3]) >= boundsCore.x[0] && Math.min(s[0], s[3]) <= boundsCore.x[1];
      const inY = Math.max(s[1], s[4]) >= boundsCore.y[0] && Math.min(s[1], s[4]) <= boundsCore.y[1];
      const inZ = Math.max(s[2], s[5]) >= boundsCore.z[0] && Math.min(s[2], s[5]) <= boundsCore.z[1];
      if (inX && inY && inZ) {
        coreT0.push(s[6]);
        coreT1.push(s[7]);
      }
    }
  }
  const t0CoreSrc = coreT0.length ? coreT0 : allT0;
  const t1CoreSrc = coreT1.length ? coreT1 : allT0;
  const sortedCoreT0 = Float64Array.from(t0CoreSrc).sort();
  const sortedCoreT1 = Float64Array.from(t1CoreSrc).sort();
  const tCoreStart = quantileSorted(sortedCoreT0, 0.005);
  const tCoreEnd = Math.max(quantileSorted(sortedCoreT1, 0.995), tCoreStart + 0.1);

  allT0.sort((a, b) => a - b);
  const tBranch = allT0.length > 1 ? allT0[1] : 0;

  // Keep all mu/hd and trunk + deterministic sample for em
  const segments = {};
  const counts = {};
  const rand = mulberry32(7);

  for (const fam of FAMILY_ORDER) {
    const arr = byFam[fam];
    const totalFam = arr.length;
    let selected = arr;

    if (fam === "em" && totalFam > N_EM_MAX) {
      const idxByEnergy = Array.from({ length: totalFam }, (_, k) => k);
      idxByEnergy.sort((a, b) => arr[b][8] - arr[a][8]);
      const topIdx = idxByEnergy.slice(0, N_EM_TRUNK);
      const restIdx = idxByEnergy.slice(N_EM_TRUNK);
      const need = N_EM_MAX - N_EM_TRUNK;
      // Partial Fisher-Yates shuffle on restIdx
      for (let k = 0; k < need && k < restIdx.length; k++) {
        const j = k + Math.floor(rand() * (restIdx.length - k));
        const tmp = restIdx[k];
        restIdx[k] = restIdx[j];
        restIdx[j] = tmp;
      }
      const chosen = topIdx.concat(restIdx.slice(0, need));
      selected = chosen.map(idx => arr[idx]);
    }

    selected.sort((a, b) => a[6] - b[6]);
    segments[fam] = selected;
    counts[fam] = [selected.length, totalFam];
  }

  return {
    label,
    total: totalRows,
    counts,
    bounds_core: boundsCore,
    bounds_full: boundsFull,
    t_full: [0.0, tBranch, Math.max(0.1, tAllMax)],
    t_core: [tCoreStart, tCoreEnd],
    segments,
  };
}

const datasetCache = {};
let activeKey = "gamma";
let azim = -0.95;
let elev = 0.32;
let zoom = 1.0;
let dragging = false;
let lastX = 0;
let lastY = 0;
let progress = 0.0;
let playing = true;
let lastFrameTs = null;

function showBanner(html) {
  statusBanner.innerHTML = html;
  statusBanner.hidden = false;
}

function hideBanner() {
  statusBanner.hidden = true;
}

async function loadPrimary(key) {
  activeKey = key;
  const meta = PRIMARY_MAP[key];

  if (datasetCache[key]) {
    hideBanner();
    restartAnim();
    return;
  }

  setPlaying(false);
  showBanner(`Cargando <code>${meta.file}</code>…`);

  try {
    const resp = await fetch(meta.file);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const text = await resp.text();
    datasetCache[key] = parseCsvToDataset(text, meta.label);
    const opt = primarySel.querySelector(`option[value="${key}"]`);
    if (opt) opt.textContent = `${meta.label} (${datasetCache[key].total.toLocaleString()} pasos)`;
    hideBanner();
    restartAnim();
  } catch (err) {
    const isFileProto = window.location.protocol === "file:";
    showBanner(`
      <strong>No se pudo leer el CSV automáticamente</strong> (${err.message}).<br>
      ${isFileProto
        ? "Los navegadores bloquean <code>fetch()</code> al abrir archivos directamente con <code>file://</code>."
        : "Verifica que iniciaste el servidor desde la raíz del proyecto donde está la carpeta <code>Cascadas/</code>."}
      <div style="margin-top:8px">
        Puedes iniciar un servidor local en la carpeta del proyecto:<br>
        <code>python -m http.server 8000</code> (en la raíz del proyecto) → <code>http://localhost:8000/visor_3d/</code>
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
    const opt = primarySel.querySelector(`option[value="${key}"]`);
    if (opt) opt.textContent = `${label} (${datasetCache[key].total.toLocaleString()} pasos)`;
    if (!firstLoadedKey) firstLoadedKey = key;
  }

  csvInput.value = "";
  if (firstLoadedKey) {
    primarySel.value = firstLoadedKey;
    activeKey = firstLoadedKey;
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

function setPlaying(state) {
  playing = state;
  btnPlay.textContent = playing ? "⏸ Pausar" : "▶ Reproducir";
  if (playing) {
    if (progress >= 1.0) progress = 0.0;
    lastFrameTs = null;
  }
}

function restartAnim() {
  progress = 0.0;
  timeline.value = "0";
  setPlaying(true);
  render();
}

function resize() {
  const dpr = window.devicePixelRatio || 1;
  cv.width = cv.clientWidth * dpr;
  cv.height = cv.clientHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  render();
}
window.addEventListener("resize", resize);

cv.addEventListener("mousedown", e => {
  dragging = true;
  lastX = e.clientX;
  lastY = e.clientY;
});
window.addEventListener("mouseup", () => { dragging = false; });
window.addEventListener("mousemove", e => {
  if (!dragging) return;
  azim += (e.clientX - lastX) * 0.008;
  elev = Math.max(-1.55, Math.min(1.55, elev + (e.clientY - lastY) * 0.008));
  lastX = e.clientX;
  lastY = e.clientY;
  if (!playing) render();
});
cv.addEventListener("wheel", e => {
  e.preventDefault();
  zoom = Math.max(0.25, Math.min(8.0, zoom * (e.deltaY < 0 ? 1.12 : 0.89)));
  if (!playing) render();
}, { passive: false });

btnPlay.onclick = () => setPlaying(!playing);
document.getElementById("btnRestart").onclick = restartAnim;
timeline.oninput = () => {
  progress = Number(timeline.value) / 1000.0;
  setPlaying(false);
  render();
};
document.getElementById("btnResetCam").onclick = () => { azim = -0.95; elev = 0.32; zoom = 1.0; render(); };
document.getElementById("btnTop").onclick = () => { azim = 0; elev = 1.56; zoom = 1.0; render(); };
document.getElementById("btnSide").onclick = () => { azim = 0; elev = 0; zoom = 1.0; render(); };
primarySel.onchange = () => loadPrimary(primarySel.value);
scopeSel.onchange = restartAnim;
colorModeSel.onchange = () => {
  energyLegend.style.display = colorModeSel.value === "energy" ? "block" : "none";
  if (!playing) render();
};
for (const id of ["chk_em", "chk_mu", "chk_hd", "chkSparks"]) {
  document.getElementById(id).onchange = () => { if (!playing) render(); };
}

function project(x, y, z, cx, cy, cz, scaleXY, scaleZ, W, H) {
  const nx = (x - cx) * scaleXY;
  const ny = (y - cy) * scaleXY;
  const nz = (z - cz) * scaleZ;
  const ca = Math.cos(azim);
  const sa = Math.sin(azim);
  const ce = Math.cos(elev);
  const se = Math.sin(elev);
  const x1 = nx * ca - ny * sa;
  const y1 = nx * sa + ny * ca;
  const y2 = y1 * ce - nz * se;
  const z2 = y1 * se + nz * ce;
  const fov = 3.2;
  const d = Math.max(0.25, fov + y2);
  const p = fov / d;
  const pxScale = Math.min(W, H) * 0.36 * zoom;
  return [W * 0.5 + x1 * p * pxScale, H * 0.52 - z2 * p * pxScale];
}

function drawLineBatch(coords, strokeStyle, lw) {
  if (coords.length === 0) return;
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lw;
  ctx.beginPath();
  for (let j = 0; j < coords.length; j += 4) {
    ctx.moveTo(coords[j], coords[j + 1]);
    ctx.lineTo(coords[j + 2], coords[j + 3]);
  }
  ctx.stroke();
}

function drawSparkBatch(sp, fillStyle, r) {
  if (sp.length === 0) return;
  ctx.fillStyle = fillStyle;
  for (let j = 0; j < sp.length; j += 2) {
    ctx.fillRect(sp[j] - r * 0.5, sp[j + 1] - r * 0.5, r, r);
  }
}

function render() {
  const W = cv.clientWidth;
  const H = cv.clientHeight;
  ctx.clearRect(0, 0, W, H);

  const d = datasetCache[activeKey];
  if (!d) return;

  const scope = scopeSel.value;
  const colorMode = colorModeSel.value;
  const b = scope === "core" ? d.bounds_core : d.bounds_full;
  const cx = 0.5 * (b.x[0] + b.x[1]);
  const cy = 0.5 * (b.y[0] + b.y[1]);
  const cz = 0.5 * (b.z[0] + b.z[1]);
  const spanXY = Math.max(1, b.x[1] - b.x[0], b.y[1] - b.y[0]);
  const spanZ = Math.max(1, b.z[1] - b.z[0]);
  const scaleXY = 2.0 / spanXY;
  const scaleZ = 2.4 / spanZ;

  const xs = b.x;
  const ys = b.y;
  const zs = b.z;
  const corners = [
    [xs[0], ys[0], zs[0]], [xs[1], ys[0], zs[0]], [xs[1], ys[1], zs[0]], [xs[0], ys[1], zs[0]],
    [xs[0], ys[0], zs[1]], [xs[1], ys[0], zs[1]], [xs[1], ys[1], zs[1]], [xs[0], ys[1], zs[1]],
  ].map(pt => project(pt[0], pt[1], pt[2], cx, cy, cz, scaleXY, scaleZ, W, H));
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  ctx.strokeStyle = "rgba(217,207,195,0.20)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const [i, j] of edges) {
    ctx.moveTo(corners[i][0], corners[i][1]);
    ctx.lineTo(corners[j][0], corners[j][1]);
  }
  ctx.stroke();

  if (zs[0] <= 2000) {
    const g = [
      [xs[0], ys[0], 110], [xs[1], ys[0], 110], [xs[1], ys[1], 110], [xs[0], ys[1], 110],
    ].map(pt => project(pt[0], pt[1], pt[2], cx, cy, cz, scaleXY, scaleZ, W, H));
    ctx.fillStyle = "rgba(180,150,110,0.10)";
    ctx.beginPath();
    ctx.moveTo(g[0][0], g[0][1]);
    for (let i = 1; i < 4; i++) ctx.lineTo(g[i][0], g[i][1]);
    ctx.closePath();
    ctx.fill();
  }

  const tNow = progressToTimeUs(progress, d, scope);
  const tSpan = Math.max(1e-3, scope === "core" ? (d.t_core[1] - d.t_core[0]) : d.t_full[2]);
  const sparkTail = tSpan * 0.015;
  const clipBox = scope === "core";
  const showSparks = chkSparks.checked;
  const isEnergy = colorMode === "energy";

  let builtCount = 0;
  let activeTips = 0;
  let maxVisibleE = 0;

  const binLines = isEnergy ? Array.from({ length: N_EBINS }, () => []) : null;
  const binSparks = isEnergy ? Array.from({ length: N_EBINS }, () => []) : null;

  for (const fam of FAMILY_ORDER) {
    if (!document.getElementById("chk_" + fam).checked) continue;
    const segs = d.segments[fam];
    const famLines = isEnergy ? null : [];
    const famSparks = isEnergy ? null : [];

    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const t0 = s[6];
      const t1 = s[7];
      if (t0 > tNow) break;
      if (clipBox) {
        if (Math.max(s[0], s[3]) < xs[0] || Math.min(s[0], s[3]) > xs[1]) continue;
        if (Math.max(s[1], s[4]) < ys[0] || Math.min(s[1], s[4]) > ys[1]) continue;
        if (Math.max(s[2], s[5]) < zs[0] || Math.min(s[2], s[5]) > zs[1]) continue;
      }
      let ex = s[3];
      let ey = s[4];
      let ez = s[5];
      let isActive = false;
      if (t1 > tNow && t1 > t0) {
        const frac = (tNow - t0) / (t1 - t0);
        ex = s[0] + (s[3] - s[0]) * frac;
        ey = s[1] + (s[4] - s[1]) * frac;
        ez = s[2] + (s[5] - s[2]) * frac;
        isActive = true;
      } else if (tNow - t1 <= sparkTail && progress < 1.0) {
        isActive = true;
      }
      const a = project(s[0], s[1], s[2], cx, cy, cz, scaleXY, scaleZ, W, H);
      const bPt = project(ex, ey, ez, cx, cy, cz, scaleXY, scaleZ, W, H);
      const eVal = s[8];
      if (eVal > maxVisibleE) maxVisibleE = eVal;
      builtCount++;

      if (isEnergy) {
        const bi = energyToBin(eVal);
        binLines[bi].push(a[0], a[1], bPt[0], bPt[1]);
        if (showSparks && isActive) {
          binSparks[bi].push(bPt[0], bPt[1]);
          activeTips++;
        }
      } else {
        famLines.push(a[0], a[1], bPt[0], bPt[1]);
        if (showSparks && isActive) {
          famSparks.push(bPt[0], bPt[1]);
          activeTips++;
        }
      }
    }

    if (!isEnergy) {
      drawLineBatch(famLines, FAMILY_STYLES[fam].color, FAMILY_STYLES[fam].lw);
      if (showSparks) drawSparkBatch(famSparks, FAMILY_STYLES[fam].spark, fam === "em" ? 1.8 : 2.6);
    }
  }

  if (isEnergy) {
    for (let bi = 0; bi < N_EBINS; bi++) {
      drawLineBatch(binLines[bi], ENERGY_BINS[bi].stroke, ENERGY_BINS[bi].lw);
    }
    if (showSparks) {
      for (let bi = 0; bi < N_EBINS; bi++) {
        drawSparkBatch(binSparks[bi], ENERGY_BINS[bi].spark, ENERGY_BINS[bi].rSpark);
      }
    }
  }

  timeReadout.textContent = `t = ${tNow.toFixed(1)} µs`;
  const c = d.counts;
  const eTxt = maxVisibleE > 0 ? ` · E máx: ${formatEnergy(maxVisibleE)}` : "";
  statsEl.textContent = `Visibles: ${builtCount.toLocaleString()} · Puntas activas: ${activeTips}${eTxt} · EM ${c.em[0]}/${c.em[1]} · μ ${c.mu[0]}/${c.mu[1]} · hd ${c.hd[0]}/${c.hd[1]}`;
}

function tick(ts) {
  if (playing && datasetCache[activeKey]) {
    if (lastFrameTs !== null) {
      const dt = Math.min(0.1, (ts - lastFrameTs) / 1000.0);
      const speed = Number(speedSel.value);
      progress += (dt * speed) / BASE_DURATION_SEC;
      if (progress >= 1.0) {
        progress = 1.0;
        setPlaying(false);
      }
      timeline.value = String(Math.round(progress * 1000));
    }
    lastFrameTs = ts;
    render();
  } else {
    lastFrameTs = null;
  }
  requestAnimationFrame(tick);
}

resize();
loadPrimary("gamma");
requestAnimationFrame(tick);
