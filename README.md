# Hackathon CoAfina · Observatorio 3D de Cascadas de Rayos Cósmicos

> **Español** | [English below](#english)

---

## Español

Visualizador 3D interactivo de **cascadas atmosféricas de rayos cósmicos** simuladas con CORSIKA 7.8010.  
Desarrollado para el **Hackathon CoAfina** de sonificación de astropartículas.

### Demo en vivo

**https://wissbegierde.github.io/Hackathon/visor/**

### Dos modos de visualización

| Modo | Descripción |
|---|---|
| **Dentro del Domo · 1ª Persona** | Caminas bajo un domo geodésico protector mientras las cascadas chocan contra la cúpula y generan ondas de impacto. Cinco estaciones narrativas aparecen como texto flotante al acercarte o mirarlas. La animación solo avanza hacia adelante. |
| **Vista 3D Externa · Modo Científico** | Cámara orbital con la columna de la cascada, piso detector con mapa de retardos Δt, regla de altitud, perfil longitudinal 2D y comparación A vs B. Con **Frente vivo** activo, el ciclo incluye una fase de reversa. |

Las cinco estaciones: **01** El Escudo y el Impacto · **02** Lluvia de 3 Familias · **03** El Suelo y el Subsuelo · **04** Duelo: Fotón vs Hierro · **05** Laboratorio Abierto.

### Controles

| Tecla / acción | Efecto |
|---|---|
| `W A S D` / flechas | Caminar dentro del domo (`Shift` para correr) |
| Mover el puntero / arrastrar | Mirar alrededor en el domo |
| `Espacio` | Reproducir / pausar |
| `R` | Reiniciar la animación |
| `V` | Activar / desactivar Frente vivo |
| `F` / `O` | Seguir el frente / órbita automática (solo vista 3D) |
| `H` | Ocultar / mostrar el HUD |
| `M` | Entrar / salir del domo |
| `1`–`5` | Estaciones (domo) o vistas 3D / planta / perfil (vista externa) |

### Datos disponibles

- **7 primarias:** fotón, protón, helio, carbono, oxígeno, silicio, hierro.
- **5 energías:** 100 GeV, 300 GeV, 1 TeV, 3 TeV, 10 TeV.
- **3 familias de partículas:** electromagnética (EM), muones (μ) y hadrones (hd).

### Estructura del proyecto

```
Hackathon/
├── .github/workflows/
│   └── deploy-pages.yml      # CI/CD — deploy automático de src/ a GitHub Pages
├── src/
│   ├── visor/                # Aplicación web 3D (ES Modules + Three.js r163)
│   │   ├── index.html
│   │   ├── styles.css
│   │   ├── app.js            # Orquestador principal, loop WebGL y barra de reproducción
│   │   ├── modules/          # Módulos ES desacoplados
│   │   │   ├── config.js     # Constantes físicas, primarias, energías y URLs
│   │   │   ├── utils.js      # Funciones matemáticas y formateo
│   │   │   ├── parser.js     # Decodificador binario .c3d y parser CSV
│   │   │   ├── loader.js     # Descarga asíncrona y caché de datasets
│   │   │   ├── shaders.js    # Funciones GLSL de paletas (energía, familia, especie, Δt)
│   │   │   ├── materials.js  # ShaderMaterials (segmentos, puntas y huella)
│   │   │   ├── geometry.js   # Construcción y liberación de BufferGeometry en GPU
│   │   │   ├── environment.js# Campo estelar, disco de observación, regla y huella
│   │   │   ├── scene.js      # Renderer, OrbitControls y EffectComposer (Bloom)
│   │   │   ├── simulation.js # Cinemática temporal, frente de onda y estadísticas
│   │   │   ├── profile.js    # Grilla acumulada t×z y gráfico 2D longitudinal
│   │   │   ├── dome.js       # Domo protector, recorte esférico GLSL, ondas de impacto y lluvia envolvente
│   │   │   ├── navigation.js # Cámara en 1ª persona (WASD + puntero) y transición domo ↔ vista 3D
│   │   │   ├── cards.js      # Texto flotante evanescente de las estaciones
│   │   │   └── story.js      # Guion narrativo y presets de las 5 estaciones
│   │   └── vendor/three/     # Three.js r163 (local, sin CDN)
│   └── datos/                # Dataset CORSIKA (muestras .c3d y diccionarios CSV)
│       ├── README.md
│       └── DATOS_CSV/
│           ├── seguimiento/muestras_visor/   # *.c3d — datos binarios del visor
│           ├── diccionario.csv               # Glosario de columnas
│           └── categorias.csv                # Categorías de partículas
└── README.md
```

### Correr localmente

```bash
# Desde la carpeta src/
python -m http.server 8000
# Abrir: http://localhost:8000/visor/
```

> Los navegadores bloquean `fetch()` al abrir `index.html` con `file://`; usa siempre un servidor local.

### Dataset completo

El dataset CORSIKA completo (350 cascadas, 7 especies, 5 energías) está disponible en Releases:

| Edición | Tamaño | Contenido |
|---|---|---|
| [STARTER](https://github.com/rmartinezra/Datos-Simulaciones-Hackathon-CoAfina/releases/download/multiespecie-v1.0/CORSIKA_MULTIESPECIE_STARTER.zip) | 9 MB | Una cascada por condición |
| [LITE](https://github.com/rmartinezra/Datos-Simulaciones-Hackathon-CoAfina/releases/download/multiespecie-v1.0/CORSIKA_MULTIESPECIE_LITE.zip) | ~2 GB (extraído) | 44 cascadas con llegadas y perfiles |
| FULL | ~11 GB (extraído) | Todas las 350 cascadas |

### Cambios recientes

- Eliminada la animación de reversa dentro del domo (solo avance continuo).
- Barra de reproducción más estable: arrastre sin interferencias, foco devuelto al visor y atajos que no se bloquean tras usar un desplegable.
- Las cascadas envolventes del domo se pausan junto con la simulación.
- Eliminados los destellos fantasma sobre la cúpula; estaciones más cercanas al jugador.
- Ajustes de mirada en 1ª persona (rango vertical más amplio y retorno suave tras arrastrar).
- Controles exclusivos de la vista orbital desactivados dentro del domo.
- Selector de energía completo (hasta 10 TeV) y precarga que cancela cargas obsoletas.
- Textos corregidos a UTF-8.

---

<a name="english"></a>

## English

Interactive 3D visualizer of **cosmic ray atmospheric showers** simulated with CORSIKA 7.8010.  
Built for the **CoAfina Hackathon** on astroparticle sonification.

### Live Demo

* **Experiencia completa (Astrofonía + Sonificación + Visor 3D):** https://wissbegierde.github.io/Hackathon/
* **Visor 3D directo (pantalla completa):** https://wissbegierde.github.io/Hackathon/visor/

### Two viewing modes

| Mode | Description |
|---|---|
| **Inside the Dome · First Person** | Walk under a protective geodesic dome while showers hit the canopy and trigger impact waves. Five narrative stations appear as floating text as you approach or look at them. Playback only runs forward. |
| **External 3D View · Scientific Mode** | Orbital camera with the shower column, a detector floor showing arrival delays Δt, an altitude ruler, a 2D longitudinal profile and A vs B comparison. With **Live front** enabled, the cycle includes a reverse phase. |

### Controls

| Key / action | Effect |
|---|---|
| `W A S D` / arrows | Walk inside the dome (`Shift` to sprint) |
| Move pointer / drag | Look around in the dome |
| `Space` | Play / pause |
| `R` | Restart animation |
| `V` | Toggle Live front |
| `F` / `O` | Follow the front / auto-orbit (3D view only) |
| `H` | Hide / show the HUD |
| `M` | Enter / leave the dome |
| `1`–`5` | Stations (dome) or 3D / top / side views (external view) |

### Available data

- **7 primaries:** photon, proton, helium, carbon, oxygen, silicon, iron.
- **5 energies:** 100 GeV, 300 GeV, 1 TeV, 3 TeV, 10 TeV.
- **3 particle families:** electromagnetic (EM), muons (μ) and hadrons (hd).

### Project Structure

```
Hackathon/
├── .github/workflows/        # CI/CD — auto-deploy to GitHub Pages
├── src/                      # All project files
│   ├── visor/                # 3D web app (HTML + CSS + JS + Three.js)
│   ├── datos/                # CORSIKA dataset (viewer data + docs)
│   ├── notebooks/            # Jupyter analysis notebooks
│   ├── scripts/              # Python utilities
│   └── ejemplos/             # Sample CSV files
└── README.md                 # This file
```

### Run locally

```bash
# From the src/ folder
python -m http.server 8000
# Open: http://localhost:8000/visor/
```

> Browsers block `fetch()` when `index.html` is opened via `file://`; always use a local server.

### Tech Stack

- **Three.js r163** (WebGL renderer, local vendor)
- **CORSIKA 7.8010** simulation data
- **GitHub Pages** (auto-deploy via Actions)
- **Python 3** (data preparation scripts)

### License

Data and code licenses are proposed in `src/datos/DATOS_CSV/LICENSE_*.txt` pending adoption by their holders.