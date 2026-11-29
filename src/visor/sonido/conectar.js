/* Conecta la sonificación al visor 3D SIN modificar ningún archivo del visor. */
import { SonificacionVisor, particulasDe } from "./sonificacion.js";
import { fetchDatasetIfNeeded } from "../modules/loader.js";
import { getCompareTimes } from "../modules/simulation.js";
import { cacheKey, BASE_DURATION_SEC, ENERGY_LABELS } from "../modules/config.js";
import { aplicarAjustesVisor } from "./ajustes-visor.js";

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
  let desbloqueado = false;
  const arrancarAudio = () => {
    if (!sonido.cfg.activo) return;
    sonido.desbloquear().then(() => {
      desbloqueado = sonido.ctx?.state === "running";
    }).catch(() => {});
  };
  sonido._pedirArranque = arrancarAudio;
  arrancarAudio();

  const enInteraccion = () => {
    if (!sonido.cfg.activo) return;
    sonido.activarSonido?.().then(() => {
      desbloqueado = sonido.ctx?.state === "running";
    }).catch(() => {});
  };
  window.addEventListener("pointerdown", enInteraccion, { passive: true });
  window.addEventListener("keydown", enInteraccion, { passive: true });
  for (const id of ["btnStartTour", "btnExploreFree", "btnJumpOrbit"]) {
    $(id)?.addEventListener("click", enInteraccion);
  }

  aplicarAjustesVisor(sonido);

  const listas = {}, pedidas = {};
  function cascada(clave, energia) {
    if (!clave || clave === "none" || clave.startsWith("custom_")) return null;
    const ck = cacheKey(clave, energia);
    if (listas[ck]) return listas[ck];
    const quiere = sonido.cfg.activo || (sonido.raiz && !sonido.raiz.hidden);
    if (!pedidas[ck] && quiere) {
      pedidas[ck] = fetchDatasetIfNeeded(clave, energia, {})
        .then(d => {
          listas[ck] = {
            t_full: d.t_full,
            t_core: d.t_core,
            label: `${d.label} ${ENERGY_LABELS[energia] || energia + " GeV"}`,
            __sonido: particulasDe(d)
          };
        })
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