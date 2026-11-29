// ============================================================
// cards.js — Texto flotante evanescente y tarjetas sin balizas 3D
// ============================================================
import * as THREE from "three";
import { STATION_ANCHORS } from "./dome.js";
import { STORY_STATIONS, STORY_MAP } from "./story.js";

export function createSpatialCardsController(layerEl, svgEl, callbacks) {
  const { onNavigateNext } = callbacks;

  const entries = new Map();
  const projVec = new THREE.Vector3();
  const worldVec = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  const toAnchor = new THREE.Vector3();

  let forcedStationId = "origin";
  let dismissedStationId = null;
  let activeStationId = "origin";

  for (let i = 0; i < STATION_ANCHORS.length; i++) {
    const anchor = STATION_ANCHORS[i];
    const story = STORY_MAP[anchor.id];
    if (!story) continue;

    const card = document.createElement("article");
    card.className = "spatial-card";
    card.dataset.stationId = anchor.id;
    card.innerHTML = `
      <button type="button" class="sc-float-label">
        <span class="sc-float-num">${story.num}</span>
        <span class="sc-float-title">${story.title}</span>
      </button>
      <div class="sc-body">
        <div class="sc-header">
          <div>
            <div class="sc-kicker">ESTACIÓN ${story.num} / 0${STORY_STATIONS.length} · ${story.subtitle}</div>
            <h3 class="sc-title">${story.title}</h3>
          </div>
          <button type="button" class="sc-close" title="Minimizar">×</button>
        </div>
        <div class="sc-tabs" role="tablist">
          <button type="button" class="sc-tab is-active" data-tab="phenomenon">El Fenómeno</button>
          <button type="button" class="sc-tab" data-tab="tech">Cómo se hizo</button>
        </div>
        <p class="sc-text" data-content="phenomenon">${story.phenomenon}</p>
        <p class="sc-text" data-content="tech" hidden>${story.howWeBuiltIt}</p>
        <div class="sc-footer">
          <span class="sc-hint">Puntero: mirar · WASD: caminar</span>
          <button type="button" class="sc-next">${story.nextLabel}</button>
        </div>
      </div>
    `;

    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("class", "sc-connector-line");

    svgEl.appendChild(line);
    layerEl.appendChild(card);

    const floatBtn = card.querySelector(".sc-float-label");
    const closeBtn = card.querySelector(".sc-close");
    const nextBtn  = card.querySelector(".sc-next");
    const tabs     = card.querySelectorAll(".sc-tab");
    const texts    = card.querySelectorAll(".sc-text");

    floatBtn.addEventListener("click", e => {
      e.stopPropagation();
      dismissedStationId = null;
      forcedStationId = anchor.id;
      if (onNavigateNext) onNavigateNext(anchor.id);
    });

    closeBtn.addEventListener("click", e => {
      e.stopPropagation();
      forcedStationId = null;
      dismissedStationId = anchor.id;
    });

    nextBtn.addEventListener("click", e => {
      e.stopPropagation();
      dismissedStationId = null;
      forcedStationId = story.nextId;
      if (onNavigateNext) onNavigateNext(story.nextId);
    });

    tabs.forEach(tab => {
      tab.addEventListener("click", e => {
        e.stopPropagation();
        const target = tab.dataset.tab;
        tabs.forEach(t => t.classList.toggle("is-active", t === tab));
        texts.forEach(p => { p.hidden = p.dataset.content !== target; });
      });
    });

    entries.set(anchor.id, {
      anchor,
      story,
      card,
      line,
      alpha: 0.0,
    });
  }

  function setFocusedStation(id) {
    dismissedStationId = null;
    forcedStationId = id;
  }

  function clearForcedStation() {
    forcedStationId = null;
  }

  function update(camera, wrapEl, _domeState, visible = true, dt = 0.016) {
    if (!visible) {
      layerEl.hidden = true;
      svgEl.style.display = "none";
      return null;
    }
    layerEl.hidden = false;
    svgEl.style.display = "block";

    const rect = wrapEl.getBoundingClientRect();
    const W = rect.width;
    const H = rect.height;

    camera.getWorldDirection(camDir);

    // Calcular cercanía + alineación de mirada para cada estación
    let expandedId = forcedStationId;
    let bestGazeId = null;
    let bestGazeScore = 0.0;

    for (const [id, entry] of entries) {
      worldVec.set(entry.anchor.pos[0], entry.anchor.pos[1], entry.anchor.pos[2]);
      toAnchor.subVectors(worldVec, camera.position);
      const dist = toAnchor.length();
      toAnchor.normalize();
      const align = camDir.dot(toAnchor); // 1 = mirando directo al punto
      const prox = Math.max(0, 1.0 - dist / 3.4);
      const score = align * (0.68 + 0.45 * prox);

      entry.score = score;
      if (score > bestGazeScore) {
        bestGazeScore = score;
        bestGazeId = id;
      }
    }

    if (!expandedId && bestGazeScore > 0.78 && bestGazeId !== dismissedStationId) {
      expandedId = bestGazeId;
    }

    if (!expandedId && bestGazeScore > 0.80 && bestGazeId !== dismissedStationId) {
      expandedId = bestGazeId;
    }

    if (dismissedStationId && dismissedStationId !== expandedId) {
      const dis = entries.get(dismissedStationId);
      if (dis && dis.score < 0.50) dismissedStationId = null;
    }

    activeStationId = expandedId;
    const fadeSpeed = 1.0 - Math.exp(-4.5 * dt);

    for (const [id, entry] of entries) {
      const isExpanded = id === expandedId;
      // Si no está expandida, aparece como texto flotante sutil solo cuando pasas cerca o miras hacia ella
      const isHinted = !isExpanded && entry.score > 0.52;
      const targetAlpha = isExpanded ? 1.0 : (isHinted ? Math.min(0.92, (entry.score - 0.52) * 3.2) : 0.0);

      entry.alpha += (targetAlpha - entry.alpha) * fadeSpeed;

      if (entry.alpha < 0.02) {
        entry.card.style.display = "none";
        entry.line.style.display = "none";
        continue;
      }

      worldVec.set(entry.anchor.pos[0], entry.anchor.pos[1], entry.anchor.pos[2]);
      projVec.copy(worldVec).project(camera);

      const behind = projVec.z > 1.0 || projVec.z < -1.0;
      const sx = (projVec.x * 0.5 + 0.5) * W;
      const sy = (-projVec.y * 0.5 + 0.5) * H;
      const offscreen = sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40;

      if (behind || offscreen) {
        entry.card.style.display = "none";
        entry.line.style.display = "none";
        continue;
      }

      entry.card.style.display = "block";
      entry.card.classList.toggle("is-expanded", isExpanded);
      entry.card.style.opacity = entry.alpha.toFixed(3);
      entry.card.style.pointerEvents = entry.alpha > 0.45 ? "auto" : "none";

      if (!isExpanded) {
        entry.card.style.filter = entry.alpha > 0.85 ? "none" : `blur(${((1 - entry.alpha) * 4).toFixed(1)}px)`;
        entry.card.style.transform = `translate3d(${Math.round(sx - 60)}px, ${Math.round(sy - 14)}px, 0)`;
        entry.line.style.display = "none";
      } else {
        const cardW = Math.min(340, W - 32);
        const cardH = entry.card.offsetHeight || 205;
        const placeLeft = sx > W * 0.55;
        const rawX = placeLeft ? (sx - cardW - 34) : (sx + 34);
        const cx = Math.max(16, Math.min(W - cardW - 16, rawX));
        const cy = Math.max(66, Math.min(H - cardH - 88, sy - cardH * 0.42));

        const liftY = (1.0 - entry.alpha) * 12;
        entry.card.style.filter = entry.alpha > 0.96 ? "none" : `blur(${((1 - entry.alpha) * 5).toFixed(1)}px)`;
        entry.card.style.transform = `translate3d(${Math.round(cx)}px, ${Math.round(cy + liftY)}px, 0)`;

        const anchorEdgeX = placeLeft ? (cx + cardW) : cx;
        const anchorEdgeY = cy + liftY + Math.min(44, cardH * 0.35);

        entry.line.style.display = "block";
        entry.line.style.opacity = (entry.alpha * 0.65).toFixed(3);
        entry.line.setAttribute("x1", sx.toFixed(1));
        entry.line.setAttribute("y1", sy.toFixed(1));
        entry.line.setAttribute("x2", anchorEdgeX.toFixed(1));
        entry.line.setAttribute("y2", anchorEdgeY.toFixed(1));
      }
    }

    return activeStationId;
  }

  return {
    update,
    setFocusedStation,
    clearForcedStation,
    getActiveStationId: () => activeStationId,
  };
}