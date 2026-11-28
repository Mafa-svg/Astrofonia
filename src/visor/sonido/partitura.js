/* Partitura de lo que sonó (modo Experimental).
 *
 * El sonificador guarda cada nota que suena mientras se graba: { t (s desde el inicio), midi, vel (0…1),
 * dur (s), pista, inst, perc }. Con eso:
 *   - aABC()  escribe la partitura en notación ABC (un pentagrama por pista) para dibujarla con abcjs;
 *   - aMIDI() escribe un archivo MIDI (un canal por pista) con los tiempos y duraciones EXACTOS.
 *
 * La partitura es una aproximación legible: el ritmo se ajusta a semicorcheas (a TEMPO negras por minuto),
 * las alturas se redondean al semitono y en cada instante se escriben como máximo MAX_ACORDE notas por pista
 * (las de mayor intensidad). El MIDI no se ajusta: guarda lo que sonó tal cual.
 */
export const TEMPO = 120;                 // negras por minuto: 1 semicorchea = 0,125 s
export const MAX_ACORDE = 4;
const SEMI = 60 / TEMPO / 4;              // s por semicorchea
const COMPAS = 16;                        // semicorcheas por compás (4/4)

/* nota MIDI → ABC (C4 = 60 = «C», C5 = «c»; alteraciones con sostenido) */
function abcNota(m) {
  m = Math.round(m);
  const nombres = ["C", "^C", "D", "^D", "E", "F", "^F", "G", "^G", "A", "^A", "B"];
  const n = nombres[((m % 12) + 12) % 12], oct = Math.floor(m / 12) - 1;
  const letra = n.slice(-1), acc = n.length > 1 ? n[0] : "";
  if (oct >= 5) return acc + letra.toLowerCase() + "'".repeat(oct - 5);
  return acc + letra + ",".repeat(4 - oct);
}

/* duración en semicorcheas → sufijo ABC con L:1/16 (1 → "", 2 → "2", …) */
const largo = n => (n === 1 ? "" : String(n));

/* convierte la lista de eventos (cada uno: acorde o silencio, con su largo) en compases, partiendo con ligaduras */
function enCompases(eventos) {
  let pos = 0, out = "";
  for (const ev of eventos) {
    let resto = ev.n;
    while (resto > 0) {
      const cabe = Math.min(resto, COMPAS - (pos % COMPAS));
      const ligar = ev.notas && resto > cabe;
      out += (ev.notas ? (ev.notas.length > 1 ? `[${ev.notas.join("")}]` : ev.notas[0]) : "z") + largo(cabe) + (ligar ? "-" : "") + " ";
      pos += cabe; resto -= cabe;
      if (pos % COMPAS === 0) out += "| ";
    }
  }
  if (pos % COMPAS) out += "z" + largo(COMPAS - (pos % COMPAS)) + " | ";   // completa el último compás
  return out.replace(/\| $/, "|]");
}

/**
 * @param notas  eventos grabados
 * @param pistas [{ id, nombre, perc }] en el orden del panel
 */
export function aABC(notas, pistas, titulo = "Cascada") {
  const fin = Math.max(SEMI, ...notas.map(n => n.t + n.dur));
  const total = Math.ceil(fin / SEMI / COMPAS) * COMPAS;
  const voces = [];
  for (const p of pistas) {
    const mias = notas.filter(n => n.pista === p.id);
    if (!mias.length) continue;
    // agrupa por casilla de semicorchea; en cada casilla, hasta MAX_ACORDE notas (las más intensas)
    const casillas = new Map();
    for (const n of mias) { const k = Math.round(n.t / SEMI); (casillas.get(k) || casillas.set(k, []).get(k)).push(n); }
    const ks = [...casillas.keys()].sort((a, b) => a - b);
    const eventos = []; let pos = 0, graves = 0, cuantas = 0;
    ks.forEach((k, i) => {
      if (k < pos) return;
      if (k > pos) eventos.push({ n: k - pos });                                 // silencio
      const grupo = casillas.get(k).sort((a, b) => b.vel - a.vel).slice(0, MAX_ACORDE);
      const sig = i + 1 < ks.length ? ks[i + 1] : total;
      const dur = Math.max(1, Math.min(sig - k, Math.round(Math.max(...grupo.map(n => n.dur)) / SEMI) || 1));
      const alturas = p.perc ? ["C"] : [...new Set(grupo.map(n => Math.round(n.midi)))].sort((a, b) => a - b).map(abcNota);
      for (const n of grupo) if (!p.perc) { graves += n.midi < 60 ? 1 : 0; cuantas++; }
      eventos.push({ n: dur, notas: alturas }); pos = k + dur;
    });
    if (pos < total) eventos.push({ n: total - pos });
    const clave = p.perc ? "perc" : graves > cuantas / 2 ? "bass" : "treble";
    voces.push(`V:${p.id} clef=${clave} name="${p.nombre.replace(/"/g, "")}"\n${enCompases(eventos)}`);
  }
  return `X:1\nT:${titulo.replace(/\n/g, " ")}\nM:4/4\nL:1/16\nQ:1/4=${TEMPO}\n%%score ${voces.map(v => v.slice(2, v.indexOf(" "))).join(" ")}\nK:C\n${voces.join("\n")}\n`;
}

