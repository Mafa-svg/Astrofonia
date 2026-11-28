"""Lee, verifica y reconstruye los tres archivos PLOTSH de una corrida sin thinning."""
import argparse
import gzip
import hashlib
import json
import re
import tempfile
from collections import Counter
from pathlib import Path

import numpy as np
import pyarrow as pa
import pyarrow.compute as pc
import pyarrow.csv as csv
import pyarrow.parquet as pq


FAMILIAS = ("em", "mu", "hd")
VALORES = ("energia_segmento_GeV", "x_inicio_cm", "y_inicio_cm", "z_inicio_cm",
           "t_inicio_s", "x_fin_cm", "y_fin_cm", "z_fin_cm", "t_fin_s")
ESQUEMA = pa.schema([
    ("id_cascada", pa.string()), ("familia_archivo", pa.string()),
    ("fila_en_archivo", pa.int32()), ("codigo_corsika", pa.int32()),
    *((campo, pa.float32()) for campo in VALORES),
])
REGISTRO = np.dtype([("ini", "<i4"), ("word", "<f4", 10), ("fin", "<i4")])
LOTE = 131072


def sha256(archivo):
    with Path(archivo).open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def leer_contadores(carpeta, corrida):
    tarjeta = (carpeta / "card.inp").read_text(encoding="utf-8")
    for clave, valor in (("RUNNR", str(corrida)), ("NSHOW", "1"), ("PLOTSH", "T")):
        if not re.search(rf"(?im)^\s*{clave}\s+{valor}\s*$", tarjeta):
            raise ValueError(f"Tarjeta inesperada para {clave} en {carpeta}")
    candidato = carpeta / f"DAT{corrida:06d}.lst"
    if not candidato.exists():
        opciones = list(carpeta.glob("*.lst"))
        if len(opciones) != 1:
            raise ValueError(f"No se encontró un único listado en {carpeta}")
        candidato = opciones[0]
    texto = candidato.read_text(encoding="utf-8", errors="replace")
    patron = (r"PARTICLES STORED FOR PLOT OF\s+1\.\s+SHOWER:\s+"
              r"(\d+) ELECTRONS AND GAMMAS\s+(\d+) MUONS\s+(\d+) HADRONS")
    contadores = re.findall(patron, texto)
    if len(contadores) != 1 or "END OF RUN" not in texto:
        raise ValueError(f"Listado de fin de corrida ausente o inesperado en {candidato}")
    return dict(zip(FAMILIAS, map(int, contadores[0])))


def tabla_segmentos(registros, evento, familia, inicio):
    if not (np.all(registros["ini"] == 40) and np.all(registros["fin"] == 40)):
        raise ValueError(f"Marcadores distintos de 40 bytes en {evento}, familia {familia}")
    palabras = registros["word"]
    if not np.isfinite(palabras).all() or np.any(palabras[:, 1] < 0):
        raise ValueError(f"Valor no finito o energía negativa en {evento}, familia {familia}")
    codigo = palabras[:, 0]
    if np.any((codigo < 1) | (codigo >= 2**31) | (codigo != np.floor(codigo))):
        raise ValueError(f"Código CORSIKA inesperado en {evento}, familia {familia}")
    n = len(registros)
    # DictionaryArray evita materializar el mismo identificador miles de veces por lote.
    def constante(valor):
        return pa.DictionaryArray.from_arrays(pa.repeat(pa.scalar(0, pa.int8()), n), [valor])
    return pa.Table.from_arrays([
        constante(evento), constante(familia), np.arange(inicio, inicio+n, dtype=np.int32),
        codigo.astype(np.int32), *(palabras[:, i].copy() for i in range(1, 10)),
    ], schema=ESQUEMA)


