/* Ajustes visuales del visor aplicados desde la capa de sonido (sin modificar los archivos del visor).
 * Los carga conectar.js. Si el equipo los adopta en el visor, este archivo y ajustes-visor.css se pueden quitar.
 *
 *  1. Brillo: la barra «Brillo» va de −1 a 0,8 (antes 0 a 1,6) y es la mitad de ancha. Por encima de 0 sigue controlando el resplandor
 *     (bloom) como siempre; por debajo de 0 el resplandor queda en 0 y además baja la exposición del render,
 *     para distinguir con delicadeza los colores de las trazas donde se superponen.
 *  - La etiqueta del estado de visualización ya no dice «· MODO CIENTÍFICO».
 *  - «Ocultar HUD» pasa a «Ocultar HUD (h)» y se mueve junto a Vista 3D / Planta / Perfil.
 *  6. Modo Experimental: la curva del «Perfil longitudinal» (cascada A) pasa a morado.
 *  8. Las pistas del panel de sonido no se montan sobre las leyendas de abajo a la derecha.
 *  (2, 3, 4, 5, 7 y 8 de estilo están en ajustes-visor.css)
 */
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const EXPOSICION_VISOR = 1.08;               // la del visor (modules/scene.js)
const MORADO = "#b388ff", MORADO_RELLENO = "rgba(179, 136, 255, 0.18)";

export function aplicarAjustesVisor(sonido) {
  const $ = id => document.getElementById(id);

  /* ---- 1. brillo por debajo de 0 = menos exposición ---- */
  let exposicion = null;                      // null = no tocar (la del visor)
  // el último paso del visor (OutputPass) aplica la exposición del renderer: se ajusta justo antes
  const render = OutputPass.prototype.render;
  if (!render.__ajusteBrillo) {
    const nuevo = function (renderer, ...a) { if (exposicion !== null) renderer.toneMappingExposure = exposicion; return render.call(this, renderer, ...a); };
    nuevo.__ajusteBrillo = true;
    OutputPass.prototype.render = nuevo;
  }
  const sl = $("bloomSlider");
  if (sl && typeof sl.oninput === "function") {
    const delVisor = sl.oninput;
    sl.min = "-1"; sl.max = "0.8";                       // recorrido recortado: el máximo del visor (1,6) era demasiado
    if (Number(sl.value) > 0.8) { sl.value = "0.8"; delVisor.call(sl, new Event("input")); }
    sl.title = "Brillo: a la derecha de 0, más resplandor; a la izquierda de 0, menos exposición (colores más delicados)";
    sl.oninput = ev => {
      const v = Number(sl.value);
      if (v >= 0) { exposicion = EXPOSICION_VISOR; delVisor.call(sl, ev); }
      else {                                   // resplandor en 0 y exposición de 1,08 → 0,16
        sl.value = "0"; delVisor.call(sl, ev); sl.value = String(v);
        exposicion = EXPOSICION_VISOR * (1 + 0.85 * v);
      }
    };
  }

  /* ---- 6. perfil longitudinal: curva de la cascada A en morado en modo Experimental ---- */
  const cv = $("profileCv"), ctx = cv && cv.getContext("2d");
  if (ctx && !ctx.__ajusteColor) {
    ctx.__ajusteColor = true;
    const P = CanvasRenderingContext2D.prototype;
    const dS = Object.getOwnPropertyDescriptor(P, "strokeStyle"), dF = Object.getOwnPropertyDescriptor(P, "fillStyle");
    const exp = () => document.body.classList.contains("snd-exp");
    Object.defineProperty(ctx, "strokeStyle", { configurable: true, get() { return dS.get.call(this); },
      set(v) { dS.set.call(this, exp() && v === "#ffbe55" ? MORADO : v); } });
    Object.defineProperty(ctx, "fillStyle", { configurable: true, get() { return dF.get.call(this); },
      set(v) { dF.set.call(this, exp() && v === "rgba(255, 190, 85, 0.16)" ? MORADO_RELLENO : v); } });
  }

  /* ---- etiqueta del estado de visualización sin «· MODO CIENTÍFICO» ---- */
  const badge = $("modeBadge");
  if (badge) {
    const limpiar = () => { const t = badge.textContent, n = t.replace(/\s*·\s*MODO CIENT[IÍ]FICO/i, ""); if (n !== t) badge.textContent = n; };
    limpiar(); new MutationObserver(limpiar).observe(badge, { childList: true, characterData: true, subtree: true });
  }

  /* ---- «Ocultar HUD (h)» junto a Vista 3D / Planta / Perfil ---- */
  const hud = $("btnToggleHud"), perfil = $("btnSide");
  if (hud) { hud.textContent = "Ocultar HUD (h)"; hud.title = "Ocultar los paneles (tecla H)"; }
  if (hud && perfil && perfil.parentNode) perfil.parentNode.insertBefore(hud, perfil.nextSibling);

  /* ---- 8. las pistas no tapan las leyendas de abajo a la derecha ---- */
  const leyendas = $("legendsWrap");
  const ajustar = () => {
    const pc = sonido.raiz && sonido.raiz.querySelector(".snd-pistas-card");
    if (!pc || !leyendas || sonido.raiz.hidden) return;
    const tope = leyendas.getBoundingClientRect().top || window.innerHeight;
    const disp = Math.floor(tope - 10 - pc.getBoundingClientRect().top);
    pc.style.maxHeight = Math.max(140, disp) + "px";
  };
  window.addEventListener("resize", ajustar);
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(ajustar);
    if (leyendas) ro.observe(leyendas);
    const vigilar = () => { if (sonido.raiz) { ro.observe(sonido.raiz); } else setTimeout(vigilar, 300); };
    vigilar();
  }
}
