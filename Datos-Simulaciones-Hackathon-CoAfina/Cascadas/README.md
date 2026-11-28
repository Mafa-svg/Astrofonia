# Cascadas atmosféricas · edición FULL

**Empieza con una hoja de cálculo.** CORSIKA simuló lo que ocurre cuando una partícula entra en la atmósfera e inicia una cascada de partículas. Este paquete permite explorar qué llegó al nivel de observación, cómo crecieron las poblaciones y dónde perdió energía la cascada. Cada simulación tiene su propio identificador.

## Un primer recorrido en cinco minutos

1. Extrae `CORSIKA_MULTIESPECIE_FULL.zip` en una carpeta nueva conservando las subcarpetas. El contenido extraído ocupa aproximadamente **10,93 GB**. Si conservas el ZIP en la misma unidad, reserva además el espacio que ocupa el archivo comprimido. Puedes usar 7-Zip → **Extraer en…** o el comando de extracción que aparece abajo.
2. Abre [el índice de cascadas](DATOS_CSV/cascadas.csv) en Excel o LibreOffice Calc. Al importar, elige UTF-8, separador **coma** y separador decimal **punto**. Trata los identificadores como texto. [Instrucciones por formato](GUIAS/ABRIR_ARCHIVOS.md)
3. Busca `gamma_E01000GeV_Z00_A000__r510300__e000001`. Es una cascada iniciada por un fotón de 1 TeV. Abre [las llegadas de esa condición](DATOS_CSV/llegadas/gamma_E01000GeV_Z00_A000/parte_001.csv), filtra `id_cascada` por el texto completo y ordena `tiempo_desde_primera_ns` de menor a mayor. Verás **siete llegadas**: seis fotones y un electrón en una ventana de **112,78125 nanosegundos**.
4. Abre [el perfil de población](DATOS_CSV/poblaciones/gamma_E01000GeV_Z00_A000/parte_001.csv) y aplica el mismo filtro. Dibuja `profundidad_vertical_g_cm2` en el eje horizontal y `cargadas` en el vertical. En esta cascada, el mayor valor entre las 103 muestras es **1.247 partículas cargadas**. El perfil muestra la actividad atmosférica que precede a las siete llegadas.

## Mapa del directorio

Desde una terminal abierta en la carpeta donde guardaste el ZIP, este comando lo extrae con Python 3. También funciona si el explorador del sistema indica que el método de compresión del ZIP grande no es compatible. En Windows puedes usar `py -3` en lugar de `python`.

```text
python -m zipfile -e "CORSIKA_MULTIESPECIE_FULL.zip" "Cascadas_FULL"
```

Si prefieres la terminal de Windows y tu versión de `tar.exe` admite este ZIP, crea una carpeta corta y extrae allí desde la carpeta en la que guardaste el archivo.

```powershell
New-Item -ItemType Directory -Path "C:\Cascadas\FULL" -Force
tar.exe -xf "CORSIKA_MULTIESPECIE_FULL.zip" -C "C:\Cascadas\FULL"
```

| Carpeta o archivo | Para qué abrirlo | Primer archivo |
|---|---|---|
| `README.md` y `LEEME.txt` | Orientarse. El segundo abre en cualquier editor de texto. | Este documento |
| `GUIAS/` | Elegir un programa, entender los términos y probar un ejemplo con Python. | [Abrir los archivos](GUIAS/ABRIR_ARCHIVOS.md) · [Glosario](GUIAS/GLOSARIO.md) |
| `DATOS_CSV/` | Trabajar en una hoja de cálculo con las 350 cascadas. Incluye índices, llegadas, perfiles de población y energía, primeras interacciones, muestras y figuras. | [Mapa de las tablas](DATOS_CSV/LEEME.md) |
| `TRANSPORTE/` | Estudiar cómo se desplazaron las partículas. Cada fila describe un paso con dos extremos y dos tiempos. | [Abrir un evento de transporte](TRANSPORTE/LEEME.md) |
| `PRODUCCION_ATMOSFERICA/` | Explorar dos reacciones que generan pares de partículas durante la cascada. Hay un archivo por cada uno de los 350 eventos. | [Empezar con el ejemplo CSV](PRODUCCION_ATMOSFERICA/LEEME.md) |
| `TECNICO/` | Consultar datos originales de CORSIKA, tablas Parquet, semillas, código y comprobaciones. | [Inventario técnico y formatos](TECNICO/LEEME.md) |
| `METADATOS.json` y `MANIFIESTO.csv` | Consultar la cobertura específica de esta edición y comprobar el tamaño y la huella SHA-256 de los archivos inventariados. | [Metadatos del paquete](METADATOS.json) · [Manifiesto](MANIFIESTO.csv) |

La palabra «raíz» en estas instrucciones designa la carpeta que contiene este README. Las rutas con `/` representan subcarpetas. El archivo `MANIFIESTO.csv` enumera todos los demás archivos presentes en este ZIP. Si tenías el antiguo STARTER, aquí encontrarás sus mismas cascadas entre las 350 de `DATOS_CSV/`, sus siete ejemplos de pasos en `DATOS_CSV/seguimiento/muestras_100GeV/` y la muestra de pares en `PRODUCCION_ATMOSFERICA/ejemplo.csv`. Para empezar con un solo evento, sigue los cuatro pasos del primer recorrido.

## Qué contiene esta edición

La campaña completa comprende **350 cascadas verticales**: siete primarias (fotón, protón, helio-4, carbono-12, oxígeno-16, silicio-28 y hierro-56), cinco energías totales (100, 300, 1.000, 3.000 y 10.000 GeV) y diez cascadas por combinación. En un núcleo, la energía declarada corresponde al núcleo entero. Las condiciones fueron elegidas para comparar primarias y energías. Se trata de resultados simulados bajo un mismo modelo de atmósfera y superficie de observación a 110 m sobre el nivel del mar.

**Transporte de esta edición.** Esta edición contiene 394.240.729 pasos completos de 350 cascadas y cubre las 35 combinaciones de primaria y energía.

En las dos ediciones, las tablas de llegadas contienen 125.140 registros y conservan las 56 cascadas con cero llegadas. Hay 103 muestras de población y 103 intervalos de balance energético para cada cascada. Los productos atmosféricos cubren la conversión de un fotón en un electrón y un positrón y la desintegración de un pión neutro en dos fotones. Para reunir observaciones utiliza siempre el identificador de la cascada. El [glosario](GUIAS/GLOSARIO.md) explica qué significa contar una llegada, un paso o un producto.

## Para trabajar en equipo

Puedes abrir las siete figuras en `DATOS_CSV/figuras/`. El [resumen de llegadas por condición](DATOS_CSV/figuras/01_llegadas_y_cascadas_sin_llegadas.png) permite comparar las siete primarias a cada energía. La [guía de lectura creativa](DATOS_CSV/LECTURA_CREATIVA.md) propone puntos de entrada según los datos disponibles. Los archivos de [licencia propuesta para los datos](DATOS_CSV/LICENSE_DATA_PROPOSAL.txt) y [para el código original](DATOS_CSV/LICENSE_CODE_PROPOSAL.txt) están pendientes de adopción por sus titulares. Conserva la procedencia y consulta esos documentos antes de publicar o redistribuir.
