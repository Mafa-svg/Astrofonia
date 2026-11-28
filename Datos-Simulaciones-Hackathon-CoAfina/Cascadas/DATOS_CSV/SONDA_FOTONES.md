# Productos de la primera interacción de un fotón primario

Una cascada de fotón puede comenzar con una conversión en un electrón y un positrón a muchos kilómetros de altura. La tabla de llegadas muestra las partículas que posteriormente alcanzaron el nivel de observación. Esta salida adicional permite estudiar por separado cómo se repartió la energía en el primer encuentro.

## Lectura para el taller

- Busca el `shower_id` en `eventos_foton_egs.parquet` y consulta `egs_estado`. Cada fila corresponde a una cascada iniciada por fotón. `productos_verificados` identifica un vértice con estados salientes que la sonda pudo leer.
- Filtra `productos_primarios_foton_egs.parquet` por el mismo identificador. Para `conversion_en_par` aparecen un electrón y un positrón. `egs_energia_producto_GeV` es la energía total de cada uno. Dividirla por la energía del fotón incidente, expresada también en GeV, da la fracción que recibió.
- El tiempo y la posición de la primera interacción están en la tabla de eventos. Ambos miembros de un par comparten ese vértice. Los tres cosenos directores en la tabla de productos describen su dirección local **en ese instante**.
- El número de orden de un producto sólo diferencia filas dentro de ese vértice. Para estudiar llegadas, poblaciones y segmentos de la misma cascada, se usa `shower_id`. Esas tablas carecen de una clave que permita seguir individualmente a uno de estos dos productos hasta el suelo.

Prueba con `gamma_E00100GeV_Z00_A000__r510100__e000001`. En este evento del dataset, la conversión del fotón de 100 GeV ocurrió a 38,048 km sobre el nivel del mar. El electrón salió con 55,594 GeV y el positrón con 44,406 GeV. Las dos filas describen el mismo instante. Puedes recuperar estos valores filtrando por ese identificador en las dos tablas.

## Qué observa la sonda

En la copia local autorizada de CORSIKA 7.8010, la rutina `PHOTON` de EGS4 usa `FNPRIM` en el bloque 1033 para marcar el primer encuentro del primario. La sonda comprueba este indicador **antes** de que cambie, así como el código fotón de la cabecera y de la partícula activa en la pila de cálculo. Cuando CORSIKA selecciona la reacción, la sonda escribe una línea de procedencia. Para la producción de pares, `PAIRLPM` asigna explícitamente dos energías, incrementa la pila y asigna la especie de cada salida. Para Compton, `COMPT` organiza el fotón dispersado y el electrón de retroceso y ajusta sus direcciones. La sonda lee esas dos posiciones inmediatamente después de la llamada correspondiente.

Si se observa una rama fotonuclear, fotoeléctrica o de pares de muones, la tabla de eventos conserva la clase de reacción y la indicación de que este canal no exportó productos. Un cero en esa columna indica cuántas filas **se exportaron**. La captura de dispersión Rayleigh previa y la salida del fotón sin interacción disponen de estados distintos. Las frecuencias realmente observadas en cada etapa figuran en `metadatos_egs.json`.

Las energías de pila se conservan en MeV y se convierten a GeV dividiendo por 1.000. `egs_u`, `egs_v` y `egs_w` son los cosenos nativos de EGS4. La rutina `AUSGAB` transmite a los ejes locales CORSIKA las componentes U, −V y W en el orden norte, oeste y abajo. La posición horizontal del vértice procede del sistema del observador que CORSIKA guarda en `PRMPAR`. El tiempo es el transcurrido desde la entrada del primario en la atmósfera para esta configuración.

## Cómo reproducir la lectura

Desde la raíz del proyecto en WSL, se requiere la imagen local registrada en `config.json`, la caché privada verificada en `reports/cache.json` y el entorno Python del proyecto. El ejecutable de producción y la sonda se compilan en directorios independientes. Ninguna de las fuentes o tablas de modelos de la instalación privada forma parte del paquete.

```bash
bash multiespecie/compilar_sonda_egs.sh
.venv/bin/python multiespecie/replay_egs.py --etapa prueba_track
.venv/bin/python multiespecie/replay_egs.py --etapa multiespecie
```

La reproducción conserva entradas físicas, semillas y las opciones de compilación de la campaña. Primero intenta desactivar la **escritura** de segmentos PLOTSH en una carpeta temporal. Si cambia algún contenido físico, repite con la tarjeta original y PLOTSH activo. Sólo acepta un evento cuando su DAT reproduce todos los bytes físicos y sus archivos `.long` y `primera.dat` son idénticos. Para el DAT se admite una fecha de ejecución distinta únicamente en RUNH y EVTH. Cada réplica compara la altitud del vértice con la cabecera y verifica que las direcciones sean unitarias. En producción de pares, se comprueba que la suma de ambas energías reproduzca la del fotón incidente. En Compton se incluye la energía en reposo del electrón blanco.

`reports/egs_produccion.json` documenta los controles por corrida. `adicionales/capturas_foton_egs.jsonl` conserva el texto numérico que escribió la sonda, con una huella SHA-256 por captura. El diccionario y las huellas de los dos Parquet y del JSONL se encuentran en `adicionales/metadatos_egs.json`.
