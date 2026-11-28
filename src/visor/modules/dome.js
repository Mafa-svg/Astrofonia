// ============================================================
// dome.js — Domo protector amplio, recorte de impacto y lluvia suave
// ============================================================
import * as THREE from "three";
import { FAMILY_ORDER, FAMILY_INDEX } from "./config.js";
import { createCascadeMaterials } from "./materials.js";

export const WY_FLOOR = -1.15;
export const DOME_RADIUS = 1.95;
const SUB_DEPTH = 1.35;

/** Coordenadas 3D invisibles de las 5 estaciones (solo texto flotante al acercarse/mirar) */
export const STATION_ANCHORS = [
  { id: "origin",     num: "01", title: "El Escudo y el Impacto", pos: [ 0.00,  0.52, -0.52] },
  { id: "cascade",    num: "02", title: "Lluvia de 3 Familias",   pos: [-1.02, -0.05, -0.68] },
  { id: "subsurface", num: "03", title: "El Suelo y el Subsuelo", pos: [ 0.55, -1.08, -0.65] },
  { id: "duel",       num: "04", title: "Duelo: Fotón vs Hierro", pos: [ 1.02, -0.05, -0.68] },
  { id: "lab",        num: "05", title: "Laboratorio Abierto",    pos: [ 0.00, -0.38, -1.32] },
];

const FAM_HEX = [0xffa447, 0x52e0ff, 0x69eb88];

/**
 * Recorte esférico GLSL: los rayos chocan y se detienen sobre la superficie
 * exterior del domo protector sin invadir el interior donde camina el jugador.
 */
export function patchCascadeMaterialForDome(matSet, initialRadius = DOME_RADIUS) {
  if (!matSet || matSet.userData?.domePatched) return;
  matSet.userData = { ...matSet.userData, domePatched: true };

  matSet.uniforms.uDomeClipRadius = { value: initialRadius };
  matSet.uniforms.uDomeCenterY    = { value: WY_FLOOR };

  for (const mat of [matSet.segmentMaterial, matSet.sparkMaterial]) {
    if (!mat) continue;
    mat.uniforms.uDomeClipRadius = matSet.uniforms.uDomeClipRadius;
    mat.uniforms.uDomeCenterY    = matSet.uniforms.uDomeCenterY;

    mat.vertexShader =
      "varying vec3 vDomeWorldPos;\n" +
      mat.vertexShader.replace(
        /void\s+main\s*\(\s*\)\s*\{/,
        `void main() {
          vDomeWorldPos = vec3(
            (position.x - uCenter.x) * uScale.x + uOffsetX,
            (position.z - uCenter.z) * uScale.z,
            -(position.y - uCenter.y) * uScale.y
          );`
      );

    mat.fragmentShader =
      "uniform float uDomeClipRadius;\nuniform float uDomeCenterY;\nvarying vec3 vDomeWorldPos;\n" +
      mat.fragmentShader.replace(
        /void\s+main\s*\(\s*\)\s*\{/,
        `void main() {
          if (uDomeClipRadius > 0.0 && vDomeWorldPos.y >= uDomeCenterY - 0.015 && length(vDomeWorldPos - vec3(0.0, uDomeCenterY, 0.0)) < uDomeClipRadius) discard;`
      );

    mat.needsUpdate = true;
  }
}

function makeDomeLabel(text, color = "#8fb3e8", fontSize = 18) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width + 20);
  const h = fontSize + 10;
  canvas.width = w;
  canvas.height = h;

  ctx.font = font;
  ctx.fillStyle = "rgba(6, 11, 22, 0.58)";
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 7);
  ctx.fill();

  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, w / 2, h / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity: 0.80,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  const scaleH = 0.058;
  sprite.scale.set((w / h) * scaleH, scaleH, 1);
  return sprite;
}

