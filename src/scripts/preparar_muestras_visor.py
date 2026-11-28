"""Prepara muestras binarias compactas (.c3d) de todas las primarias y energias para visor_3d/."""
import argparse
import csv
import json
import struct
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq


FAMILIAS = ("em", "mu", "hd")
FAM_TO_IDX = {"em": 0, "mu": 1, "hd": 2}
Q_LOW = 0.01
Q_HIGH = 0.99
PAD_FRAC = 0.05
DEFAULT_MAX_SEGMENTS = 350_000


def padded_limits(values: np.ndarray, q_low: float, q_high: float, pad_frac: float):
    n = values.size
    if n == 0:
        return [0.0, 1.0]
    if n < 20:
        lo = float(values.min())
        hi = float(values.max())
    else:
        lo, hi = np.quantile(values, [q_low, q_high])
        lo = float(lo)
        hi = float(hi)
    span = hi - lo
    pad = 1.0 if span == 0.0 else pad_frac * span
    return [lo - pad, hi + pad]


def map_species_vector(fam_idx: np.ndarray, code: np.ndarray) -> np.ndarray:
    sp = np.full(fam_idx.shape, 4, dtype=np.uint8)
    sp[(code == 5) | (code == 6) | (fam_idx == 1)] = 3
    sp[code == 2] = 2
    sp[code == 3] = 1
    sp[code == 1] = 0
    return sp


def compute_first_interaction(t0: np.ndarray, x0: np.ndarray, y0: np.ndarray, z0: np.ndarray,
                              x1: np.ndarray, y1: np.ndarray, z1: np.ndarray, t1: np.ndarray):
    n = t0.size
    if n == 0:
        return None
    order = np.argsort(t0, kind="mergesort")
    t0_s = t0[order]
    pos = np.flatnonzero((t0_s[:-1] > 0.0) & (np.abs(t0_s[1:] - t0_s[:-1]) <= 1e-4))
    if pos.size > 0:
        idx = int(order[pos[0]])
        return {
            "x": float(x0[idx]),
            "y": float(y0[idx]),
            "z": float(z0[idx]),
            "t": float(t0[idx]),
        }
    idx0 = int(order[0])
    return {
        "x": float(x1[idx0]),
        "y": float(y1[idx0]),
        "z": float(z1[idx0]),
        "t": float(t1[idx0]),
    }


def select_indices(fam_idx: np.ndarray, energy: np.ndarray, t0: np.ndarray, max_segments: int, seed: int = 42) -> np.ndarray:
    n = fam_idx.size
    if n <= max_segments:
        return np.arange(n, dtype=np.int64)

    mu_hd = np.flatnonzero((fam_idx == 1) | (fam_idx == 2))
    em = np.flatnonzero(fam_idx == 0)

    # Conservar todos los muones y hadrones hasta el 40% del presupuesto como máximo
    max_non_em = int(max_segments * 0.4)
    if mu_hd.size > max_non_em:
        mu_hd = mu_hd[np.linspace(0, mu_hd.size - 1, max_non_em, dtype=np.int64)]

    em_budget = max_segments - mu_hd.size
    if em.size <= em_budget:
        return np.concatenate([mu_hd, em])

    # Conservar esqueleto energetico EM (top 35% del presupuesto EM) + muestreo estratificado temporal del resto
    em_e = energy[em]
    top_k = min(em.size, max(1, int(em_budget * 0.35)))
    part = np.argpartition(em_e, em.size - top_k)
    top_local = part[em.size - top_k:]
    rest_local = part[:em.size - top_k]

    rest_budget = em_budget - top_k
    if rest_budget > 0 and rest_local.size > 0:
        # Ordenar el resto por t0 y muestrear uniformemente para preservar el perfil longitudinal
        rest_order = rest_local[np.argsort(t0[em[rest_local]], kind="mergesort")]
        pick_pos = np.linspace(0, rest_order.size - 1, rest_budget, dtype=np.int64)
        rest_pick = rest_order[pick_pos]
        chosen_em = em[np.concatenate([top_local, rest_pick])]
    else:
        chosen_em = em[top_local]

    return np.concatenate([mu_hd, chosen_em])


