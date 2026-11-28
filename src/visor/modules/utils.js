// ============================================================
// utils.js — Funciones utilitarias puras (sin dependencias)
// ============================================================

/** Interpolación lineal en un array ordenado para el cuantil q ∈ [0,1] */
export function quantileSorted(sortedArr, q) {
  const n = sortedArr.length;
  if (n === 0) return 0;
  if (n === 1) return sortedArr[0];
  const pos = q * (n - 1);
  const lo  = Math.floor(pos);
  const hi  = Math.ceil(pos);
  if (lo === hi) return sortedArr[lo];
  return sortedArr[lo] + (sortedArr[hi] - sortedArr[lo]) * (pos - lo);
}

/** Límites [lo, hi] basados en cuantiles con padding relativo */
export function paddedLimits(values, qLow, qHigh, padFrac) {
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
  const pad  = span === 0 ? 1.0 : padFrac * span;
  return [lo - pad, hi + pad];
}

/** Búsqueda binaria: primer índice donde arr[i] > target */
export function upperBound(arr, target) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid] <= target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Parsea una línea CSV respetando campos entre comillas */
export function splitCsvFields(line) {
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

/** Mapea familia CORSIKA + código de especie a índice visual [0..4] */
export function mapSpeciesIndex(fam, code) {
  if (code === 1) return 0;                            // photon
  if (code === 3) return 1;                            // e-
  if (code === 2) return 2;                            // e+
  if (code === 5 || code === 6 || fam === "mu") return 3; // mu+-
  return 4;                                            // hadrons / nuclei
}

/** Escala legible para energía */
export function formatEnergy(gev) {
  if (gev < 0.1)  return `${(gev * 1000).toFixed(0)} MeV`;
  if (gev < 1.0)  return `${gev.toFixed(2)} GeV`;
  if (gev < 10.0) return `${gev.toFixed(1)} GeV`;
  return `${gev.toFixed(0)} GeV`;
}

/** Escala legible para distancias en metros */
export function formatMeters(m) {
  const abs = Math.abs(m);
  if (abs >= 1000) {
    const km = m / 1000;
    return `${Math.abs(km - Math.round(km)) < 0.05 ? km.toFixed(0) : km.toFixed(1)} km`;
  }
  if (abs >= 10) return `${Math.round(m)} m`;
  return `${m.toFixed(1)} m`;
}

/** Escala legible para tiempos en microsegundos */
export function formatDeltaTime(us) {
  if (us <= 0) return "0";
  const ns = us * 1000;
  if (ns < 10)   return `${ns.toFixed(1)} ns`;
  if (ns < 1000) return `${Math.round(ns)} ns`;
  if (us < 10)   return `${us.toFixed(2)} µs`;
  return `${us.toFixed(1)} µs`;
}

/** Paso "bonito" para ejes/reglas (ej: 100, 200, 500, 1000…) */
export function niceStep(target) {
  if (!(target > 0) || !Number.isFinite(target)) return 100;
  const exp  = Math.floor(Math.log10(target));
  const base = Math.pow(10, exp);
  const f    = target / base;
  if (f <= 1.5) return base;
  if (f <= 3.5) return 2 * base;
  if (f <= 7.5) return 5 * base;
  return 10 * base;
}
