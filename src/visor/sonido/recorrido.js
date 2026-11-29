/* Recorrido inicial (Modo Aprendiz): aparece al abrir la página, antes de explorar libremente.
 *
 * Narrativa en 10 escenas (los textos están en `escenas`, más abajo; se pueden editar a mano):
 *   1 Lo que no vemos · 2 El primer golpe de batuta · 3 Astrofonía · 4 Las secciones de la orquesta ·
 *   5 Cómo se lee la partitura · 6 El tempo · 7 La obra completa (▶) · 8 Sección por sección (▶ ▶ ▶) ·
 *   9 Distintos compositores (elige dos y compáralos) · 10 Nota al pie
 *   → La interfaz (globos uno a uno) → ¿Repetir? (Sí → 1 · Recorrido 3D · Explorar libremente)
 * «Saltar introducción» en cualquier escena lleva a la exploración libre.
 * En la exploración libre, dentro del domo aparece la pestaña «Controles» (WASD, M, puntero, H).
 *
 * Recorrido 3D = el recorrido por estaciones del visor (01 Escudo · 02 Cascada · 03 Subsuelo · 04 γ vs Fe-56 ·
 * 05 Laboratorio). Su barra de estaciones y sus tarjetas solo se muestran mientras ese recorrido está activo;
 * el botón «Recorrido 3D» (junto a «Conocer más») lo vuelve a empezar.
 * Durante la introducción la vista queda dentro del domo, mirando la cascada (OBJETIVO); el mouse vuelve a mover
 * la vista al terminar (al empezar el Recorrido 3D o la exploración libre). El sonido empieza activo al 15 %.
 *
 * Solo usa los controles visibles del visor (selectores, casillas, botones) y lee sus datos con su propio
 * cargador: no cambia sus archivos.
 */
import { icono } from "./iconos.js";
import * as THREE from "three";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";

const CASCADA = { primaria: "proton", energia: "1000", nombre: "protón de 1 TeV" };   // la cascada de las escenas 4–8
/* hacia dónde mira la cámara dentro del domo durante la introducción (coordenadas de la escena del visor) */
const OBJETIVO = new THREE.Vector3(-0.5, 0.6, -0.55);   // la cascada queda a la derecha de la tarjeta
const VOLUMEN_INICIAL = 0.15;                              // 15 %
const FAM = { gamma: "em", electron: "em", positron: "em", muon: "mu", hadron: "hd" };

/* secciones de la orquesta (escena 4): instrumento de cada especie durante la introducción */
const SECCIONES = [
  { fam: "em", nombre: "Cuerdas", ico: "ins:violin", tipo: "Electromagnéticas:", miembros: "fotones, electrones, positrones",
    part: "partículas electromagnéticas (fotones, electrones y positrones)",
    txt: "Son la mayoría. Llegan muy dispersas y con poca energía.", simil: "Como un murmullo de violines que llena el escenario." },
  { fam: "mu", nombre: "Metales", ico: "ins:trumpet", tipo: "Muones", miembros: "",
    part: "muones",
    txt: "Son pocos, pero potentes. Atraviesan la atmósfera casi en línea recta y suelen ser los primeros en llegar al suelo.", simil: "Como una trompeta que anuncia la obra." },
  { fam: "hd", nombre: "Percusión", ico: "hadron", tipo: "Hadrones:", miembros: "neutrones, protones, piones",
    part: "hadrones (neutrones, protones, piones)",
    txt: "Son escasos y pesados. Llegan tarde al suelo.", simil: "Como golpes aislados de timbal." },
];
const INSTRUMENTO = { gamma: "ins:violin", electron: "ins:violin", positron: "ins:violin", muon: "ins:trumpet", hadron: "hadron" };

/* escena 5: correspondencias (las marcadas «pronto» aún no están implementadas) */
const MAPEO = [
  { dato: "Tipo de partícula", sonido: "<b>Instrumento</b>: quién toca" },
  { dato: "Momento en que aparece la partícula (µs)", sonido: "<b>Cuándo suena la nota</b>: el ritmo" },
  { dato: "Energía de la partícula (GeV)", sonido: "<b>Altura e intensidad</b>: qué tan aguda y qué tan fuerte" },
  { dato: "Tiempo de vida de la partícula (µs)", sonido: "<b>Duración de la nota</b>" },
  { dato: "Cantidad de partículas", sonido: "<b>Densidad</b>: una melodía sola o un coro" },
  { dato: "Distancia al centro de la cascada (m)", sonido: "<b>Lugar en el escenario</b>: izquierda, centro, derecha", pronto: true },
  { dato: "Inclinación con que llega", sonido: "<b>Eco</b>: directa y seca, o lejana y difusa", pronto: true },
];

/* escena 9 */
const COMPOSITORES = [{ k: "gamma", t: "Fotón" }, { k: "proton", t: "Protón" }, { k: "hierro", t: "Hierro (Fe-56)" }];
const ENERGIAS = [{ v: "100", t: "100 GeV" }, { v: "1000", t: "1 TeV" }, { v: "10000", t: "10 TeV" }];

