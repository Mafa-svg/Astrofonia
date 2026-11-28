# Hackathon CoAfina · Cosmic Ray Shower Visualizer

> **Español** | [English below](#english)

---

## 🇪🇸 Español

Visualizador 3D interactivo de **cascadas atmosféricas de rayos cósmicos** simuladas con CORSIKA 7.8010.  
Desarrollado para el **Hackathon CoAfina** de sonificación de astropartículas.

### 🌐 Demo en vivo

👉 **https://wissbegierde.github.io/Hackathon/visor/**

### 📁 Estructura del proyecto

```
Hackathon/
├── .github/workflows/        # CI/CD — deploy automático a GitHub Pages
├── src/                      # Todo el proyecto
│   ├── visor/                # Aplicación web 3D (HTML + CSS + JS + Three.js)
│   │   ├── index.html
│   │   ├── styles.css
│   │   ├── app.js            # Motor de renderizado WebGL (~2 500 líneas)
│   │   └── vendor/three/     # Three.js r163 (local, sin CDN)
│   ├── datos/                # Dataset CORSIKA (archivos visor + documentación)
│   │   ├── README.md
│   │   └── DATOS_CSV/
│   │       ├── seguimiento/muestras_visor/   # *.c3d — datos binarios del visor
│   │       ├── diccionario.csv               # Glosario de columnas
│   │       ├── categorias.csv                # Categorías de partículas
│   │       └── ...
│   ├── notebooks/            # Análisis exploratorio en Jupyter
│   ├── scripts/              # Utilidades Python (preparar datos, unir archivos)
│   └── ejemplos/             # CSV de ejemplo para abrir en Excel
└── README.md                 # Este archivo
```

### 🚀 Correr localmente

```bash
# Desde la carpeta src/
python -m http.server 8000
# Abrir: http://localhost:8000/visor/
```

### 📦 Dataset completo

El dataset CORSIKA completo (350 cascadas, 7 especies, 5 energías) está disponible en Releases:

| Edición | Tamaño | Contenido |
|---|---|---|
| [STARTER](https://github.com/rmartinezra/Datos-Simulaciones-Hackathon-CoAfina/releases/download/multiespecie-v1.0/CORSIKA_MULTIESPECIE_STARTER.zip) | 9 MB | Una cascada por condición |
| [LITE](https://github.com/rmartinezra/Datos-Simulaciones-Hackathon-CoAfina/releases/download/multiespecie-v1.0/CORSIKA_MULTIESPECIE_LITE.zip) | ~2 GB (extraído) | 44 cascadas con llegadas y perfiles |
| FULL | ~11 GB (extraído) | Todas las 350 cascadas |

---

<a name="english"></a>

## 🇬🇧 English

Interactive 3D visualizer of **cosmic ray atmospheric showers** simulated with CORSIKA 7.8010.  
Built for the **CoAfina Hackathon** on astroparticle sonification.

### 🌐 Live Demo

👉 **https://wissbegierde.github.io/Hackathon/visor/**

### 📁 Project Structure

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

### 🚀 Run locally

```bash
# From the src/ folder
python -m http.server 8000
# Open: http://localhost:8000/visor/
```

### ⚙️ Tech Stack

- **Three.js r163** (WebGL renderer, local vendor)
- **CORSIKA 7.8010** simulation data
- **GitHub Pages** (auto-deploy via Actions)
- **Python 3** (data preparation scripts)

### 📄 License

Data and code licenses are proposed in `src/datos/DATOS_CSV/LICENSE_*.txt` pending adoption by their holders.
