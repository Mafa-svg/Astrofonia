// ============================================================
// simulation.js — Cinemática temporal, frente de onda y stats
// ============================================================
import * as THREE from "three";
import { FAMILY_ORDER, LIVE_FWD_SPLIT } from "./config.js";
import { upperBound } from "./utils.js";

// Mitad del tiempo previo a la primera ramificación (antes 0.15 -> ahora 0.075)
const PRE_BRANCH_SPLIT = 0.075;

/** Convierte progreso normalizado u ∈ [0, 1] a tiempo físico en µs */
export function progressToTimeUs(u, d, scope) {
  if (scope === "core") {
    const [t0, t1] = d.t_core;
    const span = t1 - t0;
    // Recorta ligeramente el inicio vacío de t_core para que el frente entre enseguida
    const tStart = t0 + span * 0.08;
    return tStart + u * (t1 - tStart);
  }
  const [t0, tBranch, tMax] = d.t_full;
  if (tBranch <= t0 || tBranch >= tMax) return t0 + u * (tMax - t0);
  if (u <= PRE_BRANCH_SPLIT) {
    return t0 + (u / PRE_BRANCH_SPLIT) * (tBranch - t0);
  }
  return tBranch + ((u - PRE_BRANCH_SPLIT) / (1.0 - PRE_BRANCH_SPLIT)) * (tMax - tBranch);
}

/** Calcula el avance directo y de reconstrucción en reversa del modo frente vivo */
export function getLivePhase(progress, isLiveFront) {
  if (!isLiveFront) return { fwdU: progress, isReversing: false, revU: 0.0 };
  if (progress <= LIVE_FWD_SPLIT) {
    return { fwdU: progress / LIVE_FWD_SPLIT, isReversing: false, revU: 0.0 };
  }
  const revProgress = Math.min(1.0, (progress - LIVE_FWD_SPLIT) / (1.0 - LIVE_FWD_SPLIT));
  return { fwdU: 1.0, isReversing: true, revU: 1.0 - revProgress };
}

/** Sincroniza tiempos de columna A y columna B para un progreso u */
export function getCompareTimesForU(u, dA, dB, scope) {
  if (!dB) {
    const tA = progressToTimeUs(u, dA, scope);
    const tSpanA = Math.max(1e-3, scope === "core" ? (dA.t_core[1] - dA.t_core[0]) : dA.t_full[2]);
    return { tA, tSpanA, tB: 0, tSpanB: 1 };
  }
  if (scope === "full") {
    const tMax = Math.max(dA.t_full[2], dB.t_full[2], 0.1);
    const tBranch = Math.min(dA.t_full[1] || tMax * PRE_BRANCH_SPLIT, dB.t_full[1] || tMax * PRE_BRANCH_SPLIT);
    let tCommon;
    if (tBranch <= 0 || tBranch >= tMax) tCommon = u * tMax;
    else if (u <= PRE_BRANCH_SPLIT) tCommon = (u / PRE_BRANCH_SPLIT) * tBranch;
    else tCommon = tBranch + ((u - PRE_BRANCH_SPLIT) / (1.0 - PRE_BRANCH_SPLIT)) * (tMax - tBranch);
    return { tA: tCommon, tSpanA: tMax, tB: tCommon, tSpanB: tMax };
  }
  const tA = progressToTimeUs(u, dA, "core");
  const tSpanA = Math.max(1e-3, dA.t_core[1] - dA.t_core[0]);
  const tB = progressToTimeUs(u, dB, "core");
  const tSpanB = Math.max(1e-3, dB.t_core[1] - dB.t_core[0]);
  return { tA, tSpanA, tB, tSpanB };
}

/** Obtiene tiempos activos (directo y reversa) para ambas columnas */
export function getCompareTimes(progress, isLiveFront, dA, dB, scope) {
  const phase = getLivePhase(progress, isLiveFront);
  const fwd   = getCompareTimesForU(phase.fwdU, dA, dB, scope);
  if (!phase.isReversing) return { ...fwd, tRevA: fwd.tA, tRevB: fwd.tB, isReversing: false };
  const rev = getCompareTimesForU(phase.revU, dA, dB, scope);
  return { ...fwd, tRevA: rev.tA, tRevB: rev.tB, isReversing: true };
}

