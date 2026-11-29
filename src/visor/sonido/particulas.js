/* Partículas a partir de los segmentos del visor (sin DOM: lo usan sonificacion.js y cargador-worker.js). */
const ESPECIES = ["gamma", "electron", "positron", "muon", "hadron"];          // índice sp del visor: 0…4

/* ---------- partículas a partir de los segmentos del visor ----------
 * El visor guarda pasos de transporte [x0,y0,z0,x1,y1,z1,t0,t1,E,sp] (m, µs, GeV). Un paso continúa la
 * partícula anterior si es de la misma especie, empieza donde y cuando terminó ese paso y conserva al menos
 * la mitad de la energía. Así cada partícula tiene un nacimiento (cuándo suena) y una vida (cuánto dura). */
export function particulasDe(d) {
  const segs = [];
  for (const fam of ["em", "mu", "hd"]) for (const s of d.segments[fam] || []) segs.push(s);
  segs.sort((a, b) => a[6] - b[6]);
  const k = (sp, x, y, z) => `${sp}|${Math.round(x * 100)}|${Math.round(y * 100)}|${Math.round(z * 100)}`;
  const abiertas = new Map(), P = [];
  for (const s of segs) {
    const clave = k(s[9], s[0], s[1], s[2]);
    let j = abiertas.get(clave);
    if (j !== undefined && Math.abs(P[j].t1 - s[6]) < 1e-4 && s[8] >= 0.5 * P[j].Eu) {
      abiertas.delete(clave); P[j].t1 = s[7]; P[j].Eu = s[8];          // continúa la misma partícula
    } else {
      P.push({ sp: s[9], E: s[8], Eu: s[8], x: s[0], y: s[1], z: s[2], t0: s[6], t1: s[7] });
      j = P.length - 1;                                                 // nace una partícula
    }
    abiertas.set(k(s[9], s[3], s[4], s[5]), j);
  }
  // la primaria (la más energética entre las primeras) recorre decenas de km antes de interactuar: no suena
  const tmin = P.length ? P[0].t0 : 0;
  let prim = -1; P.forEach((p, i) => { if (p.t0 === tmin && (prim < 0 || p.E > P[prim].E)) prim = i; });
  if (prim >= 0) P[prim].primaria = true;
  for (const p of P) { p.vida = Math.max(0, p.t1 - p.t0); p.r = Math.hypot(p.x, p.y); p.esp = ESPECIES[p.sp] || "hadron"; }
  P.sort((a, b) => a.t0 - b.t0);
  const t0s = Float64Array.from(P, p => p.t0);
  const Pf = P.slice().sort((a, b) => a.t1 - b.t1);                     // para sonar en la muerte (t_f)
  const t1s = Float64Array.from(Pf, p => p.t1);
  return { P, t0s, Pf, t1s, segmentos: segs.length };
}

