# Elegir datos para una exploración sonora o audiovisual

Para una primera sesión recomendaría trabajar con las llegadas de **1 TeV**. Las siete primarias tienen diez cascadas cada una y cada cascada a esa energía presenta varias llegadas. El tiempo desde la primera llegada, el grupo de partícula y las dos posiciones en el plano se pueden explorar en una hoja de cálculo. Conviene guardar los tiempos originales en nanosegundos y anotar aparte el factor de ampliación temporal que se use en una obra. El cero se define de nuevo al iniciar cada cascada.

| Energía de la primaria (GeV) | Cascadas | Con cero llegadas | Con una llegada | Con dos o más | Ventana mediana entre primera y última llegada (µs), entre las que tienen dos o más |
|---:|---:|---:|---:|---:|---:|
| 100 | 70 | 47 | 6 | 17 | 0,242 |
| 300 | 70 | 9 | 8 | 53 | 1,058 |
| 1.000 | 70 | 0 | 0 | 70 | 2,264 |
| 3.000 | 70 | 0 | 0 | 70 | 4,546 |
| 10.000 | 70 | 0 | 0 | 70 | 6,652 |

Cada cascada cuenta una sola vez en la mediana. A 100 GeV muchas cascadas carecen de registros en la superficie. Se pueden explorar también con los **perfiles longitudinales**. Las 103 muestras describen cómo evoluciona la población con la cantidad de atmósfera atravesada. Si se recorren como una secuencia creativa, el eje original es la profundidad en g/cm². La tabla de **energía depositada** permite explorar por separado las tres contribuciones por ionización en cada capa. La suma del balance incluye además otras contribuciones, entre ellas los neutrinos.

En el STARTER encontrarás estos dos ejemplos de 100 GeV, elegidos por el primer identificador de cada primaria. Una representación basada únicamente en las llegadas trataría a ambos eventos como silencio. Los pasos de transporte y los productos de las conversiones y desintegraciones distinguen su actividad dentro de la atmósfera. Las columnas son recuentos de objetos diferentes.

| Primaria | Identificador | Llegadas | Pasos | Productos en los dos canales |
|---|---|---:|---:|---:|
| Fotón | `gamma_E00100GeV_Z00_A000__r510100__e000001` | 0 | 76.482 | 2.354 |
| Hierro-56 | `hierro_E00100GeV_Z00_A000__r513100__e000001` | 0 | 27 | 0 |

Para trabajar con la **creación de partículas**, la tabla de productos atmosféricos permite comparar cómo se reparte la energía entre los dos productos de un mismo vértice. Para trabajar con el **movimiento**, cada segmento tiene dos posiciones y dos tiempos y se puede dibujar por separado. Unir segmentos de distintas filas por coincidencia de especie o de posición podría atribuirlos erróneamente a la misma partícula. Los archivos grandes se ofrecen por cascada para poder abrir sólo la que interese.

Las propuestas son puntos de entrada. El conjunto conserva las salidas físicas disponibles para que cada equipo decida qué escuchar o representar. En una comparación entre dos primarias conviene mantener la misma energía, unidad y transformación en ambas.
