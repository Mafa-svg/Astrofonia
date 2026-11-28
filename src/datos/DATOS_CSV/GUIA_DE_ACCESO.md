# Explorar cascadas atmosféricas simuladas

Cada cascada comienza con una partícula primaria. La simulación permite ver las partículas que alcanzaron la superficie de observación y cómo cambiaron las poblaciones al atravesar la atmósfera. Puedes elegir entre trabajar con un evento, comparar eventos producidos en una misma condición o comparar dos condiciones. El índice conserva también los eventos con cero llegadas.

## Primer recorrido en una hoja de cálculo

1. Extrae el ZIP CSV. Abre `condiciones.csv` para elegir especie primaria, energía y cenit. En `cascadas.csv` filtra por su `id_condicion`. Escoge un evento y copia su `id_cascada`.
2. Abre la carpeta `llegadas` de esa condición. Sus CSV se numeran por partes con un máximo de 250.000 filas cada una. Un evento puede continuar en otra parte. En `inventario_cascadas.csv` encontrarás los archivos exactos y los conteos para tu evento. Importa los CSV con UTF-8, coma como delimitador y punto decimal.
3. Filtra por el mismo ID y ordena por `tiempo_desde_primera_ns`. Si varias partículas comparten el instante, puedes conservar el empate y usar `fila_en_cascada` como orden secundario. Prueba a dibujar `norte_m` frente a `oeste_m` y colorear por `grupo_particula`. El tiempo cero corresponde a la primera llegada registrada de esa cascada.
4. En `poblaciones`, elige la misma condición y evento. Representa `cargadas` frente a `profundidad_vertical_g_cm2`. El eje indica masa de aire acumulada por unidad de superficie en dirección vertical. Cada fila ofrece una muestra del perfil. La columna de cargadas ya incluye partículas que también aparecen en otras columnas.
5. En `balance_energia`, cada fila comprende una capa con límite inferior, centro y límite superior expresados en g/cm². Los términos en GeV corresponden a todo ese intervalo. La suma exportada incluye energía de corte y energía transportada por neutrinos, además de las ionizaciones. Puedes explorar esas contribuciones individualmente.

## Elegir y comparar

En un núcleo primario la energía total se refiere al núcleo completo. Las magnitudes de las llegadas describen las partículas secundarias individuales. La energía total incluye la energía en reposo. La energía cinética expresa la parte asociada al movimiento. Las celdas vacías de energía indican una conversión ausente o un resumen sin observaciones. La multiplicidad cero indica un evento válido con cero registros en la superficie.

Las energías de las llegadas utilizan las masas del generador, documentadas en `modelo_masas.json`. Para un fragmento nuclear, CORSIKA suma la masa de sus protones y neutrones sin corrección por energía de enlace. Un fragmento puede tener energía calculada y código PDG vacío cuando el registro identifica su número de protones y nucleones pero deja indeterminado su estado nuclear.

Para comparar núcleos, consulta en `condiciones.csv` tanto la energía total como `energia_por_nucleon_GeV`. La columna `tratamiento_nuclear_segun_listado` indica cómo trató el simulador ese núcleo según sus listados de ejecución. Puedes agrupar por ese campo para explorar por separado los eventos en superposición simple y los del régimen nuclear de alta energía.

Para comparar fluctuaciones entre cascadas, calcula primero un resultado por evento. Para estudiar la composición del conjunto de llegadas, cada registro aporta su propio peso estadístico. Las condiciones de la matriz corresponden a las elegidas para la simulación. Para cualquier decisión creativa que modifique la escala física, guarda la unidad original y anota la transformación. Una separación temporal entre dos cascadas elegida para una pieza pertenece a esa representación.

## Ver el perfil y las llegadas con Python

Ejecuta este ejemplo desde donde extrajiste el ZIP CSV. Usa sólo la biblioteca estándar. Escoge el primer evento con al menos dos llegadas según el orden del índice y recupera todas sus partes.

```python
import csv
import json
from collections import Counter
from pathlib import Path

def filas(ruta):
    with Path(ruta).open(encoding="utf-8-sig", newline="") as archivo:
        yield from csv.DictReader(archivo)

evento = next(e for e in filas("inventario_cascadas.csv") if int(e["llegadas"]) >= 2)
id_elegido = evento["id_cascada"]
for tabla in ("llegadas", "poblaciones", "balance_energia"):
    archivos = json.loads(evento["archivos_" + tabla])
    cantidad = 0
    especies = Counter()
    for archivo in archivos:
        for fila in filas(archivo):
            if fila["id_cascada"] == id_elegido:
                cantidad += 1
                if tabla == "llegadas":
                    especies[fila["especie"]] += 1
    print(tabla, cantidad, dict(especies))
```

## Metadatos y salida técnica

`diccionario.csv` indica el nombre presentado en CSV, la columna de procedencia, la unidad y el significado. Las etiquetas de especies y familias se explican en `categorias.csv`. El archivo `metadatos.json` conserva los parámetros físicos y las advertencias del lector. `inventario_condiciones.csv` resume los conteos por condición. `manifiesto.json` contiene cantidades de filas, tamaños y SHA-256.

En el ZIP técnico, `multiespecie/tablas` contiene los Parquet con el esquema usado en el proyecto. Las rutas de los DAT, perfiles originales y tarjetas que aparecen en la tabla de corridas se abren desde la raíz extraída. La carpeta `multiespecie` incluye las instrucciones y los programas específicos de esta campaña. Los controles y figuras se empaquetan junto a las tablas.

## Primera interacción y segmentos

