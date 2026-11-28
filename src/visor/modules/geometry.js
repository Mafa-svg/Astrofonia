// ============================================================
// geometry.js — Construcción y limpieza de geometrías GPU
// ============================================================
import * as THREE from "three";
import { FAMILY_ORDER, FAMILY_INDEX, C_M_US } from "./config.js";

export function buildGpuGeometriesForDataset(key, dataset, geoCache) {
  const famGeos = {};

  for (const fam of FAMILY_ORDER) {
    const segs = dataset.segments[fam];
    const n    = segs.length;
    if (n === 0) { famGeos[fam] = null; continue; }

    const famIdx = FAMILY_INDEX[fam];

    const pos      = new Float32Array(n * 2 * 3);
    const startPos = new Float32Array(n * 2 * 3);
    const times    = new Float32Array(n * 2 * 2);
    const energy   = new Float32Array(n * 2);
    const isEnd    = new Float32Array(n * 2);
    const famAttr  = new Float32Array(n * 2);
    const spAttr   = new Float32Array(n * 2);

    const sPos    = new Float32Array(n * 3);
    const sStart  = new Float32Array(n * 3);
    const sTimes  = new Float32Array(n * 2);
    const sEnergy = new Float32Array(n);
    const sFam    = new Float32Array(n);
    const sSp     = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      const s = segs[i];
      const [x0, y0, z0, x1, y1, z1, t0, t1, e, spIdx] = s;

      const v0 = i * 6, v1 = v0 + 3;
      pos[v0] = x0; pos[v0+1] = y0; pos[v0+2] = z0;
      pos[v1] = x1; pos[v1+1] = y1; pos[v1+2] = z1;
      startPos[v0] = x0; startPos[v0+1] = y0; startPos[v0+2] = z0;
      startPos[v1] = x0; startPos[v1+1] = y0; startPos[v1+2] = z0;

      const tOff = i * 4;
      times[tOff] = t0; times[tOff+1] = t1;
      times[tOff+2] = t0; times[tOff+3] = t1;

      const eOff = i * 2;
      energy[eOff] = e; energy[eOff+1] = e;
      isEnd[eOff]  = 0.0; isEnd[eOff+1]  = 1.0;
      famAttr[eOff] = famIdx; famAttr[eOff+1] = famIdx;
      spAttr[eOff]  = spIdx;  spAttr[eOff+1]  = spIdx;

      const p3 = i * 3, p2 = i * 2;
      sPos[p3]   = x1; sPos[p3+1]   = y1; sPos[p3+2]   = z1;
      sStart[p3] = x0; sStart[p3+1] = y0; sStart[p3+2] = z0;
      sTimes[p2] = t0; sTimes[p2+1] = t1;
      sEnergy[i] = e; sFam[i] = famIdx; sSp[i] = spIdx;
    }

    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position",  new THREE.BufferAttribute(pos, 3));
    lineGeo.setAttribute("aStartPos", new THREE.BufferAttribute(startPos, 3));
    lineGeo.setAttribute("aTimes",    new THREE.BufferAttribute(times, 2));
    lineGeo.setAttribute("aEnergy",   new THREE.BufferAttribute(energy, 1));
    lineGeo.setAttribute("aIsEnd",    new THREE.BufferAttribute(isEnd, 1));
    lineGeo.setAttribute("aFamily",   new THREE.BufferAttribute(famAttr, 1));
    lineGeo.setAttribute("aSpecies",  new THREE.BufferAttribute(spAttr, 1));
    lineGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute("position",  new THREE.BufferAttribute(sPos, 3));
    sparkGeo.setAttribute("aStartPos", new THREE.BufferAttribute(sStart, 3));
    sparkGeo.setAttribute("aTimes",    new THREE.BufferAttribute(sTimes, 2));
    sparkGeo.setAttribute("aEnergy",   new THREE.BufferAttribute(sEnergy, 1));
    sparkGeo.setAttribute("aFamily",   new THREE.BufferAttribute(sFam, 1));
    sparkGeo.setAttribute("aSpecies",  new THREE.BufferAttribute(sSp, 1));
    sparkGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

    famGeos[fam] = { lineGeo, sparkGeo };
  }

  famGeos.subMuCore = buildSubterraneanMuonGeometry(dataset, "core");
  famGeos.subMuFull = buildSubterraneanMuonGeometry(dataset, "full");

  geoCache[key] = famGeos;
  return famGeos;
}

