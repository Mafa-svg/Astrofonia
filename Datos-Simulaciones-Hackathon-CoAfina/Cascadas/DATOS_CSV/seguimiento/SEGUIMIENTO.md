# Segmentos de transporte en la atmósfera

Un segmento es el paso que CORSIKA guardó entre dos posiciones y dos instantes. Para dibujarlo, une el inicio y el fin **de esa fila**. Un electrón puede aportar muchos segmentos. Contarlos da el número de pasos guardados y depende del algoritmo de transporte. Para estudiar cuántas partículas llegaron a la superficie se usa la tabla de llegadas. Para saber cuántas había a distintas profundidades se usa el perfil longitudinal.

## Elegir y abrir un evento

Cada cascada con seguimiento tiene un archivo `segmentos/<id_cascada>.parquet` comprimido con Zstandard y su control `<id_cascada>.json`. El identificador es compartido con el índice de cascadas de la campaña. Un archivo de cero filas conserva el mismo esquema. El siguiente ejemplo lee únicamente las primeras cinco filas de un archivo elegido, incluso si tiene millones.

```python
import sys
import pyarrow.parquet as pq

ruta = sys.argv[1]
archivo = pq.ParquetFile(ruta)
print("Número de segmentos guardados", archivo.metadata.num_rows)
campos = ["familia_archivo", "codigo_corsika", "energia_segmento_GeV",
          "z_inicio_cm", "z_fin_cm", "t_inicio_s", "t_fin_s"]
primero = next(archivo.iter_batches(batch_size=5, columns=campos), None)
if primero is not None:
    for fila in primero.to_pylist():
        print(fila)
```

El conversor escribe por lotes. Escoge una cascada de energía primaria baja para una primera lectura en hoja de cálculo. Un evento grande puede superar el número de filas que admite una hoja. El último comando recupera los tres binarios de la corrida en un directorio de salida y comprueba sus SHA-256.

```sh
python segmentos.py verificar evento.parquet
python segmentos.py csv evento.parquet evento.csv.gz
python segmentos.py restaurar evento.parquet originales_recuperados
```

## Diccionario

| Campo | Unidad | Interpretación |
|---|---|---|
| `id_cascada` | texto | Clave del evento. Se incorpora al exportar. |
| `familia_archivo` | categoría | `em` para la salida de fotones, electrones y positrones, `mu` para muones, `hd` para la salida hadrónica. Deriva del nombre del archivo. |
| `fila_en_archivo` | entero | Posición de lectura, comenzando por cero en cada familia. La combinación evento, familia y fila identifica un segmento. |
| `codigo_corsika` | entero | Tipo de partícula en el registro PLOTSH, ver tabla 4 de la guía. Por ejemplo 1 corresponde al fotón, 2 al positrón, 3 al electrón, 5 al muón positivo y 6 al muón negativo. En PLOTSH la primera palabra contiene el código directamente. |
| `energia_segmento_GeV` | GeV | Energía reportada por la rutina de transporte para este segmento. Los hadrones y muones usan la masa multiplicada por el factor de Lorentz. La rutina electrónica puede actualizar el valor al término del paso. Hay una sola energía reportada por fila. |
| `x_inicio_cm`, `y_inicio_cm`, `z_inicio_cm` | cm | Posición al inicio del paso tal como la emite PLOTSH. |
| `x_fin_cm`, `y_fin_cm`, `z_fin_cm` | cm | Posición al término del paso en el mismo formato. |
| `t_inicio_s`, `t_fin_s` | s | Tiempo de simulación en ambos extremos, desde el inicio del transporte en el margen de la atmósfera para esta configuración CURVED. El DAT de llegadas expresa el tiempo en nanosegundos. Para pasar de s a ns se multiplica por 10⁹. |

