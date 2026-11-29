/* Sonificación del visor 3D de cascadas (módulo independiente; solo usa iconos.js).
 *
 * No tiene reloj propio: suena al ritmo del visor. En cada cuadro el visor le pasa el tiempo simulado
 * (µs) de la cascada A (y B); cada partícula suena cuando ese tiempo alcanza su nacimiento. Por eso
 * «Vel» (0.25×…4×), Pausar, Reiniciar y la barra de tiempo del visor controlan también el sonido.
 *
 * Conexión: conectar.js lo une al visor sin tocar sus archivos (lee sus controles y le pasa en cada cuadro
 *   sonido.actualizar({ dA, dB, tA, tB, reproduciendo, velocidad, familias })).
 *
 * Mapeos (panel «Sonido»):
 *   instrumento ← tipo de partícula (γ, e⁻, e⁺, μ±, hadrones): elección libre entre 20 instrumentos (instrumentos/)
 *   intensidad  ← energía (o tiempo de vida, o constante)
 *   duración    ← tiempo de vida de la partícula (se escala con la velocidad del visor)
 *   altura      ← energía (o vida, altura z, distancia al eje), ajustada a una escala musical
 */
import { icono } from "./iconos.js";
import { particulasDe } from "./particulas.js";
import { aABC, aMIDI, cargarAbcjs, descargar, TEMPO, MAX_ACORDE } from "./partitura.js";


const ESPECIES = ["gamma", "electron", "positron", "muon", "hadron"];          // índice sp del visor: 0…4
const COMPONENTES = ["em", "mu", "hd"];                                       // casillas EM / μ / hd del visor
const NOMBRES = { gamma: "Fotones γ", electron: "Electrones e⁻", positron: "Positrones e⁺", muon: "Muones μ±", hadron: "Hadrones",
  em: "Componente EM (γ, e±)", mu: "Componente μ", hd: "Componente hadrónica" };
const COLORES = { gamma: "#ffd866", electron: "#ff9e44", positron: "#ff9e44", muon: "#4dd9ff", hadron: "#63e683",
  em: "#ffb347", mu: "#4dd9ff", hd: "#63e683" };  // leyenda «Especies» del visor (si no hay menú «Color»)
/* colores con que el visor pinta las trazas en 3D (modules/shaders.js), según su menú «Color» */
const PALETA_ESPECIE = { gamma: "#ffcc3d", electron: "#38d6ff", positron: "#fa5cbd", muon: "#6190ff", hadron: "#61eb80" };
const PALETA_FAMILIA = { em: "#eb7a3d", mu: "#4f8cff", hd: "#66c26b" };
const RAMPA_ENERGIA = [[52, 82, 168], [128, 48, 152], [204, 58, 92], [246, 136, 38], [255, 245, 165]];   // 0,003 → 100 GeV, log
function colorEnergia(gev) {
  const u = Math.min(1, Math.max(0, (Math.log10(Math.max(0.003, gev)) - Math.log10(0.003)) / (Math.log10(100) - Math.log10(0.003))));
  const i = Math.min(3, Math.floor(u / 0.25)), f = (u - i * 0.25) / 0.25, a = RAMPA_ENERGIA[i], b = RAMPA_ENERGIA[i + 1];
  return "#" + a.map((x, k) => Math.round(x + (b[k] - x) * f).toString(16).padStart(2, "0")).join("");
}
/* versión legible sobre el fondo oscuro del panel (para íconos, bordes y texto): aclara los colores oscuros */
const legible = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), l = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  if (l >= 0.4) return hex; const f = Math.min(0.6, (0.4 - l) * 1.6 + 0.25); return "#" + c.map(x => Math.round(x + (255 - x) * f).toString(16).padStart(2, "0")).join(""); };
/* texto oscuro sobre colores claros y claro sobre oscuros */
const tintaSobre = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#0b1020" : "#f3f6fc"; };
const FAMILIA_DE = { gamma: "em", electron: "em", positron: "em", muon: "mu", hadron: "hd", em: "em", mu: "mu", hd: "hd" };
const CORTO = { gamma: "γ", electron: "e⁻", positron: "e⁺", muon: "μ±", hadron: "hd", em: "EM", mu: "μ", hd: "hd" };
const RECOMENDADO = { gamma: "gamma", electron: "electron", positron: "positron", muon: "muon", hadron: "hadron", em: "em", mu: "muon", hd: "hadron" };
/* modo experimental: valores de fábrica (con el modo apagado el sonido usa siempre estos) */
const FABRICA = { momento: "t0", expo: 1.3, durMin: 0.06, durMax: 2.5, duracionNota: "vida", pistasPor: "tipo", radio: 0, tolE: 3 };
const EXPONENTES = [0.7, 1, 1.3, 1.5, 1.7, 2];
const DUR_MIN = [0.03, 0.06, 0.1, 0.2, 0.4];
const RADIOS = [0, 5, 10, 25, 50, 100, 250];
const TOL_E = [2, 3, 10];
/* agrupación: un grupo de n partículas suena como una nota con volumen × (1 + 0,35·log₂ n), hasta ×2,5 */
const refuerzo = n => Math.min(2.5, 1 + 0.35 * Math.log2(Math.max(1, n)));
const coma = v => String(v).replace(".", ",");
const ESCALAS = { pentatonica: [0, 2, 4, 7, 9], mayor: [0, 2, 4, 5, 7, 9, 11], menor: [0, 2, 3, 5, 7, 8, 10], cromatica: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], hexatonica: [0, 2, 4, 6, 8, 10], continua: null };
const NOMBRE_ESCALA = { pentatonica: "Pentatónica", mayor: "Mayor", menor: "Menor", cromatica: "Cromática", hexatonica: "Hexatónica (tonos enteros)", continua: "Continua" };
/* ícono de una escala: las 12 notas de la octava como barras; las de la escala, altas y encendidas */
function iconoEscala(id) {
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
  if (!ESCALAS[id]) return svg('<path d="M3 18C8 18 9 6 14 6s5 6 7 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>');
  return svg(Array.from({ length: 12 }, (_, i) => { const en = ESCALAS[id].includes(i), h = en ? 14 : 5;
    return `<rect x="${2.3 + i * 1.66}" y="${19 - h}" width="1.05" height="${h}" rx=".5" fill="currentColor" opacity="${en ? 1 : .35}"/>`; }).join(""));
}
const CANDADO = '<svg class="snd-candado" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2"/><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/></svg>';
const VARS = { E: "Energía", vida: "Tiempo de vida", z: "Altura de aparición z", r: "Radio r (distancia al eje)", const: "Constante" };
const UNID = { E: "GeV", vida: "µs", z: "m", r: "m" };
const NOTAS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midiDe = n => (parseInt(n.slice(-1), 10) + 1) * 12 + NOTAS[n[0]] + (n.includes("#") ? 1 : 0);
const nombreNota = m => ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"][((Math.round(m) % 12) + 12) % 12] + (Math.floor(Math.round(m) / 12) - 1);
/* intensidad: u ∈ [0,1] (posición de la partícula en el rango, en log₁₀) → amplitud 0,1…1 (−20…0 dB relativos).
   El exponente (1,3 de fábrica) curva la subida: el montón de partículas débiles queda bajo y las más energéticas sobresalen. */
const volumenDe = (u, e = 1.3) => 0.1 + 0.9 * Math.pow(u, e);
const dB = a => (20 * Math.log10(a)).toFixed(0).replace("-", "−");
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = v => { if (!isFinite(v)) return "∞"; const a = Math.abs(v); return a !== 0 && (a < 1e-2 || a >= 1e4) ? v.toExponential(1).replace("e+", "·10^").replace("e-", "·10^-") : (+v.toPrecision(3)).toString(); };

/* las partículas se arman a partir de los segmentos del visor en particulas.js (también lo usa el cargador en segundo plano) */
export { particulasDe };

export class SonificacionVisor {
  constructor(op = {}) {
    SonificacionVisor.instancias = (SonificacionVisor.instancias || 0) + 1;   // conectar.js lo usa para no duplicar el panel
    this.op = Object.assign({ base: "./sonido/", contenedor: null }, op);
    this.base = this.op.base;
    this.inst = new Map(); this.buf = {}; this.cargas = {};
    this.cfg = {
      activo: true, volumen: 0.25,
      intensidad: "E", duracionNota: "vida", durMax: 2.5, durMin: 0.06,
      altura: "E", alturaLog: true, invertir: false, escala: "pentatonica",
      densidad: 14, pistas: {},
      exp: false, ...FABRICA             // modo experimental (ver ef())
    };
    this.cas = [null, null];     // estado por cascada: { d, datos, k, tPrev, cupo }
    this.ultimo = null;
    this.listo = this.iniciar();
  }

