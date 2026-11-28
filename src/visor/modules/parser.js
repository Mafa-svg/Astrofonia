// ============================================================
// parser.js — Parsers de datos C3D (binario) y CSV
// ============================================================
import {
  FAMILY_ORDER, FAMILY_INDEX, Q_LOW, Q_HIGH, PAD_FRAC,
} from "./config.js";
import {
  quantileSorted, paddedLimits, splitCsvFields, mapSpeciesIndex,
} from "./utils.js";

/**
 * Construye famMeta y terminals a partir de byFam ya ordenado.
 */
function buildFamilyMeta(byFam, boundsCore) {
  const startKeys = new Set();
  for (const fam of FAMILY_ORDER) {
    for (const s of byFam[fam]) {
      startKeys.add(`${Math.round(s[0] * 100)}_${Math.round(s[1] * 100)}_${Math.round(s[2] * 100)}`);
    }
  }

  const terminals = [];
  for (const fam of FAMILY_ORDER) {
    const famIdx = FAMILY_INDEX[fam];
    for (const s of byFam[fam]) {
      const ek = `${Math.round(s[3] * 100)}_${Math.round(s[4] * 100)}_${Math.round(s[5] * 100)}`;
      if (!startKeys.has(ek)) {
        terminals.push([s[3], s[4], s[5], s[7], s[8], famIdx, s[9]]);
      }
    }
  }
  terminals.sort((a, b) => a[3] - b[3]);

  const famMeta = {};
  for (const fam of FAMILY_ORDER) {
    const arr = byFam[fam];
    const nf  = arr.length;
    const t0Arr           = new Float32Array(nf);
    const t1Arr           = new Float32Array(nf);
    const prefixMaxE      = new Float32Array(nf);
    const prefixCoreCount = new Int32Array(nf);
    const prefixCoreMaxE  = new Float32Array(nf);
    let maxE = 0, coreCount = 0, coreMaxE = 0;

    for (let i = 0; i < nf; i++) {
      const s = arr[i];
      t0Arr[i] = s[6];
      t1Arr[i] = s[7];
      if (s[8] > maxE) maxE = s[8];
      prefixMaxE[i] = maxE;

      if (boundsCore) {
        const b = boundsCore;
        const inCore =
          Math.max(s[0], s[3]) >= b.x[0] && Math.min(s[0], s[3]) <= b.x[1] &&
          Math.max(s[1], s[4]) >= b.y[0] && Math.min(s[1], s[4]) <= b.y[1] &&
          Math.max(s[2], s[5]) >= b.z[0] && Math.min(s[2], s[5]) <= b.z[1];
        if (inCore) { coreCount++; if (s[8] > coreMaxE) coreMaxE = s[8]; }
      }
      prefixCoreCount[i] = coreCount;
      prefixCoreMaxE[i]  = coreMaxE;
    }

    famMeta[fam] = { t0Arr, t1Arr, prefixMaxE, prefixCoreCount, prefixCoreMaxE };
  }

  return { famMeta, terminals };
}

export function parseC3dToDataset(buffer, label) {
  const dv = new DataView(buffer);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== "C3D1") throw new Error("Formato C3D inválido");

  const hdrLen  = dv.getUint32(4, true);
  const hdrText = new TextDecoder().decode(new Uint8Array(buffer, 8, hdrLen));
  const hdr = JSON.parse(hdrText);
  const n   = hdr.n_seg;

  const BASE = 8 + hdrLen;
  const F    = 4;
  const offX0  = BASE;
  const offY0  = offX0 + n * F;
  const offZ0  = offY0 + n * F;
  const offX1  = offZ0 + n * F;
  const offY1  = offX1 + n * F;
  const offZ1  = offY1 + n * F;
  const offT0  = offZ1 + n * F;
  const offT1  = offT0 + n * F;
  const offE   = offT1 + n * F;
  const offFam = offE  + n * F;
  const offSp  = offFam + n;

  const x0a  = new Float32Array(buffer, offX0, n);
  const y0a  = new Float32Array(buffer, offY0, n);
  const z0a  = new Float32Array(buffer, offZ0, n);
  const x1a  = new Float32Array(buffer, offX1, n);
  const y1a  = new Float32Array(buffer, offY1, n);
  const z1a  = new Float32Array(buffer, offZ1, n);
  const t0a  = new Float32Array(buffer, offT0, n);
  const t1a  = new Float32Array(buffer, offT1, n);
  const ea   = new Float32Array(buffer, offE,  n);
  const fama = new Uint8Array(buffer, offFam, n);
  const spa  = new Uint8Array(buffer, offSp,  n);

  const famNames = ["em", "mu", "hd"];
  const byFam = { em: [], mu: [], hd: [] };

  for (let i = 0; i < n; i++) {
    const fam   = famNames[fama[i]] || "hd";
    const spIdx = spa[i];
    byFam[fam].push([x0a[i], y0a[i], z0a[i], x1a[i], y1a[i], z1a[i], t0a[i], t1a[i], ea[i], spIdx]);
  }

  for (const fam of FAMILY_ORDER) byFam[fam].sort((a, b) => a[6] - b[6]);

  const boundsCore = hdr.bounds_core;
  const { famMeta, terminals } = buildFamilyMeta(byFam, boundsCore);
  const counts = hdr.sample_counts || hdr.total_counts || { em: 0, mu: 0, hd: 0 };

  return {
    label,
    total: hdr.total_rows,
    counts,
    zMax: hdr.zMax,
    bounds_core: boundsCore,
    bounds_full: hdr.bounds_full,
    t_full: hdr.t_full,
    t_core: hdr.t_core,
    segments: byFam,
    famMeta,
    firstInteraction: hdr.firstInteraction || null,
    terminals,
    longitudinalCache: {},
  };
}

