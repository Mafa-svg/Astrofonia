"""Une las tres descargas de la edición FULL utilizando la biblioteca estándar de Python 3."""
import argparse
import hashlib
import os
from pathlib import Path
import tempfile


NOMBRE = "CORSIKA_MULTIESPECIE_FULL.zip"
FIRMA_FULL = "122eb25a11e695e8d5d206dc25fe286ff35ebe863bb297367f9d7cbb25594c18"
PARTES = (
    (".001", 2097152000, "cfc902f17a05d0b2a4867be6eeef4c03e77603436f902e0af781ff2209972f77"),
    (".002", 2097152000, "f4fa297f3e9c6e5f1f608dfc738141af2e8232ff00374d3c58adef7ecd451865"),
    (".003", 1990810820, "4f1159f6a9c286ac9ae6860ce848b2cdd5407be765d400127720c9014f9cd485"),
)
BLOQUE = 8 * 1024 * 1024


def huella(ruta):
    firma = hashlib.sha256()
    with ruta.open("rb") as f:
        for datos in iter(lambda: f.read(BLOQUE), b""):
            firma.update(datos)
    return firma.hexdigest()


def procesar(carpeta, salida):
    conjunto = hashlib.sha256()
    for extension, longitud, firma in PARTES:
        parte = carpeta / (NOMBRE + extension)
        if not parte.is_file():
            raise ValueError("Falta " + parte.name + ". Guarda las tres descargas junto al programa.")
        if parte.stat().st_size != longitud:
            raise ValueError("Tamaño incorrecto en " + parte.name + ". Vuelve a descargar esa parte.")
        actual = hashlib.sha256()
        with parte.open("rb") as entrada:
            for datos in iter(lambda: entrada.read(BLOQUE), b""):
                actual.update(datos)
                conjunto.update(datos)
                if salida is not None:
                    salida.write(datos)
        if actual.hexdigest() != firma:
            raise ValueError("SHA-256 incorrecto en " + parte.name + ". Vuelve a descargar esa parte.")
        print("Parte verificada:", parte.name, flush=True)
    if conjunto.hexdigest() != FIRMA_FULL:
        raise ValueError("La suma SHA-256 del conjunto difiere de la del ZIP original.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directorio", type=Path, default=Path(__file__).resolve().parent,
                        help="Carpeta con los tres fragmentos. Por defecto se utiliza la carpeta de este programa.")
    parser.add_argument("--verificar", action="store_true",
                        help="Comprueba los tres fragmentos y su SHA-256 conjunto sin escribir un archivo.")
    args = parser.parse_args()
    carpeta = args.directorio.resolve()
    destino = carpeta / NOMBRE
    if args.verificar:
        procesar(carpeta, None)
        print("Las tres partes reconstruyen el ZIP original. SHA-256:", FIRMA_FULL)
        return
    if destino.exists():
        if huella(destino) == FIRMA_FULL:
            print("El ZIP completo ya está verificado:", destino)
            return
        raise FileExistsError("Ya existe un archivo diferente en " + str(destino) + ". Elige otra carpeta.")

    temporal = None
    try:
        with tempfile.NamedTemporaryFile(mode="wb", prefix="CORSIKA_FULL_", suffix=".parcial",
                                         dir=carpeta, delete=False) as salida:
            temporal = Path(salida.name)
            procesar(carpeta, salida)
            salida.flush()
            os.fsync(salida.fileno())
        # Publica el resultado completo en el mismo volumen, sin sustituir ningún archivo existente.
        if os.name == "nt":
            temporal.rename(destino)
        else:
            os.link(temporal, destino)
        print("ZIP completo y verificado:", destino)
        print("Puedes extraerlo y abrir LEEME.txt.")
    finally:
        if temporal is not None and temporal.exists():
            temporal.unlink()


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError) as error:
        raise SystemExit("No se pudo completar la operación: " + str(error)) from None
