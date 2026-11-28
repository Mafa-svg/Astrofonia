// ============================================================
// profile.js — Perfil longitudinal acumulado (grilla y canvas 2D)
// ============================================================
import { FAMILY_ORDER, FAMILY_INDEX, N_Z_BINS, N_T_SLICES } from "./config.js";
import { formatMeters } from "./utils.js";

/** Genera y cachea la grilla acumulada t × z por familia */
export function getLongitudinalGrid(d, scope, zMin, zMax, gridCache) {
  const key = `${scope}:${zMin.toFixed(1)}:${zMax.toFixed(1)}`;
  if (gridCache[key]) return gridCache[key];

  const tMin  = scope === "core" ? d.t_core[0] : 0.0;
  const tMax  = Math.max(tMin + 0.1, scope === "core" ? d.t_core[1] : d.t_full[2]);
  const zSpan = Math.max(1.0, zMax - zMin);
  const tSpan = tMax - tMin;
  const bins  = new Int32Array(N_T_SLICES * N_Z_BINS * 3);
  const bc    = d.bounds_core;

  for (const fam of FAMILY_ORDER) {
    const fIdx = FAMILY_INDEX[fam];
    for (const s of d.segments[fam]) {
      if (scope === "core") {
        if (Math.max(s[0], s[3]) < bc.x[0] || Math.min(s[0], s[3]) > bc.x[1]) continue;
        if (Math.max(s[1], s[4]) < bc.y[0] || Math.min(s[1], s[4]) > bc.y[1]) continue;
        if (Math.max(s[2], s[5]) < bc.z[0] || Math.min(s[2], s[5]) > bc.z[1]) continue;
      }
      const zMid   = 0.5 * (s[2] + s[5]);
      const zBin   = Math.max(0, Math.min(N_Z_BINS - 1, Math.floor(((zMid - zMin) / zSpan) * N_Z_BINS)));
      const tSlice = Math.max(0, Math.min(N_T_SLICES - 1, Math.ceil(((s[6] - tMin) / tSpan) * (N_T_SLICES - 1))));
      bins[(tSlice * N_Z_BINS + zBin) * 3 + fIdx] += 1;
    }
  }

  for (let t = 1; t < N_T_SLICES; t++) {
    const curOff  = t * N_Z_BINS * 3;
    const prevOff = (t - 1) * N_Z_BINS * 3;
    for (let j = 0; j < N_Z_BINS * 3; j++) bins[curOff + j] += bins[prevOff + j];
  }

  const res = { tMin, tMax, zMin, zMax, bins };
  gridCache[key] = res;
  return res;
}

/** Suma los bines de las familias activas en el instante tNow */
export function getProfileTotals(grid, tNow, enabledFams) {
  const frac = (tNow - grid.tMin) / Math.max(1e-6, grid.tMax - grid.tMin);
  const sIdx = Math.max(0, Math.min(N_T_SLICES - 1, Math.floor(frac * (N_T_SLICES - 1))));
  const base = sIdx * N_Z_BINS * 3;
  const totals = new Float32Array(N_Z_BINS);
  let maxVal = 1, peakBin = -1, peakVal = 0;

  for (let z = 0; z < N_Z_BINS; z++) {
    let sum = 0;
    for (let f = 0; f < 3; f++) {
      if (enabledFams[f]) sum += grid.bins[base + z * 3 + f];
    }
    totals[z] = sum;
    if (sum > maxVal) maxVal = sum;
    if (sum > peakVal) { peakVal = sum; peakBin = z; }
  }
  return { totals, maxVal, peakBin, peakVal };
}

/** Dibuja el perfil longitudinal en el canvas 2D del HUD */
export function drawLongitudinalProfile(
  profileCv, profileCtx, profilePeakEl,
  matSetA, dA, tA, dB, tB, scope, frontZA, enabledFamMap
) {
  const W = 224, H = 112;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pw = Math.round(W * dpr), ph = Math.round(H * dpr);
  if (profileCv.width !== pw || profileCv.height !== ph) {
    profileCv.width = pw;
    profileCv.height = ph;
  }
  profileCtx.setTransform(pw / W, 0, 0, ph / H, 0, 0);
  profileCtx.clearRect(0, 0, W, H);

  const zMin  = matSetA.uniforms.uAltBounds.value.x;
  const zMax  = matSetA.uniforms.uAltBounds.value.y;
  const zSpan = Math.max(1, zMax - zMin);
  const padL = 42, padR = 8, padT = 8, padB = 10;
  const plotW = W - padL - padR, plotH = H - padT - padB;

  const enabledFams = FAMILY_ORDER.map(f => Boolean(enabledFamMap[f]));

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

  const gridA = getLongitudinalGrid(dA, scope, zMin, zMax, dA.longitudinalCache);
  const resA  = getProfileTotals(gridA, tA, enabledFams);
  let resB = null, globalMax = resA.maxVal;
  if (dB) {
    const gridB = getLongitudinalGrid(dB, scope, zMin, zMax, dB.longitudinalCache);
    resB = getProfileTotals(gridB, tB, enabledFams);
    globalMax = Math.max(globalMax, resB.maxVal);
  }

  const drawCurve = (totals, strokeColor, fillColor) => {
    profileCtx.beginPath();
    profileCtx.moveTo(padL, padT + plotH);
    for (let z = 0; z < N_Z_BINS; z++) {
      profileCtx.lineTo(padL + (totals[z] / globalMax) * plotW, padT + (1.0 - (z + 0.5) / N_Z_BINS) * plotH);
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
  if (resB) drawCurve(resB.totals, "#4dd9ff", "rgba(77, 217, 255, 0.12)");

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
    profilePeakEl.textContent = resB && resB.peakVal > 0
      ? `Xmáx: ${formatMeters(zPeakA)} / ${formatMeters(zMin + ((resB.peakBin + 0.5) / N_Z_BINS) * zSpan)}`
      : `Xmáx: ${formatMeters(zPeakA)}`;
  } else {
    profilePeakEl.textContent = "";
  }
}