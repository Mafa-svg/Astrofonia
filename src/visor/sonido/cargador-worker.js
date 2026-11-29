/* Cargador en segundo plano: descarga y lee la simulación (.c3d) y arma sus partículas fuera del hilo principal,
 * para que la animación y el sonido no se congelen mientras llega una cascada nueva (sobre todo al comparar).
 * Usa el mismo lector del visor (modules/parser.js) y la misma función del sonido (particulas.js). */
import { parseC3dToDataset } from "../modules/parser.js";
import { c3dUrl, PRIMARY_MAP } from "../modules/config.js";
import { particulasDe } from "./particulas.js";

self.onmessage = async ({ data: { id, clave, energia, base } }) => {
  try {
    const meta = PRIMARY_MAP[clave]; if (!meta) throw new Error("Primaria desconocida: " + clave);
    const url = new URL(c3dUrl(clave, energia), base);
    const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status} (${url})`);
    const d = parseC3dToDataset(await r.arrayBuffer(), meta.label);
    const s = particulasDe(d);
    self.postMessage({ id, ok: true, t_full: d.t_full, t_core: d.t_core, label: d.label, sonido: s }, [s.t0s.buffer, s.t1s.buffer]);
  } catch (e) { self.postMessage({ id, ok: false, error: String(e && e.message || e) }); }
};