export function parseCsvToDataset(csvText, label) {
  const clean   = csvText.charCodeAt(0) === 0xFEFF ? csvText.slice(1) : csvText;
  const lines   = clean.split(/\r?\n/);
  if (lines.length < 2) throw new Error("CSV vacío o sin filas.");

  const headers = splitCsvFields(lines[0]).map(h => h.trim());
  const col     = name => headers.indexOf(name);
  const iFam  = col("familia_archivo");
  const iCode = col("codigo_corsika");
  const iX0   = col("x_inicio_cm");
  const iY0   = col("y_inicio_cm");
  const iZ0   = col("z_inicio_cm");
  const iX1   = col("x_fin_cm");
  const iY1   = col("y_fin_cm");
  const iZ1   = col("z_fin_cm");
  const iT0   = col("t_inicio_s");
  const iT1   = col("t_fin_s");
  const iE    = col("energia_segmento_GeV");

  if ([iFam, iX0, iY0, iZ0, iX1, iY1, iZ1].some(idx => idx < 0)) {
    throw new Error("El CSV no contiene las columnas 3D esperadas.");
  }

  const byFam = { em: [], mu: [], hd: [] };
  const allX = [], allY = [], allZ = [], allT0 = [];
  let tAllMax = 0;
  let xMin = Infinity, xMax = -Infinity;
  let yMin = Infinity, yMax = -Infinity;
  let zMin = Infinity, zMax = -Infinity;
  let totalRows = 0;

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const cols = splitCsvFields(line);
    const fam  = cols[iFam];
    if (!byFam[fam]) continue;

    const x0 = Number(cols[iX0]) * 0.01;
    const y0 = Number(cols[iY0]) * 0.01;
    const z0 = Number(cols[iZ0]) * 0.01;
    const x1 = Number(cols[iX1]) * 0.01;
    const y1 = Number(cols[iY1]) * 0.01;
    const z1 = Number(cols[iZ1]) * 0.01;
    const t0 = iT0 >= 0 ? Number(cols[iT0]) * 1e6 : 0;
    const t1 = iT1 >= 0 ? Number(cols[iT1]) * 1e6 : 0;
    const e  = iE  >= 0 ? Number(cols[iE])  : 1.0;
    const code = iCode >= 0 ? Number(cols[iCode]) : 0;

    if (Number.isNaN(x0) || Number.isNaN(y0) || Number.isNaN(z0) ||
        Number.isNaN(x1) || Number.isNaN(y1) || Number.isNaN(z1)) continue;

    const spIdx = mapSpeciesIndex(fam, code);
    byFam[fam].push([x0, y0, z0, x1, y1, z1, t0, t1, e, spIdx]);
    totalRows++;

    allX.push(x0, x1); allY.push(y0, y1); allZ.push(z0, z1); allT0.push(t0);
    if (t1 > tAllMax) tAllMax = t1;
    if (x0 < xMin) xMin = x0; if (x1 < xMin) xMin = x1;
    if (x0 > xMax) xMax = x0; if (x1 > xMax) xMax = x1;
    if (y0 < yMin) yMin = y0; if (y1 < yMin) yMin = y1;
    if (y0 > yMax) yMax = y0; if (y1 > yMax) yMax = y1;
    if (z0 < zMin) zMin = z0; if (z1 < zMin) zMin = z1;
    if (z0 > zMax) zMax = z0; if (z1 > zMax) zMax = z1;
  }

  const boundsCore = {
    x: paddedLimits(allX, Q_LOW, Q_HIGH, PAD_FRAC),
    y: paddedLimits(allY, Q_LOW, Q_HIGH, PAD_FRAC),
    z: paddedLimits(allZ, Q_LOW, Q_HIGH, PAD_FRAC),
  };
  const boundsFull = { x: [xMin, xMax], y: [yMin, yMax], z: [zMin, zMax] };

  for (const fam of FAMILY_ORDER) byFam[fam].sort((a, b) => a[6] - b[6]);

  const { famMeta, terminals } = buildFamilyMeta(byFam, boundsCore);

  const coreT0 = [], coreT1 = [];
  for (const fam of FAMILY_ORDER) {
    for (const s of byFam[fam]) {
      const inX = Math.max(s[0], s[3]) >= boundsCore.x[0] && Math.min(s[0], s[3]) <= boundsCore.x[1];
      const inY = Math.max(s[1], s[4]) >= boundsCore.y[0] && Math.min(s[1], s[4]) <= boundsCore.y[1];
      const inZ = Math.max(s[2], s[5]) >= boundsCore.z[0] && Math.min(s[2], s[5]) <= boundsCore.z[1];
      if (inX && inY && inZ) { coreT0.push(s[6]); coreT1.push(s[7]); }
    }
  }
  const t0CoreSrc = coreT0.length ? coreT0 : allT0;
  const t1CoreSrc = coreT1.length ? coreT1 : allT0;
  const sortedCoreT0 = Float64Array.from(t0CoreSrc).sort();
  const sortedCoreT1 = Float64Array.from(t1CoreSrc).sort();
  const tCoreStart = quantileSorted(sortedCoreT0, 0.005);
  const tCoreEnd   = Math.max(quantileSorted(sortedCoreT1, 0.995), tCoreStart + 0.1);

  allT0.sort((a, b) => a - b);
  const tBranch = allT0.length > 1 ? allT0[1] : 0;

  const allStarts = [];
  for (const fam of FAMILY_ORDER) for (const s of byFam[fam]) allStarts.push(s);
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

  const counts = {};
  for (const fam of FAMILY_ORDER) counts[fam] = byFam[fam].length;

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
    terminals,
    longitudinalCache: {},
  };
}