def build_c3d(parquet_path: Path, out_path: Path, primary: str, energy_gev: int, id_cascada: str, max_segments: int):
    cols = [
        "familia_archivo", "codigo_corsika", "energia_segmento_GeV",
        "x_inicio_cm", "y_inicio_cm", "z_inicio_cm", "t_inicio_s",
        "x_fin_cm", "y_fin_cm", "z_fin_cm", "t_fin_s",
    ]
    table = pq.read_table(parquet_path, columns=cols)
    n_total = table.num_rows

    fam_raw = table.column("familia_archivo").to_numpy(zero_copy_only=False)
    fam_idx = np.empty(n_total, dtype=np.uint8)
    fam_idx[fam_raw == "em"] = 0
    fam_idx[fam_raw == "mu"] = 1
    fam_idx[fam_raw == "hd"] = 2

    code = table.column("codigo_corsika").to_numpy(zero_copy_only=False).astype(np.int32, copy=False)
    e_all = table.column("energia_segmento_GeV").to_numpy(zero_copy_only=False).astype(np.float32, copy=False)

    x0_all = (table.column("x_inicio_cm").to_numpy(zero_copy_only=False) * np.float32(0.01)).astype(np.float32, copy=False)
    y0_all = (table.column("y_inicio_cm").to_numpy(zero_copy_only=False) * np.float32(0.01)).astype(np.float32, copy=False)
    z0_all = (table.column("z_inicio_cm").to_numpy(zero_copy_only=False) * np.float32(0.01)).astype(np.float32, copy=False)
    x1_all = (table.column("x_fin_cm").to_numpy(zero_copy_only=False) * np.float32(0.01)).astype(np.float32, copy=False)
    y1_all = (table.column("y_fin_cm").to_numpy(zero_copy_only=False) * np.float32(0.01)).astype(np.float32, copy=False)
    z1_all = (table.column("z_fin_cm").to_numpy(zero_copy_only=False) * np.float32(0.01)).astype(np.float32, copy=False)
    t0_all = (table.column("t_inicio_s").to_numpy(zero_copy_only=False) * np.float32(1e6)).astype(np.float32, copy=False)
    t1_all = (table.column("t_fin_s").to_numpy(zero_copy_only=False) * np.float32(1e6)).astype(np.float32, copy=False)

    total_counts = {
        "em": int(np.count_nonzero(fam_idx == 0)),
        "mu": int(np.count_nonzero(fam_idx == 1)),
        "hd": int(np.count_nonzero(fam_idx == 2)),
    }

    # Calcular estadisticas y limites fisicos sobre el 100% de la simulacion
    all_x = np.concatenate([x0_all, x1_all])
    all_y = np.concatenate([y0_all, y1_all])
    all_z = np.concatenate([z0_all, z1_all])

    bounds_core = {
        "x": padded_limits(all_x, Q_LOW, Q_HIGH, PAD_FRAC),
        "y": padded_limits(all_y, Q_LOW, Q_HIGH, PAD_FRAC),
        "z": padded_limits(all_z, Q_LOW, Q_HIGH, PAD_FRAC),
    }
    bounds_full = {
        "x": [float(all_x.min()), float(all_x.max())],
        "y": [float(all_y.min()), float(all_y.max())],
        "z": [float(all_z.min()), float(all_z.max())],
    }
    z_max = bounds_full["z"][1]

    in_core = (
        (np.maximum(x0_all, x1_all) >= bounds_core["x"][0]) & (np.minimum(x0_all, x1_all) <= bounds_core["x"][1]) &
        (np.maximum(y0_all, y1_all) >= bounds_core["y"][0]) & (np.minimum(y0_all, y1_all) <= bounds_core["y"][1]) &
        (np.maximum(z0_all, z1_all) >= bounds_core["z"][0]) & (np.minimum(z0_all, z1_all) <= bounds_core["z"][1])
    )
    core_t0 = t0_all[in_core]
    core_t1 = t1_all[in_core]
    if core_t0.size == 0:
        core_t0 = t0_all
        core_t1 = t1_all

    t_core_start = float(np.quantile(core_t0, 0.005)) if core_t0.size else 0.0
    t_core_end = max(float(np.quantile(core_t1, 0.995)) if core_t1.size else 0.1, t_core_start + 0.1)

    t_all_max = max(0.1, float(t1_all.max()) if t1_all.size else 0.1)
    if t0_all.size > 1:
        two_smallest = np.partition(t0_all, 1)[:2]
        t_branch = float(np.max(two_smallest))
    else:
        t_branch = 0.0

    first_int = compute_first_interaction(t0_all, x0_all, y0_all, z0_all, x1_all, y1_all, z1_all, t1_all)

    # Seleccionar segmentos para GPU y ordenar por (fam_idx, t0)
    sel = select_indices(fam_idx, e_all, t0_all, max_segments)
    fam_s = fam_idx[sel]
    t0_s = t0_all[sel]
    order = np.lexsort((t0_s, fam_s))
    sel = sel[order]

    fam_out = fam_idx[sel]
    sp_out = map_species_vector(fam_out, code[sel])
    sample_counts = {
        "em": int(np.count_nonzero(fam_out == 0)),
        "mu": int(np.count_nonzero(fam_out == 1)),
        "hd": int(np.count_nonzero(fam_out == 2)),
    }

    header = {
        "version": 1,
        "primary": primary,
        "energy_GeV": energy_gev,
        "id_cascada": id_cascada,
        "n_seg": int(sel.size),
        "total_rows": int(n_total),
        "total_counts": total_counts,
        "sample_counts": sample_counts,
        "zMax": float(z_max),
        "bounds_core": bounds_core,
        "bounds_full": bounds_full,
        "t_full": [0.0, t_branch, t_all_max],
        "t_core": [t_core_start, t_core_end],
        "firstInteraction": first_int,
    }
    header_bytes = json.dumps(header, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    pad_len = (-len(header_bytes)) % 4
    if pad_len:
        header_bytes += b" " * pad_len

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("wb") as f:
        f.write(b"C3D1")
        f.write(struct.pack("<I", len(header_bytes)))
        f.write(header_bytes)
        for arr in (x0_all, y0_all, z0_all, x1_all, y1_all, z1_all, t0_all, t1_all, e_all):
            f.write(np.ascontiguousarray(arr[sel], dtype="<f4").tobytes())
        f.write(np.ascontiguousarray(fam_out, dtype=np.uint8).tobytes())
        f.write(np.ascontiguousarray(sp_out, dtype=np.uint8).tobytes())

    return header


def main():
    base_cascadas = Path(__file__).resolve().parents[1] / "Cascadas"
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--max-segments", type=int, default=DEFAULT_MAX_SEGMENTS)
    parser.add_argument("--out-dir", type=Path,
                        default=base_cascadas / "DATOS_CSV" / "seguimiento" / "muestras_visor")
    args = parser.parse_args()

    cond_csv = base_cascadas / "DATOS_CSV" / "condiciones.csv"
    idx_csv = base_cascadas / "DATOS_CSV" / "seguimiento" / "indice_segmentos.csv"
    transporte_dir = base_cascadas / "TRANSPORTE"

    conds = {}
    with cond_csv.open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            conds[row["id_condicion"]] = {
                "primaria": row["primaria"],
                "energia_GeV": int(float(row["energia_total_GeV"])),
            }

    picked = {}
    with idx_csv.open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            cid = row["id_condicion"]
            if cid not in picked and int(row["segmentos"]) > 0:
                picked[cid] = row

    manifest = []
    for cid, cinfo in conds.items():
        row = picked[cid]
        pq_path = transporte_dir / row["archivo_parquet"]
        if not pq_path.is_file():
            raise FileNotFoundError(f"No existe {pq_path}")
        primary = cinfo["primaria"]
        energy = cinfo["energia_GeV"]
        out_name = f"{primary}_E{energy:05d}GeV_Z00_A000.c3d"
        out_path = args.out_dir / out_name
        hdr = build_c3d(pq_path, out_path, primary, energy, row["id_cascada"], args.max_segments)
        manifest.append({
            "file": out_name,
            "primary": primary,
            "energy_GeV": energy,
            "id_cascada": row["id_cascada"],
            "total_rows": hdr["total_rows"],
            "n_seg": hdr["n_seg"],
            "bytes": out_path.stat().st_size,
        })
        print(f"{out_name:36s} total={hdr['total_rows']:>10,d} muestra={hdr['n_seg']:>8,d} ({out_path.stat().st_size / 1e6:5.2f} MB)")

    manifest_path = args.out_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Generadas {len(manifest)} muestras en {args.out_dir}")


if __name__ == "__main__":
    main()