  /* ---------- instrumentos ---------- */
  async iniciar() {
    const mapa = await (await fetch(this.base + "samples/mapping.json")).json();
    for (const [id, m] of Object.entries(mapa.particles)) {
      const raices = m.type === "sampler" ? Object.keys(m.urls).map(midiDe) : null;
      this.inst.set(id, { id, nombre: m.instrument, categoria: m.categoria || "Recomendados", enLista: m.enLista !== false, tipo: m.type, licencia: m.licencia || "",
        registro: m.registro || (raices ? [Math.min(...raices), Math.max(...raices)] : null), n: raices ? raices.length : m.files.length, rec: m });
    }
    // los 20 instrumentos que se pueden elegir para cada tipo de partícula (tonejs-instruments, ver README)
    try {
      const cat = await (await fetch(this.base + "instrumentos/catalogo.json")).json();
      for (const m of cat.instrumentos) this.inst.set("ins:" + m.id, { id: "ins:" + m.id, nombre: m.nombre, ingles: m.ingles, categoria: m.categoria, enLista: true,
        tipo: "sampler", registro: m.registro, n: Object.keys(m.urls).length, rec: { type: "sampler", baseUrl: m.baseUrl, urls: m.urls } });
    } catch (e) { console.warn("[sonificación] sin lista de instrumentos", e); }
    for (const e of [...ESPECIES, ...COMPONENTES]) {
      const r = this.inst.has(RECOMENDADO[e]) ? RECOMENDADO[e] : "em";
      this.cfg.pistas[e] = { instrumento: r, recomendado: r, activa: true, solo: false, gan: 1 };
      this.fijarRegistro(this.cfg.pistas[e]);
    }
    this.dibujarPanel();
    if (this.cfg.activo && this._pedirArranque) this._pedirArranque();   // conectar.js intenta arrancar el audio
  }

  /* ajustes en uso: los del modo experimental si está encendido; si no, los de fábrica */
  ef() { const c = this.cfg; return c.exp ? c : { ...c, ...FABRICA }; }
  pistasActuales() { return this.ef().pistasPor === "componente" ? COMPONENTES : ESPECIES; }
  /* color de una pista según el menú «Color» del visor: especie, familia o energía (mediana de esa pista) */
  colorDe(e) {
    const modo = this.modoColor, comp = COMPONENTES.includes(e);
    if (modo === "species") return comp ? PALETA_FAMILIA[e] : PALETA_ESPECIE[e];
    if (modo === "family") return PALETA_FAMILIA[FAMILIA_DE[e]];
    if (modo === "energy") return this.medianas && this.medianas[e] ? colorEnergia(this.medianas[e]) : "#7d8aa6";
    return COLORES[e];
  }
  colores(modo) {                                   // lo llama conectar.js cuando cambia el menú «Color»
    if (modo === this.modoColor) return;
    this.modoColor = modo; if (this.raiz) { this.dibujarPistas(); this.recolorear && this.recolorear(); }
  }
  calcularMedianas() {
    const listas = {};
    for (const c of this.cas) if (c) for (const p of c.datos.P) if (!p.primaria) for (const k of [p.esp, FAMILIA_DE[p.esp]]) (listas[k] = listas[k] || []).push(p.E);
    this.medianas = {};
    for (const [k, v] of Object.entries(listas)) { v.sort((a, b) => a - b); this.medianas[k] = v[v.length >> 1]; }
  }

  pistaDe(esp) { return this.ef().pistasPor === "componente" ? FAMILIA_DE[esp] : esp; }

  /* nivel actual de la salida (0…1, raíz cuadrática media) */
  nivel() {
    if (!this.analizador) return 0;
    this.analizador.getFloatTimeDomainData(this.muestras);
    let t = 0; for (const x of this.muestras) t += x * x;
    return Math.sqrt(t / this.muestras.length);
  }

  fijarRegistro(p) { const r = (this.inst.get(p.instrumento) || {}).registro || [48, 72]; p.min = r[0]; p.max = r[1]; }

