// ============================================================
// story.js — Guion narrativo y técnico de las 5 estaciones
// ============================================================

export const STORY_STATIONS = [
    {
      id: "origin",
      num: "01",
      shortTitle: "Escudo",
      title: "El Escudo y el Impacto",
      subtitle: "Cúpula protectora · Lluvia continua",
      lookAt: [0.0, 0.25, -0.35],
      preset: {
        primary: "gamma",
        compare: "none",
        energy: 300,
        scope: "core",
        colorMode: "energy",
        liveFront: true,
        sparks: true,
        env: true,
      },
      phenomenon:
        "Mira directo hacia arriba: estás bajo un domo protector mientras una cascada relativista de rayos cósmicos choca continuamente contra la cúpula sin atravesarte, encendiendo ondas de impacto sobre tu cabeza.",
      howWeBuiltIt:
        "Inyectamos un recorte esférico en tiempo real dentro del fragment shader GLSL (uDomeClipRadius) para detener las trazas exactamente sobre la membrana del domo y sincronizar allí las ondas de choque.",
      nextLabel: "Ver las 3 familias →",
      nextId: "cascade",
    },
    {
      id: "cascade",
      num: "02",
      shortTitle: "Cascada",
      title: "Lluvia de Tres Familias",
      subtitle: "EM (naranja) · Muones (cian) · Hadrones (verde)",
      lookAt: [-0.82, -0.25, -0.60],
      preset: {
        primary: "proton",
        compare: "none",
        energy: 300,
        scope: "core",
        colorMode: "family",
        liveFront: true,
        sparks: true,
        env: true,
      },
      phenomenon:
        "El torrente que envuelve el cielo se divide en tres componentes: electrones y fotones (EM en naranja), muones penetrantes (μ en cian eléctrico) y piones/nucleones (hd en verde).",
      howWeBuiltIt:
        "Renderizamos hasta 100.000 segmentos a 60 FPS en una sola llamada de dibujo (LineSegments + Points) con fases temporales escalonadas para que la lluvia nunca se detenga.",
      nextLabel: "Mirar bajo tus pies →",
      nextId: "subsurface",
    },
    {
      id: "subsurface",
      num: "03",
      shortTitle: "Subsuelo",
      title: "El Suelo y el Subsuelo",
      subtitle: "Superficie (Δt) y pozo profundo de muones",
      lookAt: [0.44, -1.45, -0.56],
      preset: {
        primary: "proton",
        compare: "none",
        energy: 300,
        scope: "core",
        colorMode: "family",
        liveFront: true,
        sparks: true,
        env: true,
      },
      phenomenon:
        "En el piso de cristal bajo tus botas se proyectan los retardos de llegada Δt respecto a la velocidad de la luz c, mientras los muones de alta energía penetran hacia el subsuelo.",
      howWeBuiltIt:
        "Calculamos la intersección con la cota base para mapear Δt y extrapolamos los vectores de momento muónico por debajo de la plataforma translúcida.",
      nextLabel: "Duelo γ vs Hierro →",
      nextId: "duel",
    },
    {
      id: "duel",
      num: "04",
      shortTitle: "γ vs Fe-56",
      title: "Duelo: Fotón vs Hierro",
      subtitle: "Comparación sincronizada A vs B",
      lookAt: [0.82, -0.25, -0.60],
      preset: {
        primary: "gamma",
        compare: "hierro",
        energy: 300,
        scope: "core",
        colorMode: "family",
        liveFront: true,
        sparks: true,
        env: true,
      },
      phenomenon:
        "A tu izquierda sobre el domo impacta un fotón (γ) con un haz estrecho y electromagnético; a tu derecha un núcleo de hierro (Fe-56) golpea más ancho y rico en muones.",
      howWeBuiltIt:
        "Convertimos salidas crudas CORSIKA a un formato binario compacto (.c3d, 10× más ligero que CSV) leído zero-copy con DataView y Float32Array.",
      nextLabel: "Explorar todo →",
      nextId: "lab",
    },
    {
      id: "lab",
      num: "05",
      shortTitle: "Laboratorio",
      title: "Dentro y Fuera del Domo",
      subtitle: "Control científico completo en ambos modos",
      lookAt: [0.0, -0.45, -1.18],
      preset: {
        primary: "gamma",
        compare: "none",
        energy: 100,
        scope: "core",
        colorMode: "energy",
        liveFront: true,
        sparks: true,
        env: true,
      },
      phenomenon:
        "Usa cualquier control científico aquí dentro o pulsa «Salir del Domo · Vista 3D» (tecla M) para disolver el escudo y observar la cascada completa en 3D desde el exterior.",
      howWeBuiltIt:
        "Arquitectura modular en ES Modules nativos y Three.js sin dependencias ni backend, diseñada para llevar datos abiertos de rayos cósmicos a cualquier navegador.",
      nextLabel: "Volver al inicio ↺",
      nextId: "origin",
    },
  ];
  
  export const STORY_MAP = Object.fromEntries(STORY_STATIONS.map(s => [s.id, s]));