/** Calcula los puntos y tiempos donde los rayos impactan sobre la cúpula protectora */
export function computeDomeCrossings(dataset, scope, offsetX = 0.0, sharedSpanXY = null, sharedZ = null) {
  if (!dataset) return [];
  const b = scope === "core" ? dataset.bounds_core : dataset.bounds_full;
  const cx = 0.5 * (b.x[0] + b.x[1]);
  const cy = 0.5 * (b.y[0] + b.y[1]);
  const zMin = sharedZ ? sharedZ[0] : b.z[0];
  const zMax = sharedZ ? sharedZ[1] : b.z[1];

  const spanXY = sharedSpanXY ?? Math.max(1.0, b.x[1] - b.x[0], b.y[1] - b.y[0]);
  const spanZ  = Math.max(1.0, zMax - zMin);
  const sXY = 3.55 / spanXY;
  const sZ  = 4.90 / spanZ;
  const cz  = zMin + 0.24 * spanZ;

  const crossings = [];
  const R = DOME_RADIUS;

  for (const fam of FAMILY_ORDER) {
    const famIdx = FAMILY_INDEX[fam];
    const segs = dataset.segments[fam] || [];
    const stride = Math.max(1, Math.floor(segs.length / 4500));

    for (let i = 0; i < segs.length; i += stride) {
      const [x0, y0, z0, x1, y1, z1, t0, t1] = segs[i];
      if (scope === "core") {
        if (Math.max(x0, x1) < b.x[0] || Math.min(x0, x1) > b.x[1]) continue;
        if (Math.max(y0, y1) < b.y[0] || Math.min(y0, y1) > b.y[1]) continue;
      }

      const wx0 = (x0 - cx) * sXY + offsetX;
      const wy0 = (z0 - cz) * sZ;
      const wz0 = -(y0 - cy) * sXY;

      const wx1 = (x1 - cx) * sXY + offsetX;
      const wy1 = (z1 - cz) * sZ;
      const wz1 = -(y1 - cy) * sXY;

      const dy0 = wy0 - WY_FLOOR;
      const dy1 = wy1 - WY_FLOOR;
      if (dy0 < 0 && dy1 < 0) continue;

      const r0 = Math.hypot(wx0, dy0, wz0);
      const r1 = Math.hypot(wx1, dy1, wz1);

      if ((r0 - R) * (r1 - R) <= 0 && Math.abs(r1 - r0) > 1e-6) {
        const f = Math.max(0, Math.min(1, (R - r0) / (r1 - r0)));
        const ix = wx0 + (wx1 - wx0) * f;
        const iy = dy0 + (dy1 - dy0) * f;
        const iz = wz0 + (wz1 - wz0) * f;
        if (iy < 0.02) continue;

        const len = Math.hypot(ix, iy, iz) || 1;
        const nx = ix / len;
        const ny = iy / len;
        const nz = iz / len;

        crossings.push({
          x: nx * (R + 0.005),
          y: WY_FLOOR + ny * (R + 0.005),
          z: nz * (R + 0.005),
          nx, ny, nz,
          t: t0 + (t1 - t0) * f,
          fam,
          famIdx,
        });
      }
    }
  }

  crossings.sort((a, b) => a.t - b.t);
  return crossings;
}