  async desbloquear() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.comp = this.ctx.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4;
      this.master = this.ctx.createGain(); this.master.gain.value = this.cfg.activo ? this.cfg.volumen : 0;
      // el analizador mide el nivel de lo que suena (lo usa el recorrido para dibujar la onda «Sonando»)
      this.analizador = this.ctx.createAnalyser(); this.analizador.fftSize = 1024; this.muestras = new Float32Array(1024);
      this.comp.connect(this.master); this.master.connect(this.analizador); this.analizador.connect(this.ctx.destination);
    }
    if (this.ctx.state !== "running") await this.ctx.resume();
    await Promise.all(this.pistasActuales().map(e => this.cargarInst(this.cfg.pistas[e].instrumento)));
  }

  cargarInst(id) {
    if (this.cargas[id]) return this.cargas[id];
    const m = this.inst.get(id); if (!m || !this.ctx) return Promise.resolve();
    const dec = url => fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.arrayBuffer(); }).then(b => this.ctx.decodeAudioData(b));
    const r = m.rec, arch = r.type === "sampler" ? Object.entries(r.urls).map(([n, a]) => [midiDe(n), a]) : r.files.map((f, i) => [i, f.file]);
    const p = Promise.all(arch.map(([clave, a]) => dec(this.base + r.baseUrl + a).then(b => ({ clave, b }))));
    this.cargas[id] = p.then(l => { this.buf[id] = l.sort((a, b) => a.clave - b.clave); }).catch(e => { console.error(e); delete this.cargas[id]; });
    return this.cargas[id];
  }

  /* ---------- reloj: lo llama el visor en cada cuadro ---------- */
  actualizar({ dA, dB = null, tA, tB = 0, reproduciendo, velocidad = 1, familias = { em: true, mu: true, hd: true } }) {
    this.ultimo = { dA, dB, tA, tB, velocidad, familias };
    const ahora = performance.now() / 1000, dtReal = this.tUlt ? Math.min(0.1, ahora - this.tUlt) : 0.016;
    this.tUlt = ahora;
    [[dA, tA], [dB, tB]].forEach(([d, t], s) => {
      let c = this.cas[s];
      if (!d) { this.cas[s] = null; return; }
      if (!c || c.d !== d) {                    // cascada nueva: prepara sus partículas (una vez por cascada)
        d.__sonido = d.__sonido || particulasDe(d);
        if (!d.__sonido.Pf) { const Pf = d.__sonido.P.slice().sort((a, b) => a.t1 - b.t1); Object.assign(d.__sonido, { Pf, t1s: Float64Array.from(Pf, p => p.t1) }); }
        c = this.cas[s] = { d, datos: d.__sonido, k: 0, tPrev: t, cupo: {} };
        this.rangos = null; this.ubicar(c, t);
      }
      if (c.momento !== this.ef().momento) this.ubicar(c, t);           // cambió nacimiento ↔ muerte
      const tocar = reproduciendo && this.cfg.activo && this.ctx && this.ctx.state === "running";
      if (!tocar || t < c.tPrev - 1e-9) { this.ubicar(c, t); c.tPrev = t; return; }  // pausa o retroceso: reubica sin sonar
      const muerte = c.momento === "tf", P = muerte ? c.datos.Pf : c.datos.P, clave = muerte ? "t1" : "t0", ini = c.k;
      while (c.k < P.length && P[c.k][clave] <= t) c.k++;
      if (c.k > ini) this.sonarTramo(s, c, P, clave, ini, c.k, c.tPrev, t, dtReal, velocidad, familias);
      c.tPrev = t;
    });
    this.leyendaSiCambio();
  }

  ubicar(c, t) { c.momento = this.ef().momento; const a = c.momento === "tf" ? c.datos.t1s : c.datos.t0s; let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= t) lo = m + 1; else hi = m; } c.k = lo; }

  calcularRangos() {
    const ds = this.cas.filter(Boolean).map(c => c.datos.P);
    const R = {};
    for (const v of ["E", "vida", "z", "r"]) {
      const log = v === "E" || v === "vida";
      let lo = Infinity, hi = -Infinity;
      for (const P of ds) for (const p of P) { if (p.primaria) continue; let x = p[v]; if (log) { if (!(x > 0)) continue; x = Math.log10(x); } if (x < lo) lo = x; if (x > hi) hi = x; }
      if (!isFinite(lo)) { lo = 0; hi = 1; } if (hi === lo) hi = lo + 1;
      R[v] = { lo, hi, log };
    }
    this.rangos = R;
  }

  norm(p, v, forzarLin = false) {
    const R = this.rangos[v]; let x = p[v];
    const log = R.log && !forzarLin;
    if (log) { if (!(x > 0)) return 0; x = Math.log10(x); }
    return Math.min(1, Math.max(0, (x - R.lo) / (R.hi - R.lo)));
  }

  visible(e, familias) {
    const P = this.cfg.pistas, solo = this.pistasActuales().some(x => P[x].solo);
    return familias[FAMILIA_DE[e]] !== false && P[e].activa && (!solo || P[e].solo);
  }

  /* partículas que nacen (o mueren) entre tPrev y t, por pista: suena un número limitado por segundo (cupo),
     primero las más energéticas; cada nota se coloca dentro del cuadro según su momento.
     Con «Agrupar» (modo experimental), las del mismo tipo que aparecen a menos del radio y con energía
     parecida (hasta tolE veces menor que la de la más energética) se funden en una nota más intensa. */
  sonarTramo(s, c, lista, clave, ini, fin, tPrev, t, dtReal, velocidad, familias) {
    if (!this.rangos) this.calcularRangos();
    const ef = this.ef(), porPista = {};
    for (let i = ini; i < fin; i++) { const p = lista[i]; if (!p.primaria) { const k = this.pistaDe(p.esp); (porPista[k] = porPista[k] || []).push(p); } }
    const span = Math.max(1e-12, t - tPrev), base = this.ctx.currentTime + 0.03, doble = !!this.cas[1];
    for (const [e, ps] of Object.entries(porPista)) {
      if (!this.visible(e, familias)) continue;
      c.cupo[e] = Math.min(6, (c.cupo[e] || 0) + this.cfg.densidad * Math.sqrt(velocidad) * dtReal);
      const n = Math.floor(c.cupo[e]); if (n < 1) continue;
      c.cupo[e] -= n;
      ps.sort((a, b) => b.E - a.E);
      for (const { p, cuantas } of this.agrupar(ps, n, ef)) {
        const cuando = base + Math.max(0, Math.min(1, (p[clave] - tPrev) / span)) * dtReal;
        this.tocar(p, e, cuando, velocidad, doble ? (s ? 0.6 : -0.6) : 0, cuantas);
      }
    }
  }

  /* hasta n grupos de una lista ordenada por energía (mayor primero); rejilla espacial de lado = radio */
  agrupar(ps, n, ef) {
    const R = ef.radio;
    if (!(R > 0)) return ps.slice(0, n).map(p => ({ p, cuantas: 1 }));
    const celda = (x, y, z) => `${Math.floor(x / R)}|${Math.floor(y / R)}|${Math.floor(z / R)}`, rej = new Map();
    ps.forEach((p, i) => { const k = celda(p.x, p.y, p.z); (rej.get(k) || rej.set(k, []).get(k)).push(i); });
    const usada = new Uint8Array(ps.length), grupos = [], R2 = R * R;
    for (let i = 0; i < ps.length && grupos.length < n; i++) {
      if (usada[i]) continue;
      const p = ps[i], cx = Math.floor(p.x / R), cy = Math.floor(p.y / R), cz = Math.floor(p.z / R), eMin = p.E / ef.tolE;
      usada[i] = 1; let cuantas = 1;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let g = -1; g <= 1; g++) {
        for (const j of rej.get(`${cx + a}|${cy + b}|${cz + g}`) || []) {
          if (usada[j]) continue;
          const q = ps[j];
          if (q.esp !== p.esp || q.E < eMin) continue;
          const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
          if (dx * dx + dy * dy + dz * dz <= R2) { usada[j] = 1; cuantas++; }
        }
      }
      grupos.push({ p, cuantas });
    }
    return grupos;
  }

  tocar(p, e, cuando, velocidad, pan, cuantas = 1) {
    const c = this.ef(), pista = c.pistas[e], m = this.inst.get(pista.instrumento), bs = this.buf[pista.instrumento];
    if (!m || !bs || !bs.length) return;
    let u = c.altura === "const" ? 0.5 : this.norm(p, c.altura, !c.alturaLog); if (c.invertir) u = 1 - u;
    const vol = (c.intensidad === "const" ? 0.7 : volumenDe(this.norm(p, c.intensidad), c.expo)) * refuerzo(cuantas);
    // la duración sigue a la velocidad del visor: a 0.5× las notas duran el doble, a 2× la mitad
    const uDur = c.duracionNota === "const" ? 0.5 : this.norm(p, c.duracionNota === "E" ? "E" : "vida");
    const dur = Math.min(8, (c.durMin + (c.durMax - c.durMin) * uDur) / velocidad);
    const src = this.ctx.createBufferSource();
    let midiNota = null;
    if (m.tipo === "sampler") {
      const midi = midiNota = this.alturaMidi(u, pista);
      let s = bs[0]; for (const x of bs) if (Math.abs(x.clave - midi) < Math.abs(s.clave - midi)) s = x;
      src.buffer = s.b; src.playbackRate.value = Math.pow(2, (midi - s.clave) / 12);
    } else src.buffer = bs[Math.round(u * (bs.length - 1))].b;
    const g = this.ctx.createGain(), v = vol * pista.gan * 0.6, fin = cuando + dur;
    g.gain.setValueAtTime(0, cuando); g.gain.linearRampToValueAtTime(v, cuando + 0.005);
    g.gain.setValueAtTime(v, fin); g.gain.linearRampToValueAtTime(0, fin + 0.08);
    let sal = g;
    if (this.ctx.createStereoPanner) { const pn = this.ctx.createStereoPanner(); pn.pan.value = pan; g.connect(pn); sal = pn; }
    src.connect(g); sal.connect(this.comp); src.start(cuando); src.stop(fin + 0.12);
    const gr = this.grab;                              // partitura: se guarda tal como sonó
    // tiempo de la nota = reloj de pared desde que empezó la grabación + lo que falta para que suene
    if (gr) gr.notas.push({ t: Math.max(0, performance.now() / 1000 - gr.inicio + (cuando - this.ctx.currentTime)), midi: midiNota, vel: Math.min(1, vol * pista.gan), dur, pista: e, inst: pista.instrumento, perc: m.tipo !== "sampler" });
  }

  alturaMidi(u, pista) {
    const m = pista.min + u * (pista.max - pista.min), e = ESCALAS[this.cfg.escala];
    if (!e) return m;
    const o = Math.floor(m / 12), g = m - o * 12;
    let mejor = e[0], d = 99; for (const s of e.concat(12)) if (Math.abs(s - g) < d) { d = Math.abs(s - g); mejor = s; }
    return o * 12 + mejor;
  }

  async probar(id) {
    await this.desbloquear(); await this.cargarInst(id);
    const m = this.inst.get(id), bs = this.buf[id]; if (!bs || !bs.length) return;
    const t = this.ctx.currentTime + 0.02;
    const toca = (s, rate, w) => { const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = s.b; src.playbackRate.value = rate; g.gain.value = 0.6; src.connect(g); g.connect(this.comp); src.start(w); src.stop(w + 1.6); };
    if (m.tipo === "sampler") {
      const [lo, hi] = m.registro || [48, 72], base = Math.round((lo + hi) / 2 / 12) * 12;
      [0, 4, 7, 12].forEach((iv, k) => { const midi = base + iv; let s = bs[0]; for (const x of bs) if (Math.abs(x.clave - midi) < Math.abs(s.clave - midi)) s = x; toca(s, Math.pow(2, (midi - s.clave) / 12), t + k * 0.32); });
    } else bs.slice(0, 4).forEach((s, k) => toca(s, 1, t + k * 0.45));
  }

  async cambiarInstrumento(e, id) {
    const p = this.cfg.pistas[e]; if (!p || !this.inst.has(id)) return;
    p.instrumento = id; this.fijarRegistro(p);
    const b = this.raiz.querySelector(`.snd-ico[data-e="${e}"]`);
    if (b) { b.innerHTML = icono(id); b.setAttribute("aria-label", `${NOMBRES[e]}: ${this.inst.get(id).nombre}. Cambiar instrumento`); b.title = this.inst.get(id).nombre; }
    this.dibujarLeyenda();
    if (this.ctx) await this.cargarInst(id);
  }

  /* ---------- panel ---------- */
  dibujarPanel() {
    const L = (lista, sel) => lista.map(([v, t]) => `<option value="${v}"${v === sel ? " selected" : ""}>${esc(t)}</option>`).join("");
    const c = this.cfg;
    const raiz = this.raiz = document.createElement("section");
    raiz.id = "panelSonido"; raiz.className = "snd snd-col"; raiz.hidden = true;
    raiz.setAttribute("aria-label", "Sonificación");
    const chips = (k, ops) => ops.map(([v, t]) => `<label class="snd-chip"><input class="snd-sr" type="radio" name="snd-${k}" data-k="${k}" value="${v}"${c[k] === v ? " checked" : ""}><span>${esc(t)}</span></label>`).join("");
    raiz.innerHTML = `
      <div class="hud-card glass-panel snd-card snd-props">
        <div class="snd-props-cab"><b>Propiedades</b></div>
        <div class="snd-prop" data-prop="duracionNota" role="group" aria-label="Duración">
          <div class="snd-prop-t" role="button" tabindex="0" aria-expanded="false"><span class="snd-solo-aprendiz">${CANDADO}</span>Duración</div>
          <div class="snd-chips snd-solo-aprendiz"><span class="snd-chip snd-chip-fijo" title="Fija en el Modo Aprendiz: la duración sigue al tiempo de vida. Se desbloquea en el Modo Experimental">Tiempo de vida</span></div>
          <div class="snd-chips snd-solo-exp" role="radiogroup" aria-label="Duración de la nota">${chips("duracionNota", [["const", "Constante"], ["vida", "Tiempo de vida"], ["E", "Energía"]])}</div>
        </div>
        <div class="snd-prop" data-prop="intensidad" role="radiogroup" aria-label="Intensidad">
          <div class="snd-prop-t" role="button" tabindex="0" aria-expanded="false">Intensidad</div>
          <div class="snd-chips">${chips("intensidad", [["const", "Constante"], ["vida", "Tiempo de vida"], ["E", "Energía"]])}</div>
        </div>
        <div class="snd-prop" data-prop="altura" role="radiogroup" aria-label="Altura de la nota">
          <div class="snd-prop-t" role="button" tabindex="0" aria-expanded="false">Altura</div>
          <div class="snd-chips">${chips("altura", [["E", "Energía"], ["vida", "Tiempo de vida"], ["z", "Altura Z"], ["r", "Radio r"]])}</div>
        </div>
        <div class="snd-prop" data-prop="escala" role="radiogroup" aria-label="Escala musical">
          <div class="snd-prop-t" role="button" tabindex="0" aria-expanded="false">Escala musical</div>
          <div class="snd-chips snd-escalas">${Object.keys(NOMBRE_ESCALA).map(id => `<label class="snd-chip snd-escala" title="${NOMBRE_ESCALA[id]}"><input class="snd-sr" type="radio" name="snd-escala" data-k="escala" value="${id}"${c.escala === id ? " checked" : ""} aria-label="${NOMBRE_ESCALA[id]}">${iconoEscala(id)}</label>`).join("")}</div>
          <div class="snd-escala-nom snd-solo-abierto">${NOMBRE_ESCALA[c.escala]}</div>
        </div>
        <div class="snd-props-pie">
          <button type="button" class="snd-i" aria-label="Correspondencias y equivalencias" aria-expanded="false" aria-haspopup="dialog" title="Correspondencias y equivalencias">i</button>
          <span class="snd-pie-chk"><label class="snd-chk"><input data-k="alturaLog" type="checkbox"${c.alturaLog ? " checked" : ""}> escala log₁₀</label>
          <label class="snd-chk"><input data-k="invertir" type="checkbox"${c.invertir ? " checked" : ""}> invertir (mayor = más grave)</label></span>
        </div>
      </div>
      <div class="hud-card glass-panel snd-card snd-pistas-card">
        <h3 class="snd-pistas-t snd-sr"></h3>
        <div class="snd-pistas"></div>
        <button class="snd-rec">Volver a los instrumentos recomendados</button>
      </div>
      <div class="snd-sel" hidden role="dialog" aria-modal="false" aria-labelledby="sndSelT">
        <div class="snd-sel-cab"><span id="sndSelT" class="snd-sel-t">Instrumento</span><button class="snd-sel-x" aria-label="Cerrar">✕</button></div>
        <div class="snd-sel-grid" role="listbox"></div>
        <div class="snd-sel-pie">
          <label class="snd-chk"><input type="checkbox" class="snd-sel-solo"> Solo esta pista</label>
          <label class="snd-sel-vol">Volumen <input type="range" min="0" max="1.5" step="0.05" class="snd-sel-gan"></label>
        </div>
      </div>`;

    // Cada propiedad (Intensidad, Altura, Escala musical) despliega solo sus opciones al pulsar su valor o título
    const props = raiz.querySelector(".snd-props");
    const cerrarProps = () => {
      props.querySelectorAll(".snd-prop.abierto").forEach(p => {
        p.classList.remove("abierto");
        p.querySelector(".snd-prop-t")?.setAttribute("aria-expanded", "false");
      });
    };
    const abrirProp = prop => {
      const yaAbierta = prop.classList.contains("abierto");
      cerrarProps();
      if (!yaAbierta) {
        prop.classList.add("abierto");
        prop.querySelector(".snd-prop-t")?.setAttribute("aria-expanded", "true");
      }
    };
    props.addEventListener("click", ev => {
      if (ev.target.tagName === "INPUT" && ev.detail > 0) return; // ignora el clic sintético del <label>
      const prop = ev.target.closest(".snd-prop[data-prop]");
      if (!prop) {
        cerrarProps();
        return;
      }
      const chip = ev.target.closest(".snd-chip");
      if (chip) {
        if (!prop.classList.contains("abierto")) {
          ev.preventDefault();
          abrirProp(prop);
        } else {
          setTimeout(cerrarProps, 0);
        }
        return;
      }
      if (ev.target.closest(".snd-prop-t")) {
        abrirProp(prop);
      }
    });
    props.addEventListener("keydown", ev => {
      const prop = ev.target.closest(".snd-prop[data-prop]");
      if (ev.key === "Escape" && prop?.classList.contains("abierto")) {
        ev.stopPropagation();
        cerrarProps();
        prop.querySelector(".snd-prop-t")?.focus();
        return;
      }
      if ((ev.key === "Enter" || ev.key === " ") && ev.target.classList.contains("snd-prop-t") && prop) {
        ev.preventDefault();
        abrirProp(prop);
      }
    });
    (this.op.contenedor || document.body).appendChild(raiz);
    // panel «Modo experimental»: aparte, a la izquierda, solo visible en modo Experimental
    const exp = this.expPanel = document.createElement("section");
    exp.id = "panelSonidoExp"; exp.className = "hud-card glass-panel snd snd-expl"; exp.hidden = !c.exp;
    exp.setAttribute("aria-label", "Sonido: modo experimental");
    exp.innerHTML = `<div class="snd-mapeo"></div>
      <div class="snd-part-sec">
        <hr class="snd-sep">
        <h3 class="snd-exp-t snd-part-t">Partitura</h3>
        <p class="snd-nota">Graba lo que suena y míralo en pentagramas (uno por pista) o descárgalo en MIDI. Mejor en fragmentos de 5–20 s o con «Vel» 0,25×.</p>
        <div class="snd-part-ctl"><button type="button" class="snd-grabar" aria-pressed="false">● Grabar</button>
          <span class="snd-part-estado" aria-live="polite">Sin grabación</span></div>
        <div class="snd-part-acc" hidden><button type="button" class="snd-part-ver">Ver partitura</button><button type="button" class="snd-part-midi">Descargar MIDI</button></div>
      </div>`;
    this.dibujarMapeo(chips);
    (this.op.contenedor || document.body).appendChild(exp);
    this.dibujarPistas();
    // botones «parlante» y «♪ Sonido»: bajo la barra del visor, a la derecha, encima del panel
    const cab = document.getElementById("topbar") || document.querySelector("#hudLayer header");
    const bt = this.botonPanel = document.createElement("button");
    bt.id = "btnSonido"; bt.type = "button"; bt.textContent = "♪ Sonido"; bt.title = "Panel de sonificación";
    // el panel se abre justo debajo de la barra superior (su alto cambia con el ancho de la ventana)
    const ubicarPanel = () => { if (cab) document.documentElement.style.setProperty("--snd-top", Math.round(cab.getBoundingClientRect().bottom + 8) + "px"); };
    window.addEventListener("resize", ubicarPanel);
    if (cab && window.ResizeObserver) new ResizeObserver(ubicarPanel).observe(cab);   // la barra cambia de alto al entrar/salir del domo
    ubicarPanel();
    const cerrarPanel = () => {
      if (raiz.hidden) return;
      raiz.hidden = true;
      bt.classList.remove("on");
      cerrarProps();
      this.cerrarSelector?.();
      this.cerrarInfo?.();
    };
    bt.onclick = () => {
      if (!raiz.hidden) {
        cerrarPanel();
      } else {
        raiz.hidden = false;
        bt.classList.add("on");
        ubicarPanel();
      }
    };
    document.addEventListener("pointerdown", ev => {
      if (raiz.hidden) return;
      if (
        ev.target.closest("#panelSonido .snd-card") ||
        ev.target.closest(".snd-barra") ||
        ev.target.closest(".snd-sel") ||
        ev.target.closest(".snd-info") ||
        // el panel experimental, la partitura, el interruptor de modo y el recorrido no cierran este panel
        ev.target.closest("#panelSonidoExp, .snd-partitura, .snd-modo, .tour-capa, .tour-ctl")
      ) {
        if (!ev.target.closest(".snd-props")) cerrarProps();
        return;
      }
      cerrarPanel();
    });

    const barra = this.barraEl = document.createElement("div");
    barra.className = "snd-barra"; barra.setAttribute("role", "group"); barra.setAttribute("aria-label", "Sonido");
    barra.appendChild(bt); document.body.appendChild(barra);
    this.prepararVolumen(barra, bt);
    // interruptor Aprendiz ↔ Experimental en la barra superior (fuera del panel), antes del parlante
    const modo = this.modoEl = document.createElement("button");
    modo.type = "button"; modo.className = "snd-modo"; modo.setAttribute("role", "switch"); modo.setAttribute("aria-checked", String(c.exp));
    modo.setAttribute("aria-label", "Modo experimental del sonido"); modo.title = "Aprendiz: ajustes de fábrica · Experimental: cambia cómo se traducen los datos";
    modo.innerHTML = `<span class="snd-modo-a">Aprendiz</span><span class="snd-modo-pista" aria-hidden="true"><span class="snd-modo-bola"></span></span><span class="snd-modo-b">Experimental</span>`;
    // esquina superior izquierda: primer elemento de la primera fila de la barra del visor
    const fila1 = cab && (cab.querySelector(".primary-row .brand-group") || cab.querySelector(".top-row") || cab);
    if (fila1) fila1.prepend(modo); else document.body.prepend(modo);
    this.prepararInfo();
    this.trasCambio = k => {                         // lo que hay que actualizar después de cambiar un ajuste
      if (k === "volumen" && this.master) this.master.gain.value = c.activo ? c.volumen : 0;
      if (k === "escala") { const n = raiz.querySelector(".snd-escala-nom"); if (n) n.textContent = NOMBRE_ESCALA[c.escala]; }
      if (k === "pistasPor") {
        this.dibujarPistas();
        if (this.ctx) this.pistasActuales().forEach(e => this.cargarInst(c.pistas[e].instrumento));
      }
      this.dibujarLeyenda();
    };
    const alCambiar = ev => {
      const t = ev.target;
      if (t.dataset.paso) return;                    // deslizadores por pasos: los maneja dibujarMapeo
      if (t.dataset.k) {
        const k = t.dataset.k; c[k] = t.type === "checkbox" ? t.checked : (t.type === "range" || "num" in t.dataset) ? +t.value : t.value;
        this.trasCambio(k);
        return;
      } else if (t.dataset.pk) {
        const p = c.pistas[t.dataset.e]; p[t.dataset.pk] = t.type === "checkbox" ? t.checked : +t.value;
      }
      this.dibujarLeyenda();
    };
    raiz.addEventListener("keydown", ev => {
      ev.stopPropagation();
      if (ev.key === "Escape") {
        if (props.querySelector(".snd-prop.abierto")) {
          cerrarProps();
        } else {
          cerrarPanel();
          bt.focus();
        }
      }
    });
    raiz.addEventListener("input", alCambiar); exp.addEventListener("input", alCambiar);
    raiz.addEventListener("change", alCambiar); exp.addEventListener("change", alCambiar);   // sin esto los cambios del panel no se aplican
    this.prepararPartitura(exp);
    exp.addEventListener("keydown", ev => ev.stopPropagation());
    // interruptor Aprendiz ↔ Experimental: en Aprendiz el sonido usa los ajustes de fábrica
    modo.addEventListener("keydown", ev => ev.stopPropagation());   // Espacio/Enter no llegan al visor
    modo.addEventListener("click", () => {
      c.exp = !c.exp;
      modo.setAttribute("aria-checked", String(c.exp));
      exp.hidden = !c.exp; ubicarPanel();
      document.body.classList.toggle("snd-exp", c.exp);         // resaltados del visor en morado (ajustes-visor.css)
      if (!c.exp) this.detenerGrabacion?.();
      this.dibujarPistas(); this.dibujarLeyenda();
      if (this.ctx) this.pistasActuales().forEach(e => this.cargarInst(c.pistas[e].instrumento));
    });
    // la tecla espacio del visor no debe saltar cuando se escribe en el buscador
    this.prepararSelector();
    this.dibujarLeyenda();
  }

  /* parlante + deslizador en la barra superior (fuera del panel), como el control de volumen de YouTube:
     clic en el parlante = activar / silenciar; deslizador = volumen (en 0 queda silenciado) */
  prepararVolumen(lugar, antesDe) {
    const c = this.cfg, w = this.volEl = document.createElement("div");
    w.className = "snd-vol"; w.setAttribute("role", "group"); w.setAttribute("aria-label", "Sonido de la cascada");
    w.innerHTML = `<button type="button" class="snd-vol-btn"></button>
      <input type="range" class="snd-vol-rng" min="0" max="1" step="0.02" aria-label="Volumen del sonido">`;
    const btn = w.querySelector(".snd-vol-btn"), rng = w.querySelector(".snd-vol-rng");
    const ICO = {
      mudo: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5 M21 9.5l-5 5"/>',
      bajo: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5"/>',
      alto: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5 M18 7a7 7 0 0 1 0 10"/>',
    };
    const pintar = () => {
      const mudo = !c.activo || c.volumen <= 0, nivel = mudo ? "mudo" : c.volumen < 0.5 ? "bajo" : "alto";
      btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[nivel]}</svg>`;
      btn.setAttribute("aria-label", mudo ? "Activar sonido" : "Silenciar sonido"); btn.title = mudo ? "Activar sonido" : "Silenciar sonido";
      btn.setAttribute("aria-pressed", String(!mudo)); w.classList.toggle("mudo", mudo);
      rng.value = mudo ? 0 : c.volumen; rng.style.setProperty("--v", (mudo ? 0 : c.volumen) * 100 + "%");
      rng.setAttribute("aria-valuetext", mudo ? "silenciado" : Math.round(c.volumen * 100) + " %");
      if (this.master) this.master.gain.value = mudo ? 0 : c.volumen;
    };
    this.fijarVolumen = v => { c.volumen = v; pintar(); };
    this.activarSonido = async () => { c.activo = true; if (c.volumen <= 0) c.volumen = 0.8; pintar(); await this.desbloquear(); pintar(); };
    btn.onclick = async () => {
      if (c.activo && c.volumen > 0) c.activo = false;
      else { c.activo = true; if (c.volumen <= 0) c.volumen = 0.8; pintar(); await this.desbloquear(); }
      pintar();
    };
    rng.addEventListener("input", async () => {
      const v = +rng.value;
      if (v > 0) { c.volumen = v; if (!c.activo) { c.activo = true; pintar(); await this.desbloquear(); } }
      else c.activo = false;
      pintar();
    });
    w.addEventListener("keydown", ev => ev.stopPropagation());   // flechas y espacio no mueven el visor
    if (lugar) lugar.insertBefore(w, antesDe); else document.body.appendChild(w);
    pintar();
  }

  /* ---------- panel «Ajusta el mapeo de datos» (modo Experimental) ----------
     Perillas para la duración (la mínima solo en sus valores discretos), botones para pistas y momento,
     deslizadores por pasos para agrupar, energía y curva, y «Restablecer valores de fábrica». */
  dibujarMapeo(chips = this._chips) {
    this._chips = chips;
    const c = this.cfg, cont = this.expPanel.querySelector(".snd-mapeo");
    const sMs = v => coma(v) + " s";
    const PASOS = {
      radio: { vals: RADIOS, fmt: v => (v ? v + " m" : "No"), nombre: "Agrupar en radio" },
      tolE: { vals: TOL_E, fmt: v => "×" + v, nombre: "Energía hasta" },
      expo: { vals: EXPONENTES, fmt: coma, nombre: "Curva de intensidad (exponente)" },
    };
    const PERILLAS = {
      durMax: { min: 0.3, max: 5, paso: 0.1, fmt: sMs, nombre: "Duración máxima" },
      durMin: { vals: DUR_MIN, fmt: sMs, nombre: "Duración mínima" },
    };
    const paso = k => { const d = PASOS[k], i = Math.max(0, d.vals.indexOf(c[k])), n = d.vals.length;
      return `<div class="snd-paso" style="--p:${(i / (n - 1)) * 100}%">
        <input type="range" min="0" max="${n - 1}" step="1" value="${i}" data-paso="${k}" aria-label="${d.nombre}" aria-valuetext="${d.fmt(c[k])}">
        <div class="snd-paso-et" style="grid-template-columns:repeat(${n},minmax(0,1fr))">${d.vals.map(v => `<span class="${v === FABRICA[k] ? "fab" : ""}${v === c[k] ? " act" : ""}">${d.fmt(v)}</span>`).join("")}</div>
      </div>`; };
    cont.innerHTML = `
      <h3 class="snd-mapeo-t">Ajusta el mapeo de datos</h3>
      <h4>1 · Duración de las notas</h4>
      <div class="snd-perillas">${Object.keys(PERILLAS).map(k => `<div class="snd-perilla" data-perilla="${k}" role="slider" tabindex="0" aria-label="${PERILLAS[k].nombre}"></div>`).join("")}</div>
      <h4>2 · Tipo de pistas</h4>
      <div class="snd-chips snd-chips-exp" role="radiogroup" aria-label="Tipo de pistas">${chips("pistasPor", [["tipo", "Tipo de partícula"], ["componente", "Componente"]])}</div>
      <h4>3 · Momento de las notas</h4>
      <div class="snd-chips snd-chips-exp" role="radiogroup" aria-label="Momento de las notas">${chips("momento", [["t0", "Posición inicial"], ["tf", "Posición final"]])}</div>
      <p class="snd-nota">Inicial: suena cuando la partícula nace (t₀). Final: cuando termina (t_f = t₀ + vida).</p>
      <h4>Agrupar en radio</h4>${paso("radio")}
      <h4>Energía hasta</h4>${paso("tolE")}
      <p class="snd-nota">Agrupar: las partículas del mismo tipo que aparecen dentro del radio, en el mismo cuadro y con energía parecida suenan como una sola nota, más intensa cuantas más sean (×1 + 0,35·log₂ n, máx. ×2,5).</p>
      <hr class="snd-sep">
      <h4>Curva de intensidad</h4>${paso("expo")}
      <button type="button" class="snd-restablecer">Restablecer valores de fábrica</button>`;

    // perillas: arco de 270°, se giran arrastrando, con la rueda o con las flechas del teclado
    const A0 = -135, A1 = 135, R0 = 30;
    const punto = (a, r = R0) => { const t = a * Math.PI / 180; return [40 + r * Math.sin(t), 40 - r * Math.cos(t)]; };
    const arco = (a, b) => { const [x0, y0] = punto(a), [x1, y1] = punto(b); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${R0} ${R0} 0 ${b - a > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
    const fraccion = (d, v) => d.vals ? Math.max(0, d.vals.indexOf(v)) / (d.vals.length - 1) : (v - d.min) / (d.max - d.min);
    const desdeFraccion = (d, f) => { f = Math.min(1, Math.max(0, f));
      if (d.vals) return d.vals[Math.round(f * (d.vals.length - 1))];
      return +(Math.round((d.min + f * (d.max - d.min)) / d.paso) * d.paso).toFixed(2); };
    const pintar = el => {
      const k = el.dataset.perilla, d = PERILLAS[k], f = fraccion(d, c[k]), a = A0 + f * (A1 - A0), [nx, ny] = punto(a, 17);
      const marcas = d.vals ? d.vals.map((v, i) => { const am = A0 + (i / (d.vals.length - 1)) * (A1 - A0), [x0, y0] = punto(am, 35), [x1, y1] = punto(am, 39);
        return `<line class="marca${v === c[k] ? " act" : ""}" x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}"/>`; }).join("") : "";
      const ext = d.vals ? [d.vals[0], d.vals[d.vals.length - 1]] : [d.min, d.max];
      el.innerHTML = `<svg viewBox="0 0 80 80" aria-hidden="true"><path class="pista" d="${arco(A0, A1)}"/>${f > 0.001 ? `<path class="valor" d="${arco(A0, a)}"/>` : ""}${marcas}
          <circle class="centro" cx="40" cy="40" r="21"/><line class="aguja" x1="40" y1="40" x2="${nx.toFixed(2)}" y2="${ny.toFixed(2)}"/></svg>
        <span class="snd-perilla-ext"><span>${d.fmt(ext[0])}</span><span>${d.fmt(ext[1])}</span></span>
        <b class="snd-perilla-v">${d.fmt(c[k])}</b><span class="snd-perilla-n">${d.nombre}</span>`;
      el.setAttribute("aria-valuetext", d.fmt(c[k]) + (c[k] === FABRICA[k] ? " (fábrica)" : ""));
      el.setAttribute("aria-valuenow", String(c[k])); el.setAttribute("aria-valuemin", String(ext[0])); el.setAttribute("aria-valuemax", String(ext[1]));
    };
    const fijar = (el, v) => { const k = el.dataset.perilla; if (v === c[k]) return; c[k] = v; pintar(el); this.trasCambio(k); };
    cont.querySelectorAll("[data-perilla]").forEach(el => {
      const d = PERILLAS[el.dataset.perilla]; pintar(el);
      const desdePuntero = ev => { const r = el.querySelector("svg").getBoundingClientRect();
        let a = Math.atan2(ev.clientX - (r.left + r.width / 2), -(ev.clientY - (r.top + r.height / 2))) * 180 / Math.PI;
        if (a > A1 && a <= 180) a = A1; if (a < A0 && a >= -180) a = A0;
        fijar(el, desdeFraccion(d, (a - A0) / (A1 - A0))); };
      el.addEventListener("pointerdown", ev => { el.setPointerCapture(ev.pointerId); el.focus(); desdePuntero(ev); });
      el.addEventListener("pointermove", ev => { if (el.hasPointerCapture(ev.pointerId)) desdePuntero(ev); });
      const mover = s => { const k = el.dataset.perilla;
        if (d.vals) { const i = Math.max(0, d.vals.indexOf(c[k])); fijar(el, d.vals[Math.min(d.vals.length - 1, Math.max(0, i + s))]); }
        else fijar(el, +Math.min(d.max, Math.max(d.min, c[k] + s * d.paso)).toFixed(2)); };
      el.addEventListener("wheel", ev => { ev.preventDefault(); mover(ev.deltaY < 0 ? 1 : -1); }, { passive: false });
      el.addEventListener("keydown", ev => {
        const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[ev.key];
        if (s) { ev.preventDefault(); mover(s); }
        else if (ev.key === "Home") { ev.preventDefault(); fijar(el, d.vals ? d.vals[0] : d.min); }
        else if (ev.key === "End") { ev.preventDefault(); fijar(el, d.vals ? d.vals[d.vals.length - 1] : d.max); }
      });
    });
    // deslizadores por pasos: solo los valores permitidos
    cont.querySelectorAll("[data-paso]").forEach(inp => inp.addEventListener("input", () => {
      const k = inp.dataset.paso, d = PASOS[k], v = d.vals[+inp.value], caja = inp.closest(".snd-paso");
      c[k] = v; caja.style.setProperty("--p", (+inp.value / (d.vals.length - 1)) * 100 + "%");
      inp.setAttribute("aria-valuetext", d.fmt(v));
      caja.querySelectorAll(".snd-paso-et span").forEach((sp, i) => sp.classList.toggle("act", i === +inp.value));
      this.trasCambio(k);
    }));
    cont.querySelector(".snd-restablecer").addEventListener("click", () => {
      const antes = c.pistasPor;
      Object.assign(c, FABRICA);
      const r = this.raiz.querySelector(`input[data-k="duracionNota"][value="${c.duracionNota}"]`); if (r) r.checked = true;
      this.dibujarMapeo();
      if (antes !== c.pistasPor) this.trasCambio("pistasPor"); else this.trasCambio("todo");
      this.expPanel.querySelector(".snd-restablecer")?.focus();
    });
  }

  /* ---------- partitura (modo Experimental): grabar lo que suena, verlo en pentagramas, descargar MIDI ---------- */
  prepararPartitura(exp) {
    const bG = exp.querySelector(".snd-grabar"), est = exp.querySelector(".snd-part-estado"), acc = exp.querySelector(".snd-part-acc");
    const LIMITE_S = 60, LIMITE_N = 3000;
    let reloj = null;
    const mmss = s => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
    const resumen = g => { const ps = new Set(g.notas.map(n => n.pista)).size; return `${g.notas.length} notas · ${ps} ${ps === 1 ? "pista" : "pistas"} · ${(g.dur).toFixed(1).replace(".", ",")} s`; };
    const detener = () => {
      const g = this.grab; if (!g) return;
      this.grab = null; clearInterval(reloj);
      g.dur = Math.max(0, ...g.notas.map(n => n.t + n.dur));
      bG.textContent = "● Grabar"; bG.setAttribute("aria-pressed", "false"); bG.classList.remove("rec");
      if (g.notas.length) { this.grabacion = g; est.textContent = resumen(g); acc.hidden = false; }
      else { est.textContent = "No sonó ninguna nota: dale a Reproducir en el visor"; }
    };
    bG.addEventListener("click", async () => {
      if (this.grab) return detener();
      await this.activarSonido?.();
      if (!this.ctx) { est.textContent = "Activa el sonido con el parlante de la barra"; return; }
      this.grab = { inicio: performance.now() / 1000, notas: [], escala: this.cfg.escala, titulo: this.cas.filter(Boolean).map(c => c.d.label).join(" vs ") || "Cascada" };
      bG.textContent = "■ Detener"; bG.setAttribute("aria-pressed", "true"); bG.classList.add("rec"); acc.hidden = true;
      const ini = performance.now();
      reloj = setInterval(() => {
        const s = (performance.now() - ini) / 1000, n = this.grab ? this.grab.notas.length : 0;
        est.textContent = `● ${mmss(s)} · ${n} notas`;
        if (s >= LIMITE_S || n >= LIMITE_N) detener();
      }, 250);
    });
    exp.querySelector(".snd-part-ver").addEventListener("click", () => this.verPartitura());
    exp.querySelector(".snd-part-midi").addEventListener("click", () => this.bajarMIDI());
    this.detenerGrabacion = detener;
  }

  pistasDeGrabacion(g) {
    const ids = [...ESPECIES, ...COMPONENTES].filter(id => g.notas.some(n => n.pista === id));
    return ids.map(id => ({ id, nombre: NOMBRES[id], perc: g.notas.some(n => n.pista === id && n.perc) }));
  }

  nombreArchivo(ext) { const g = this.grabacion; return `partitura_${(g.titulo || "cascada").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "_").replace(/^_|_$/g, "").toLowerCase()}.${ext}`; }
  bajarMIDI() { const g = this.grabacion; if (g) descargar(this.nombreArchivo("mid"), aMIDI(g.notas, this.pistasDeGrabacion(g)), "audio/midi"); }

  async verPartitura() {
    const g = this.grabacion; if (!g) return;
    let v = this.partituraEl;
    if (!v) {
      v = this.partituraEl = document.createElement("div");
      v.className = "snd-partitura"; v.hidden = true; v.setAttribute("role", "dialog"); v.setAttribute("aria-modal", "true"); v.setAttribute("aria-labelledby", "sndPartT");
      v.innerHTML = `<div class="snd-part-caja">
          <div class="snd-part-cab"><b id="sndPartT">Partitura</b>
            <span class="snd-part-botones"><button type="button" class="snd-part-midi2">Descargar MIDI</button><button type="button" class="snd-part-abc">Descargar ABC</button><button type="button" class="snd-part-x" aria-label="Cerrar">✕</button></span></div>
          <p class="snd-part-info"></p>
          <div class="snd-part-papel"><div class="snd-part-svg"></div></div>
        </div>`;
      document.body.appendChild(v);
      const cerrar = () => { v.hidden = true; this.expPanel?.querySelector(".snd-part-ver")?.focus(); };
      v.querySelector(".snd-part-x").onclick = cerrar;
      v.addEventListener("click", ev => { if (ev.target === v) cerrar(); });
      v.addEventListener("keydown", ev => { ev.stopPropagation(); if (ev.key === "Escape") cerrar(); });
      v.querySelector(".snd-part-midi2").onclick = () => this.bajarMIDI();
      v.querySelector(".snd-part-abc").onclick = () => { if (this.abc) descargar(this.nombreArchivo("abc"), this.abc, "text/plain;charset=utf-8"); };
    }
    const pistas = this.pistasDeGrabacion(g);
    this.abc = aABC(g.notas, pistas, `Cascada ${g.titulo}`);
    v.querySelector("#sndPartT").textContent = `Partitura · ${g.titulo}`;
    v.querySelector(".snd-part-info").textContent =
      `${g.notas.length} notas en ${pistas.length} ${pistas.length === 1 ? "pista" : "pistas"}, ${g.dur.toFixed(1).replace(".", ",")} s. ` +
      `Aproximación para leer: ritmo ajustado a semicorcheas (negra = ${TEMPO}), alturas al semitono${g.escala === "continua" ? " (la escala continua suena entre semitonos)" : ""}, ` +
      `máx. ${MAX_ACORDE} notas simultáneas por pista. El MIDI guarda los tiempos y duraciones exactos.`;
    v.hidden = false; v.querySelector(".snd-part-x").focus();
    const svg = v.querySelector(".snd-part-svg"); svg.textContent = "Dibujando…";
    try {
      const ABCJS = await cargarAbcjs(this.base);
      svg.textContent = "";
      ABCJS.renderAbc(svg, this.abc, { responsive: "resize", add_classes: true, paddingtop: 8, paddingbottom: 8,
        wrap: { minSpacing: 1.6, maxSpacing: 2.8, preferredMeasuresPerLine: 4 }, staffwidth: 1000 });
    } catch (e) { svg.textContent = "No se pudo dibujar la partitura (" + e.message + "). El MIDI sí se puede descargar."; }
  }

  /* ventana flotante «i»: correspondencias y equivalencias, junto al panel */
  prepararInfo() {
    const r = this.raiz, bi = r.querySelector(".snd-i"), info = this.info = document.createElement("div");
    info.className = "snd-info"; info.hidden = true; info.setAttribute("role", "dialog"); info.setAttribute("aria-labelledby", "sndInfoT");
    info.innerHTML = `<div class="snd-sel-cab"><span id="sndInfoT">Correspondencias</span><button type="button" class="snd-sel-x snd-info-x" aria-label="Cerrar">✕</button></div><div class="snd-ley"></div>`;
    document.body.appendChild(info);
    const ubicar = () => {
      if (info.hidden) return;
      const a = r.getBoundingClientRect(), b = bi.getBoundingClientRect(), w = info.offsetWidth, h = info.offsetHeight, m = 8;
      let x = a.left - w - 10; if (x < m) x = Math.max(m, window.innerWidth - w - m);
      info.style.left = x + "px"; info.style.top = Math.min(Math.max(m, b.top - 6), window.innerHeight - h - m) + "px";
    };
    const cerrar = () => { if (info.hidden) return; info.hidden = true; bi.setAttribute("aria-expanded", "false"); bi.classList.remove("on"); };
    const abrir = () => { this.cerrarSelector?.(); info.hidden = false; bi.setAttribute("aria-expanded", "true"); bi.classList.add("on"); this.dibujarLeyenda(); ubicar(); info.querySelector(".snd-info-x").focus(); };
    bi.addEventListener("click", () => info.hidden ? abrir() : cerrar());
    info.querySelector(".snd-info-x").addEventListener("click", () => { cerrar(); bi.focus(); });
    info.addEventListener("keydown", ev => { ev.stopPropagation(); if (ev.key === "Escape") { cerrar(); bi.focus(); } });
    document.addEventListener("pointerdown", ev => { if (!info.hidden && !info.contains(ev.target) && !ev.target.closest(".snd-i")) cerrar(); });
    window.addEventListener("resize", ubicar);
    this.cerrarInfo = cerrar;
  }

  /* pistas: una por tipo de partícula o una por componente (modo experimental) */
  dibujarPistas() {
    if (!this.raiz) return;                         // el panel aún no está listo (instrumentos cargando)
    const c = this.cfg, cont = this.raiz.querySelector(".snd-pistas"), porComp = this.ef().pistasPor === "componente";
    this.raiz.querySelector(".snd-pistas-t").textContent = porComp ? "Pistas: instrumento por componente" : "Pistas: instrumento por tipo de partícula";
    const solo = this.pistasActuales().some(x => c.pistas[x].solo);
    cont.innerHTML = this.pistasActuales().map(e => {
      const p = c.pistas[e], m = this.inst.get(p.instrumento), suena = p.activa && (!solo || p.solo);
      const col = this.colorDe(e);
      return `<div class="snd-pista${p.activa ? "" : " off"}${p.solo ? " solo" : ""}${suena ? "" : " muda"}" style="--c:${col};--t:${tintaSobre(col)};--ci:${legible(col)}">
          <button class="snd-ico" data-e="${e}" title="${esc(m.nombre)}" aria-label="${esc(NOMBRES[e])}: ${esc(m.nombre)}. Cambiar instrumento" aria-haspopup="dialog">${icono(p.instrumento)}</button>
          <button class="snd-tipo" data-e="${e}" aria-pressed="${p.activa}" title="${p.activa ? "Silenciar" : "Activar"} ${esc(NOMBRES[e])}">
            <span>${NOMBRES[e]}</span>${p.solo ? '<small>solo</small>' : ""}</button>
        </div>`; }).join("");
  }

  /* selector de instrumento: rejilla de íconos junto a la pista; elegir uno lo hace sonar como muestra */
  prepararSelector() {
    const r = this.raiz, sel = r.querySelector(".snd-sel"), grid = sel.querySelector(".snd-sel-grid");
    const soloEl = sel.querySelector(".snd-sel-solo"), ganEl = sel.querySelector(".snd-sel-gan");
    // la misma lista, en el mismo orden, para todas las pistas: los 6 recomendados y los 20 elegibles
    const RECOMENDADOS = ["gamma", "electron", "positron", "muon", "hadron", "em"];
    const todos = () => [...RECOMENDADOS.filter(id => this.inst.has(id)).map(id => this.inst.get(id)), ...[...this.inst.values()].filter(m => m.id.startsWith("ins:"))];
    let esp = null, origen = null;
    const pintar = () => {
      const p = this.cfg.pistas[esp], actual = p.instrumento;
      const opciones = todos();
      grid.innerHTML = opciones.map(m => `<button class="snd-sel-op${m.id === actual ? " act" : ""}" role="option" aria-selected="${m.id === actual}" data-usar="${esc(m.id)}" title="${esc(m.nombre)}">
          ${icono(m.id)}<span>${esc(m.nombre)}</span>${m.id === p.recomendado ? "<small>recomendado</small>" : ""}</button>`).join("");
      soloEl.checked = p.solo; ganEl.value = p.gan;
    };
    const ubicar = () => {
      if (sel.hidden || !origen) return;
      const a = origen.getBoundingClientRect(), w = sel.offsetWidth, h = sel.offsetHeight, m = 8;
      let x = a.left - w - 10; if (x < m) x = Math.min(window.innerWidth - w - m, a.right + 10);
      let y = Math.min(Math.max(m, a.top - 12), window.innerHeight - h - m);
      sel.style.left = Math.max(m, x) + "px"; sel.style.top = Math.max(m, y) + "px";
    };
    const abrir = b => {
      this.cerrarInfo?.(); esp = b.dataset.e; origen = b;
      sel.querySelector(".snd-sel-t").textContent = "Instrumento · " + NOMBRES[esp];
      sel.style.setProperty("--c", this.colorDe(esp)); sel.style.setProperty("--ci", legible(this.colorDe(esp)));
      sel.hidden = false; pintar(); ubicar();
      (grid.querySelector(".act") || grid.querySelector("button")).focus();
    };
    const cerrar = () => { if (sel.hidden) return; sel.hidden = true; if (origen) origen.focus(); };
    // la ventana va directo en <body> para poder salir del panel (queda a su izquierda, junto a la pista)
    document.body.appendChild(sel);
    window.addEventListener("resize", ubicar);
    r.addEventListener("scroll", ubicar);
    const manejar = async ev => {
      const b = ev.target.closest("button"); if (!b) return;
      if (b.classList.contains("snd-ico")) { if (!sel.hidden && esp === b.dataset.e) cerrar(); else abrir(b); }
      else if (b.classList.contains("snd-tipo")) {
        const p = this.cfg.pistas[b.dataset.e]; p.activa = !p.activa; this.dibujarPistas(); this.dibujarLeyenda();
        r.querySelector(`.snd-tipo[data-e="${b.dataset.e}"]`).focus();
      }
      else if (b.classList.contains("snd-sel-x")) cerrar();
      else if (b.classList.contains("snd-rec")) { for (const e of this.pistasActuales()) await this.cambiarInstrumento(e, this.cfg.pistas[e].recomendado); if (!sel.hidden) pintar(); }
      else if (b.dataset.usar) {
        await this.cambiarInstrumento(esp, b.dataset.usar); pintar();
        grid.querySelector(".act")?.focus();
        this.probar(b.dataset.usar);                       // se escucha al elegirlo
      }
    };
    r.addEventListener("click", manejar); sel.addEventListener("click", manejar);
    soloEl.addEventListener("change", () => { this.cfg.pistas[esp].solo = soloEl.checked; this.dibujarPistas(); this.dibujarLeyenda(); });
    ganEl.addEventListener("input", () => { this.cfg.pistas[esp].gan = +ganEl.value; });
    sel.addEventListener("keydown", ev => {
      ev.stopPropagation();                               // las teclas del visor (espacio, WASD) no actúan aquí
      if (ev.key === "Escape") { cerrar(); return; }
      const ops = [...grid.querySelectorAll("button")], i = ops.indexOf(document.activeElement);
      const paso = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 4, ArrowUp: -4 }[ev.key];
      if (paso && i >= 0) { ev.preventDefault(); ops[Math.min(ops.length - 1, Math.max(0, i + paso))].focus(); }
    });
    document.addEventListener("pointerdown", ev => { if (!sel.hidden && !sel.contains(ev.target) && !ev.target.closest(".snd-ico")) cerrar(); });
    this.cerrarSelector = cerrar;
    this.recolorear = () => { if (!sel.hidden && esp) { sel.style.setProperty("--c", this.colorDe(esp)); sel.style.setProperty("--ci", legible(this.colorDe(esp))); } };
  }

  /* qué le pasa a una partícula de 0,01, 1 y 100 GeV con el mapeo actual (rango común de las cascadas cargadas) */
  equivalencias() {
    const c = this.ef(), R = this.rangos, usaE = c.intensidad === "E" || c.altura === "E";
    if (!R || !usaE) return "";
    const filas = [0.01, 1, 100].map(E => {
      const p = { E }, u = this.norm(p, "E"), uA = this.norm(p, "E", !c.alturaLog), fuera = Math.log10(E) < R.E.lo ? " (bajo el mínimo)" : Math.log10(E) > R.E.hi ? " (sobre el máximo)" : "";
      const vol = c.intensidad === "E" ? `${Math.round(volumenDe(u, c.expo) * 100)} % (${dB(volumenDe(u, c.expo))} dB)` : "—";
      const ua = c.invertir ? 1 - uA : uA;
      const notas = c.altura === "E" ? this.pistasActuales().filter(e => (this.inst.get(c.pistas[e].instrumento) || {}).tipo === "sampler")
        .map(e => `${CORTO[e]} ${nombreNota(this.alturaMidi(ua, c.pistas[e]))}`).join(" · ") : "—";
      return `<tr><th>${fmt(E)} GeV</th><td>${Math.round(u * 100)} %${fuera}</td><td>${vol}</td><td>${notas}</td></tr>`;
    }).join("");
    return `<h3>Equivalencias de energía</h3>
      <table class="snd-eq"><thead><tr><th>Energía</th><th>Posición en el rango</th><th>Volumen</th><th>Nota por tipo</th></tr></thead><tbody>${filas}</tbody></table>
      <p class="snd-nota">Escala log₁₀: cada ×10 de energía avanza lo mismo. Volumen = 0,1 + 0,9·u<sup>${coma(c.expo)}</sup> (u = posición en el rango), relativo al máximo; el dB real depende de tu equipo.</p>`;
  }

  leyendaSiCambio() {
    const firma = this.cas.map(c => c ? c.d.label : "-").join("|");
    if (firma !== this.firma) {
      this.firma = firma; if (!this.rangos && this.cas.some(Boolean)) this.calcularRangos();
      this.calcularMedianas(); if (this.modoColor === "energy") this.dibujarPistas();
      this.dibujarLeyenda();
    }
  }

  dibujarLeyenda() {
    const el = this.info && this.info.querySelector(".snd-ley"); if (!el) return;
    const c = this.ef(), R = this.rangos;
    const rng = v => !R ? "—" : R[v].log ? `${fmt(10 ** R[v].lo)} → ${fmt(10 ** R[v].hi)} ${UNID[v]}` : `${fmt(R[v].lo)} → ${fmt(R[v].hi)} ${UNID[v]}`;
    const datos = this.cas.filter(Boolean).map((x, i) => `${this.cas[1] ? "AB"[i] + ": " : ""}${x.datos.P.length.toLocaleString("es")} partículas de ${x.datos.segmentos.toLocaleString("es")} pasos`).join(" · ");
    el.innerHTML = `
      <p><b>Intensidad</b> ← ${c.intensidad === "const" ? "constante" : `${VARS[c.intensidad].toLowerCase()}: ${rng(c.intensidad)}`}</p>
      <p><b>Momento</b> ← ${c.momento === "tf" ? "muerte de la partícula, t_f = t₀ + vida" : "nacimiento de la partícula, t₀"} (µs del visor)</p>
      <p><b>Duración</b> ← ${c.duracionNota === "const" ? `constante: ${coma(+((c.durMin + c.durMax) / 2).toFixed(2))} s a 1×` : `${c.duracionNota === "E" ? "energía" : "tiempo de vida"}: ${rng(c.duracionNota === "E" ? "E" : "vida")} = ${coma(c.durMin)} → ${coma(c.durMax)} s a 1×`}</p>
      <p><b>Altura</b> ← ${VARS[c.altura].toLowerCase()}${c.alturaLog ? " (log)" : ""}: ${rng(c.altura)} = ${c.invertir ? "agudo → grave" : "grave → agudo"}</p>
      ${this.equivalencias()}
      ${c.radio > 0 ? `<p><b>Cantidad</b> ← grupos de partículas del mismo tipo a menos de ${c.radio} m y energía hasta ×${c.tolE} menor; volumen × (1 + 0,35·log₂ n)</p>` : `<p><b>Cantidad</b> ← hasta ${c.densidad} notas/s por pista, primero las más energéticas</p>`}
      <p><b>Instrumentos</b>: ${this.pistasActuales().map(e => `${NOMBRES[e].split(" ")[c.pistasPor === "componente" ? 1 : 0].toLowerCase()} = ${esc(this.inst.get(c.pistas[e].instrumento).nombre)}${this.inst.get(c.pistas[e].instrumento).tipo === "sampler" ? ` (${nombreNota(c.pistas[e].min)}–${nombreNota(c.pistas[e].max)})` : ""}`).join(" · ")}</p>
      ${datos ? `<p class="snd-nota">${datos}. La primaria no suena: recorre decenas de km antes de la primera interacción.</p>` : ""}`;
  }
}