def verificar_reconstruccion(parquet, reporte, carpeta_restaurada=None):
    """Reconstruye el flujo de bytes en orden nativo y contrasta sus tres hashes."""
    hashes = {fam: hashlib.sha256() for fam in FAMILIAS}
    filas = dict.fromkeys(FAMILIAS, 0)
    p = pq.ParquetFile(parquet)
    if not p.schema_arrow.equals(ESQUEMA, check_metadata=False):
        raise ValueError(f"Esquema PLOTSH desconocido en {parquet}")
    streams = {}
    if carpeta_restaurada is not None:
        carpeta_restaurada = Path(carpeta_restaurada)
        carpeta_restaurada.mkdir(parents=True, exist_ok=True)
        salidas = {fam: carpeta_restaurada / reporte["familias"][fam]["archivo_nativo"] for fam in FAMILIAS}
        if any(ruta.exists() for ruta in salidas.values()):
            raise FileExistsError("El directorio de restauración ya contiene archivos de la corrida")
    try:
        if carpeta_restaurada is not None:
            for fam, ruta in salidas.items():
                streams[fam] = ruta.open("xb")
        for grupo in range(p.num_row_groups):
            for lote in p.iter_batches(row_groups=[grupo], batch_size=LOTE):
                fam, = pc.unique(lote.column("familia_archivo")).to_pylist()
                evento, = pc.unique(lote.column("id_cascada")).to_pylist()
                if fam not in FAMILIAS or evento != reporte["id_cascada"]:
                    raise ValueError("Evento o familia PLOTSH sin correspondencia")
                tamanio = len(lote)
                orden = lote.column("fila_en_archivo").to_numpy()
                if not np.array_equal(orden, np.arange(filas[fam], filas[fam]+tamanio)):
                    raise ValueError(f"Numeración no continua en {fam}")
                registros = np.empty(tamanio, dtype=REGISTRO)
                registros["ini"] = registros["fin"] = 40
                for i, campo in enumerate(("codigo_corsika", *VALORES)):
                    registros["word"][:, i] = lote.column(campo).to_numpy()
                datos = memoryview(registros).cast("B")
                hashes[fam].update(datos)
                if fam in streams:
                    streams[fam].write(datos)
                filas[fam] += tamanio
        for fam in FAMILIAS:
            info = reporte["familias"][fam]
            if (hashes[fam].hexdigest() != info["sha256_nativo"] or filas[fam] != info["filas"]
                    or filas[fam] * REGISTRO.itemsize != info["bytes_nativos"]):
                raise ValueError(f"El Parquet no reproduce los bytes originales de {fam}")
    finally:
        for f in streams.values():
            f.close()
    return filas


