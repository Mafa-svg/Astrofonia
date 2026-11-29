/* Conecta la sonificación al visor 3D SIN modificar ningún archivo del visor.
 *
 * Corre dentro de la página del visor (src/visor/index.html) y solo LEE lo que el visor muestra:
 *   - qué cascadas están elegidas: #primarySel (A), #compareSel (B «vs»), #energySel, #energySelB (si existe), #scopeSel
 *   - el reloj: la barra #timeline (0…1000), el botón #btnPlay («Pausar» = reproduciendo), #speedSel (Vel)
 *   - el modo: <body class="in-dome"> (dentro del domo el visor anda a 0.75× y no rebobina), #chkLiveFront
 *   - las familias visibles: #chk_em, #chk_mu, #chk_hd
 *   - el menú «Color» (#colorModeSel): las pistas del panel toman los mismos colores que las trazas
 * Con eso calcula el mismo tiempo simulado que el visor, usando sus propias funciones (modules/simulation.js),
 * y se lo pasa al sonificador en cada cuadro. Los .c3d se leen con el cargador del visor (modules/loader.js):
 * el navegador los sirve desde su caché, porque el visor ya los descargó.
 *
 * Se carga de dos maneras (ver README.md):
 *   1. sonido/index.html abre el visor y le inyecta este archivo (no cambia nada del visor);
 *   2. si el equipo lo decide, una línea en index.html del visor:
 *        <script type="module" src="sonido/conectar.js"></script>
 */
import { SonificacionVisor, particulasDe } from "./sonificacion.js";
import { fetchDatasetIfNeeded } from "../modules/loader.js";
import { getCompareTimes } from "../modules/simulation.js";
import { cacheKey, BASE_DURATION_SEC, ENERGY_LABELS } from "../modules/config.js";
import { aplicarAjustesVisor } from "./ajustes-visor.js";
import { prepararRecorrido } from "./recorrido.js";

