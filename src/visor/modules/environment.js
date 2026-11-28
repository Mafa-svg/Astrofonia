// ============================================================
// environment.js — Campo de estrellas, entorno columnar y ruler
// ============================================================
import * as THREE from "three";
import { FAMILY_ORDER, FAMILY_INDEX, C_M_US } from "./config.js";
import { quantileSorted, niceStep, formatMeters } from "./utils.js";
import { disposeGroup } from "./geometry.js";

function makeTextSprite(text, color = "#cfe0ff", fontSize = 26, bg = "rgba(8, 13, 24, 0.72)") {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.font = font;
  const padX = 14;
  const padY = 8;
  const w = Math.ceil(ctx.measureText(text).width + padX * 2);
  const h = fontSize + padY * 2;
  canvas.width = w;
  canvas.height = h;

  ctx.font = font;
  if (bg) {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 8);
    ctx.fill();
  }
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, w / 2, h / 2 + 1);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  const scaleH = 0.11;
  sprite.scale.set((w / h) * scaleH, scaleH, 1);
  return sprite;
}

function delayToRgb(norm, outColor) {
  const t = Math.max(0, Math.min(1, norm));
  if (t < 0.25) {
    const k = t / 0.25;
    outColor.setRGB(1.0 - 0.70 * k, 0.81 + 0.04 * k, 0.34 + 0.66 * k);
  } else {
    const k = (t - 0.25) / 0.75;
    outColor.setRGB(0.30 - 0.13 * k, 0.85 - 0.43 * k, 1.0);
  }
}

function buildFootprintData(d, scope, zBase, zTop) {
  const b = scope === "core" ? d.bounds_core : d.bounds_full;
  const fi = d.firstInteraction;
  const refX = fi ? fi.x : 0.5 * (b.x[0] + b.x[1]);
  const refY = fi ? fi.y : 0.5 * (b.y[0] + b.y[1]);
  const refZ = fi ? fi.z : zTop;
  const refT = fi ? fi.t : d.t_full[0];

  const hits = [];
  const dts = [];

  for (const fam of FAMILY_ORDER) {
    const famIdx = FAMILY_INDEX[fam];
    for (const s of d.segments[fam]) {
      const [x0, y0, z0, x1, y1, z1, t0, t1, e] = s;
      if (scope === "core") {
        if (Math.max(x0, x1) < b.x[0] || Math.min(x0, x1) > b.x[1]) continue;
        if (Math.max(y0, y1) < b.y[0] || Math.min(y0, y1) > b.y[1]) continue;
      }
      const minZ = Math.min(z0, z1);
      const maxZ = Math.max(z0, z1);
      if (zBase < minZ || zBase > maxZ) continue;

      const dz = z1 - z0;
      const frac = Math.abs(dz) < 1e-6 ? 1.0 : Math.max(0, Math.min(1, (zBase - z0) / dz));
      const hx = x0 + (x1 - x0) * frac;
      const hy = y0 + (y1 - y0) * frac;
      const ht = t0 + (t1 - t0) * frac;

      const dist = Math.hypot(hx - refX, hy - refY, zBase - refZ);
      const tLight = refT + dist / C_M_US;
      const dt = Math.max(0, ht - tLight);

      hits.push({ x: hx, y: hy, dt, e, famIdx });
      dts.push(dt);
    }
  }

  let mode = "arrivals";
  if (hits.length === 0 && d.terminals && d.terminals.length > 0) {
    mode = "projected";
    const step = Math.max(1, Math.floor(d.terminals.length / 2500));
    for (let i = 0; i < d.terminals.length; i += step) {
      const term = d.terminals[i];
      const [tx, ty, tz, tt, te, famIdx] = term;
      if (scope === "core") {
        if (tx < b.x[0] || tx > b.x[1] || ty < b.y[0] || ty > b.y[1]) continue;
      }
      const dist = Math.hypot(tx - refX, ty - refY, tz - refZ);
      const dt = Math.max(0, tt - (refT + dist / C_M_US));
      hits.push({ x: tx, y: ty, dt, e: te, famIdx });
      dts.push(dt);
    }
  }

  let dtP95 = 0.05;
  if (dts.length > 0) {
    const sorted = Float64Array.from(dts).sort();
    dtP95 = Math.max(1e-3, quantileSorted(sorted, 0.95));
  }

  return { hits, dtP95, mode };
}