En CORSIKA el eje horizontal +x apunta al norte magnético, +y al oeste y +z hacia arriba. En esta compilación CURVED, PLOTSH escribe `X,Y,HAPP` en transporte hadrónico y `X,-Y,-ZAP` en transporte electromagnético. La tercera coordenada es la altura aparente en el sistema del detector. Los cálculos con planos locales móviles y las coordenadas x′, y′ de la superficie requieren distinguir esos marcos cuando se superponen resultados. El tiempo y la posición conservan la precisión de 32 bits del archivo original. Dos extremos pueden tener el mismo tiempo representable. Se mantiene el orden original dentro de cada archivo, que depende de cómo la simulación procesa las partículas.

Una comparación concreta aclara la escala temporal. En la prueba 110700 se registró una llegada de muón positivo. El último punto del único segmento muónico que termina a menos de 10 m del nivel de observación tiene x = −238,38 m, y = −384,66 m y t = 0,00037601258 s. En la tabla de llegadas se leen las mismas coordenadas redondeadas y 376 012,59 ns. El pequeño redondeo es compatible con la precisión de ambos registros. El instante describe lo ocurrido dentro de esa cascada.

PLOTSH proporciona los extremos de pasos que sus rutinas escribieron. El conjunto de campos carece de identificador individual persistente de partícula, de padre y de proceso creador. Unir el extremo de una fila al de la siguiente, incluso cuando coincidan el código, las coordenadas o la hora, puede inventar una trayectoria o una relación. La primera interacción y los perfiles tienen tablas propias. Los tiempos de distintos eventos son relojes independientes.

Para elegir especies sin abrir todos los segmentos, el JSON de cada evento de producción contiene `familias → em/mu/hd → segmentos_por_codigo`. Las claves son los códigos como texto y los valores cuentan los pasos guardados para cada código. Los códigos de núcleos emplean 100 × A + Z, donde A cuenta nucleones y Z protones. En la prueba de hierro de 10 TeV (corrida 623500) aparecen segmentos con los códigos 201 (deuterio), 301 (tritio), 402 (helio-4), 703 (litio-7), 1005 (boro-10), 1708 (oxígeno-17), 1909 (flúor-19) y 5626 (hierro-56). La primaria también puede aportar segmentos.

## Formato y comprobaciones

El binario nativo contiene registros secuenciales Fortran de 48 bytes. Cada registro abre con un entero little-endian de 4 bytes y valor 40, contiene diez valores IEEE 754 binarios de 32 bits, y termina con otro entero 40. El orden es código, energía, x₁, y₁, z₁, t₁, x₂, y₂, z₂, t₂. La variante con thinning tiene once palabras e incorpora un peso. El lector comprueba de forma explícita que está leyendo la variante de diez palabras utilizada aquí. Las nueve magnitudes continuas conservan sus bits; el código pasa a entero después de comprobar que es exacto.

Cada corrida usa `NSHOW 1`, `PLOTSH T` y directorio propio. Los tres archivos `DATnnnnnn.track_em`, `.track_mu`, `.track_hd` aparecen dentro del destino `DIRECT`. El programa verifica la tarjeta, el fin de corrida, las tres cuentas independientes del listado de CORSIKA, el tamaño físico de los archivos, los marcadores de cada registro, los valores finitos, el tipo de partícula entero y la energía no negativa. Relee el Parquet, reconstruye en memoria las tres secuencias originales y compara sus SHA-256 antes de retirar las copias nativas redundantes. El JSON guarda cuentas por familia, tamaños, hashes, extremos con tiempos iguales e inversiones temporales para inspección.

En la prueba protón de 100 GeV, corrida 620600, el lector Fortran oficial `src/utils/plottracks3c.f`, ejecutado con corte de energía cero, leyó 34 049 segmentos electromagnéticos, 772 muónicos y 74 hadrónicos. Esas cuentas coinciden con el listado y con el exportador. En la prueba de hierro de 100 GeV, corrida 623100, los tres lectores obtuvieron cero y el listado registró cero partículas en la pila. Ese resultado describe los registros de ese evento bajo esta configuración. En la prueba del fotón de 10 TeV, corrida 620500, los 7 595 203 segmentos ocuparon 364 569 744 bytes nativos y 198 386 539 bytes en Parquet. El exportador requirió aproximadamente 13 s y 308 MiB de memoria máxima en el equipo de preparación. Estas corridas pertenecen al piloto.

