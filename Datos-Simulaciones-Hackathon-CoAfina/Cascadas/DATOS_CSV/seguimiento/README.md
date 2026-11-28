**Abrir esta colección.** Consulta la [guía del transporte incluido en este ZIP](../../TRANSPORTE/LEEME.md). El inventario de esta carpeta describe la campaña fuente completa.

# Segmentos de cascadas atmosféricas simuladas

Se distribuyen tablas de 350 cascadas y 394240729 segmentos. El índice contiene rutas relativas a la raíz de la carpeta autónoma segmentos, tamaños y SHA-256. Cada ficha JSON incluye el hash de cada familia nativa y la comprobación de reconstrucción.

El índice muestras_100GeV.csv enlaza los archivos de 7 eventos íntegros, con 183610 segmentos en total. Regla de selección: Primer id_cascada en orden alfanumérico de cada condición vertical de 100 GeV, una por primaria. Cada evento dispone de un CSV en muestras_100GeV, incluso si sólo contiene cabecera. SEGUIMIENTO.md define ejes, tiempos, unidades y límites del registro.

Para descargar o copiar un solo evento, localiza su fila en indice_segmentos.csv y toma el Parquet y la ficha JSON del directorio segmentos. Desde esa carpeta, con Python, NumPy y PyArrow, ejecuta `python segmentos.py verificar RUTA_PARQUET` y `python segmentos.py csv RUTA_PARQUET evento.csv.gz`. `python segmentos.py restaurar RUTA_PARQUET CARPETA_NUEVA` reconstruye las tres familias nativas.

Los ZIP CSV y técnico contienen estos índices, las muestras y el conversor. La carpeta autónoma segmentos contiene además todos los Parquet y las fichas JSON. Si se requiere un solo archivo para compartir esta tercera distribución, ejecuta en el directorio padre `python -m tarfile -c segmentos.tar segmentos`. Este comando requiere espacio adicional equivalente al tamaño de la carpeta.