// si el visor ya trae el panel por otra vía (p. ej. las líneas antiguas en app.js), no se duplica
if (SonificacionVisor.instancias > 0 || document.getElementById("btnSonido")) {
  console.warn("[sonido] el visor ya tiene un panel de sonido (¿app.js con las líneas antiguas «[sonificación]»?): no se agrega otro");
} else if (!window.__sonidoConectado) {
  window.__sonidoConectado = true;

  const aqui = new URL("./", import.meta.url).href;
  if (!document.querySelector('link[data-sonido]')) {
    const css = document.createElement("link");
    css.rel = "stylesheet"; css.href = aqui + "sonido.css"; css.dataset.sonido = "";
    document.head.appendChild(css);
    const css2 = document.createElement("link");             // ajustes visuales del visor (ver ajustes-visor.css)
    css2.rel = "stylesheet"; css2.href = aqui + "ajustes-visor.css"; css2.dataset.sonido = "";
    document.head.appendChild(css2);
    const css3 = document.createElement("link");             // recorrido inicial (Modo Aprendiz)
    css3.rel = "stylesheet"; css3.href = aqui + "recorrido.css"; css3.dataset.sonido = "";
    document.head.appendChild(css3);
  }

  const $ = id => document.getElementById(id);
  const ui = {
    primary: $("primarySel"), compare: $("compareSel"), energy: $("energySel"), energyB: $("energySelB"), scope: $("scopeSel"),
    timeline: $("timeline"), play: $("btnPlay"), speed: $("speedSel"), live: $("chkLiveFront"),
    em: $("chk_em"), mu: $("chk_mu"), hd: $("chk_hd"), color: $("colorModeSel"),
  };
  const faltan = Object.entries(ui).filter(([, v]) => !v).map(([k]) => k);
  if (faltan.length) console.warn("[sonido] el visor cambió: no encuentro", faltan.join(", "));

  const sonido = new SonificacionVisor({ base: aqui });
  /* el sonido empieza activo: el navegador solo deja arrancar el audio tras un gesto (clic o tecla) */
  let desbloqueado = false;
  const arrancarAudio = () => {
    if (!sonido.cfg.activo) return;
    sonido.desbloquear().then(() => { desbloqueado = sonido.ctx?.state === "running"; }).catch(() => {});
  };
  sonido._pedirArranque = arrancarAudio;
  arrancarAudio();
  const enInteraccion = () => {
    if (!sonido.cfg.activo) return;
    sonido.activarSonido?.().then(() => { desbloqueado = sonido.ctx?.state === "running"; }).catch(() => {});
  };
  window.addEventListener("pointerdown", enInteraccion, { passive: true, capture: true });
  window.addEventListener("keydown", enInteraccion, { passive: true, capture: true });
  for (const id of ["btnStartTour", "btnExploreFree", "btnJumpOrbit"]) $(id)?.addEventListener("click", enInteraccion);
  aplicarAjustesVisor(sonido);
  // recorrido inicial: la bienvenida del visor queda para después; el recorrido empieza cuando el panel está listo
  const bienvenida = $("welcomeOverlay"); if (bienvenida) bienvenida.hidden = true;
  sonido.listo.then(() => { sonido.recorrido = prepararRecorrido(sonido); sonido.recorrido.empezar(); })
    .catch(e => console.error("[sonido] recorrido", e));

  /* ---- carga de cascadas en un worker (fuera del hilo principal); si el navegador no puede, se hace aquí ---- */
  let worker = null, nPed = 0; const espera = new Map();
  try {
    worker = new Worker(new URL("./cargador-worker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => { const p = espera.get(data.id); if (!p) return; espera.delete(data.id); data.ok ? p.ok(data) : p.mal(new Error(data.error)); };
    worker.onerror = e => { console.warn("[sonido] sin cargador en segundo plano", e.message || e); worker = null; for (const p of espera.values()) p.reintentar(); espera.clear(); };
  } catch (e) { worker = null; }
  function cargarAqui(clave, energia) {
    return fetchDatasetIfNeeded(clave, energia, {}).then(d => ({ t_full: d.t_full, t_core: d.t_core, label: d.label, sonido: particulasDe(d) }));
  }
  function cargarEnSegundoPlano(clave, energia) {
    if (!worker) return cargarAqui(clave, energia);
    return new Promise((ok, mal) => {
      const id = ++nPed;
      espera.set(id, { ok, mal, reintentar: () => cargarAqui(clave, energia).then(ok, mal) });
      worker.postMessage({ id, clave, energia, base: location.href });
    });
  }

  /* ---- cascadas: solo se guarda lo que el sonido necesita (partículas + ventanas de tiempo) ---- */
  const listas = {}, pedidas = {};
  function cascada(clave, energia) {
    if (!clave || clave === "none" || clave.startsWith("custom_")) return null;   // CSV propios: sin sonido
    const ck = cacheKey(clave, energia);
    if (listas[ck]) return listas[ck];
    const quiere = sonido.cfg.activo || sonido.precargar || (sonido.raiz && !sonido.raiz.hidden);   // sonido activo, recorrido o panel abierto
    if (!pedidas[ck] && quiere) {                          // no se carga mientras nadie la necesita
      pedidas[ck] = cargarEnSegundoPlano(clave, energia)
        .then(d => { listas[ck] = { t_full: d.t_full, t_core: d.t_core, label: `${d.label} ${ENERGY_LABELS[energia] || energia + " GeV"}`, __sonido: d.sonido }; })
        .catch(e => { console.error("[sonido]", e); delete pedidas[ck]; });
    }
    return null;
  }

  /* ---- arrastre de la barra de tiempo: silencio mientras se arrastra ---- */
  let arrastrando = false;
  ui.timeline?.addEventListener("pointerdown", () => { arrastrando = true; });
  for (const ev of ["pointerup", "pointercancel"]) window.addEventListener(ev, () => { arrastrando = false; });

  /* ---- reloj: la barra guarda el progreso en milésimas; entre saltos se interpola con la misma fórmula
     del visor (progreso += dt · Vel · escala / BASE_DURATION_SEC) para que las notas no salgan a tirones ---- */
  let progreso = 0, tUlt = null;
  function cuadro(ts) {
    requestAnimationFrame(cuadro);
    const dt = tUlt === null ? 0 : Math.min(0.1, (ts - tUlt) / 1000); tUlt = ts;

    if (ui.color) sonido.colores(ui.color.value);
    const energia = Number(ui.energy?.value) || 1000;
    // la cascada B tiene su propia energía si el visor trae #energySelB; si no, comparte la de A
    const energiaB = ui.energyB ? Number(ui.energyB.value) || energia : energia;
    const dA = cascada(ui.primary?.value, energia);
    const dB = cascada(ui.compare?.value, energiaB);
    if (!dA) { sonido.actualizar({ dA: null, tA: 0, reproduciendo: false }); return; }

    const enDomo = document.body.classList.contains("in-dome");
    const reproduciendo = (ui.play?.textContent || "").trim().toLowerCase().startsWith("paus");
    const escala = enDomo ? 0.75 : 1.0;
    const vel = Number(ui.speed?.value) || 1;
    const barra = (Number(ui.timeline?.value) || 0) / 1000;

    if (reproduciendo && !arrastrando) progreso += dt * vel * escala / BASE_DURATION_SEC;
    if (!reproduciendo || arrastrando || Math.abs(progreso - barra) > 0.004) progreso = barra;  // resincroniza (pausa, salto, reinicio)
    progreso = Math.min(1, Math.max(0, progreso));

    const { tA, tB, isReversing } = getCompareTimes(progreso, !!ui.live?.checked && !enDomo, dA, dB, ui.scope?.value || "full");
    sonido.actualizar({
      dA, dB, tA, tB,
      reproduciendo: reproduciendo && !isReversing && !arrastrando && (desbloqueado || sonido.ctx?.state === "running"),
      velocidad: vel * escala,
      familias: { em: ui.em?.checked !== false, mu: ui.mu?.checked !== false, hd: ui.hd?.checked !== false },
    });
  }
  requestAnimationFrame(cuadro);
  window.__sonido = sonido;   // para depurar desde la consola
}