export function createStarField(uPixelRatio) {
  const count = 2200;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);
    const r = 32 + Math.random() * 34;

    pos[i * 3]     = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi);
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const tint = Math.random();
    const lum = 0.35 + Math.random() * 0.55;
    if (tint < 0.25) c.setRGB(0.75 * lum, 0.85 * lum, 1.0 * lum);
    else if (tint < 0.45) c.setRGB(1.0 * lum, 0.90 * lum, 0.72 * lum);
    else c.setRGB(0.88 * lum, 0.92 * lum, 0.98 * lum);

    col[i * 3]     = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));

  const mat = new THREE.PointsMaterial({
    size: 1.6,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  mat.userData.uPixelRatio = uPixelRatio;

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

export function createColumnEnvironment(matSet, envGroup) {
  const group = new THREE.Group();
  envGroup.add(group);
  return {
    group,
    matSet,
    footprintInfo: null,
    firstIntGroup: null,
    firstIntRing: null,
    activeFirstInt: null,
  };
}

/**
 * Configura la columna científica y el piso detector.
 * inDomeBlend = 1.0 dentro del domo (cascada alta por encima de la cúpula)
 * inDomeBlend = 0.0 en vista 3D externa (columna científica equilibrada al centro)
 */
export function configureColumnEnvironment(
  colEnv, d, scope, offsetX = 0.0, sharedSpanXY = null, sharedZ = null, columnLabel = null, inDomeBlend = 1.0
) {
  disposeGroup(colEnv.group);
  colEnv.firstIntGroup  = null;
  colEnv.firstIntRing   = null;
  colEnv.activeFirstInt = null;

  const b = scope === "core" ? d.bounds_core : d.bounds_full;
  const cx = 0.5 * (b.x[0] + b.x[1]);
  const cy = 0.5 * (b.y[0] + b.y[1]);
  const zMin = sharedZ ? sharedZ[0] : b.z[0];
  const zMax = sharedZ ? sharedZ[1] : b.z[1];

  const spanX  = Math.max(1.0, b.x[1] - b.x[0]);
  const spanY  = Math.max(1.0, b.y[1] - b.y[0]);
  const spanXY = sharedSpanXY ?? Math.max(spanX, spanY);
  const spanZ  = Math.max(1.0, zMax - zMin);

  const worldSpanXY = THREE.MathUtils.lerp(3.10, 3.55, inDomeBlend);
  const worldSpanZ  = THREE.MathUtils.lerp(3.15, 4.90, inDomeBlend);
  const sXY = worldSpanXY / spanXY;
  const sZ  = worldSpanZ / spanZ;

  // Base fija en wyBase = -1.15
  const wyBase = -1.15;
  const cz = zMin - (wyBase / sZ);

  const u = colEnv.matSet.uniforms;
  u.uCenter.value.set(cx, cy, cz);
  u.uScale.value.set(sXY, sXY, sZ);
  u.uOffsetX.value = offsetX;
  u.uAltBounds.value.set(zMin, zMax);

  const wyTop = wyBase + worldSpanZ;
  const discR = inDomeBlend > 0.5 ? 1.95 : 1.55;

  // 1. Plataforma detectora translúcida en cota base
  const discGeo = new THREE.CircleGeometry(discR, 64);
  discGeo.rotateX(-Math.PI / 2);
  const discMat = new THREE.MeshBasicMaterial({
    color: 0x0b1c36,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const discMesh = new THREE.Mesh(discGeo, discMat);
  discMesh.position.set(offsetX, wyBase, 0);
  colEnv.group.add(discMesh);

  const ringMat = new THREE.LineBasicMaterial({
    color: 0x456da8,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  for (const frac of [0.33, 0.66, 1.0]) {
    const r = discR * frac;
    const pts = [];
    const segs = 64;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(offsetX + Math.cos(a) * r, wyBase + 0.001, Math.sin(a) * r));
    }
    colEnv.group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat));
  }

  const crossPts = [
    new THREE.Vector3(offsetX - discR, wyBase + 0.001, 0),
    new THREE.Vector3(offsetX + discR, wyBase + 0.001, 0),
    new THREE.Vector3(offsetX, wyBase + 0.001, -discR),
    new THREE.Vector3(offsetX, wyBase + 0.001,  discR),
  ];
  colEnv.group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(crossPts), ringMat));

  // 2. Huella de impactos en disco base
  const fp = buildFootprintData(d, scope, zMin, zMax);
  colEnv.footprintInfo = { mode: fp.mode, dtP95: fp.dtP95 };

  if (fp.hits.length > 0) {
    const nHits = fp.hits.length;
    const fPos = new Float32Array(nHits * 3);
    const fCol = new Float32Array(nHits * 3);
    const cTmp = new THREE.Color();

    for (let i = 0; i < nHits; i++) {
      const h = fp.hits[i];
      fPos[i * 3]     = (h.x - cx) * sXY + offsetX;
      fPos[i * 3 + 1] = wyBase + 0.003;
      fPos[i * 3 + 2] = -(h.y - cy) * sXY;
      delayToRgb(h.dt / fp.dtP95, cTmp);
      fCol[i * 3]     = cTmp.r;
      fCol[i * 3 + 1] = cTmp.g;
      fCol[i * 3 + 2] = cTmp.b;
    }

    const fpGeo = new THREE.BufferGeometry();
    fpGeo.setAttribute("position", new THREE.BufferAttribute(fPos, 3));
    fpGeo.setAttribute("color", new THREE.BufferAttribute(fCol, 3));

    const fpMat = new THREE.PointsMaterial({
      size: 3.4,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fpPoints = new THREE.Points(fpGeo, fpMat);
    fpPoints.frustumCulled = false;
    colEnv.group.add(fpPoints);
  }

  // 3. Regla vertical de altitud
  const rulerX = offsetX + discR + 0.08;
  const axisMat = new THREE.LineBasicMaterial({
    color: 0x678fd1,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const axisPts = [
    new THREE.Vector3(rulerX, wyBase, 0),
    new THREE.Vector3(rulerX, wyTop,  0),
  ];
  colEnv.group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(axisPts), axisMat));

  const stepZ = niceStep(spanZ / 6);
  const firstTick = Math.ceil(zMin / stepZ) * stepZ;
  const tickSegments = [];
  for (let zTick = firstTick; zTick <= zMax + 1e-6; zTick += stepZ) {
    const wy = (zTick - cz) * sZ;
    tickSegments.push(
      new THREE.Vector3(rulerX - 0.03, wy, 0),
      new THREE.Vector3(rulerX + 0.03, wy, 0)
    );
    const lbl = makeTextSprite(formatMeters(zTick), "#a6c2f0", 22, "rgba(8, 13, 24, 0.62)");
    lbl.position.set(rulerX + 0.20, wy, 0);
    colEnv.group.add(lbl);
  }
  if (tickSegments.length > 0) {
    colEnv.group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tickSegments), axisMat));
  }

  // 4. Etiqueta superior en modo comparación
  if (columnLabel) {
    const badge = makeTextSprite(columnLabel, "#ffe09e", 28, "rgba(12, 18, 34, 0.85)");
    badge.position.set(offsetX, wyTop + 0.22, 0);
    colEnv.group.add(badge);
  }

  // 5. Marcador de primera interacción
  const fi = d.firstInteraction;
  if (fi && fi.z >= zMin && fi.z <= zMax) {
    const fiGroup = new THREE.Group();
    const wx = (fi.x - cx) * sXY + offsetX;
    const wy = (fi.z - cz) * sZ;
    const wz = -(fi.y - cy) * sXY;
    fiGroup.position.set(wx, wy, wz);
    fiGroup.visible = false;

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x9ef7ff })
    );
    fiGroup.add(core);

    const ringGeo = new THREE.RingGeometry(0.044, 0.066, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMesh = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0x9ef7ff,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    fiGroup.add(ringMesh);

    const fiTag = makeTextSprite("1ª interacción", "#9ef7ff", 22, "rgba(8, 16, 28, 0.78)");
    fiTag.position.set(0.22, 0.05, 0);
    fiGroup.add(fiTag);

    colEnv.group.add(fiGroup);
    colEnv.firstIntGroup  = fiGroup;
    colEnv.firstIntRing   = ringMesh;
    colEnv.activeFirstInt = fi;
  }
}