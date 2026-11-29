# Sonificación del visor 3D

Módulo que hace sonar la cascada que muestra el visor 3D. **No modifica ningún archivo del visor**: todo
vive en `src/visor/sonido/`. Dibuja su propio panel, que se abre con el botón **♪ Sonido** de la barra superior.

## Cómo abrirlo
| Dirección | Qué se ve |
|---|---|
| `src/visor/` | el visor tal como está, sin sonido |
| `src/visor/sonido/` | el mismo visor con el panel **♪ Sonido** |

En local, desde la carpeta `src/`:
```
python -m http.server 8000
```
y abrir http://localhost:8000/visor/sonido/ (con GitHub Pages: https://wissbegierde.github.io/Hackathon/visor/sonido/).
Luego: entrar al visor, **♪ Sonido → Activar sonido** y **Reproducir**.

### Cómo se conecta sin tocar el visor
`sonido/index.html` abre el visor (`../index.html`) y le agrega `sonido/conectar.js`. Ese archivo solo
**lee** lo que el visor ya muestra en pantalla y usa sus módulos sin cambiarlos:

| Lee del visor | Para qué |
|---|---|
| `#primarySel`, `#compareSel`, `#energySel`, `#energySelB`, `#scopeSel` | qué cascadas (A y B «vs»), con qué energía cada una (si el visor trae `#energySelB`; si no, B usa la de A) y qué ventana de tiempo |
| `#timeline`, `#btnPlay`, `#speedSel` | el reloj: progreso, Reproducir/Pausar y «Vel» |
| `body.in-dome`, `#chkLiveFront` | dentro del domo la cascada cae a 0.75× y no rebobina |
| `#chk_em`, `#chk_mu`, `#chk_hd` | las familias ocultas tampoco suenan |
| `#colorModeSel` (menú «Color») | las pistas del panel toman los colores de las trazas: especie, familia o energía |
| `modules/simulation.js` → `getCompareTimes()` | convierte el progreso en µs exactamente como el visor |
| `modules/loader.js` → `fetchDatasetIfNeeded()` | lee los mismos `.c3d` (el navegador ya los tiene en caché) |

Si el visor cambia el nombre de alguno de esos controles, la consola avisa: `[sonido] el visor cambió: no encuentro …`.
Las cascadas cargadas con **Cargar CSV** no suenan (el sonido no puede leer ese archivo).

### Opcional: sonido en la página principal del visor
Si el equipo quiere el panel directamente en `src/visor/`, basta **una línea** en `src/visor/index.html`,
antes de `</body>`:
```html
<script type="module" src="sonido/conectar.js"></script>
```
Es la única forma en que el sonido toca un archivo del visor, y es decisión de quien lo mantiene.

## Cómo suena

El sonido no tiene reloj propio: sigue el tiempo simulado del visor. Cada partícula suena cuando el
visor llega al momento en que nace. Por eso los controles del visor también controlan el sonido:

| Control del visor | Efecto en el sonido |
|---|---|
| Reproducir / Pausar, Reiniciar, barra de tiempo | arranca, se detiene, vuelve a empezar o salta al mismo punto |
| **Vel** (0.25× … 4×) | las partículas suenan más rápido o más lento, y las notas se acortan o alargan en la misma proporción |
| Casillas EM / μ / hd | una familia oculta tampoco suena |
| «vs» (comparar) | la cascada A suena a la izquierda y la B a la derecha |
| Frente vivo (fase de retroceso) | silencio mientras reconstruye en reversa |
| Dentro del domo | el visor hace caer la cascada a 0.75× y el sonido lo sigue |
| Arrastrar la barra de tiempo | silencio mientras se arrastra; al soltar sigue desde ese punto |

Correspondencias (panel **♪ Sonido**):

| Propiedad del sonido | Variable de la partícula |
|---|---|
| Instrumento | tipo de partícula: fotón γ, electrón e⁻, positrón e⁺, muón μ±, hadrones |
| Intensidad | energía (o tiempo de vida, o constante): volumen = 0,1 + 0,9·u^1,3, de −20 a 0 dB relativos |
| Duración | tiempo de vida (de 0,06 s a la «Duración máx.» elegida, a 1×) |
| Altura de la nota | energía (o tiempo de vida, altura z, distancia al eje), en escala log₁₀ o lineal, invertible |
| Escala musical | pentatónica, mayor, menor, cromática, hexatónica (tonos enteros) o continua |

### Modo experimental
Interruptor **Aprendiz ↔ Experimental** de la esquina superior izquierda de la barra; en Experimental se abre a la izquierda el panel «Modo experimental» con sus ajustes. En Aprendiz el sonido usa siempre los ajustes de fábrica.