def exportar_segmentos(carpeta_corrida, numero_corrida, id_cascada, destino, *, borrar_originales=False):
    """Crea Parquet y control JSON; opcionalmente libera originales tras validarlos."""
    carpeta, destino = Path(carpeta_corrida), Path(destino)
    if destino.suffix != ".parquet":
        raise ValueError("El destino debe terminar en .parquet")
    destino.parent.mkdir(parents=True, exist_ok=True)
    control = destino.with_suffix(".json")
    nativas = {fam: carpeta / f"DAT{numero_corrida:06d}.track_{fam}" for fam in FAMILIAS}
    contadores = leer_contadores(carpeta, numero_corrida)
    if control.exists():
        reporte = json.loads(control.read_text(encoding="utf-8"))
        if (reporte["id_cascada"] != id_cascada or reporte["numero_corrida"] != numero_corrida
                or sha256(destino) != reporte["sha256_parquet"]):
            raise ValueError(f"El resultado anterior no corresponde a {id_cascada}")
        for fam, ruta in nativas.items():
            info = reporte["familias"][fam]
            if info["filas"] != contadores[fam] or (ruta.exists() and sha256(ruta) != info["sha256_nativo"]):
                raise ValueError(f"Datos de origen cambiados en {fam}")
    else:
        for fam, ruta in nativas.items():
            if ruta.stat().st_size != contadores[fam] * REGISTRO.itemsize:
                raise ValueError(f"Tamaño o número de registros inesperado en {ruta}")
        reporte = {"formato": "CORSIKA7_PLOTSH_10_REAL4_little_endian", "version_tabla": 1,
                   "id_cascada": id_cascada, "numero_corrida": numero_corrida, "familias": {}}
        with tempfile.TemporaryDirectory(prefix=".segmentos_", dir=destino.parent) as trabajo:
            tmp = Path(trabajo) / destino.name
            esquema = ESQUEMA.with_metadata({b"formato": b"CORSIKA 7 PLOTSH, unthinned, LE REAL*4",
                                              b"id_cascada": id_cascada.encode("utf-8")})
            with pq.ParquetWriter(tmp, esquema, compression="zstd", compression_level=3,
                                  use_dictionary=["id_cascada", "familia_archivo", "codigo_corsika"],
                                  use_byte_stream_split=list(VALORES)) as escritor:
                for fam, ruta in nativas.items():
                    firma, inicio, invertidos, simultaneos = hashlib.sha256(), 0, 0, 0
                    por_codigo = Counter()
                    with ruta.open("rb") as fuente:
                        while datos := fuente.read(LOTE * REGISTRO.itemsize):
                            firma.update(datos)
                            registros = np.frombuffer(datos, dtype=REGISTRO)
                            tabla = tabla_segmentos(registros, id_cascada, fam, inicio)
                            escritor.write_table(tabla)
                            for par in pc.value_counts(tabla.column("codigo_corsika")).to_pylist():
                                por_codigo[par["values"]] += par["counts"]
                            t0, t1 = registros["word"][:, 5], registros["word"][:, 9]
                            invertidos += int(np.count_nonzero(t1 < t0))
                            simultaneos += int(np.count_nonzero(t1 == t0))
                            inicio += len(registros)
                    reporte["familias"][fam] = dict(archivo_nativo=ruta.name, filas=inicio,
                        bytes_nativos=inicio * REGISTRO.itemsize, sha256_nativo=firma.hexdigest(),
                        tiempos_iguales=simultaneos, tiempo_final_menor=invertidos,
                        segmentos_por_codigo={str(k): n for k, n in sorted(por_codigo.items())})
            verificar_reconstruccion(tmp, reporte)
            reporte.update(filas_segmentos=sum(contadores.values()), bytes_parquet=tmp.stat().st_size,
                           sha256_parquet=sha256(tmp), reconstruccion_verificada=True)
            ficha = Path(trabajo) / control.name
            ficha.write_text(json.dumps(reporte, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
            tmp.replace(destino)
            ficha.replace(control)
    if borrar_originales:
        for ruta in nativas.values():
            ruta.unlink(missing_ok=True)
    return reporte


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    modos = cli.add_subparsers(dest="accion", required=True)
    extraer = modos.add_parser("extraer", help="Conservar los originales y crear su Parquet")
    extraer.add_argument("directorio", type=Path)
    extraer.add_argument("numero_corrida", type=int)
    extraer.add_argument("id_cascada")
    extraer.add_argument("destino", type=Path)
    for nombre in ("verificar", "restaurar", "csv"):
        sub = modos.add_parser(nombre)
        sub.add_argument("parquet", type=Path)
        if nombre != "verificar":
            sub.add_argument("destino", type=Path)
    args = cli.parse_args()
    if args.accion == "extraer":
        reporte = exportar_segmentos(args.directorio, args.numero_corrida, args.id_cascada, args.destino)
        print(reporte["filas_segmentos"], "segmentos")
    elif args.accion == "csv":
        abrir = gzip.open if args.destino.suffix == ".gz" else open
        with abrir(args.destino, "xb") as f, csv.CSVWriter(f, ESQUEMA) as w:
            for batch in pq.ParquetFile(args.parquet).iter_batches(batch_size=LOTE):
                w.write_batch(batch)
    else:
        reporte = json.loads(args.parquet.with_suffix(".json").read_text(encoding="utf-8"))
        if sha256(args.parquet) != reporte["sha256_parquet"]:
            raise ValueError("El SHA-256 de Parquet ha cambiado")
        print(verificar_reconstruccion(args.parquet, reporte, getattr(args, "destino", None)))


if __name__ == "__main__":
    main()