export function createObservatoryDome(renderer, wrap) {
  const root = new THREE.Group();
  const fadeMaterials = [];

  // 1. Membrana energética translúcida del domo protector
  const shellGeo = new THREE.SphereGeometry(
    DOME_RADIUS, 64, 32, 0, Math.PI * 2, 0, Math.PI * 0.5
  );
  const shellMat = new THREE.MeshBasicMaterial({
    color: 0x0d264d,
    transparent: true,
    opacity: 0.06,
    side: THREE.BackSide,
    depthWrite: false,
  });
  shellMat.userData.baseOpacity = 0.06;
  fadeMaterials.push(shellMat);

  const shellMesh = new THREE.Mesh(shellGeo, shellMat);
  shellMesh.position.set(0, WY_FLOOR, 0);
  root.add(shellMesh);

  // 2. Retícula geodésica del escudo protector
  const domeLineMat = new THREE.LineBasicMaterial({
    color: 0x4580d1,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  domeLineMat.userData.baseOpacity = 0.24;
  fadeMaterials.push(domeLineMat);

  const horizonMat = new THREE.LineBasicMaterial({
    color: 0x6eb5ff,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
  });
  horizonMat.userData.baseOpacity = 0.46;
  fadeMaterials.push(horizonMat);

  const nMeridians = 24;
  const latSteps = 32;
  for (let m = 0; m < nMeridians; m++) {
    const phi = (m / nMeridians) * Math.PI * 2;
    const pts = [];
    for (let i = 0; i <= latSteps; i++) {
      const elev = (i / latSteps) * (Math.PI * 0.5);
      const rH = Math.cos(elev) * DOME_RADIUS;
      const y = WY_FLOOR + Math.sin(elev) * DOME_RADIUS;
      pts.push(new THREE.Vector3(Math.cos(phi) * rH, y, Math.sin(phi) * rH));
    }
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), domeLineMat));
  }

  const altRings = [
    { elev: 0.00, label: null,           mat: horizonMat },
    { elev: 0.35, label: "Escudo · 20°", mat: domeLineMat },
    { elev: 0.78, label: "Escudo · 45°", mat: domeLineMat },
    { elev: 1.22, label: "Cenit · 70°",  mat: domeLineMat },
  ];

  const labelsGroup = new THREE.Group();
  for (const ring of altRings) {
    const rH = Math.cos(ring.elev) * DOME_RADIUS;
    const y = WY_FLOOR + Math.sin(ring.elev) * DOME_RADIUS;
    const pts = [];
    const segs = 96;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * rH, y, Math.sin(a) * rH));
    }
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ring.mat));

    if (ring.label) {
      const tag = makeDomeLabel(ring.label, "#8ab6f2", 18);
      tag.position.set(-rH * 0.707, y, -rH * 0.707);
      labelsGroup.add(tag);
    }
  }
  root.add(labelsGroup);

  // 3. Pozo subterráneo bajo el piso de cristal
  const subRadius = DOME_RADIUS;
  const subRingMat = new THREE.LineBasicMaterial({
    color: 0x2d73ab,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });

  for (const lvl of [{ dy: -0.35, label: "-150 m" }, { dy: -0.82, label: "-400 m" }, { dy: -1.30, label: "-800 m" }]) {
    const y = WY_FLOOR + lvl.dy;
    const pts = [];
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * subRadius, y, Math.sin(a) * subRadius));
    }
    root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), subRingMat));

    const tag = makeDomeLabel(lvl.label, "#62add9", 18);
    tag.position.set(subRadius + 0.14, y, 0);
    root.add(tag);
  }

  const ribPts = [];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const x = Math.cos(a) * subRadius;
    const z = Math.sin(a) * subRadius;
    ribPts.push(new THREE.Vector3(x, WY_FLOOR, z), new THREE.Vector3(x, WY_FLOOR - SUB_DEPTH, z));
  }
  root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ribPts), subRingMat));

  // 4. Ondas de impacto sutiles donde los rayos chocan con la cúpula
  const flashGroup = new THREE.Group();
  const flashPool = [];
  const ringGeo = new THREE.RingGeometry(0.015, 0.044, 24);
  const coreGeo = new THREE.CircleGeometry(0.014, 16);

  for (let i = 0; i < 140; i++) {
    const rMat = new THREE.MeshBasicMaterial({
      color: 0x66e3ff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const holder = new THREE.Group();
    const ringMesh = new THREE.Mesh(ringGeo, rMat);
    const coreMesh = new THREE.Mesh(coreGeo, cMat);
    coreMesh.position.z = 0.002;
    holder.add(ringMesh);
    holder.add(coreMesh);
    holder.visible = false;
    flashGroup.add(holder);
    flashPool.push({ holder, ringMesh, coreMesh, rMat, cMat });
  }
  root.add(flashGroup);

  // 5. Lluvia continua equilibrada (3 cascadas pausadas y desfasadas, sin saturación)
  const canopyConfigs = [
    { ox:  0.65, oz: -0.45, rotY: 1.15, phase: 0.22, speed: 0.52, scaleXY: 3.45, scaleZ: 4.85 },
    { ox: -0.68, oz: -0.35, rotY: 3.10, phase: 0.56, speed: 0.46, scaleXY: 3.55, scaleZ: 4.95 },
    { ox:  0.05, oz:  0.62, rotY: 5.05, phase: 0.84, speed: 0.58, scaleXY: 3.40, scaleZ: 4.75 },
  ];

  const canopyShowers = canopyConfigs.map((cfg, idx) => {
    const matSet = createCascadeMaterials(renderer, wrap);
    patchCascadeMaterialForDome(matSet, DOME_RADIUS);
    matSet.uniforms.uShowSparks.value = 1.0;
    matSet.uniforms.uLiveFront.value  = 1.0;

    const holder = new THREE.Group();
    holder.position.set(cfg.ox, 0, cfg.oz);
    holder.rotation.y = cfg.rotY;
    root.add(holder);

    return { idx, cfg, matSet, holder, boundCacheKey: null };
  });

  return {
    root,
    fadeMaterials,
    labelsGroup,
    flashPool,
    canopyShowers,
  };
}

const _normalVec = new THREE.Vector3();
const _zAxis = new THREE.Vector3(0, 0, 1);

export function updateObservatoryDome(
  domeState, elapsedSec, domeAlpha,
  crossingsA, tNowA, tSpanA, crossingsB, tNowB, tSpanB,
  datasetCache, geoCache, preferredKeys, enabledFamMap, colorModeVal
) {
  if (!domeState || !domeState.root.visible) return;

  const clampedAlpha = Math.max(0, Math.min(1, domeAlpha));
  const clipRadius = DOME_RADIUS * clampedAlpha;

  for (const m of domeState.fadeMaterials) {
    m.opacity = m.userData.baseOpacity * (0.10 + 0.90 * clampedAlpha);
  }
  domeState.labelsGroup.visible = clampedAlpha > 0.25;

  // 1. Ondas de impacto luminosas donde los rayos chocan con la cúpula protectora
  let slot = 0;
  const maxSlots = domeState.flashPool.length;

  function emitCrossings(list, tNow, tSpan, rotAngle = 0.0) {
    if (!list || list.length === 0 || slot >= maxSlots || clampedAlpha < 0.05) return;
    const flashLife = Math.max(0.25, tSpan * 0.065);
    const tMin = tNow - flashLife;

    let lo = 0, hi = list.length - 1, startIdx = list.length;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].t >= tMin) { startIdx = mid; hi = mid - 1; }
      else { lo = mid + 1; }
    }

    const cosR = Math.cos(rotAngle);
    const sinR = Math.sin(rotAngle);

    for (let i = startIdx; i < list.length && slot < maxSlots; i += 2) {
      const c = list[i];
      if (c.t > tNow) break;
      if (!enabledFamMap[c.fam]) continue;

      const age = (tNow - c.t) / flashLife;
      const fade = Math.pow(1.0 - age, 1.5);
      const expand = 0.65 + age * 2.40;

      const rx = c.x * cosR - c.z * sinR;
      const rz = c.x * sinR + c.z * cosR;
      const rnx = c.nx * cosR - c.nz * sinR;
      const rnz = c.nx * sinR + c.nz * cosR;

      const item = domeState.flashPool[slot++];
      item.holder.visible = true;
      item.holder.position.set(rx, c.y, rz);
      _normalVec.set(rnx, c.ny, rnz);
      item.holder.quaternion.setFromUnitVectors(_zAxis, _normalVec);

      item.ringMesh.scale.set(expand, expand, 1);
      item.coreMesh.scale.set(1.0 - age * 0.45, 1.0 - age * 0.45, 1);
      item.rMat.color.setHex(FAM_HEX[c.famIdx]);
      item.rMat.opacity = fade * 0.85 * clampedAlpha;
      item.cMat.opacity = fade * 0.92 * clampedAlpha;
    }
  }

  // Solo ondas de impacto reales: ningún destello fantasma rotado
  emitCrossings(crossingsA, tNowA, tSpanA, 0.0);
  if (crossingsB && crossingsB.length > 0) {
    emitCrossings(crossingsB, tNowB, tSpanB, 0.0);
  }

  for (let i = slot; i < maxSlots; i++) {
    domeState.flashPool[i].holder.visible = false;
  }

  // 2. Lluvia envolvente pausada y nítida sobre el domo
  const readyKeys = preferredKeys.filter(k => datasetCache[k] && geoCache[k]);
  if (readyKeys.length === 0) return;

  for (let i = 0; i < domeState.canopyShowers.length; i++) {
    const amb = domeState.canopyShowers[i];
    amb.holder.visible = clampedAlpha > 0.03;
    if (!amb.holder.visible) continue;

    const ck = readyKeys[i % readyKeys.length];
    const ds = datasetCache[ck];
    const geos = geoCache[ck];

    if (amb.boundCacheKey !== ck) {
      amb.holder.clear();
      const b = ds.bounds_core || ds.bounds_full;
      const cx = 0.5 * (b.x[0] + b.x[1]);
      const cy = 0.5 * (b.y[0] + b.y[1]);
      const spanXY = Math.max(1.0, b.x[1] - b.x[0], b.y[1] - b.y[0]);
      const spanZ  = Math.max(1.0, b.z[1] - b.z[0]);
      const cz = b.z[0] + 0.24 * spanZ;

      const sXY = amb.cfg.scaleXY / spanXY;
      const sZ  = amb.cfg.scaleZ / spanZ;
      const u = amb.matSet.uniforms;
      u.uCenter.value.set(cx, cy, cz);
      u.uScale.value.set(sXY, sXY, sZ);
      u.uOffsetX.value = 0.0;
      u.uAltBounds.value.set(b.z[0], b.z[1]);

      for (const fam of FAMILY_ORDER) {
        if (!geos[fam]) continue;
        const lines  = new THREE.LineSegments(geos[fam].lineGeo, amb.matSet.segmentMaterial);
        const sparks = new THREE.Points(geos[fam].sparkGeo, amb.matSet.sparkMaterial);
        lines.frustumCulled  = false;
        sparks.frustumCulled = false;
        amb.holder.add(lines);
        amb.holder.add(sparks);
      }
      amb.boundCacheKey = ck;
    }

    const tSpan = Math.max(1.0, ds.t_core ? (ds.t_core[1] - ds.t_core[0]) : ds.t_full[2]);
    const tStart = ds.t_core ? ds.t_core[0] : 0.0;
    const cycleSec = 16.0 / amb.cfg.speed;
    const uCycle = ((elapsedSec / cycleSec) + amb.cfg.phase) % 1.0;
    const tNow = tStart + uCycle * tSpan;

    const u = amb.matSet.uniforms;
    u.uDomeClipRadius.value = clipRadius;
    u.uTime.value           = tNow;
    u.uRewindTime.value     = tNow;
    u.uReverse.value        = 0.0;
    u.uProgress.value       = uCycle;
    u.uFrontWindow.value    = Math.max(0.25, tSpan * 0.055);
    u.uSparkTail.value      = Math.max(0.18, tSpan * 0.035);
    u.uTrailDecay.value     = tSpan * 0.16;
    u.uColorMode.value      = colorModeVal;
    u.uFamilyMask.value.set(
      enabledFamMap.em ? 0.54 * clampedAlpha : 0.0,
      enabledFamMap.mu ? 0.64 * clampedAlpha : 0.0,
      enabledFamMap.hd ? 0.54 * clampedAlpha : 0.0
    );
  }
}