/* globos de la interfaz, uno por uno */
const GLOBOS = [
  { sel: () => document.querySelector(".snd-props"), txt: "Aquí eliges qué dato controla el sonido: la intensidad, la altura y la escala musical.", abrirPanel: true },
  { sel: () => document.getElementById("colorModeSel"), txt: "Aquí puedes modificar la visualización: colores por energía, familia o especie." },
  { sel: () => document.getElementById("btnToggleHud"), txt: "¿Quieres una experiencia inmersiva? Oculta el HUD (tecla H)." },
  { sel: () => document.querySelectorAll(".cmp-col")[1] || document.getElementById("compareSel"), txt: "Aquí puedes comparar dos cascadas." },
  { sel: () => document.querySelector(".snd-modo"), txt: "Accede aquí al Modo Experimental." },
];

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function prepararRecorrido(sonido) {
  const $ = id => document.getElementById(id);
  const capa = document.createElement("div");
  capa.className = "tour-capa"; capa.hidden = true;
  capa.innerHTML = `<section class="tour-card" role="dialog" aria-modal="false" aria-labelledby="tourT" aria-live="polite"></section>
    <div class="tour-foco" hidden aria-hidden="true"><span class="tour-num"></span></div>
    <div class="tour-globo" hidden><span class="tour-num"></span><p></p></div>`;
  document.body.appendChild(capa);
  const card = capa.querySelector(".tour-card"), foco = capa.querySelector(".tour-foco"), globo = capa.querySelector(".tour-globo");
  card.addEventListener("keydown", ev => ev.stopPropagation());

  /* ---------- controles del visor ---------- */
  const elegir = (id, v) => { const el = $(id); if (el && el.value !== v && [...el.options].some(o => o.value === v)) { el.value = v; el.dispatchEvent(new Event("change")); } };
  const familias = f => { for (const k of ["em", "mu", "hd"]) { const ch = $("chk_" + k); if (ch && ch.checked !== !!f[k]) { ch.checked = !!f[k]; ch.dispatchEvent(new Event("change")); } } };
  const reproducirDesdeInicio = () => { elegir("speedSel", "1"); $("btnRestart")?.click(); };
  const pausar = () => { const b = $("btnPlay"); if (b && /paus/i.test(b.textContent)) b.click(); };
  const sonando = () => /paus/i.test($("btnPlay")?.textContent || "");
  const soloFamilia = f => { for (const [k, p] of Object.entries(sonido.cfg.pistas)) { p.solo = FAM[k] === f || k === f; p.activa = true; } sonido.dibujarPistas(); };
  const sinSolo = () => { for (const p of Object.values(sonido.cfg.pistas)) { p.solo = false; p.activa = true; } sonido.dibujarPistas(); };

  /* ---------- vista durante la introducción: dentro del domo, mirando la cascada ----------
     El visor orienta la cámara en cada cuadro con su navegación. Mientras dura la introducción, justo antes de
     dibujar (RenderPass) la cámara gira suavemente hacia la cascada; al terminar vuelve, también suave, a la
     orientación que lleva la navegación del visor. No se cambia ningún archivo del visor. */
  const area = $("wrap") || $("cv");
  let vistaFija = false, soltando = false;
  const qVista = new THREE.Quaternion(), qMeta = new THREE.Quaternion(), ojo = new THREE.PerspectiveCamera();   // una cámara mira hacia su −z, como la del visor
  let qIniciada = false;
  if (!RenderPass.prototype.__sonidoVista) {
    const dibujar = RenderPass.prototype.render;
    RenderPass.prototype.render = function (...a) {
      const cam = this.camera, enDomo = document.body.classList.contains("in-dome");
      if (cam && enDomo && (vistaFija || soltando)) {
        if (!qIniciada) { qVista.copy(cam.quaternion); qIniciada = true; }
        if (vistaFija) { ojo.position.copy(cam.position); ojo.lookAt(OBJETIVO); qMeta.copy(ojo.quaternion); }
        else qMeta.copy(cam.quaternion);                    // al soltar: hacia donde mira la navegación del visor
        qVista.slerp(qMeta, 0.06); cam.quaternion.copy(qVista);
        if (soltando && qVista.angleTo(qMeta) < 0.002) { soltando = false; qIniciada = false; }
      } else qIniciada = false;
      return dibujar.apply(this, a);
    };
    RenderPass.prototype.__sonidoVista = true;
  }
  // mientras la vista está fija, el puntero no mueve la cámara ni la captura (bloqueo de puntero del visor)
  const bloquearEvento = ev => {
    if (!vistaFija || !area || !(ev.target === area || ev.target.tagName === "CANVAS" && area.contains(ev.target))) return;
    if (ev.type === "pointerdown") desbloquearAudio();
    ev.stopImmediatePropagation();                         // solo sobre la escena 3D: los controles del visor siguen funcionando
  };
  for (const t of ["pointermove", "pointerdown", "mousedown", "click"]) window.addEventListener(t, bloquearEvento, true);
  document.addEventListener("pointerlockchange", () => { if (vistaFija && document.pointerLockElement) document.exitPointerLock(); });
  function entrarAlDomo() {
    if (!document.body.classList.contains("in-dome")) $("btnPerspectiveSwitch")?.click();
    if (document.pointerLockElement) document.exitPointerLock();
  }
  const fijarVista = si => {
    if (si) { vistaFija = true; soltando = false; entrarAlDomo(); }
    else if (vistaFija) { vistaFija = false; soltando = true; }
  };
  const vistaInferior = () => {};                           // (compatibilidad: la vista ya la fija el render)

  /* ---------- Recorrido 3D (estaciones del visor) ---------- */
  const r3d = si => document.body.classList.toggle("r3d-activo", si);
  function recorrido3D() {
    cerrarIntro();
    r3d(true);
    $("btnStartTour")?.click();                            // el mismo botón de la bienvenida del visor
  }
  $("btnStartTour")?.addEventListener("click", () => r3d(true));
  for (const id of ["btnExploreFree", "btnJumpOrbit"]) $(id)?.addEventListener("click", () => r3d(false));
  const dock = $("storyDock");
  if (dock) {
    const fin3d = document.createElement("button");
    fin3d.type = "button"; fin3d.className = "r3d-fin"; fin3d.textContent = "✕ Terminar recorrido 3D";
    fin3d.onclick = () => r3d(false);
    (dock.querySelector(".story-controls-row") || dock).appendChild(fin3d);
  }

    /* ---------- onda «Sonando» (nivel real de la salida de audio) ---------- */
  let animacion = null;
  const onda = (titulo) => `<div class="tour-onda"><b>${esc(titulo)}</b><canvas width="560" height="56" aria-hidden="true"></canvas></div>`;
  function dibujarOnda() {
    const cv = card.querySelector(".tour-onda canvas"); if (!cv) return;
    const g = cv.getContext("2d"), N = 46, hist = new Array(N).fill(0);
    const color = getComputedStyle(card).getPropertyValue("--tour-acc").trim() || "#ffbe55";
    const paso = () => {
      if (!cv.isConnected) return;
      hist.shift(); hist.push(Math.min(1, sonido.nivel() * 6));
      const W = cv.width, H = cv.height, w = W / N; g.clearRect(0, 0, W, H); g.fillStyle = color;
      hist.forEach((v, i) => { const h = Math.max(3, v * (H - 4)); const x = i * w + w * 0.25; g.globalAlpha = 0.35 + 0.65 * v;
        g.beginPath(); g.roundRect ? g.roundRect(x, (H - h) / 2, w * 0.5, h, 3) : g.rect(x, (H - h) / 2, w * 0.5, h); g.fill(); });
      g.globalAlpha = 1;
      requestAnimationFrame(paso);
    };
    paso();
  }

  /* ---------- datos para las partituras ----------
     resumen-cascadas.json guarda, para cada simulación (fotón, protón y hierro a 100 GeV, 1 TeV y 10 TeV), cuántas
     partículas tiene cada sección y cuántas aparecen en cada celda tiempo × energía. Se calculó una vez con las
     mismas funciones del visor y del sonido (particulasDe), así la introducción no tiene que leer ni procesar
     cientos de miles de pasos mientras suena la cascada. */
  const resumen = fetch(new URL("./resumen-cascadas.json", import.meta.url)).then(r => r.json());
  const datosDe = (primaria, energia) => resumen.then(R => {
    const x = R.cascadas[primaria + "|" + energia]; if (!x) throw new Error("sin resumen " + primaria + " " + energia);
    return { ...x, clave: primaria + "|" + energia, R };
  });
  const fmt = n => Math.round(n).toLocaleString("es");

  /* reloj común (el mismo que usa el visor en «Cascada completa»): progreso u ∈ [0,1] ↔ tiempo t (µs) */
  const PRE = 0.075;
  function reloj(lista) {
    if (lista.length === 1) {                              // una sola cascada: de su primer instante al último
      const [t0, tB, tM] = lista[0].t_full;
      if (tB <= t0 || tB >= tM) return t => (t - t0) / (tM - t0);
      return t => t <= tB ? PRE * (t - t0) / (tB - t0) : PRE + (1 - PRE) * (t - tB) / (tM - tB);
    }
    const tMax = Math.max(0.1, ...lista.map(x => x.t_full[2]));   // comparación: reloj común desde 0
    const tB = Math.min(...lista.map(x => x.t_full[1] || tMax * PRE));
    return t => (tB <= 0 || tB >= tMax) ? t / tMax : t <= tB ? PRE * t / tB : PRE + (1 - PRE) * (t - tB) / (tMax - tB);
  }

  /* Partitura: tiempo (→) contra energía (↑, log). Cada punto es una nota, coloreada por sección. */
  const E_LO = -3, E_HI = 3;                               // 1 MeV … 1 TeV
  const fondos = new Map();                                // partituras ya dibujadas (por cascada, tamaño, reloj y foco)
  function partitura(cv, x, uDe, { foco = null, cursor = false, reloj: idReloj = "" } = {}) {
    const dpr = Math.min(2, window.devicePixelRatio || 1), r = cv.getBoundingClientRect();
    const W = Math.max(10, Math.round(r.width * dpr)), H = Math.max(10, Math.round(r.height * dpr)), m = 4 * dpr;
    if (cv.width !== W) cv.width = W; if (cv.height !== H) cv.height = H;
    const g = cv.getContext("2d");
    const clave = [x.clave, W, H, idReloj, foco, sonido.colorDe("em")].join("|");
    let fondo = fondos.get(clave);
    if (!fondo) {
      fondo = document.createElement("canvas"); fondo.width = W; fondo.height = H;
      const f = fondo.getContext("2d"), { nx, ny } = x.R, tMax = x.t_full[2];
      f.strokeStyle = "rgba(118,158,224,0.16)"; f.lineWidth = dpr;   // pentagrama de fondo
      for (let i = 1; i <= 5; i++) { const y = Math.round(H * i / 6) + 0.5; f.beginPath(); f.moveTo(0, y); f.lineTo(W, y); f.stroke(); }
      const ch = (H - 2 * m) / ny;
      for (const fam of ["em", "mu", "hd"]) {                         // las cuerdas debajo; metales y percusión encima (son pocos)
        const a = x.bins[fam]; if (!a.length) continue;
        let max = 1; for (let i = 2; i < a.length; i += 3) if (a[i] > max) max = a[i];
        f.fillStyle = sonido.colorDe(fam);
        const tenue = foco && foco !== fam, minW = fam === "em" ? 1.2 * dpr : 3 * dpr;
        for (let i = 0; i < a.length; i += 3) {
          const x0 = m + uDe(a[i] / nx * tMax) * (W - 2 * m), x1 = m + uDe((a[i] + 1) / nx * tMax) * (W - 2 * m);
          const w = Math.max(minW, x1 - x0), y = H - m - (a[i + 1] + 1) * ch, h = Math.max(fam === "em" ? ch : 3 * dpr, ch);
          f.globalAlpha = tenue ? 0.08 : (fam === "em" ? 0.2 : 0.55) + (fam === "em" ? 0.7 : 0.45) * Math.log1p(a[i + 2]) / Math.log1p(max);
          f.fillRect(x0, y, w, h);
        }
      }
      f.globalAlpha = 1;
      if (fondos.size > 40) fondos.delete(fondos.keys().next().value);
      fondos.set(clave, fondo);
    }
    const pintar = () => {
      g.clearRect(0, 0, W, H); g.drawImage(fondo, 0, 0);
      if (!cursor) return;
      const u = sonido.ultimo && sonido.cas[0] ? uDe(sonido.ultimo.tA) : 0;
      const cx = m + Math.max(0, Math.min(1, u)) * (W - 2 * m);
      g.strokeStyle = "#f3f6fc"; g.lineWidth = 1.5 * dpr; g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, H); g.stroke();
    };
    cv.__pintar = pintar; pintar();
    if (cursor && !cv.__bucle) {                              // un solo bucle por lienzo, aunque se vuelva a dibujar
      let uAnt = -1;
      cv.__bucle = true;
      const bucle = () => {
        if (!cv.isConnected) { cv.__bucle = false; return; }
        const u = sonido.ultimo ? sonido.ultimo.tA : 0;
        if (u !== uAnt) { uAnt = u; cv.__pintar(); }          // solo se repinta si avanzó el tiempo
        requestAnimationFrame(bucle);
      };
      requestAnimationFrame(bucle);
    }
  }
  const lienzo = (clase = "") => `<div class="tour-part ${clase}"><canvas aria-hidden="true"></canvas>
      <span class="tour-eje tour-eje-y">energía ↑</span><span class="tour-eje tour-eje-x">tiempo →</span></div>`;

  /* ---------- botón ▶ ---------- */
  const ICO_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>';
  const ICO_PAUSA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg>';
  let botonActivo = null;
  function pintarBotones() {
    for (const b of card.querySelectorAll(".tour-play")) {
      const on = b === botonActivo && sonando();
      if (b.__on === on) continue; b.__on = on;
      b.innerHTML = on ? ICO_PAUSA : ICO_PLAY; b.classList.toggle("sonando", on);
      b.setAttribute("aria-label", on ? "Pausar" : b.dataset.etq);
    }
  }
  setInterval(() => { if (estado && card.querySelector(".tour-play")) pintarBotones(); }, 300);
  async function tocar(b, preparar) {
    if (b === botonActivo && sonando()) { pausar(); return pintarBotones(); }
    await sonido.activarSonido?.();
    preparar(); botonActivo = b; reproducirDesdeInicio(); setTimeout(pintarBotones, 60);
  }
  const play = (etq, extra = "") => `<button type="button" class="tour-play" data-etq="${esc(etq)}" aria-label="${esc(etq)}" ${extra}>${ICO_PLAY}</button>`;

  /* ---------- escenas ---------- */
  const N_ESC = 10;
  const cabecera = (n, titulo) => `<div class="tour-kicker">ESCENA ${n} DE ${N_ESC}</div><h2 id="tourT">${titulo}</h2>`;
  const pie = (n, sig = "Siguiente →") => `<div class="tour-acc">
      <div class="tour-puntos" aria-hidden="true">${Array.from({ length: N_ESC }, (_, i) => `<i class="${i < n ? "hecho" : ""}"></i>`).join("")}</div>
      <button type="button" class="tour-saltar" data-ir="fin">Saltar introducción</button>
      ${n > 1 ? `<button type="button" data-ir="e${n - 1}">← Anterior</button>` : ""}
      <button type="button" class="tour-prim" data-ir="${n < N_ESC ? "e" + (n + 1) : "interfaz"}">${sig}</button></div>`;

  const escenas = {
    e1() {
      card.className = "tour-card tour-lado";
      card.innerHTML = `${ilustracion(1)}${cabecera(1, "Lo que no vemos")}
        <p>En el cielo hay cosas que no podemos ver, pero que allí persisten. Los rayos cósmicos son así. Todo el tiempo, todos los días, pequeñas partículas que vienen del espacio nos atraviesan.</p>
        <p>Mientras lees esto, por tu mano pasa aproximadamente una cada segundo. No las sentimos, no las vemos y no las oímos… <b>hasta ahora.</b></p>
        ${pie(1, "Comenzar →")}`;
    },
    e2() {
      card.className = "tour-card tour-lado";
      card.innerHTML = `${ilustracion(2)}${cabecera(2, "El primer golpe de batuta")}
        <p>Todo empieza con una sola partícula que llega desde muy lejos: un protón, un núcleo de hierro o un fotón. Es el <b>director de orquesta</b>.</p>
        <p>Cuando choca con el aire, a decenas de kilómetros de altura, da el primer golpe de batuta. De ese choque nacen nuevas partículas, que vuelven a chocar y a multiplicarse. En una fracción de segundo, un solo director ha llamado a escena a cientos o miles de músicos.</p>
        <p>A esto lo llamamos <b>cascada atmosférica</b>.</p>
        ${pie(2)}`;
    },
    e3() {
      card.className = "tour-card tour-lado";
      card.innerHTML = `${ilustracion(3)}${cabecera(3, "Astrofonía")}
        <p>Astrofonía nos permite percibir con la vista y el oído la orquesta silenciosa que ocurre a nuestro alrededor.</p>
        <p>Imagínalo así: las cascadas de rayos cósmicos están compuestas de muchas partículas, entre ellas fotones, electrones, muones y hadrones. Cada una tiene una huella que la hace diferente. Aquí podremos descubrir qué tan distintas son las obras que el universo podría componer para nosotros.</p>
        ${pie(3)}`;
    },
    e4() {
      card.className = "tour-card tour-lado tour-ancho";
      const cx = 320, cy = 352, r0 = 70, r1 = 230;              // escenario en semicírculo (viewBox 640 × 360)
      const tramos = { em: [180, 128], mu: [128, 52], hd: [52, 0] };
      card.innerHTML = `${cabecera(4, "Las secciones de la orquesta")}
        <p>Cada familia de partículas es una sección con su propio instrumento:</p>
        <div class="tour-escenario" role="img" aria-label="Escenario en semicírculo con tres secciones: cuerdas, metales y percusión; el director al centro">
          <svg viewBox="0 0 640 360" aria-hidden="true">
            ${SECCIONES.map(s => `<path d="${sector(cx, cy, r0, r1, ...tramos[s.fam])}" fill="${sonido.colorDe(s.fam)}" fill-opacity=".2" stroke="${sonido.colorDe(s.fam)}" stroke-width="1.6"/>`).join("")}
            <circle cx="${cx}" cy="${cy - 24}" r="12" fill="#ffbe55"/><path d="M${cx + 6} ${cy - 30}l30 -30" stroke="#ffbe55" stroke-width="5" stroke-linecap="round"/>
          </svg>
          ${SECCIONES.map(s => `
          <div class="esc-desc esc-desc-${s.fam}" style="--c:${sonido.colorDe(s.fam)}">
            <span class="esc-ico">${icono(s.ico)}</span>
            <p>${s.txt}</p><p class="esc-simil">${s.simil}</p></div>
          <div class="esc-sec esc-sec-${s.fam}" style="--c:${sonido.colorDe(s.fam)}">
            <b>${s.nombre}</b><span>${s.tipo}${s.miembros ? "<br>" + s.miembros.split(", ").join("<br>") : ""}</span>
            <small class="tour-cant" data-fam="${s.fam}"></small></div>`).join("")}
          <span class="esc-director">director</span>
        </div>
        ${pie(4)}`;
      datosDe(CASCADA.primaria, CASCADA.energia).then(x => {
        for (const el of card.querySelectorAll(".tour-cant[data-fam]")) el.textContent = `${fmt(x.n[el.dataset.fam])} músicos en esta cascada`;
      }).catch(() => {});
    },
    e5() {
      card.className = "tour-card tour-lado tour-ancho";
      card.innerHTML = `${ilustracion(5)}${cabecera(5, "Cómo se lee la partitura")}
        <p>Cada partícula que llega al suelo es una nota. Sus datos le dicen al músico cómo tocarla:</p>
        <table class="tour-tabla"><thead><tr><th>Dato de la partícula</th><th>Cómo suena</th></tr></thead><tbody>
          ${MAPEO.map(f => `<tr class="${f.pronto ? "pronto" : ""}"><td>${f.dato}</td><td>${f.sonido}${f.pronto ? ' <span class="tour-pronto">próximamente</span>' : ""}</td></tr>`).join("")}
        </tbody></table>
        <p>Puedes cambiar estas correspondencias en el Modo Experimental y escuchar cómo cambia la obra, sin perder de vista los datos originales y sus unidades.</p>
        ${pie(5)}`;
    },
    e6() {
      card.className = "tour-card tour-lado";
      card.innerHTML = `${ilustracion(6)}${cabecera(6, "El tempo")}
        <p>Toda la cascada ocurre en <b class="tour-dato" data-k="dur">menos de un milisegundo</b>: mucho menos que un parpadeo, que dura unos 300 000 µs.</p>
        <p>Para poder escucharla, el director desacelera el tempo <b class="tour-dato" data-k="fac">decenas de miles de veces</b>. Durante este recorrido todas las cascadas se reproducen con el mismo reloj, para que comparemos obras al mismo ritmo.</p>
        <p class="tour-nota">A velocidad 1×, la obra completa dura 10 s. Dentro del domo, 13 s.</p>
        ${pie(6)}`;
      datosDe(CASCADA.primaria, CASCADA.energia).then(x => {
        const t = x.t_full[2] - x.t_full[0], fac = 10e6 / t;
        const d = card.querySelector('[data-k="dur"]'), f = card.querySelector('[data-k="fac"]');
        if (d) d.textContent = `unos ${fmt(t)} microsegundos (µs)`;
        if (f) f.textContent = `unas ${fmt(Math.round(fac / 1000) * 1000)} veces`;
        const e = card.querySelector(".ilu-fac"); if (e) e.textContent = `× ${fmt(Math.round(fac / 1000) * 1000)}`;
        const u = card.querySelector(".ilu-us"); if (u) u.textContent = `${fmt(t)} µs`;
      }).catch(() => {});
    },
    e7() {
      card.className = "tour-card tour-lado tour-ancho";
      card.innerHTML = `${cabecera(7, "La obra completa")}
        <p>Empecemos por aquí: así sonaría una cascada completa…</p>
        <div class="tour-player">${play("Escuchar la cascada completa", 'data-tocar="todo"')}${onda("Protón de 1 TeV · orquesta completa")}</div>
        ${lienzo()}
        <p class="tour-nota">Cada punto es una nota: más a la derecha, suena más tarde; más arriba, es más energética (más aguda y más fuerte). La línea blanca avanza con la reproducción.</p>
        ${pie(7)}`;
      montarPartitura(null); dibujarOnda();
    },
    e8() {
      card.className = "tour-card tour-lado tour-ancho";
      card.innerHTML = `${cabecera(8, "Sección por sección")}
        <p>Ahora escuchemos por separado a cada grupo de músicos: primero las cuerdas, después los metales y al final la percusión.</p>
        <div class="tour-tres">${SECCIONES.map(s => `<div class="tour-player tour-mini" style="--c:${sonido.colorDe(s.fam)}">
            ${play("Escuchar " + s.nombre.toLowerCase(), `data-tocar="${s.fam}"`)}<span class="tour-inst-ico">${icono(s.ico)}</span><b>${s.nombre}</b></div>`).join("")}</div>
        ${onda("Sonando")}
        ${lienzo()}
        ${pie(8)}`;
      montarPartitura(null); dibujarOnda();
    },
    e9() {
      card.className = "tour-card tour-lado tour-ancho";
      card.innerHTML = `${cabecera(9, "Distintos compositores")}
        <p>Cada director compone una obra diferente. La cascada de un fotón es casi solo cuerdas. Un protón y un núcleo de hierro traen metales y percusión. Con más energía, la orquesta crece: hay muchos más músicos.</p>
        <div class="tour-chips" role="group" aria-label="Energía">${ENERGIAS.map(e => `<button type="button" class="tour-chip${e.v === comparar.energia ? " on" : ""}" data-energia="${e.v}" aria-pressed="${e.v === comparar.energia}">${e.t}</button>`).join("")}</div>
        <div class="tour-comps">${COMPOSITORES.map(c => `<button type="button" class="tour-comp" data-comp="${c.k}" aria-pressed="false">
            <span class="tour-comp-t"><b>${c.t}</b><span class="tour-letra"></span></span>${lienzo("tour-part-mini")}<small class="tour-comp-n">cargando…</small></button>`).join("")}</div>
        <p class="tour-nota">Elige dos y compáralos: la primera que elijas es la cascada A y la segunda, la B.</p>
        <div class="tour-player">${play("Comparar las dos cascadas", 'data-tocar="comparar"')}${onda("Comparación")}</div>
        ${pie(9)}`;
      pintarCompositores(); dibujarOnda();
    },
    e10() {
      card.className = "tour-card tour-lado";
      card.innerHTML = `${ilustracion(10)}${cabecera(10, "Nota al pie")}
        <p>Estas obras provienen de simulaciones por computador (CORSIKA) hechas por GIRG – Halley, no de mediciones de un detector. Las partículas y sus valores son los que calculó la simulación.</p>
        <p>La música es nuestra traducción de esos datos.</p>
        ${pie(10, "Conocer la interfaz →")}`;
    },
    interfaz(i = 0) {
      globoActual = i;
      card.className = "tour-card tour-abajo";
      card.innerHTML = `<div class="tour-kicker">LA INTERFAZ</div>
        <h2 id="tourT">Así funciona la interfaz</h2>
        <p>Estos son los controles principales. Puedes volver a ver esta guía desde «Conocer más».</p>
        <div class="tour-acc"><span class="tour-cont">${i + 1} de ${GLOBOS.length}</span>
          ${i > 0 ? '<button type="button" data-globo="-1">← Anterior</button>' : '<button type="button" data-ir="e10">← Anterior</button>'}
          <button type="button" class="tour-prim" data-globo="1">${i + 1 < GLOBOS.length ? "Siguiente →" : "Entendido"}</button></div>`;
      mostrarGlobo(i);
    },
    repetir() {
      card.className = "tour-card tour-centro";
      card.innerHTML = `<h2 id="tourT">¿Repetir el recorrido?</h2>
        <p>Puedes volver a empezar la introducción, seguir con el Recorrido 3D (el escudo, la cascada, el subsuelo, la comparación de cascadas y el laboratorio) o explorar libremente.</p>
        <div class="tour-acc"><button type="button" data-ir="e1">Sí, repetir</button><button type="button" data-ir="fin">Explorar libremente</button><button type="button" class="tour-prim" data-ir="r3d">Recorrido 3D →</button></div>`;
    },
  };

  /* partitura de la cascada que suena (escenas 7 y 8) */
  function montarPartitura(foco) {
    const cv = card.querySelector(".tour-part canvas"); if (!cv) return;
    datosDe(CASCADA.primaria, CASCADA.energia).then(x => { if (cv.isConnected) partitura(cv, x, reloj([x]), { foco, cursor: true, reloj: "solo" }); }).catch(() => {});
  }

  /* escena 9: tres partituras pequeñas, mismo reloj y mismos ejes */
  const comparar = { energia: "1000", sel: [] };
  async function pintarCompositores() {
    const e = comparar.energia;
    const botones = [...card.querySelectorAll(".tour-comp")];
    const lista = await Promise.all(COMPOSITORES.map(c => datosDe(c.k, e).catch(() => null)));
    if (estado !== "e9" || comparar.energia !== e) return;
    const ok = lista.filter(Boolean), uDe = ok.length ? reloj(ok) : null;
    botones.forEach((b, i) => {
      const x = lista[i], n = b.querySelector(".tour-comp-n");
      if (!x) { n.textContent = "sin datos"; return; }
      const c = x.n;
      n.innerHTML = SECCIONES.map(s => `<span style="color:${sonido.colorDe(s.fam)}">${s.nombre}: ${fmt(c[s.fam])}</span>`).join(" · ");
      partitura(b.querySelector("canvas"), x, uDe, { reloj: e });
    });
    marcarCompositores();
  }
  function marcarCompositores() {
    for (const b of card.querySelectorAll(".tour-comp")) {
      const i = comparar.sel.indexOf(b.dataset.comp);
      b.setAttribute("aria-pressed", String(i >= 0)); b.classList.toggle("on", i >= 0);
      b.querySelector(".tour-letra").textContent = i >= 0 ? "AB"[i] : "";
    }
    const p = card.querySelector('[data-tocar="comparar"]'); if (p) p.disabled = comparar.sel.length < 2;
  }

  /* qué suena con cada ▶ */
  function prepararToque(que) {
    sinSolo(); familias({ em: 1, mu: 1, hd: 1 });
    if (que === "comparar") {
      const [a, b] = comparar.sel;
      elegir("energySel", comparar.energia); elegir("energySelB", comparar.energia);
      elegir("primarySel", a); elegir("compareSel", b);
      return;
    }
    elegir("compareSel", "none"); elegir("energySel", CASCADA.energia); elegir("primarySel", CASCADA.primaria);
    if (que !== "todo") { soloFamilia(que); familias({ [que]: 1 }); }
    if (estado === "e8") montarPartitura(que === "todo" ? null : que);
  }

  /* ---------- ilustraciones vectoriales de las escenas (paleta del visor) ---------- */
  function arbol(x, y, ang, largo, nivel, out) {           // cascada: ramas que se abren hacia abajo
    if (nivel === 0 || largo < 4) return;
    const x2 = x + Math.sin(ang) * largo, y2 = y + Math.cos(ang) * largo;
    out.push(`<path d="M${x.toFixed(1)} ${y.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}" stroke-width="${(0.5 + nivel * 0.28).toFixed(2)}"/>`);
    const abre = 0.32 + 0.05 * (5 - nivel);
    arbol(x2, y2, ang - abre, largo * 0.74, nivel - 1, out);
    arbol(x2, y2, ang + abre, largo * 0.74, nivel - 1, out);
    if (nivel % 2 === 0) arbol(x2, y2, ang + 0.05, largo * 0.6, nivel - 2, out);
  }
  function sector(cx, cy, r0, r1, a0, a1) {                // corona de un semicírculo (ángulos en grados, 180 = izquierda)
    const p = (r, a) => `${(cx + r * Math.cos(a * Math.PI / 180)).toFixed(1)} ${(cy - r * Math.sin(a * Math.PI / 180)).toFixed(1)}`;
    return `M${p(r1, a0)}A${r1} ${r1} 0 0 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 0 0 ${p(r0, a0)}Z`;
  }
  const svg = (cuerpo, etiqueta) => `<figure class="tour-ilu"><svg viewBox="0 0 360 150" role="img" aria-label="${esc(etiqueta)}">${cuerpo}</svg></figure>`;
  function ilustracion(n) {
    const cEM = sonido.colorDe("em"), cMU = sonido.colorDe("mu"), cHD = sonido.colorDe("hd");
    if (n === 1) {
      const estrellas = [[30, 18], [70, 40], [112, 12], [250, 22], [300, 46], [336, 14], [200, 10], [150, 34]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4"/>`).join("");
      const rayos = [[120, -10, 160, 160], [168, -10, 186, 160], [214, -10, 196, 160], [250, -10, 214, 160], [80, -10, 130, 160], [290, -10, 236, 160]]
        .map(([a, b, c, d], i) => `<path class="ilu-rayo" style="animation-delay:${-i * 0.37}s" d="M${a} ${b}L${c} ${d}"/>`).join("");
      return svg(`<g fill="#c9d4ea" opacity=".7">${estrellas}</g>
        <g fill="none" stroke="#8fa0c8" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="180" cy="74" r="15"/><path d="M146 150C146 112 158 96 180 96S214 112 214 150"/>
          <path d="M146 150C144 132 136 124 128 120M214 150C216 132 224 124 232 120"/></g>
        <g fill="none" stroke="#67e8f9" stroke-width="1.3" stroke-linecap="round" stroke-dasharray="3 7">${rayos}</g>`,
        "Silueta de una persona atravesada por líneas finas y discontinuas que caen del cielo");
    }
    if (n === 2) {
      const ramas = []; arbol(196, 54, 0, 30, 6, ramas);
      return svg(`<path d="M0 54H360" stroke="#8fa0c8" stroke-width=".8" stroke-dasharray="2 5" opacity=".6"/>
        <text x="352" y="48" text-anchor="end" fill="#8fa0c8" font-size="9">primer choque · decenas de km</text>
        <g stroke="#ffbe55" stroke-width="3" stroke-linecap="round"><path d="M70 10L172 46"/></g>
        <path d="M60 6l12 4-3 6z" fill="#ffbe55"/>
        <path d="M172 46L196 54" stroke="#ffbe55" stroke-width="1.4" stroke-dasharray="2 3"/>
        <circle cx="196" cy="54" r="6" fill="#ffbe55" opacity=".25"/><circle cx="196" cy="54" r="3" fill="#ffbe55"/>
        <g fill="none" stroke="#67e8f9" stroke-linecap="round" opacity=".9">${ramas.join("")}</g>`,
        "Una batuta que se convierte en la partícula primaria; un punto de choque del que salen ramas como un árbol invertido");
    }
    if (n === 3) {
      const ramas = []; arbol(150, 26, 0, 13, 4, ramas);
      let ondaD = "M214 75"; for (let x = 214; x <= 340; x += 2) ondaD += `L${x} ${(75 + Math.sin((x - 214) / 7) * 16 * Math.exp(-(x - 214) / 90)).toFixed(1)}`;
      return svg(`<g fill="none" stroke-linecap="round" stroke-linejoin="round">
          <path d="M60 75Q150 18 240 75Q150 132 60 75Z" stroke="#c9d4ea" stroke-width="1.8"/>
          <circle cx="150" cy="75" r="26" stroke="#ffbe55" stroke-width="1.6"/>
          <path d="M150 4V26" stroke="#ffbe55" stroke-width="1.4"/>
          <g stroke="#67e8f9" opacity=".95">${ramas.join("")}</g>
          <path d="${ondaD}" stroke="#ffbe55" stroke-width="1.8"/></g>
        <circle cx="150" cy="4" r="2.6" fill="#ffbe55"/>`,
        "Logotipo: un ojo y una onda sonora unidos por la forma de una cascada");
    }
    if (n === 4) {
      const cx = 180, cy = 140;
      return svg(`<path d="${sector(cx, cy, 44, 128, 180, 120)}" fill="${cEM}" fill-opacity=".22" stroke="${cEM}"/>
        <path d="${sector(cx, cy, 44, 128, 120, 60)}" fill="${cMU}" fill-opacity=".22" stroke="${cMU}"/>
        <path d="${sector(cx, cy, 44, 128, 60, 0)}" fill="${cHD}" fill-opacity=".22" stroke="${cHD}"/>
        <g font-size="11" font-weight="700" text-anchor="middle"><text x="96" y="104" fill="${cEM}">Cuerdas</text><text x="180" y="52" fill="${cMU}">Metales</text><text x="264" y="104" fill="${cHD}">Percusión</text></g>
        <g font-size="9" text-anchor="middle" fill="#c9d4ea"><text x="96" y="117">fotones · e⁻ · e⁺</text><text x="180" y="65">muones</text><text x="264" y="117">hadrones</text></g>
        <circle cx="${cx}" cy="${cy - 14}" r="5" fill="#ffbe55"/><path d="M${cx} ${cy - 14}l14 -14" stroke="#ffbe55" stroke-width="1.6" stroke-linecap="round"/>
        <text x="${cx}" y="${cy - 1}" font-size="8.5" text-anchor="middle" fill="#ffbe55">director</text>`,
        "Plano de escenario en semicírculo con tres secciones: cuerdas, metales y percusión");
    }
    if (n === 5) {
      const props = ["altura", "volumen", "duración", "paneo", "eco"], pronto = new Set(["paneo", "eco"]);
      const ys = props.map((_, i) => 22 + i * 26);
      return svg(`<circle cx="40" cy="75" r="14" fill="#ffbe55" fill-opacity=".2" stroke="#ffbe55" stroke-width="1.6"/><circle cx="40" cy="75" r="4" fill="#ffbe55"/>
        <text x="40" y="106" text-anchor="middle" font-size="9" fill="#c9d4ea">partícula</text>
        <g fill="none" stroke-width="1.2" stroke-linecap="round">${ys.map((y, i) => `<path d="M56 75C90 75 92 ${y} 122 ${y}" stroke="${pronto.has(props[i]) ? "#8fa0c8" : "#67e8f9"}" ${pronto.has(props[i]) ? 'stroke-dasharray="3 4" opacity=".6"' : ""}/><path d="M118 ${y - 3}l5 3-5 3" stroke="${pronto.has(props[i]) ? "#8fa0c8" : "#67e8f9"}"/>`).join("")}</g>
        <g font-size="10.5">${ys.map((y, i) => `<text x="128" y="${y + 4}" fill="${pronto.has(props[i]) ? "#8fa0c8" : "#e8eefc"}">${props[i]}${pronto.has(props[i]) ? " *" : ""}</text>`).join("")}</g>
        <g stroke="#c9d4ea" stroke-width=".9" opacity=".8">${[0, 1, 2, 3, 4].map(i => `<path d="M220 ${50 + i * 10}H350"/>`).join("")}</g>
        <g fill="#ffbe55">${[[236, 85], [262, 70], [288, 60], [314, 75], [338, 55]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="3.6" transform="rotate(-20 ${x} ${y})"/><path d="M${x + 4.6} ${y - 1}V${y - 26}" stroke="#ffbe55" stroke-width="1.2"/>`).join("")}</g>
        <path d="M196 75H212" stroke="#67e8f9" stroke-width="1.2"/><path d="M208 72l5 3-5 3" fill="none" stroke="#67e8f9" stroke-width="1.2"/>
        <text x="350" y="122" text-anchor="end" font-size="8.5" fill="#8fa0c8">* aún no en esta versión</text>`,
        "Diccionario visual de una nota: una partícula, flechas a cada propiedad del sonido y un pentagrama");
    }
    if (n === 6) {
      return svg(`<g fill="none" stroke-linecap="round" stroke-linejoin="round">
          <path d="M40 140L62 30H90L112 140Z" stroke="#c9d4ea" stroke-width="1.6"/><path d="M40 140H112" stroke="#c9d4ea" stroke-width="1.6"/>
          <g class="ilu-pendulo"><path d="M76 120L76 40" stroke="#ffbe55" stroke-width="2"/><rect x="70" y="62" width="12" height="9" rx="2" fill="#ffbe55" stroke="none"/></g>
          <circle cx="76" cy="120" r="3.4" fill="#ffbe55" stroke="none"/>
          <path d="M150 50H330" stroke="#67e8f9" stroke-width="1.4"/><path d="M150 112H330" stroke="#ffbe55" stroke-width="1.4"/>
          ${[150, 195, 240, 285, 330].map(x => `<path d="M${x} 46V54" stroke="#67e8f9"/><path d="M${x} 108V116" stroke="#ffbe55"/>`).join("")}
          <path d="M150 56L150 104M330 56L330 104" stroke="#8fa0c8" stroke-dasharray="3 4"/></g>
        <g font-size="10"><text x="150" y="38" fill="#67e8f9">0 µs</text><text class="ilu-us" x="330" y="38" text-anchor="end" fill="#67e8f9">≈ 500 µs</text>
          <text x="150" y="130" fill="#ffbe55">0 s</text><text x="330" y="130" text-anchor="end" fill="#ffbe55">10 s</text>
          <text class="ilu-fac" x="240" y="84" text-anchor="middle" font-size="15" font-weight="700" fill="#e8eefc">× 20 000</text></g>`,
        "Un metrónomo y una escala que convierte microsegundos en segundos");
    }
    if (n === 10) {
      return svg(`<defs><path id="selloArco" d="M180 75m-46 0a46 46 0 1 1 92 0a46 46 0 1 1 -92 0"/></defs>
        <g transform="rotate(-8 180 75)">
          <circle cx="180" cy="75" r="60" fill="none" stroke="#ffbe55" stroke-width="2"/><circle cx="180" cy="75" r="34" fill="none" stroke="#ffbe55" stroke-width="1"/>
          <text font-size="10.5" font-weight="700" letter-spacing="1.6" fill="#ffbe55"><textPath href="#selloArco" startOffset="0">SIMULACIÓN CORSIKA · GIRG – HALLEY ·</textPath></text>
          <path d="M180 52V64" stroke="#ffbe55" stroke-width="1.4"/><g fill="none" stroke="#ffbe55" stroke-width="1.1">${(() => { const r = []; arbol(180, 64, 0, 9, 3, r); return r.join(""); })()}</g></g>`,
        "Sello: Simulación CORSIKA · GIRG – Halley");
    }
    return "";
  }

  /* ---------- globos uno a uno ---------- */
  let globoActual = 0;
  function ocultarGlobo() { foco.hidden = globo.hidden = true; }
  function mostrarGlobo(i) {
    const g = GLOBOS[i];
    if (g.abrirPanel && sonido.raiz && sonido.raiz.hidden) sonido.botonPanel?.click();
    document.body.classList.remove("hud-hidden"); $("hudRestoreBtn") && ($("hudRestoreBtn").hidden = true);
    requestAnimationFrame(() => {
      const el = g.sel(); if (!el) { ocultarGlobo(); return; }
      const r = el.getBoundingClientRect(), m = 6;
      Object.assign(foco.style, { left: r.left - m + "px", top: r.top - m + "px", width: r.width + 2 * m + "px", height: r.height + 2 * m + "px" });
      foco.querySelector(".tour-num").textContent = globo.querySelector(".tour-num").textContent = String(i + 1);
      globo.querySelector("p").textContent = g.txt;
      foco.hidden = globo.hidden = false;
      const gw = globo.offsetWidth, gh = globo.offsetHeight;
      let x = Math.min(Math.max(8, r.left + r.width / 2 - gw / 2), window.innerWidth - gw - 8);
      let y = r.bottom + 14; if (y + gh > window.innerHeight - 8) y = Math.max(8, r.top - gh - 14);
      // si cae encima de la tarjeta del paso, se pone al otro lado del control
      const c = card.getBoundingClientRect();
      if (y < c.bottom && y + gh > c.top && x < c.right && x + gw > c.left) y = Math.max(8, r.top - gh - 14);
      Object.assign(globo.style, { left: x + "px", top: y + "px" });
    });
  }
  window.addEventListener("resize", () => { if (estado === "interfaz") mostrarGlobo(globoActual); });

  /* ---------- navegación ---------- */
  let estado = null, previo = null, audioPedido = false;
  function ir(paso, arg) {
    if (estado && estado !== paso) { pausar(); botonActivo = null; }
    estado = paso; card.scrollTop = 0; vistaInferior();
    if (paso !== "interfaz") ocultarGlobo();
    escenas[paso](arg);
    (card.querySelector(".tour-prim") || card.querySelector("button"))?.focus({ preventScroll: true });
  }
  card.addEventListener("click", ev => {
    const b = ev.target.closest("button"); if (!b || b.disabled) return;
    if (b.dataset.ir === "fin") return terminar();
    if (b.dataset.ir === "r3d") return recorrido3D();
    if (!audioPedido) { audioPedido = true; sonido.activarSonido?.(); }   // el primer clic del recorrido enciende el audio (el navegador lo exige)
    if (b.dataset.tocar) return tocar(b, () => prepararToque(b.dataset.tocar));
    if (b.dataset.energia) { comparar.energia = b.dataset.energia;
      for (const c of card.querySelectorAll(".tour-chip")) { const on = c === b; c.classList.toggle("on", on); c.setAttribute("aria-pressed", String(on)); }
      for (const n of card.querySelectorAll(".tour-comp-n")) n.textContent = "cargando…";
      return pintarCompositores(); }
    if (b.dataset.comp) { const k = b.dataset.comp, s = comparar.sel, i = s.indexOf(k);
      if (i >= 0) s.splice(i, 1); else { s.push(k); if (s.length > 2) s.shift(); }
      return marcarCompositores(); }
    if (b.dataset.ir) return ir(b.dataset.ir);
    if (b.dataset.globo) { const i = globoActual + Number(b.dataset.globo); return i >= GLOBOS.length ? ir("repetir") : ir("interfaz", Math.max(0, i)); }
  });

  function empezar() {
    previo = { color: $("colorModeSel")?.value, scope: $("scopeSel")?.value, inst: Object.fromEntries(Object.entries(sonido.cfg.pistas).map(([k, p]) => [k, p.instrumento])) };
    capa.hidden = false; document.body.classList.add("tour-activo");
    r3d(false); fijarVista(true);
    const bienvenida = $("welcomeOverlay"); if (bienvenida) bienvenida.hidden = true;   // la bienvenida del visor va después
    if (sonido.cfg.exp) sonido.modoEl?.click();                                            // el recorrido es del Modo Aprendiz
    sonido.precargar = true;
    elegir("compareSel", "none"); elegir("energySel", CASCADA.energia); elegir("primarySel", CASCADA.primaria);
    elegir("colorModeSel", "family");                      // los colores de las secciones de la orquesta
    elegir("scopeSel", "full");                            // un mismo reloj para todas las cascadas (escena 6)
    for (const [e, id] of Object.entries(INSTRUMENTO)) sonido.cambiarInstrumento(e, id);
    comparar.sel = ["gamma", "hierro"]; comparar.energia = "1000";
    sonido.fijarVolumen?.(VOLUMEN_INICIAL); sonido.activarSonido?.();
    ir("e1");
  }
  function cerrarIntro() {
    pausar(); botonActivo = null; ocultarGlobo();
    capa.hidden = true; document.body.classList.remove("tour-activo");
    sinSolo(); familias({ em: 1, mu: 1, hd: 1 });
    elegir("compareSel", "none"); elegir("primarySel", CASCADA.primaria); elegir("energySel", CASCADA.energia);
    if (previo?.color) elegir("colorModeSel", previo.color);
    if (previo?.scope) elegir("scopeSel", previo.scope);
    if (previo?.inst) for (const [e, id] of Object.entries(previo.inst)) if (sonido.cfg.pistas[e]?.instrumento !== id) sonido.cambiarInstrumento(e, id);
    sonido.precargar = false; fijarVista(false);           // el mouse vuelve a mover la vista
    estado = null;
  }
  function terminar() {
    cerrarIntro();
    // exploración libre: la misma acción que «Explorar dentro (Libre)» del visor
    const libre = $("btnExploreFree"), bienvenida = $("welcomeOverlay");
    if (libre && bienvenida) libre.click();
    r3d(false);
  }

  /* el audio se desbloquea con el primer clic o tecla (conectar.js) */
  function desbloquearAudio() { if (sonido.cfg.activo && sonido.ctx?.state !== "running") sonido.desbloquear?.(); }

  /* ---------- «Conocer más» (volver a ver la guía) ---------- */
  const mas = document.createElement("button");
  mas.type = "button"; mas.className = "tour-mas"; mas.innerHTML = '<span aria-hidden="true">ⓘ</span> Conocer más'; mas.title = "Volver a ver el recorrido";
  mas.onclick = empezar;
  const r3dBtn = document.createElement("button");
  r3dBtn.type = "button"; r3dBtn.className = "tour-mas"; r3dBtn.textContent = "Recorrido 3D";
  r3dBtn.title = "Escudo · Cascada · Subsuelo · comparación de cascadas · Laboratorio";
  r3dBtn.onclick = recorrido3D;
  const barra = sonido.barraEl; if (barra) { barra.prepend(r3dBtn); barra.prepend(mas); } else document.body.append(mas, r3dBtn);

  /* ---------- pestaña «Controles» en la exploración libre (dentro del domo) ---------- */
  const ctl = document.createElement("aside");
  ctl.className = "tour-ctl"; ctl.setAttribute("aria-label", "Controles de movimiento");
  ctl.innerHTML = `<button type="button" class="tour-ctl-cab" aria-expanded="true">Controles <span aria-hidden="true">▾</span></button>
    <ul class="tour-ctl-lista"><li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> caminar</li><li><kbd>M</kbd> entrar / salir del domo</li>
      <li><kbd>Clic</kbd> en la escena: mirar con el ratón</li><li><kbd>Esc</kbd> soltar el ratón</li><li><kbd>H</kbd> ocultar el HUD</li></ul>`;
  document.body.appendChild(ctl);
  const cab = ctl.querySelector(".tour-ctl-cab");
  cab.onclick = () => { const ab = ctl.classList.toggle("plegada"); cab.setAttribute("aria-expanded", String(!ab)); };
  const ubicarCtl = () => {
    const pp = $("profilePanel"), raizDoc = document.documentElement.style; if (!pp) return;
    raizDoc.setProperty("--tour-ctl-abajo", Math.round(window.innerHeight - pp.getBoundingClientRect().top + 8) + "px");
    // el panel izquierdo del Modo Experimental termina antes de «Controles» (o del perfil, si «Controles» no se ve)
    const tope = getComputedStyle(ctl).display !== "none" ? ctl.getBoundingClientRect().top : pp.getBoundingClientRect().top;
    raizDoc.setProperty("--snd-izq-libre", Math.round(window.innerHeight - tope + 10) + "px");
  };
  window.addEventListener("resize", ubicarCtl); setTimeout(ubicarCtl, 500);
  new MutationObserver(() => requestAnimationFrame(ubicarCtl)).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  if (window.ResizeObserver) new ResizeObserver(ubicarCtl).observe(ctl);
  if (window.ResizeObserver && $("profilePanel")) new ResizeObserver(ubicarCtl).observe($("profilePanel"));

  return { empezar, terminar, recorrido3D, ir };
}