/** Calcula el centroide ponderado por log-energía del frente de onda en coordenadas de escena */
export function computeWavefrontWorld(d, tNow, scope, sparkTail, matSet, enabledFamMap, isReverse = false) {
  const b = d.bounds_core;
  let sumW = 0, sx = 0, sy = 0, sz = 0;

  for (const fam of FAMILY_ORDER) {
    if (!enabledFamMap[fam]) continue;
    const meta   = d.famMeta[fam];
    const segs   = d.segments[fam];
    const endIdx = upperBound(meta.t0Arr, isReverse ? (tNow + sparkTail) : tNow);
    if (endIdx <= 0) continue;

    const minActiveT    = isReverse ? tNow : (tNow - Math.max(sparkTail, 1e-4));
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
      const dt   = s[7] - s[6];
      const frac = dt <= 1e-6 ? (isReverse ? 0.0 : 1.0) : Math.max(0, Math.min(1, (tNow - s[6]) / dt));
      const w    = Math.max(0.01, Math.log10(Math.max(0.003, s[8]) / 0.003) + 0.25);
      sumW += w;
      sx   += (s[0] + (s[3] - s[0]) * frac) * w;
      sy   += (s[1] + (s[4] - s[1]) * frac) * w;
      sz   += (s[2] + (s[5] - s[2]) * frac) * w;
    }
  }

  if (sumW === 0) {
    for (const fam of FAMILY_ORDER) {
      if (!enabledFamMap[fam]) continue;
      const meta = d.famMeta[fam];
      const segs = d.segments[fam];
      if (!isReverse) {
        const endIdx = upperBound(meta.t0Arr, tNow);
        if (endIdx > 0) {
          const s = segs[endIdx - 1];
          sx = s[3]; sy = s[4]; sz = s[5]; sumW = 1;
          break;
        }
      } else {
        const startIdx = upperBound(meta.t0Arr, tNow);
        const ci = Math.min(segs.length - 1, startIdx);
        if (ci >= 0 && segs.length > 0) {
          const s = segs[ci];
          sx = s[0]; sy = s[1]; sz = s[2]; sumW = 1;
          break;
        }
      }
    }
    if (sumW === 0) {
      return { world: new THREE.Vector3(matSet.uniforms.uOffsetX.value, 0, 0), zMeters: null };
    }
  }

  const uu = matSet.uniforms;
  const wx = (sx / sumW - uu.uCenter.value.x) * uu.uScale.value.x + uu.uOffsetX.value;
  const wy = (sz / sumW - uu.uCenter.value.z) * uu.uScale.value.z;
  const wz = -(sy / sumW - uu.uCenter.value.y) * uu.uScale.value.y;
  return { world: new THREE.Vector3(wx, wy, wz), zMeters: sz / sumW };
}

/** Muestrea segmentos visibles, puntas activas y energía máxima visible */
export function sampleColumnStats(d, tNow, tRevNow, isReversing, scope, sparkTail, showSparks, enabledFamMap) {
  let visibleSegs = 0, activeTips = 0, maxVisibleE = 0;

  for (const fam of FAMILY_ORDER) {
    if (!enabledFamMap[fam]) continue;
    const meta   = d.famMeta[fam];
    const endIdx = upperBound(meta.t0Arr, tNow);
    if (endIdx <= 0) continue;

    const i = endIdx - 1;
    if (scope === "core") {
      visibleSegs += meta.prefixCoreCount[i];
      if (meta.prefixCoreMaxE[i] > maxVisibleE) maxVisibleE = meta.prefixCoreMaxE[i];
    } else {
      visibleSegs += endIdx;
      if (meta.prefixMaxE[i] > maxVisibleE) maxVisibleE = meta.prefixMaxE[i];
    }

    if (showSparks) {
      const segs = d.segments[fam];
      const bc   = d.bounds_core;
      const tRef = isReversing ? tRevNow : tNow;
      const tLim = isReversing ? tNow + sparkTail : tNow - sparkTail;
      const end2 = isReversing ? upperBound(meta.t0Arr, tLim) : endIdx;
      const look = Math.max(0, end2 - 4000);

      for (let k = end2 - 1; k >= look; k--) {
        if (isReversing ? meta.t1Arr[k] >= tRef : meta.t1Arr[k] >= tLim) {
          if (scope === "core") {
            const s = segs[k];
            if (Math.max(s[0], s[3]) < bc.x[0] || Math.min(s[0], s[3]) > bc.x[1]) continue;
            if (Math.max(s[1], s[4]) < bc.y[0] || Math.min(s[1], s[4]) > bc.y[1]) continue;
            if (Math.max(s[2], s[5]) < bc.z[0] || Math.min(s[2], s[5]) > bc.z[1]) continue;
          }
          activeTips++;
        }
      }
    }
  }

  return { visibleSegs, activeTips, maxVisibleE };
}