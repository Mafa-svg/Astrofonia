// ============================================================
// materials.js — ShaderMaterials para segmentos, sparks y huella
// ============================================================
import * as THREE from "three";
import { COLOR_HELPERS_GLSL } from "./shaders.js";

export function createCascadeMaterials(renderer, wrapEl) {
  const initDpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = wrapEl.clientWidth  || 800;
  const H = wrapEl.clientHeight || 600;

  const uniforms = {
    uTime:        { value: 0.0 },
    uRewindTime:  { value: 0.0 },
    uReverse:     { value: 0.0 },
    uTrailDecay:  { value: 1.0 },
    uLiveFront:   { value: 0.0 },
    uFrontWindow: { value: 1.5 },
    uSparkTail:   { value: 0.2 },
    uImpactDur:   { value: 1.4 },
    uDelaySpan:   { value: 1.0 },
    uFamilyMask:  { value: new THREE.Vector3(1, 1, 1) },
    uProgress:    { value: 0.0 },
    uShowSparks:  { value: 1.0 },
    uColorMode:   { value: 0.0 },
    uCenter:      { value: new THREE.Vector3() },
    uScale:       { value: new THREE.Vector3(1, 1, 1) },
    uOffsetX:     { value: 0.0 },
    uDoClip:      { value: 1.0 },
    uClipMin:     { value: new THREE.Vector3(-1, -1.2, -1) },
    uClipMax:     { value: new THREE.Vector3(1, 1.2, 1) },
    uAltBounds:   { value: new THREE.Vector2(110, 112829) },
    uPixelRatio:  { value: renderer.getPixelRatio() },
    uResolution:  { value: new THREE.Vector2(W * initDpr, H * initDpr) },
  };

  // ---- Segmentos (líneas animadas) ----
  const segmentMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aStartPos;
      attribute vec2 aTimes;
      attribute float aEnergy;
      attribute float aIsEnd;
      attribute float aFamily;
      attribute float aSpecies;

      uniform float uTime;
      uniform float uRewindTime;
      uniform float uReverse;
      uniform float uTrailDecay;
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

        if (uReverse < 0.5 && uTime < t0) {
          vAlpha = 0.0; vColor = vec3(0.0); vNormPos = vec3(0.0); vPointTime = 0.0;
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        float dt = t1 - t0;
        vec3 corsikaPos;
        float activeBoost;
        if (uReverse < 0.5) {
          float frac = dt <= 1e-6 ? 1.0 : clamp((uTime - t0) / dt, 0.0, 1.0);
          float tHead = mix(t0, t1, frac);
          corsikaPos = aIsEnd > 0.5 ? mix(aStartPos, position, frac) : position;
          vPointTime = aIsEnd > 0.5 ? tHead : t0;
          float age = max(0.0, uTime - t1);
          activeBoost = uTime <= t1 ? 1.0 : exp(-age / max(1e-4, uTrailDecay));
        } else {
          corsikaPos = position;
          vPointTime = aIsEnd > 0.5 ? t1 : t0;
          if (uRewindTime > t1) {
            float age = max(0.0, uTime - t1);
            activeBoost = exp(-age / max(1e-4, uTrailDecay));
          } else if (uRewindTime >= t0) {
            activeBoost = 1.0;
          } else {
            float revAge = max(0.0, t0 - uRewindTime);
            activeBoost = exp(-revAge / max(1e-4, uTrailDecay));
          }
        }

        vec3 localPos = toLocalWorld(corsikaPos);
        vNormPos = localPos;
        vec3 worldPos = localPos + vec3(uOffsetX, 0.0, 0.0);

        float eU = energyNorm(aEnergy);
        vec3 baseCol = pickColor(uColorMode, aEnergy, aFamily, aSpecies);
        float skelBoost   = smoothstep(0.46, 0.68, eU);
        float famBaseAlpha = aFamily < 0.5 ? (0.14 + 0.36 * eU) : 0.72;
        float hdrGain      = 0.85 + 1.15 * eU + 0.25 * skelBoost + 1.45 * activeBoost;

        vColor = baseCol * hdrGain;
        vAlpha = clamp(famBaseAlpha + 0.45 * activeBoost, 0.08, 1.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uRewindTime;
      uniform float uReverse;
      uniform float uLiveFront;
      uniform float uFrontWindow;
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
          if (any(lessThan(vNormPos, uClipMin)) || any(greaterThan(vNormPos, uClipMax))) discard;
        }

        float liveAlphaScale = 1.0;
        float liveGain = 1.0;
        if (uLiveFront > 0.5) {
          if (uReverse < 0.5 || vPointTime < uRewindTime) {
            float fragAge  = max(0.0, uTime - vPointTime);
            float frontMask = exp(-pow(fragAge / max(1e-4, uFrontWindow), 1.65));
            liveAlphaScale = mix(0.052, 1.12, frontMask);
            liveGain       = mix(0.95, 1.35, frontMask);
          } else {
            float revAge  = max(0.0, vPointTime - uRewindTime);
            float revFlash = exp(-pow(revAge / max(1e-4, uFrontWindow * 1.15), 1.65));
            liveAlphaScale = mix(1.0, 1.16, revFlash);
            liveGain       = mix(1.0, 1.38, revFlash);
          }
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

  // ---- Sparks (puntas de frente, Points) ----
  const sparkMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aStartPos;
      attribute vec2 aTimes;
      attribute float aEnergy;
      attribute float aFamily;
      attribute float aSpecies;

      uniform float uTime;
      uniform float uRewindTime;
      uniform float uReverse;
      uniform float uSparkTail;
      uniform float uLiveFront;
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
        if (uShowSparks < 0.5 || ((uLiveFront < 0.5 || uReverse > 0.5) && uProgress >= 0.999)) {
          vAlpha = 0.0; gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return;
        }
        float t0 = aTimes.x; float t1 = aTimes.y; float dt = t1 - t0;
        vec3 corsikaPos; float tailFade;

        if (uReverse < 0.5) {
          if (uTime < t0 || uTime > t1 + uSparkTail) {
            vAlpha = 0.0; gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return;
          }
          float frac = dt <= 1e-6 ? 1.0 : clamp((uTime - t0) / dt, 0.0, 1.0);
          corsikaPos = mix(aStartPos, position, frac);
          tailFade   = uTime <= t1 ? 1.0 : 1.0 - clamp((uTime - t1) / max(1e-4, uSparkTail), 0.0, 1.0);
        } else {
          if (uRewindTime > t1 || uRewindTime < t0 - uSparkTail) {
            vAlpha = 0.0; gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return;
          }
          float revFrac = dt <= 1e-6 ? 1.0 : clamp((t1 - uRewindTime) / dt, 0.0, 1.0);
          corsikaPos = mix(position, aStartPos, revFrac);
          tailFade   = uRewindTime >= t0 ? 1.0 : 1.0 - clamp((t0 - uRewindTime) / max(1e-4, uSparkTail), 0.0, 1.0);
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
        gl_PointSize  = clamp(baseSize * uPixelRatio * (3.0 / max(0.45, -mvPos.z)), 2.0, 14.0);
        gl_Position   = projectionMatrix * mvPos;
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
          if (any(lessThan(vNormPos, uClipMin)) || any(greaterThan(vNormPos, uClipMax))) discard;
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

  // ---- Huella de impacto en el suelo (footprint) ----
  const footprintMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aAppearTime;
      attribute float aDeltaT;
      attribute float aEnergy;
      attribute float aFamily;

      uniform float uTime;
      uniform float uRewindTime;
      uniform float uReverse;
      uniform float uImpactDur;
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
        if (famVis < 0.5 || uTime < aAppearTime) {
          vAlpha = 0.0; gl_PointSize = 0.0; gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return;
        }
        vec3 d = (position - uCenter) * uScale;
        vec3 worldPos = vec3(d.x + uOffsetX, d.z + 0.003, -d.y);
        float age      = max(0.0, uTime - aAppearTime);
        float basePulse = exp(-age / max(0.05, uImpactDur * 0.40));
        float revPulse  = 0.0;
        if (uReverse > 0.5 && uRewindTime <= aAppearTime) {
          float revAge = max(0.0, aAppearTime - uRewindTime);
          revPulse = exp(-revAge / max(0.05, uImpactDur * 0.25));
        }
        float pulse = max(basePulse, revPulse);
        float uDt = sqrt(clamp(aDeltaT / max(1e-4, uDelaySpan), 0.0, 1.0));
        vec3 baseCol = delayPalette(uDt);
        float eU = energyNorm(aEnergy);
        vColor = mix(baseCol, vec3(1.0, 0.98, 0.90), pulse * 0.35) * (1.0 + 0.65 * pulse);
        vPulse = pulse;
        vAlpha = 0.76 + 0.22 * pulse;
        vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
        float sz = (3.4 + 2.0 * eU + 4.5 * pulse) * uPixelRatio * clamp(2.6 / max(0.45, -mvPos.z), 0.7, 1.65);
        gl_PointSize  = clamp(sz, 2.2, 15.0);
        gl_Position   = projectionMatrix * mvPos;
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
        float waveR   = mix(0.32, 0.92, 1.0 - vPulse);
        float ring    = exp(-pow((r - waveR) * 8.0, 2.0)) * vPulse * 0.75 * smoothstep(1.0, 0.65, r);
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
