/**
 * 1) Fondo 3D de dos medias cascadas reales y paralelas desde las esquinas superiores
 *    hasta la parte inferior de la página, usando múltiples componentes físicas (EM, μ, hd):
 *    - Izquierda: Protón 100 GeV (proton_E00100GeV_Z00_A000.csv)
 *    - Derecha:   Carbono-12 100 GeV (carbono_E00100GeV_Z00_A000.csv)
 * 2) Aparición sutil (scroll-reveal) de recuadros, tarjetas y textos al entrar en pantalla.
 */

document.addEventListener('DOMContentLoaded', () => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // =========================================================
  // A. SCROLL REVEAL SUTIL PARA RECUADROS Y TEXTOS
  // =========================================================
  const revealSelectors = [
    '.hero-copy',
    '.hero-art',
    '.logo-strip',
    '.section-heading',
    '.pipeline-card',
    '.video-showcase-card',
    '.visor-frame-card',
    '.service-card',
    '.cta-lab-banner',
    '.acc-item',
    '.cases-box',
    '.case-col',
    '.data-card',
    '.footer-shell'
  ];

  const targets = Array.from(document.querySelectorAll(revealSelectors.join(',')));

  if (!reducedMotion && 'IntersectionObserver' in window) {
    targets.forEach((el, idx) => {
      el.classList.add('reveal-item');
      if (el.classList.contains('service-card') || el.classList.contains('acc-item') || el.classList.contains('case-col')) {
        el.style.transitionDelay = `${(idx % 4) * 70}ms`;
      }
    });

    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

    targets.forEach((el) => revealObserver.observe(el));
  }

  // =========================================================
  // B. DOS MEDIAS CASCADAS PARALELAS MULTICOMPONENTE CON SCROLL
  // =========================================================
  const canvas = document.getElementById('scroll-shower-bg');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let leftSegments = [];
  let rightSegments = [];
  let width = window.innerWidth;
  let height = window.innerHeight;
  let targetProgress = 0.08;
  let currentProgress = 0.08;
  let phase = 0;
  let lastTs = performance.now();

  const Z_TOP = 1.04;

  // Lee el color --lime desde :root para que las figuras de fondo cambien automáticamente
  function hexToRgbTuple(colorStr, fallback = [185, 255, 102]) {
    const c = (colorStr || '').trim();
    const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    if (hexMatch) {
      let h = hexMatch[1];
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    const rgbMatch = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(c);
    if (rgbMatch) return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
    return fallback;
  }

  const rootAccentRgb = hexToRgbTuple(
    getComputedStyle(document.documentElement).getPropertyValue('--lime')
  );

  // Paleta multicomponente coherente con el visor 3D y :root (--lime)
  // 0: gamma (color --lime), 1: e-/e+ (ámbar EM), 2: muones (azul eléctrico), 3: hadrones (verde esmeralda)
  const compColors = [
    rootAccentRgb,   // 0: fotones gamma (EM) — #CE5E52 (terracota)
    [146, 68, 61],   // 1: electrones / positrones (EM) — #92443D (rojo tierra)
    [73, 87, 96],    // 2: muones (μ±) — #495760 (pizarra oscuro)
    [79, 44, 51]     // 3: hadrones (hd) — #4F2C33 (vino oscuro)
  ];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  function updateScrollTarget() {
    const doc = document.documentElement;
    const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    const ratio = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    targetProgress = 0.08 + ratio * 0.92;
  }
  updateScrollTarget();
  window.addEventListener('scroll', updateScrollTarget, { passive: true });

  fetch('./data/bg_shower.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (!data) return;
      if (data.left && Array.isArray(data.left.segments)) {
        leftSegments = data.left.segments;
      }
      if (data.right && Array.isArray(data.right.segments)) {
        rightSegments = data.right.segments;
      }
    })
    .catch(() => {});

  /**
   * Proyección paralela vertical desde cada esquina superior hasta el borde inferior:
   * side = -1 -> esquina superior izquierda (x = 0, desciende verticalmente abriendo hacia la derecha)
   * side = +1 -> esquina superior derecha  (x = width, desciende verticalmente abriendo hacia la izquierda)
   */
  function projectParallel(x, y, z, side) {
    // Oscilación 3D sutil para dar sensación de volumen sin sacar las ramas de pantalla
    const sway = reducedMotion ? 0 : Math.sin(phase) * 0.14 * side;
    const cosS = Math.cos(sway);
    const sinS = Math.sin(sway);

    // Pequeña mezcla de profundidad 3D
    const rx = x * cosS + y * sinS * 0.18;
    const depthY = y * cosS - x * sinS;

    // Descenso vertical paralelo al borde de la página (0 arriba -> 1 abajo)
    const verticalFrac = Math.max(0, Math.min(1.06, (Z_TOP - z) / Z_TOP));

    // Perspectiva 3D suave
    const perspective = 2.6 / Math.max(1.1, 2.6 + depthY * 0.55);

    // Ancho lateral que cubre hasta ~42% desde cada esquina hacia el interior
    const lateralScale = width * 0.36 * perspective;
    const originX = side < 0 ? 4 : width - 4;

    const sx = originX + rx * lateralScale;
    const sy = -12 + verticalFrac * (height + 24);

    return { sx, sy };
  }

  function drawCornerGlow(ox, oy, intensity) {
    const r = Math.min(width, height) * (0.26 + intensity * 0.2);
    const grad = ctx.createRadialGradient(ox, oy, 0, ox, oy, r);
    grad.addColorStop(0, `rgba(${rootAccentRgb[0]}, ${rootAccentRgb[1]}, ${rootAccentRgb[2]}, ${(0.11 + intensity * 0.07).toFixed(3)})`);
    grad.addColorStop(0.45, `rgba(73, 87, 96, ${(0.07 + intensity * 0.05).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(216, 208, 206, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(ox - r, oy - r, r * 2, r * 2);
  }

  function drawCascade(list, side, tNow) {
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const t0 = s[6];
      if (tNow < t0) break;

      const t1 = s[7];
      const dtSeg = t1 - t0;
      const frac = dtSeg <= 1e-5 ? 1.0 : Math.min(1.0, (tNow - t0) / dtSeg);

      const x0 = s[0], y0 = s[1], z0 = s[2];
      const x1 = x0 + (s[3] - x0) * frac;
      const y1 = y0 + (s[4] - y0) * frac;
      const z1 = z0 + (s[5] - z0) * frac;

      const p0 = projectParallel(x0, y0, z0, side);
      const p1 = projectParallel(x1, y1, z1, side);

      const eNorm = s[8];
      const comp = s[9];
      const col = compColors[comp] || compColors[0];

      // Muones y hadrones ligeramente más nítidos para destacar las 3 familias
      const compBoost = comp >= 2 ? 0.06 : 0.0;
      const age = Math.max(0, tNow - t1);
      const frontBoost = tNow <= t1 ? 1.0 : Math.exp(-age / 0.09);
      const alpha = Math.min(0.75, 0.20 + compBoost + eNorm * 0.22 + frontBoost * 0.30);

      ctx.strokeStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = (comp >= 2 ? 1.05 : 0.8) + eNorm * 1.15 + frontBoost * 0.7;
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.stroke();

      if (frontBoost > 0.32) {
        ctx.fillStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${(frontBoost * 0.52).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p1.sx, p1.sy, 1.7 + eNorm * 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function render(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    currentProgress += (targetProgress - currentProgress) * Math.min(1, dt * 6.5);
    if (!reducedMotion) {
      phase += dt * 0.45;
    }

    ctx.clearRect(0, 0, width, height);

    if (leftSegments.length > 0 || rightSegments.length > 0) {
      const tNow = currentProgress;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';

      // Halo sutil en las esquinas superiores de origen
      drawCornerGlow(0, 0, tNow);
      drawCornerGlow(width, 0, tNow);

      // Cascada paralela izquierda (Protón 100 GeV: EM + μ + hd)
      drawCascade(leftSegments, -1, tNow);
      // Cascada paralela derecha (Carbono-12 100 GeV: EM + μ + hd)
      drawCascade(rightSegments, 1, tNow);

      ctx.restore();
    }

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
});