| Sonido | Dato (unidad) | Opciones | De fábrica |
|---|---|---|---|
| Momento | nacimiento t₀ o muerte t_f = t₀ + vida (µs) | Nacimiento / Muerte | Nacimiento |
| Intensidad | energía al nacer (GeV), tiempo de vida t_f − t₀ (µs) o constante | exponente de la curva: 0,7 · 1 · 1,3 · 1,5 · 1,7 · 2 | 1,3 |
| Duración | tiempo de vida (µs), log₁₀ | duración mínima: 0,03 · 0,06 · 0,1 · 0,2 · 0,4 s (la máxima, en el panel principal) | 0,06 → 2,5 s |
| Altura | energía, tiempo de vida, altura de aparición z o radio r | (panel principal) | energía, log₁₀, pentatónica |
| Instrumento | tipo de partícula (γ, e⁻, e⁺, μ±, hadrones) o componente (EM, μ, hd) | Pistas por: tipo / componente | tipo |
| Izquierda-derecha | cascada A o B | fija | A izquierda, B derecha |
| Cantidad de notas | partículas que aparecen en cada cuadro | Agrupar en radio: no, 5, 10, 25, 50, 100, 250 m; con energía hasta ×2, ×3 o ×10 menor | no agrupar |

**Agrupar.** En cada cuadro, por pista y empezando por la partícula más energética, se juntan con ella las
del **mismo tipo** que aparecieron a menos del radio elegido (distancia 3D entre los puntos de aparición) y
con energía de hasta ×2, ×3 o ×10 menor. Cada grupo suena como **una** nota (la de la partícula más
energética) con el volumen multiplicado por 1 + 0,35·log₂ n (n = partículas del grupo; 2 → ×1,35,
4 → ×1,7, 8 → ×2,05, máximo ×2,5). El cupo de notas por segundo cuenta grupos, así que con un radio
grande se escucha casi toda la cascada aunque suenen las mismas notas por segundo. Ejemplo (gamma 1 TeV,
cuadros de 1/600 de la cascada): con 25 m, 159 142 partículas quedan en 66 504 grupos; con 100 m, en 15 407.

Las escalas de intensidad, duración y altura se calculan con las cascadas que se están viendo (A y B
juntas), así que la misma nota significa la misma energía en las dos. El panel muestra una tabla de
equivalencias: qué posición, volumen y nota corresponden a 0,01 GeV, 1 GeV y 100 GeV con el mapeo actual.

`u` es la posición de la partícula dentro del rango (0 = mínimo, 1 = máximo), en log₁₀ para energía y
vida. El exponente 1,3 curva la subida del volumen: la mayoría de partículas, poco energéticas, quedan
suaves y las más energéticas sobresalen. Los dB son relativos a la nota más fuerte: el volumen real
depende del equipo de sonido, por eso no se dan dB absolutos.

### De pasos a partículas
El archivo `.c3d` guarda **pasos de transporte** (`x0,y0,z0,x1,y1,z1,t0,t1,E,especie`, en m, µs y GeV).
El módulo une los pasos de una misma partícula: un paso continúa al anterior si es de la misma especie,
empieza donde y cuando terminó ese paso y conserva al menos la mitad de la energía. Así cada partícula
tiene:
- **nacimiento** (t0 del primer paso) → cuándo suena;
- **energía al nacer** → intensidad / altura;
- **tiempo de vida** = último t1 − primer t0 → duración.

Los `.c3d` son una muestra de hasta 350.000 pasos por cascada; si un paso intermedio no está en la muestra,
esa partícula se cuenta como dos. La primaria no suena: recorre decenas de km antes de la primera
interacción.

Para no saturar el audio, por cada tipo de partícula suenan unas 14 notas por segundo a 1× (más a mayor
velocidad), eligiendo primero las partículas más energéticas de cada cuadro.

## Instrumentos
El instrumento de cada tipo de partícula es una **elección estética** de quien escucha, no una propiedad
física: sirve para reconocer cada tipo de oído. En **Pistas**, el nombre del instrumento es un botón que
abre un buscador con 20 instrumentos, con ▶ para escucharlos antes de usarlos: piano, bajo eléctrico,
fagot, violonchelo, clarinete, contrabajo, flauta, corno francés, guitarra acústica, guitarra eléctrica,
guitarra de nailon, armonio, arpa, órgano, saxofón, trombón, trompeta, tuba, violín y xilófono. «Volver a los instrumentos recomendados» restaura los de inicio (copas de vidrio, kalimba, caja
de música, sintetizador largo y barril percutido).

## Archivos
```
src/visor/sonido/
  index.html             abre el visor con sonido (no modifica el visor)
  conectar.js            lee los controles del visor y le pasa el reloj al sonificador
  sonificacion.js        módulo (clase SonificacionVisor): mapeos, panel, reproducción
  iconos.js              íconos de los instrumentos (SVG de líneas, dibujos propios)
  partitura.js           grabación → partitura (ABC) y archivo MIDI
  ajustes-visor.js/.css  ajustes visuales del visor (brillo, colores por modo, leyendas) sin tocar sus archivos
  vendor/abcjs/          abcjs 6.7.3 (MIT), dibuja la partitura
  sonido.css             estilos del panel (misma estética glass-panel del visor)
  samples/               instrumentos recomendados + mapping.json
  instrumentos/          los 20 instrumentos elegibles (catalogo.json + mp3 por nota, ~9 MB)
  instrumentos/preparar_instrumentos.py   cómo se generaron a partir de tonejs-instruments
```