## Procedencia y reproducción

La imagen local de ARTI contiene CORSIKA 7.8010, el compilador, FLUKA, fuentes de PLOTSH y la utilidad oficial `plottracks3c.f`. Fue necesario compilar la opción PLOTSH. Se reutilizaron QGSJET-III-01, FLUKA, EGS4, LPM y CURVED. La receta base `compilar_plotsh.sh` se ejecuta en un contenedor efímero de la imagen local autorizada. Esta prueba se hizo con la imagen `sha256:77cb342d23bb1a6100e60582a265bab3040d41c43ffaff3e63fadd7db7747fa8`; el ejecutable base del piloto tuvo SHA-256 `3c587c52edf0fd82d0288709c92faf873f0a86807f04a8da0502b88cc80f1f3d`. Consulta la configuración y el manifiesto de la edición para el ejecutable usado en producción. El exportador usa Python 3.12, NumPy 1.26.4 y PyArrow 17.0.0. El script de lectura funciona con los datos y estas dependencias sin una instalación de CORSIKA.

```sh
# Dentro de la raíz del proyecto que cuenta con la imagen de simulación autorizada
mkdir -p _work/tracking_build_plotsh
imagen=sha256:77cb342d23bb1a6100e60582a265bab3040d41c43ffaff3e63fadd7db7747fa8
docker run --rm --network none --cpus 1 --memory 1600m --memory-swap 1600m \
    -v "$PWD/multiespecie:/receta:ro" -v "$PWD/_work/tracking_build_plotsh:/producto" \
    --entrypoint bash "$imagen" /receta/compilar_plotsh.sh
python multiespecie/segmentos.py extraer directorio_corrida 620600 id_cascada evento.parquet
```

Para contrastar la reconstrucción desde un evento, ejecuta `restaurar` y usa la utilidad oficial de la instalación en el directorio con sus tres binarios. La utilidad interactiva solicita proyección (`1` para x–z), radio de dibujo en km (`3`), fondo (`b`), cortes GeV (`0 0 0`) y número de corrida. La subrutina GETIT lee diez valores de cada registro y devuelve la cuenta de cada familia. Su límite interno de lectura de 51 millones de registros por archivo se debe tener en cuenta si se utiliza en otra campaña.

### Otras salidas de CORSIKA 7

| Mecanismo | Qué guarda o hace |
|---|---|
| PLOTSH2 | Histogramas de proyecciones en planos para las tres familias. Son imágenes agregadas. |
| EHISTORY | Prehistoria seleccionada de partículas que llegan al nivel de observación. Puede incorporar madre y abuela hadrónicas. La guía declara EHISTORY y PLOTSH incompatibles en la misma compilación. |
| MUADDI | Información adicional de la producción de muones que alcanzaron el registro, con opciones dependientes de compilación. |
| INTTEST | Estudio aislado de interacciones con el desarrollo posterior de la cascada suprimido. |
| COAST | Interfaz para construir un ejecutable con funciones de usuario de transporte o visualización. Las bibliotecas y ejemplos instalados sirven al compilar y ejecutar una simulación con esas funciones. |
| TRAJECT | Cambia la dirección de incidencia para modelar el movimiento aparente de una fuente celeste. |

Fuentes primarias locales: `CORSIKA_GUIDE7.8010.pdf`, §§3.5.12, 3.5.15, 3.5.18, 3.5.27–28, 4.72, 6 y tabla 4; en la imagen instalada, `/opt/corsika/src/corsika.F` (bloques PLOTSH, UPDATC y transportes ELECTR/PHOTON), `/opt/corsika/src/utils/plottracks3c.f` (GETIT), las tarjetas y los listados de las corridas. Las salidas DAT de la edición anterior carecen de estos archivos PLOTSH y esta ampliación procede de nuevas simulaciones.
