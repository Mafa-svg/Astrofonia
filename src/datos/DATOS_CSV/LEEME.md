# Trabajar con las tablas

Aquí están los datos para usar en Excel, LibreOffice Calc o Python. La columna `id_cascada` enlaza todo lo registrado en el mismo evento. Los archivos de esta carpeta son comunes a FULL y LITE.

| Quiero… | Archivo o carpeta | Qué hago al abrirlo |
|---|---|---|
| Elegir la energía, la primaria y el ángulo | [condiciones.csv](condiciones.csv) | Cada fila describe una de 35 condiciones. Copia `id_condicion`. |
| Elegir mi cascada | [cascadas.csv](cascadas.csv) | Filtra por la condición. Hay diez filas; cada una describe una cascada distinta. Copia `id_cascada`. |
| Encontrar las partes exactas | [inventario_cascadas.csv](inventario_cascadas.csv) | Filtra por el ID. Las columnas `archivos_…` enumeran rutas desde esta carpeta. Cada `parte_001.csv` reúne filas de distintos eventos de una condición. |
| Situar y ordenar las llegadas | `llegadas/` | Filtra por la cascada y ordena por `tiempo_desde_primera_ns`. Para un mapa, utiliza un gráfico de dispersión con `norte_m` y `oeste_m`, separando por especie o grupo. |
| Seguir la población al atravesar aire | `poblaciones/` | 103 filas por cascada. Sitúa `profundidad_vertical_g_cm2` en el eje horizontal y elige una población, por ejemplo `cargadas`. Esta columna ya incluye grupos cargados presentes en otras columnas. |
| Explorar la energía depositada en una capa | `balance_energia/` | Usa los límites de profundidad. Suma `ionizacion_electromagnetica_GeV`, `ionizacion_muones_GeV` e `ionizacion_hadrones_GeV` para estimar la pérdida por ionización. La suma completa del balance contiene otros términos, incluidos neutrinos y cortes. |
| Ver los productos de la primera interacción registrada | `primera_interaccion/` y `secundarios_primera_interaccion/` | La primera tabla da el estado de la lista nativa por evento. En los 299 casos con cabecera, la segunda tabla contiene sus productos. En los 51 casos sin cabecera se desconoce la cantidad de esa lista. |
| Ver la primera reacción de un fotón | `eventos_foton_egs/` y `productos_primarios_foton_egs/` | Consulta el estado de cobertura y selecciona el ID en ambas tablas. En los 50 eventos de fotón se registraron un electrón y un positrón en el primer vértice. |
| Abrir ejemplos o figuras | `seguimiento/muestras_100GeV/`, `produccion_atmosferica/ejemplo.csv` y `figuras/` | Los siete CSV de seguimiento contienen un evento por primaria a 100 GeV. Los PNG se abren como imágenes. Cada selección indica su alcance. |
| Entender una columna o un valor de texto | [diccionario.csv](diccionario.csv) y [categorias.csv](categorias.csv) | Busca el nombre de la tabla y la columna o categoría. El diccionario distingue unidades, procedencia y valores calculados. |
| Identificar una corrida y sus parámetros | [corridas.csv](corridas.csv), [metadatos.json](metadatos.json) y `adicionales/` | Una corrida corresponde aquí a una cascada. Las rutas `data/raw/…` parten de `TECNICO/`. Las fichas JSON describen configuración y cobertura. |
| Consultar totales o comprobar una copia | `inventario_condiciones.csv`, `huellas_tablas_*.csv`, `manifiesto.json` | Los inventarios dan cantidades. Las huellas SHA-256 permiten reconocer una copia idéntica de los archivos o filas documentados. |

Para un primer ejercicio sigue el [README general](../README.md). El ejemplo de Python de [GUIAS](../GUIAS/LEEME.md) recupera todas las partes de la cascada elegida. La copia histórica `seguimiento/indice_segmentos.csv` describe la campaña de origen. Para elegir un archivo de transporte presente en tu edición consulta [su índice local](../TRANSPORTE/indice_segmentos.csv).