## Ajustes visuales del visor (`ajustes-visor.js` y `ajustes-visor.css`)
Se aplican solo al abrir `visor/sonido/` y **no modifican** los archivos del visor; si el equipo los adopta
en el visor, se pueden borrar de aquí.
1. **Brillo**: la barra «Brillo» baja hasta −1. De 0 hacia la derecha sigue siendo el resplandor de siempre;
   de 0 hacia la izquierda el resplandor queda en 0 y baja la exposición (de 1,08 a 0,16) para ver con
   delicadeza los colores donde las trazas se superponen.
2. y 3. **Cargar CSV** separado de Vista 3D / Planta / Perfil por un divisor y en color claro.
4. y 5. En **Aprendiz** los resaltados siguen amarillos; en **Experimental** pasan a morado la etiqueta del
   estado de visualización, ♪ Sonido, Reproducir y Entrar al domo.
6. En **Experimental** la curva del «Perfil longitudinal» (cascada A) pasa a morado.
7. Barras de color de las leyendas de 4 px.
8. Leyenda «Especies» en una sola fila; las pistas del panel de sonido no se montan sobre las leyendas.

## Partitura (modo Experimental)
En el panel «Modo experimental», **● Grabar** guarda cada nota que suena (momento, nota, intensidad,
duración, pista e instrumento); **■ Detener** termina (o se detiene sola a los 60 s / 3000 notas).
- **Ver partitura**: un pentagrama por pista (clave de sol o de fa según el registro; el barril percutido
  en pentagrama de percusión), dibujado con [abcjs](https://github.com/paulrosen/abcjs) (MIT, `vendor/abcjs/`).
  Es una **aproximación para leer**: ritmo ajustado a semicorcheas (negra = 120), alturas al semitono y
  como máximo 4 notas simultáneas por pista (las más intensas). Si se comparan dos cascadas, A y B quedan
  en la misma pista. También se puede descargar en notación ABC.
- **Descargar MIDI**: un canal por pista, con un instrumento General MIDI parecido y los tiempos y
  duraciones **exactos** de lo que sonó (se abre en MuseScore, GarageBand, etc. para sacar PDF o MusicXML).
  Las descargas funcionan en GitHub Pages y en local; en la vista previa de Claude están bloqueadas.

## Interfaz
- **Panel desplegable** (♪ Sonido): plegado muestra solo lo elegido para cada propiedad (duración —fija—,
  intensidad, altura y escala musical, esta con un ícono de las notas que usa); la pestaña ◀ de su borde
  izquierdo lo despliega con todas las opciones. Las pistas van en una tarjeta aparte, debajo.
- **Parlante** (bajo la barra del visor, a la derecha, junto a ♪ Sonido), como el control de YouTube: clic = activar o
  silenciar; al pasar el cursor se abre el deslizador de volumen (en 0 queda silenciado). El ícono muestra
  el estado: tachado (silencio), una onda (volumen bajo) o dos (alto).
- **Pistas**: cada fila tiene el **ícono** del instrumento (abre la rejilla para cambiarlo; al elegir uno
  suena una muestra) y el **nombre** del tipo de partícula (activa o silencia la pista: relleno con su
  color = suena; solo borde y texto en su color = en silencio). La rejilla ofrece los mismos 26
  instrumentos a todas las pistas (los 6 recomendados y los 20 elegibles), así que se pueden repetir.
  En la rejilla también están «Solo esta pista» y el volumen de la pista. Teclado: flechas, Esc.
- **Colores de las pistas** = los del menú «Color» del visor: *Especie* y *Familia* usan los mismos colores
  que las trazas 3D; *Energía* pinta cada pista con la energía mediana de sus partículas en la rampa de
  energía del visor (gris = no hay partículas de ese tipo en las cascadas cargadas).
- **Botón «i»** del panel: ventana flotante con las correspondencias y la tabla de equivalencias.
- **Duración máx.** solo se ajusta dentro del modo experimental (de fábrica: 2,5 s).

Íconos (`iconos.js`): dibujos propios de líneas, 24×24.

## Créditos y licencias de los sonidos
Muestras de la colección de audio de Tone.js (carpeta SAMPLES del equipo):
- OLPC Berklee Sound Library — CC BY 3.0 (http://wiki.laptop.org/go/Sound_samples)
- Salamander Grand Piano, Alexander Holm — CC BY 3.0

CC BY exige dar crédito: mantén esta sección en el repositorio publicado.

Los 20 instrumentos elegibles vienen de **tonejs-instruments** (Nicholaus P. Brosowsky, licencia MIT,
https://github.com/nbrosowsky/tonejs-instruments), reducidos a mp3 mono de 4 s y una muestra cada ~4
semitonos. Sus fuentes originales (VSCO 2 Community Edition, Karoryfer, Universidad de Iowa y Freesound)
están en `instrumentos/FUENTES.txt`.

## Publicación
Las muestras `.c3d` están en `src/datos/` como archivos normales de git y el flujo de GitHub Pages publica
`src/`, así que el visor con sonido funciona en https://wissbegierde.github.io/Hackathon/visor/sonido/ sin pasos
extra. Los sonidos suman ~11 MB.
