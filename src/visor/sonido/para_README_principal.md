# Texto sugerido para el README principal

Para quien mantiene `README.md` (raíz). Este archivo se puede borrar después de copiarlo.

## 1. En «Estructura del proyecto», dentro de `src/visor/` (después de `modules/`)

```
│   │   ├── sonido/           # Sonificación: panel «♪ Sonido» (módulo, estilos, instrumentos)
```

## 2. Sección nueva (después de «Correr localmente»)

### Sonificación

Abrir **`src/visor/sonido/`** (en Pages: https://wissbegierde.github.io/Hackathon/visor/sonido/): es el
mismo visor con el botón **♪ Sonido** en la barra superior; no modifica ningún archivo del visor. Con **Activar sonido**, cada partícula
suena cuando nace, al ritmo del visor (Reproducir/Pausar, barra de tiempo y «Vel»):

- instrumento ← tipo de partícula (γ, e⁻, e⁺, μ±, hadrones), elegible entre 20 instrumentos;
- intensidad ← energía; duración ← tiempo de vida; altura de la nota ← energía, en una escala musical.

Detalles, créditos de los sonidos (CC BY 3.0) y cómo se conecta al visor:
[`src/visor/sonido/README.md`](src/visor/sonido/README.md).