En la campaña multiespecie puedes unir otras dos tablas mediante el mismo `id_cascada`. La carpeta `primera_interaccion` contiene el estado del registro OUTFILE de cada evento. `secundarios_primera_interaccion` contiene los secundarios que ese archivo registró. Cuando figura que el archivo estaba vacío, la simulación no proporcionó una lista de secundarios en esa salida. Para contar llegadas a la superficie, utiliza la carpeta `llegadas`.

El complemento `eventos_foton_egs` permite estudiar la primera reacción de un fotón primario. EGS4 es el componente de CORSIKA que simula el transporte electromagnético. Una réplica con una salida de diagnóstico conservó las marcas de la reacción, y sus salidas físicas se contrastaron con las de la corrida original. Escoge en esta tabla una fila con `egs_estado` igual a `productos_verificados`. Filtra `productos_primarios_foton_egs` por el mismo `id_cascada` y compara el tipo, la energía en **MeV** y la dirección de los productos inmediatos. Por ejemplo, una conversión en par produce un electrón y un positrón. La energía de las llegadas en la superficie se expresa en **GeV** (1 GeV = 1.000 MeV). Los índices de fila permiten seleccionar productos o llegadas dentro de sus respectivas tablas. Para comparar esos dos momentos de la simulación, agrupa los datos por cascada.

Consulta el estado del evento cuando la lista de productos esté vacía. Las reacciones cubiertas por la sonda y los canales con observación parcial están descritos en `adicionales/metadatos_egs.json` del ZIP CSV o `multiespecie/adicionales/metadatos_egs.json` del técnico. La edición técnica conserva también las marcas originales por evento en `capturas_foton_egs.jsonl`, contiguo a esa ficha, las recetas de instrumentación y el informe de controles en `multiespecie/reports/egs_produccion.json`.

En los índices, cero filas en `eventos_foton_egs` indica que esa cascada está fuera de la cobertura fotónica de este complemento. Una fila en esa tabla identifica una réplica efectivamente observada. La columna `egs_cantidad_productos` cuenta los productos que la instrumentación pudo registrar para el canal de esa reacción.

En `inventario_cascadas.csv`, la columna `seguimiento_disponible` indica si se conservó una tabla PLOTSH del evento y `segmentos` cuenta sus filas. Cuando existe, `archivo_en_coleccion_segmentos` da su ruta relativa a la colección independiente `segmentos`. Cada fila PLOTSH describe un segmento registrado con sus extremos y sus tiempos. Mantén esa pareja de extremos al representar el segmento. Los puntos de llegada y los registros de la primera interacción corresponden a observaciones distintas dentro de la cascada. El identificador de evento es el vínculo común.

Abre `seguimiento/muestras_100GeV.csv` en cualquiera de los ZIP. Ofrece una cascada completa por especie primaria, a la misma energía total de 100 GeV y con cenit 0°. Elegimos el primer identificador en orden alfanumérico de cada condición. La columna `archivo_csv` indica el archivo de segmentos desde la carpeta `seguimiento`. La subcarpeta `muestras_100GeV` contiene las tablas listas para hojas de cálculo. Si un evento tiene cero segmentos, el índice lo indica y el CSV conserva sus columnas. Usa estas muestras para conocer las familias de partículas y comparar cómo se describen sus pasos. Para estimar fluctuaciones entre cascadas consulta la colección completa.

Para obtener otro evento en CSV, localiza su Parquet y su ficha JSON mediante `seguimiento/indice_segmentos.csv`. Solicita ese par de archivos de la carpeta hermana `segmentos`, o utiliza la colección completa cuando la tengas disponible localmente. Copia ambos archivos junto al conversor `segmentos.py`. Desde ese directorio, con Python, NumPy y PyArrow instalados, reemplaza `RUTA_PARQUET` por el archivo elegido y ejecuta el comando de exportación.

```sh
python segmentos.py csv RUTA_PARQUET segmentos_del_evento.csv.gz
```

La terminación `.csv.gz` conserva el archivo comprimido. Al usar `.csv`, el programa escribe texto listo para importar. Consulta `seguimiento/SEGUIMIENTO.md` en cualquiera de los ZIP para interpretar las columnas de PLOTSH. La colección completa incluye el mismo conversor y una ficha de reconstrucción verificada para cada Parquet.

## Productos creados durante el desarrollo atmosférico

La colección complementaria `produccion_atmosferica` registra productos de dos procesos durante el desarrollo de las cascadas, la formación de un par electrón-positrón y la desintegración de un pión neutro en dos fotones. Pueden proceder de reacciones de partículas secundarias. Cada vértice documenta el proceso observado dentro del evento. Para estudiar qué llegó a la superficie, utiliza la tabla de llegadas de esa misma cascada.

En una cascada iniciada por un fotón, si su primera reacción es una conversión en par, el electrón y el positrón iniciales pueden figurar tanto en `productos_primarios_foton_egs` como en la colección atmosférica. Para contar productos en los dos canales atmosféricos, utiliza sólo esta última colección. La tabla EGS inicial permite estudiar por separado el reparto de energía de ese primer par.

Abre `produccion_atmosferica/ejemplo.csv` en cualquiera de los ZIP y consulta `produccion_atmosferica/README.md` para interpretar las columnas. El índice `produccion_atmosferica/indice.csv` permite identificar las cascadas cubiertas y localizar sus archivos en la colección externa. Las rutas del índice se cuentan desde la carpeta independiente `produccion_atmosferica`. Si deseas explorar otro evento, copia su Parquet y su JSON desde la subcarpeta `eventos` de esa colección. Las instrucciones de `leer_productos.py`, el ejemplo y el índice se entregan también junto a esa carpeta. Para hacer comparaciones, comprueba primero la selección y cobertura en `produccion_atmosferica/metadatos.json`.