export function buildSubterraneanMuonGeometry(dataset, scope) {
  const muSegs = dataset.segments.mu || [];
  if (muSegs.length === 0) return null;

  const b = scope === "core" ? dataset.bounds_core : dataset.bounds_full;
  const zBase = b.z[0];
  const spanZ = Math.max(1.0, b.z[1] - zBase);
  const subDropZ = 0.24 * spanZ;
  const captureBand = 0.04 * spanZ;

  const rays = [];
  for (const s of muSegs) {
    const [x0, y0, z0, x1, y1, z1, t0, t1, e, spIdx] = s;
    if (scope === "core") {
      if (Math.max(x0, x1) < b.x[0] || Math.min(x0, x1) > b.x[1]) continue;
      if (Math.max(y0, y1) < b.y[0] || Math.min(y0, y1) > b.y[1]) continue;
    }

    const minZ = Math.min(z0, z1);
    if (minZ > zBase + captureBand) continue;

    const dz = z1 - z0;
    const dx = x1 - x0;
    const dy = y1 - y0;
    if (dz >= -1e-4) continue;

    let hx, hy, ht;
    if (zBase >= minZ && zBase <= Math.max(z0, z1)) {
      const frac = Math.max(0, Math.min(1, (zBase - z0) / dz));
      hx = x0 + dx * frac;
      hy = y0 + dy * frac;
      ht = t0 + (t1 - t0) * frac;
    } else {
      const extrap = (zBase - z1) / dz;
      hx = x1 + dx * extrap;
      hy = y1 + dy * extrap;
      ht = t1 + Math.max(0, extrap) * Math.max(0, t1 - t0);
    }

    const slope = subDropZ / Math.abs(dz);
    const ex = hx + dx * slope;
    const ey = hy + dy * slope;
    const ez = zBase - subDropZ;
    const dist = Math.hypot(ex - hx, ey - hy, subDropZ);
    const et = ht + dist / C_M_US;

    rays.push([hx, hy, zBase, ex, ey, ez, ht, et, e, spIdx]);
  }

  const n = rays.length;
  if (n === 0) return null;

  const pos      = new Float32Array(n * 2 * 3);
  const startPos = new Float32Array(n * 2 * 3);
  const times    = new Float32Array(n * 2 * 2);
  const energy   = new Float32Array(n * 2);
  const isEnd    = new Float32Array(n * 2);
  const famAttr  = new Float32Array(n * 2);
  const spAttr   = new Float32Array(n * 2);

  const sPos    = new Float32Array(n * 3);
  const sStart  = new Float32Array(n * 3);
  const sTimes  = new Float32Array(n * 2);
  const sEnergy = new Float32Array(n);
  const sFam    = new Float32Array(n);
  const sSp     = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const [x0, y0, z0, x1, y1, z1, t0, t1, e, spIdx] = rays[i];
    const v0 = i * 6, v1 = v0 + 3;
    pos[v0] = x0; pos[v0+1] = y0; pos[v0+2] = z0;
    pos[v1] = x1; pos[v1+1] = y1; pos[v1+2] = z1;
    startPos[v0] = x0; startPos[v0+1] = y0; startPos[v0+2] = z0;
    startPos[v1] = x0; startPos[v1+1] = y0; startPos[v1+2] = z0;

    const tOff = i * 4;
    times[tOff] = t0; times[tOff+1] = t1;
    times[tOff+2] = t0; times[tOff+3] = t1;

    const eOff = i * 2;
    energy[eOff] = e; energy[eOff+1] = e;
    isEnd[eOff]  = 0.0; isEnd[eOff+1]  = 1.0;
    famAttr[eOff] = 1.0; famAttr[eOff+1] = 1.0;
    spAttr[eOff]  = spIdx; spAttr[eOff+1]  = spIdx;

    const p3 = i * 3, p2 = i * 2;
    sPos[p3]   = x1; sPos[p3+1]   = y1; sPos[p3+2]   = z1;
    sStart[p3] = x0; sStart[p3+1] = y0; sStart[p3+2] = z0;
    sTimes[p2] = t0; sTimes[p2+1] = t1;
    sEnergy[i] = e; sFam[i] = 1.0; sSp[i] = spIdx;
  }

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position",  new THREE.BufferAttribute(pos, 3));
  lineGeo.setAttribute("aStartPos", new THREE.BufferAttribute(startPos, 3));
  lineGeo.setAttribute("aTimes",    new THREE.BufferAttribute(times, 2));
  lineGeo.setAttribute("aEnergy",   new THREE.BufferAttribute(energy, 1));
  lineGeo.setAttribute("aIsEnd",    new THREE.BufferAttribute(isEnd, 1));
  lineGeo.setAttribute("aFamily",   new THREE.BufferAttribute(famAttr, 1));
  lineGeo.setAttribute("aSpecies",  new THREE.BufferAttribute(spAttr, 1));
  lineGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute("position",  new THREE.BufferAttribute(sPos, 3));
  sparkGeo.setAttribute("aStartPos", new THREE.BufferAttribute(sStart, 3));
  sparkGeo.setAttribute("aTimes",    new THREE.BufferAttribute(sTimes, 2));
  sparkGeo.setAttribute("aEnergy",   new THREE.BufferAttribute(sEnergy, 1));
  sparkGeo.setAttribute("aFamily",   new THREE.BufferAttribute(sFam, 1));
  sparkGeo.setAttribute("aSpecies",  new THREE.BufferAttribute(sSp, 1));
  sparkGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

  return { lineGeo, sparkGeo };
}

export function disposeCachedGeometries(key, geoCache) {
  const entry = geoCache[key];
  if (!entry) return;
  for (const k of [...FAMILY_ORDER, "subMuCore", "subMuFull"]) {
    if (!entry[k]) continue;
    entry[k].lineGeo?.dispose();
    entry[k].sparkGeo?.dispose();
  }
  delete geoCache[key];
}

export function disposeGroup(group, sharedMaterials = []) {
  group.traverse(obj => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m.map) m.map.dispose();
        if (!sharedMaterials.includes(m)) m.dispose();
      }
    }
  });
  group.clear();
}