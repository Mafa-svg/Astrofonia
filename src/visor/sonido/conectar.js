/* Conecta la sonificación al visor 3D SIN modificar ningún archivo del visor. */
import { SonificacionVisor, particulasDe } from "./sonificacion.js";
import { fetchDatasetIfNeeded } from "../modules/loader.js";
import { getCompareTimes } from "../modules/simulation.js";
import { cacheKey, BASE_DURATION_SEC, ENERGY_LABELS } from "../modules/config.js";
import { aplicarAjustesVisor } from "./ajustes-visor.js";
import { prepararRecorrido } from "./recorrido.js";

if (SonificacionVisor.instancias > 0 || document.getElementById("btnSonido")) {
  console.warn("[sonido] el visor ya tiene un panel de sonido (¿app.js con las líneas antiguas «[sonificación]»?): no se agrega otro");
} else if (!window.__sonidoConectado) {
  window.__sonidoConectado = true;

  const aqui = new URL("./", import.meta.url).href;
  if (!document.querySelector('link[data-sonido]')) {
    const css = document.createElement("link");
    css.rel = "stylesheet"; css.href = aqui + "sonido.css"; css.dataset.sonido = "";
    document.head.appendChild(css);
    const css2 = document.createElement("link");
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

  const listas = {}, pedidas = {};
  function cascada(clave, energia) {
    if (!clave || clave === "none" || clave.startsWith("custom_")) return null;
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

  let arrastrando = false;
  ui.timeline?.addEventListener("pointerdown", () => { arrastrando = true; });
  for (const ev of ["pointerup", "pointercancel"]) window.addEventListener(ev, () => { arrastrando = false; });

  let progreso = 0, tUlt = null;
  function cuadro(ts) {
    requestAnimationFrame(cuadro);
    const dt = tUlt === null ? 0 : Math.min(0.1, (ts - tUlt) / 1000); tUlt = ts;

    if (ui.color) sonido.colores(ui.color.value);
    const energia = Number(ui.energy?.value) || 1000;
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
    if (!reproduciendo || arrastrando || Math.abs(progreso - barra) > 0.004) progreso = barra;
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
  window.__sonido = sonido;
}