/* ---------- MIDI (formato 1, un canal por pista, tiempos exactos) ---------- */
// programas General MIDI aproximados para cada instrumento del panel
const PROGRAMA = {
  gamma: 98, electron: 108, positron: 10, muon: 89, em: 0,
  "ins:piano": 0, "ins:bass-electric": 33, "ins:bassoon": 70, "ins:cello": 42, "ins:clarinet": 71, "ins:contrabass": 43,
  "ins:flute": 73, "ins:french-horn": 60, "ins:guitar-acoustic": 25, "ins:guitar-electric": 27, "ins:guitar-nylon": 24,
  "ins:harmonium": 20, "ins:harp": 46, "ins:organ": 19, "ins:saxophone": 65, "ins:trombone": 57, "ins:trumpet": 56,
  "ins:tuba": 58, "ins:violin": 40, "ins:xylophone": 13,
};
const PPQ = 480, TICKS_S = PPQ * TEMPO / 60;
const vlq = n => { const b = [n & 0x7f]; while ((n >>= 7)) b.unshift((n & 0x7f) | 0x80); return b; };
const u32 = n => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
/* los nombres de pista del MIDI van en ASCII (muchos programas no leen UTF-8 ahí) */
const ascii = s => s.replace(/γ/g, "gamma").replace(/μ/g, "mu").replace(/±/g, "+-").replace(/⁻/g, "-").replace(/⁺/g, "+")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7e]/g, "");
const texto = s => [...new TextEncoder().encode(ascii(s))];

export function aMIDI(notas, pistas) {
  const pistasConNotas = pistas.filter(p => notas.some(n => n.pista === p.id));
  const trozos = [];
  // pista 0: tempo y compás
  const us = Math.round(60e6 / TEMPO);
  const p0 = [0, 0xff, 0x51, 3, (us >> 16) & 255, (us >> 8) & 255, us & 255, 0, 0xff, 0x58, 4, 4, 2, 24, 8, 0, 0xff, 0x2f, 0];
  trozos.push(p0);
  let canal = 0;
  for (const p of pistasConNotas) {
    let ch; if (p.perc) ch = 9; else { if (canal === 9) canal++; ch = Math.min(15, canal++); }   // canal 10 = percusión
    const ev = [];
    const mias = notas.filter(n => n.pista === p.id);
    const prog = PROGRAMA[mias[0].inst] ?? 0;
    for (const n of mias) {
      const nota = p.perc ? 64 : Math.max(0, Math.min(127, Math.round(n.midi)));
      const vel = Math.max(1, Math.min(127, Math.round(n.vel * 127)));
      const a = Math.round(n.t * TICKS_S), b = Math.max(a + 1, Math.round((n.t + n.dur) * TICKS_S));
      ev.push([a, 1, [0x90 | ch, nota, vel]], [b, 0, [0x80 | ch, nota, 0]]);
    }
    ev.sort((x, y) => x[0] - y[0] || x[1] - y[1]);          // en el mismo tick, primero los apagados
    const nombre = texto(p.nombre);
    const datos = [0, 0xff, 0x03, ...vlq(nombre.length), ...nombre];
    if (!p.perc) datos.push(0, 0xc0 | ch, prog);
    let ant = 0;
    for (const [t, , m] of ev) { datos.push(...vlq(t - ant), ...m); ant = t; }
    datos.push(0, 0xff, 0x2f, 0);
    trozos.push(datos);
  }
  const bytes = [0x4d, 0x54, 0x68, 0x64, ...u32(6), 0, 1, (trozos.length >> 8) & 255, trozos.length & 255, (PPQ >> 8) & 255, PPQ & 255];
  for (const t of trozos) bytes.push(0x4d, 0x54, 0x72, 0x6b, ...u32(t.length), ...t);
  return new Uint8Array(bytes);
}

/* abcjs se carga solo cuando se abre la partitura (vendor/abcjs, licencia MIT) */
let carga = null;
export function cargarAbcjs(base) {
  if (window.ABCJS) return Promise.resolve(window.ABCJS);
  return carga = carga || new Promise((ok, mal) => {
    const s = document.createElement("script");
    s.src = base + "vendor/abcjs/abcjs-basic-min.js";
    s.onload = () => ok(window.ABCJS); s.onerror = () => { carga = null; mal(new Error("no se pudo cargar abcjs")); };
    document.head.appendChild(s);
  });
}

export function descargar(nombre, datos, tipo) {
  const url = URL.createObjectURL(new Blob([datos], { type: tipo }));
  const a = document.createElement("a"); a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
