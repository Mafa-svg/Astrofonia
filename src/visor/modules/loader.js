// ============================================================
// loader.js — Carga asíncrona de datasets C3D y CSV
// ============================================================
import { cacheKey, c3dUrl, PRIMARY_MAP } from "./config.js";
import { parseC3dToDataset, parseCsvToDataset } from "./parser.js";

let customCsvCounter = 0;

/**
 * Descarga y parsea un .c3d si no está en caché.
 * @returns {Promise<object>} dataset
 */
export async function fetchDatasetIfNeeded(primaryKey, energyGeV, datasetCache, onLabelUpdate) {
  const ck = cacheKey(primaryKey, energyGeV);
  if (datasetCache[ck]) return datasetCache[ck];

  const meta = PRIMARY_MAP[primaryKey];
  if (!meta) throw new Error(`Primaria desconocida: ${primaryKey}`);

  const url  = c3dUrl(primaryKey, energyGeV);
  const resolvedUrl = new URL(url, window.location.href).href;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} (${resolvedUrl})`);

  const buf = await resp.arrayBuffer();
  const ds  = parseC3dToDataset(buf, meta.label);
  datasetCache[ck] = ds;

  if (onLabelUpdate) onLabelUpdate(primaryKey, ds);
  return ds;
}

/**
 * Lee uno o varios archivos CSV del input[type=file] y los añade al caché
 * sin sobrescribir las primarias estándar cuando el archivo es arbitrario.
 * @returns {Promise<{ key: string, dataset: object, isCustom: boolean }[]>}
 */
export async function loadCsvFiles(files, energyGeV, datasetCache, primaries) {
  const results = [];
  for (const f of files) {
    const lower   = f.name.toLowerCase();
    const matched = primaries.find(p => lower.startsWith(p.key + "_"));
    let key, label, isCustom;

    if (matched) {
      key      = matched.key;
      label    = matched.label;
      isCustom = false;
    } else {
      customCsvCounter += 1;
      key      = `custom_${customCsvCounter}`;
      label    = f.name.replace(/\.csv$/i, "");
      isCustom = true;
    }

    const text = await f.text();
    const ds   = parseCsvToDataset(text, label);
    datasetCache[cacheKey(key, energyGeV)] = ds;
    results.push({ key, dataset: ds, isCustom });
  }
  return results;
}