// ============================================================
// shaders.js — Código GLSL compartido entre materiales
// ============================================================
import { E_MIN_REF, LOG_E_MIN, LOG_E_SPAN } from "./config.js";

export const COLOR_HELPERS_GLSL = /* glsl */ `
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
      vec3 c = speciesPalette(spIdx);
      if (mode < 0.5) c = energyPalette(gev);
      else if (mode < 1.5) c = familyPalette(famIdx);
      return c;
  }

  vec3 delayPalette(float u) {
    float t = clamp(u, 0.0, 1.0);
    vec3 c0 = vec3(1.00, 0.93, 0.68);
    vec3 c1 = vec3(0.94, 0.66, 0.31);
    vec3 c2 = vec3(0.29, 0.53, 0.86);
    vec3 c3 = vec3(0.10, 0.21, 0.54);
    if (t < 0.32) return mix(c0, c1, t / 0.32);
    if (t < 0.66) return mix(c1, c2, (t - 0.32) / 0.34);
    return mix(c2, c3, (t - 0.66) / 0.34);
  }
`;
