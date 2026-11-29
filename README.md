# Astrofonía

## Escuchar la orquesta silenciosa del universo: sonificación interactiva de cascadas de rayos cósmicos

![Astrofonía - Sonido y Astropartículas](Image/image_b94079.png)

![Python](https://img.shields.io/badge/Python-3.10%2B-blue)
![Licencia](https://img.shields.io/badge/Licencia-CC%20BY%204.0-lightgrey)
![Reto](https://img.shields.io/badge/CoAfina-Reto%2007%20·%20El%20universo%20suena-purple)
[![Hecho en Colombia](https://img.shields.io/badge/Hecho%20en-Colombia-yellow)](https://github.com/Mafa-svg/Astrofonia)

---

## Tabla de contenidos

- [Descripción del proyecto](#descripción-del-proyecto)
- [Galería visual](#galería-visual)
- [El problema](#el-problema)
- [Propuesta de valor](#propuesta-de-valor)
- [Objetivos](#objetivos)
- [Mapeo de sonificación](#mapeo-de-sonificación)
- [Funcionalidades principales](#funcionalidades-principales)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Metodología](#metodología)
- [Equipo](#equipo)
- [Requisitos e instalación](#requisitos-e-instalación)
- [Fuentes principales](#fuentes-principales)
- [Licencia](#licencia)
- [Cita recomendada](#cita-recomendada)

---

## Descripción del proyecto

Astrofonía es una experiencia interactiva que convierte cascadas de partículas en sonido. Cuando un rayo cósmico choca con la atmósfera, genera millones de partículas secundarias. Esas cascadas son invisibles para nosotros. Astrofonía las hace audibles: cada tipo de partícula es un instrumento y cada magnitud física (energía, altura, tiempo, posición) controla una propiedad del sonido.

El visitante puede escuchar dos cascadas y compararlas: una a la izquierda y otra a la derecha. También puede cambiar las correspondencias entre datos y sonido sin perder de vista **los datos y sus unidades**.

Respondemos al reto 07 de la hackathon CoAfina, **«El universo suena»**, propuesto por el **GIRG (Grupo de Investigación en Relatividad y Gravitación, UIS)** y el **Planetario Halley**.

> **Nota importante:** los datos son simulaciones (CORSIKA), no mediciones de un detector real.

---

## Accesos principales del proyecto


### Video de presentación y demostración
[![Ver video de presentación de Astrofonía en YouTube](https://img.youtube.com/vi/toVKB2COx28/maxresdefault.jpg)]([(https://www.youtube.com/watch?v=toVKB2COx28)])
*Haz clic en la imagen para reproducir el video en YouTube.*


### [Explorar experiencia interactiva completa ↗](https://wissbegierde.github.io/Hackathon/)

### [Leer documento de Propuesta de Valor ↗](https://docs.google.com/document/d/1y8uajk7G3IuaALuDx3nFPblZpkDmVfZV5AD-7dIIoJc/view)

---




## Galería visual

### Evolución 3D de la cascada atmosférica

![Evolución 3D de la cascada atmosférica](Image/Cascada.gif)

*Desarrollo temporal de la cascada atmosférica en el visor 3D, sincronizado cuadro a cuadro con el motor de sonificación.*

### Exploración dentro del domo y estaciones narrativas

![Exploración dentro del domo - Estación 01 El Escudo y el Impacto](Image/domo.gif)

*Vista en primera persona dentro de la cúpula protectora: recorrido por las estaciones narrativas, trazas de partículas e impactos sobre el domo.*

---

## El problema

> **Poco conocimiento de la investigación científica local.**
> Causa directa: Escasas experiencias interactivas que acerquen el conocimiento sobre rayos cósmicos al público.

| Causas | Efectos |
|---|---|
| **Datos:** partículas invisibles, escalas difíciles de imaginar, miles de datos simulados | Incomprensión e infravaloración de la ciencia |
| **Personas:** usuarios inexpertos, baja visión o ceguera, barrera del lenguaje técnico | Miedo a lo complejo, desconexión de los conceptos |
| **Contexto:** recursos limitados | Pocos montajes de la investigación local, exclusión |

### Lo que encontramos (encuesta a personas no expertas, N = 75)

- El **81 %** no podría explicar qué es un rayo cósmico.
- El **69 %** no conocía los grupos de investigación locales. Solo el **29 %** ha visitado el Planetario Halley.
- El **63 %** pierde el interés ante demasiado texto, y el **57 %** ante el lenguaje técnico.
- El **63 %** aprende mejor escuchando y el **76 %** con imágenes. El **52 %** va acompañado a las actividades científicas.
- El **19 %** reporta alguna condición visual.

**Resultados encuentas:** [Abrir resultados](https://docs.google.com/spreadsheets/d/1QK6SS_WZ9mg_hj7nvtcRWoIePmBciTsBktQxXzTUwzs/edit?gid=1626114253#gid=1626114253)
---

## Propuesta de valor

_Astrofonía permite que cualquier persona, sin formación científica y con o sin visión, **escuche y compare** cascadas de rayos cósmicos simuladas y entienda **qué dato produce cada sonido**._

**Lo que nos diferencia de otras sonificaciones:**

1. **Mapeo explícito:** siempre se muestra qué variable física produce qué sonido, con sus unidades (por ejemplo, energía en GeV controla el volumen).
2. **La música no oculta los datos:** el modo Experimental reproduce los datos sin embellecerlos.
3. **Comparación A/B en estéreo** entre dos cascadas.
4. **Accesible desde el sonido**, no solo desde la imagen.
5. **Ciencia local:** datos del GIRG y divulgación del Halley.

---

## Objetivos

1. **Traducir** las variables de cascadas simuladas (energía, tipo de partícula, tiempo, posición x/y/z) en parámetros sonoros (volumen, tono, duración, timbre, paneo) con un mapeo físicamente coherente.
2. **Integrar** la sonificación con el visor 3D de cascadas, de modo que se pueda ver y oír al mismo tiempo.
3. **Permitir** que el visitante compare eventos y modifique las correspondencias entre datos y sonido.

---

## Mapeo de sonificación

| Dato físico | Propiedad sonora | Detalle |
|---|---|---|
| Tipo de partícula | Timbre (instrumento) | γ piano · e⁻ saxofón · e⁺ violín · μ contrabajo · hadrones corno |
| Energía (GeV) | Volumen | Escala log₁₀ con exponente 1.3; se puede invertir |
| Altura Z | Tono | Cuantizado a una escala musical seleccionable |
| Energía / tiempo | Duración | 0.06 s – 2.5 s |
| Cascada A / B | Paneo | A a la izquierda, B a la derecha |
| Tiempo de llegada | Ritmo | Unas 14 notas por segundo por tipo de partícula |

**Modos:**
- **Didáctico:** el mapeo es simplificado y guiado, con una narrativa de introducción.
- **Experimental:** el visitante tiene control total de las correspondencias y escucha los datos sin embellecer.

![Panel de sonificacion](Image/panel_sonificacion.gif)

---

## Funcionalidades principales

1. **Visor 3D de cascadas** (desarrollado por [Wissbegierde](https://github.com/Wissbegierde/Hackathon)).
2. **Sonificación por tipo de partícula**, con instrumentos diferenciables.
3. **Comparación A/B en estéreo** de dos cascadas.
4. **Interruptor Didáctico / Experimental**, siempre visible.
5. **Panel de mapeo editable**, que muestra la variable, las unidades y el rango.
6. **Leyenda de datos y unidades** junto a cada sonido.
7. **Narrativa de introducción** («la orquesta silenciosa»).
8. **Diseño accesible:** se puede usar con teclado y con poco texto.

![Comparación entre dos cascadas](Image/comparacion_cascadas.gif)

---

> *“Para mí, es mucho mejor comprender el Universo tal como es en realidad que persistir en el engaño, por muy satisfactorio y tranquilizador que sea.”*
>
> — **Carl Sagan**, *El mundo y sus demonios: La ciencia como una vela en la oscuridad*

---

## Estructura del repositorio

```text
Astrofonia/
├── Image/                  # Logo, capturas y GIFs del proyecto
├── Cascadas_FULL/          # Muestras completas de cascadas simuladas (CORSIKA)
├── src/
│   ├── css/                # Estilos generales
│   ├── data/               # Recursos y metadatos
│   ├── datos/              # Datos procesados para el visor
│   ├── img/                # Recursos gráficos de interfaz
│   ├── js/                 # Lógica general de la aplicación
│   └── visor/              # Visor 3D de cascadas y módulo de sonificación
│       ├── modules/        # Módulos 3D, shaders, domo y navegación
│       └── sonido/         # Motor de sonificación datos -> sonido
└── README.md
```

---

## Metodología

Seguimos el proceso de **design thinking**:

| Etapa | Resultados |
|---|---|
| **Empatizar** | Lluvia de palabras, card sorting, árbol del problema, análisis de lo existente, encuesta (N = 75) |
| **Definir** | Insights, requerimientos priorizados con MoSCoW (R1–R16), propuesta de valor |
| **Idear** | Alternativas de solución por requerimiento, mapeo de sonificación |
| **Prototipar** | Visor 3D con sonificación integrada |
| **Evaluar** | Validacion de la app web y visualizador |

---

## Equipo

| Integrante | Rol |
|---|---|
| **Mafa** ([@Mafa-svg](https://github.com/Mafa-svg)) | Diseño industrial, UX/UI, investigación de usuarios, diseño de la sonificación |
| **Juan Mena** ([@Wissbegierde](https://github.com/Wissbegierde)) | Visor 3D de cascadas |
| **Juan Ruiz** ([@Juandaaviid](https://github.com/Juandaaviid)) | Diseño app web |

---

## Requisitos e instalación

```bash
git clone [https://github.com/Wissbegierde/Hackathon.git](https://github.com/Wissbegierde/Hackathon.git)
cd Astrofonia
pip install -r requirements.txt
python -m http.server 8000   # Abrir http://localhost:8000
```

---

## Fuentes principales

- Datos: simulaciones CORSIKA proporcionadas por el GIRG – UIS.
- Cosmophone: sonificación de rayos cósmicos (referencia del reto).
- Cosmic Piano (BUAP, México): instalación latinoamericana de bajo costo y código abierto que convierte cada muón detectado en una nota y un color.
- Grupos de investigación de Bucaramanga (Minciencias, Conv. 894 de 2021): datos abiertos sobre investigación local (solo 8 de 215 grupos son de Física; el GIRG es A1, clasificado en Matemáticas aplicadas).
- Museos de ciencia en Colombia (Wikidata): datos abiertos de divulgación científica (unos 21 museos, ninguno en Santander, y solo 2 planetarios registrados sin incluir al Planetario Halley).
- Banguera Valencia et al. (2025). Realidad aumentada y aprendizaje.
- Howell et al. (2023). *The science of science is fun* (EE. UU., n = 444): impacto de las demostraciones interactivas y cotidianas guiadas por pares en el interés y la autoeficacia científica.
- Massarani et al. (2021). Familias en el MCT-PUCRS (Brasil, cualitativo): mediación familiar y construcción de la comprensión científica a través de la conversación.
- Gatto et al. (2024). *GraficiAccessibili* (Italia, n = 31 + 2 con baja visión): sonificación con tono y ritmo (70–75 % de aciertos; los sonidos simultáneos confunden en un 48 %).
- Benítez Mendivelso (2025). Ecosistemas digitales para la electrostática (Colombia, n = 66): evolución del modelo mental al manipular variables y responder preguntas orientadoras (d = 0,82).

---

## Licencia

Este proyecto se distribuye bajo la licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

---

## Cita recomendada

> Mafa, Juan Mena, Juan Ruiz (2026). *Astrofonía: sonificación interactiva de cascadas de rayos cósmicos*. Hackathon CoAfina, Reto 07 «El universo suena» (GIRG – Planetario Halley). https://github.com/Wissbegierde/Hackathon
