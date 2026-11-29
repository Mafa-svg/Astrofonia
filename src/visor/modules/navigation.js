// ============================================================
// navigation.js — 1ª Persona dentro del domo amplio + Vista 3D
// ============================================================
import * as THREE from "three";
import { WY_FLOOR, DOME_RADIUS } from "./dome.js";

export const PLAYER_EYE_Y = WY_FLOOR + 0.30; // -0.85 (pies sobre el piso de cristal)
const DECK_MAX_RADIUS = DOME_RADIUS - 0.32;  // 1.63 (amplio espacio para caminar)
const UP = new THREE.Vector3(0, 1, 0);

const MOVE_CODES = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight",
  "ShiftLeft", "ShiftRight",
]);

export function createObservatoryNavigation(camera, controls, wrapEl, callbacks = {}) {
  const { onManualMove, onModeChange } = callbacks;

  let mode = "dome";
  let domeAlpha = 1.0;

  const playerPos = new THREE.Vector3(0.0, PLAYER_EYE_Y, 0.92);
  const playerVel = new THREE.Vector3();
  const desiredVel = new THREE.Vector3();
  let baseYaw = 0.0;
  let basePitch = 0.45;
  let pointerYawOff = 0.0;
  let pointerPitchOff = 0.0;
  let currentYaw = 0.0;
  let currentPitch = 0.45;
  let walkPhase = 0.0;

  // Mirada con el ratón mediante Pointer Lock: el cursor queda oculto y fijo en el centro,
  // y la cámara se mueve con los desplazamientos del ratón (movementX / movementY).
  let lookNotified = false;   // ya se avisó de que el usuario giró la vista por su cuenta
  let lookTurnAccum = 0.0;    // giro acumulado (rad) desde la última visita a una estación

  let isDraggingLook = false;
  let lastDragX = 0;
  let lastDragY = 0;
  let dragMoved = false;

  let transition = null;

  const pressed = new Set();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const moveDir = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, "YXZ");

  function isInputFocused() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    if (tag === "SELECT" || tag === "TEXTAREA") return true;
    if (tag === "INPUT" && el.type !== "checkbox") return true;
    return false;
  }

  window.addEventListener("keydown", e => {
    if (isInputFocused()) return;
    if (!MOVE_CODES.has(e.code)) return;
    if (mode !== "dome") return;

    if (e.code.startsWith("Arrow")) e.preventDefault();
    pressed.add(e.code);
    if (e.code !== "ShiftLeft" && e.code !== "ShiftRight") {
      transition = null;
      if (onManualMove) onManualMove();
    }
  });

  window.addEventListener("keyup", e => pressed.delete(e.code));
  window.addEventListener("blur", () => { pressed.clear(); isDraggingLook = false; });

  // ── Pointer Lock ────────────────────────────────────────────
  const LOOK_SENS_X = 0.0024;
  const LOOK_SENS_Y = 0.0022;
  const isLocked = () => document.pointerLockElement === wrapEl;

  const styleEl = document.createElement("style");
  styleEl.id = "pointerLockStyle";
  styleEl.textContent = `
    body.pointer-locked #topbar,
    body.pointer-locked #profilePanel,
    body.pointer-locked #legendsWrap,
    body.pointer-locked #bottombar,
    body.pointer-locked #storyDock,
    body.pointer-locked #panelSonido,
    body.pointer-locked #panelSonidoExp,
    body.pointer-locked #wrap > *:not(#cv):not(#spatialCardsLayer):not(#spatialConnectors):not(#statusBanner):not(#lookHint) { display: none !important; }
    body.pointer-locked, body.pointer-locked * { cursor: none !important; }
    body.hud-hidden #lookHint { display: none; }
    #lookHint {
      position: fixed; left: 50%; top: 112px; transform: translateX(-50%); z-index: 12;
      padding: 6px 12px; border-radius: 8px; background: rgba(8, 14, 28, 0.72);
      color: #cfe3ff; font: 12px system-ui, sans-serif; pointer-events: none;
      opacity: 0; transition: opacity 0.25s;
    }
    #lookHint.is-visible { opacity: 1; }
  `;
  document.head.appendChild(styleEl);

  const hintEl = document.createElement("div");
  hintEl.id = "lookHint";
  document.body.appendChild(hintEl);
  let hintTimer = null;
  let lockTs = 0;

  function refreshHint() {
    clearTimeout(hintTimer);
    if (mode !== "dome") {
      hintEl.classList.remove("is-visible");
    } else if (isLocked()) {
      hintEl.textContent = "Esc: liberar el puntero · M: salir del domo";
      hintEl.classList.add("is-visible");
      hintTimer = setTimeout(() => hintEl.classList.remove("is-visible"), 3500);
    } else {
      hintEl.textContent = "Clic en la escena para mirar con el ratón";
      hintEl.classList.add("is-visible");
    }
  }

  function requestLook() {
    if (mode !== "dome" || isLocked()) return;
    try {
      const r = wrapEl.requestPointerLock();
      if (r && typeof r.catch === "function") r.catch(() => {});
    } catch (_) { /* el navegador puede rechazarlo; se reintenta con otro clic */ }
  }

  function releaseLook() {
    if (isLocked()) document.exitPointerLock();
  }

  document.addEventListener("pointerlockchange", () => {
    const locked = isLocked();
    if (locked) lockTs = performance.now();
    document.body.classList.toggle("pointer-locked", locked);
    isDraggingLook = false;
    refreshHint();
  });

  // Al bloquear: HUD oculto y cursor fijo en el centro. Esc (nativo del navegador) lo libera.
  document.addEventListener("mousemove", e => {
    if (!isLocked() || mode !== "dome" || transition) return;
    // Ignorar el instante en que el navegador centra el cursor al bloquear
    if (performance.now() - lockTs < 150) return;
    // Algunos navegadores emiten un salto espurio al iniciar el bloqueo
    if (Math.abs(e.movementX) > 150 || Math.abs(e.movementY) > 150) return;

    baseYaw -= e.movementX * LOOK_SENS_X;
    basePitch = THREE.MathUtils.clamp(basePitch - e.movementY * LOOK_SENS_Y, -1.35, 1.45);

    // Si el usuario gira bastante, la tarjeta forzada se libera para que mande la mirada
    if (!lookNotified) {
      lookTurnAccum += Math.abs(e.movementX) * LOOK_SENS_X + Math.abs(e.movementY) * LOOK_SENS_Y;
      if (lookTurnAccum > 0.35) {
        lookNotified = true;
        if (onManualMove) onManualMove();
      }
    }
  });

  // Un clic sobre la escena bloquea el puntero (no mueve la vista). Esc lo libera.
  wrapEl.addEventListener("pointerdown", e => {
    if (mode !== "dome" || isLocked()) return;
    if (e.target.closest("#topbar, #storyDock, #bottombar, #profilePanel, #legendsWrap, .spatial-card, #welcomeOverlay, #panelSonido, #panelSonidoExp, .snd-barra, .snd-sel, .snd-info")) return;
    requestLook();
  });

  controls.addEventListener("start", () => {
    if (mode === "orbit") transition = null;
  });

  function applyFirstPersonPose(dt = 0.016) {
    const damp = 1.0 - Math.exp(-9.5 * dt);
    const targetYaw = baseYaw + pointerYawOff;
    const targetPitch = THREE.MathUtils.clamp(basePitch + pointerPitchOff, -1.38, 1.48);

    currentYaw += (targetYaw - currentYaw) * damp;
    currentPitch += (targetPitch - currentPitch) * damp;

    const bobY = Math.sin(walkPhase) * 0.006;
    camera.position.set(playerPos.x, playerPos.y + bobY, playerPos.z);

    euler.set(currentPitch, currentYaw, 0, "YXZ");
    camera.quaternion.setFromEuler(euler);

    forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    controls.target.copy(camera.position).addScaledVector(forward, 1.5);
  }

  function lookAtPointInDome(worldPoint, duration = 700) {
    if (mode !== "dome") return;
    isDraggingLook = false;

    // Partimos siempre de la orientación realmente visible (incluye el desfase del puntero),
    // así la cámara no retrocede ni salta al iniciar el giro
    const fromYaw = currentYaw;
    const fromPitch = THREE.MathUtils.clamp(currentPitch, -1.35, 1.45);

    const dx = worldPoint.x - playerPos.x;
    const dy = worldPoint.y - playerPos.y;
    const dz = worldPoint.z - playerPos.z;
    const horiz = Math.max(1e-4, Math.hypot(dx, dz));
    // Yaw equivalente más cercano para evitar vueltas largas de 360°
    const rawYaw = Math.atan2(-dx, -dz);
    const desiredYaw = fromYaw + Math.atan2(Math.sin(rawYaw - fromYaw), Math.cos(rawYaw - fromYaw));
    const desiredPitch = THREE.MathUtils.clamp(Math.atan2(dy, horiz), -1.35, 1.45);

    pointerYawOff = 0.0;
    pointerPitchOff = 0.0;
    lookNotified = false;
    lookTurnAccum = 0.0;
    requestLook();

    transition = {
      type: "headTurn",
      startYaw: fromYaw,
      endYaw: desiredYaw,
      startPitch: fromPitch,
      endPitch: desiredPitch,
      startOffYaw: 0.0,
      startOffPitch: 0.0,
      startAlpha: domeAlpha,
      endAlpha: 1.0,
      startTs: performance.now(),
      duration,
    };
  }

  function setMode(nextMode, isComparing = false, duration = 1100) {
    if (nextMode !== "dome" && nextMode !== "orbit") return;
    const prevMode = mode;
    mode = nextMode;
    if (nextMode === "orbit") releaseLook();
    else requestLook();
    refreshHint();
    pressed.clear();
    playerVel.set(0, 0, 0);

    const fromPos = camera.position.clone();
    const fromDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const fromTarget = fromPos.clone().addScaledVector(fromDir, 2.2);

    let toPos, toTarget, endAlpha;
    if (nextMode === "orbit") {
      controls.enabled = false;
      const ds = isComparing ? 1.38 : 1.0;
      toPos = new THREE.Vector3(3.45 * ds, 1.38 * ds, 3.45 * ds);
      toTarget = new THREE.Vector3(0, 0.25, 0);
      endAlpha = 0.0;
    } else {
      controls.enabled = false;
      if (prevMode === "orbit") {
        playerPos.set(0.0, PLAYER_EYE_Y, 0.92);
        baseYaw = 0.0;
        basePitch = 0.45;
        pointerYawOff = 0.0;
        pointerPitchOff = 0.0;
        currentYaw = 0.0;
        currentPitch = 0.45;
      }
      toPos = playerPos.clone();
      euler.set(currentPitch, currentYaw, 0, "YXZ");
      const gazeDir = new THREE.Vector3(0, 0, -1).applyEuler(euler);
      toTarget = toPos.clone().addScaledVector(gazeDir, 2.2);
      endAlpha = 1.0;
    }

    transition = {
      type: "modeFlight",
      targetMode: nextMode,
      fromPos,
      toPos,
      fromTarget,
      toTarget,
      startAlpha: domeAlpha,
      endAlpha,
      startTs: performance.now(),
      duration,
    };

    if (onModeChange) onModeChange(nextMode);
  }

  function setPresetView(preset, isComparing = false) {
    if (mode !== "orbit") {
      setMode("orbit", isComparing, 950);
      return;
    }
    const ds = isComparing ? 1.38 : 1.0;
    let toPos, toTarget;
    if (preset === "3d") {
      toPos = new THREE.Vector3(3.45 * ds, 1.38 * ds, 3.45 * ds);
      toTarget = new THREE.Vector3(0, 0.25, 0);
    } else if (preset === "top") {
      toPos = new THREE.Vector3(0, 4.90 * ds, 0.001);
      toTarget = new THREE.Vector3(0, 0.15, 0);
    } else {
      toPos = new THREE.Vector3(0, 0.35, 4.65 * ds);
      toTarget = new THREE.Vector3(0, 0.35, 0);
    }
    transition = {
      type: "orbitFly",
      fromPos: camera.position.clone(),
      toPos,
      fromTarget: controls.target.clone(),
      toTarget,
      startAlpha: domeAlpha,
      endAlpha: 0.0,
      startTs: performance.now(),
      duration: 600,
    };
  }

  function update(dt, nowTs) {
    if (transition) {
      const rawT = Math.min(1.0, (nowTs - transition.startTs) / transition.duration);
      const ease = rawT < 0.5
        ? 4 * rawT * rawT * rawT
        : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

      domeAlpha = THREE.MathUtils.lerp(transition.startAlpha, transition.endAlpha, ease);

      if (transition.type === "headTurn") {
        baseYaw = THREE.MathUtils.lerp(transition.startYaw, transition.endYaw, ease);
        basePitch = THREE.MathUtils.lerp(transition.startPitch, transition.endPitch, ease);
        pointerYawOff = THREE.MathUtils.lerp(transition.startOffYaw, 0.0, ease);
        pointerPitchOff = THREE.MathUtils.lerp(transition.startOffPitch, 0.0, ease);
        applyFirstPersonPose(dt);
      } else {
        camera.position.lerpVectors(transition.fromPos, transition.toPos, ease);
        lookTarget.lerpVectors(transition.fromTarget, transition.toTarget, ease);
        controls.target.copy(lookTarget);
        camera.lookAt(lookTarget);
      }

      if (rawT >= 1.0) {
        const finished = transition;
        transition = null;
        if (finished.targetMode === "orbit") {
          controls.enabled = true;
          controls.update();
        } else if (finished.targetMode === "dome") {
          controls.enabled = false;
          applyFirstPersonPose(dt);
        }
      }
      return true;
    }

    if (mode === "dome") {
      controls.enabled = false;

      const fwdInput = (pressed.has("KeyW") || pressed.has("ArrowUp") ? 1 : 0)
                     - (pressed.has("KeyS") || pressed.has("ArrowDown") ? 1 : 0);
      const rightInput = (pressed.has("KeyD") || pressed.has("ArrowRight") ? 1 : 0)
                       - (pressed.has("KeyA") || pressed.has("ArrowLeft") ? 1 : 0);
      const sprint = pressed.has("ShiftLeft") || pressed.has("ShiftRight") ? 1.85 : 1.0;

      moveDir.set(0, 0, 0);
      if (fwdInput !== 0 || rightInput !== 0) {
        forward.set(-Math.sin(currentYaw), 0, -Math.cos(currentYaw)).normalize();
        right.crossVectors(forward, UP).normalize();
        moveDir.addScaledVector(forward, fwdInput);
        moveDir.addScaledVector(right, rightInput);
        moveDir.normalize();
      }

      desiredVel.copy(moveDir).multiplyScalar(1.30 * sprint);
      playerVel.lerp(desiredVel, 1.0 - Math.exp(-11.0 * dt));

      const speed = playerVel.length();
      if (speed > 1e-4) {
        playerPos.x += playerVel.x * dt;
        playerPos.z += playerVel.z * dt;
        playerPos.y = PLAYER_EYE_Y;

        const r = Math.hypot(playerPos.x, playerPos.z);
        if (r > DECK_MAX_RADIUS) {
          const s = DECK_MAX_RADIUS / r;
          playerPos.x *= s;
          playerPos.z *= s;
        }
        walkPhase += speed * dt * 7.5;
      }

      applyFirstPersonPose(dt);
      return true;
    }

    controls.enabled = true;
    return controls.update();
  }

  applyFirstPersonPose(1.0);
  refreshHint();

  return {
    getMode: () => mode,
    getDomeAlpha: () => domeAlpha,
    setMode,
    setPresetView,
    lookAtPointInDome,
    isTransitioning: () => transition !== null,
    update,
  };
}