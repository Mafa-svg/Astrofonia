// ============================================================
// config.js — Constantes globales del visor
// ============================================================

export const C3D_DIR = "../datos/DATOS_CSV/seguimiento/muestras_visor";

export const ENERGIES = [100, 300, 1000, 3000, 10000];
export const ENERGY_LABELS = { 100: "100 GeV", 300: "300 GeV", 1000: "1 TeV", 3000: "3 TeV", 10000: "10 TeV" };

export const PRIMARIES = [
  { key: "gamma",   label: "fotón"  },
  { key: "proton",  label: "protón" },
  { key: "helio",   label: "He-4"   },
  { key: "carbono", label: "C-12"   },
  { key: "oxigeno", label: "O-16"   },
  { key: "silicio", label: "Si-28"  },
  { key: "hierro",  label: "Fe-56"  },
];

export const PRIMARY_MAP = Object.fromEntries(PRIMARIES.map(p => [p.key, p]));

export const FAMILY_ORDER = ["em", "mu", "hd"];
export const FAMILY_INDEX  = { em: 0, mu: 1, hd: 2 };

export const Q_LOW  = 0.01;
export const Q_HIGH = 0.99;
export const PAD_FRAC = 0.05;

export const BASE_DURATION_SEC = 10.0;
export const LIVE_FWD_SPLIT   = 0.89;

export const E_MIN_REF  = 0.003;
export const E_MAX_REF  = 100.0;
export const LOG_E_MIN  = Math.log10(E_MIN_REF);
export const LOG_E_SPAN = Math.log10(E_MAX_REF) - LOG_E_MIN;

export const C_M_US = 299.792458;   // velocidad de la luz en m/µs

export const N_Z_BINS   = 36;
export const N_T_SLICES = 64;

/** Genera la URL de un archivo .c3d dado la partícula primaria y energía en GeV */
export function c3dUrl(primaryKey, energyGeV) {
  const eStr = String(energyGeV).padStart(5, "0");
  return `${C3D_DIR}/${primaryKey}_E${eStr}GeV_Z00_A000.c3d`;
}

/** Clave de caché para dataset */
export function cacheKey(primaryKey, energyGeV) {
  return `${primaryKey}@${energyGeV}`;
}
