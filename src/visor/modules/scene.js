// ============================================================
// scene.js — Renderer, cámara, controles y post-procesado
// ============================================================
import * as THREE from "three";
import { OrbitControls }  from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass }     from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass }     from "three/addons/postprocessing/OutputPass.js";

/**
 * Inicializa y retorna el renderer, escena, cámara, controles y composer.
 * @param {HTMLCanvasElement} canvas
 * @param {HTMLElement} wrapEl
 * @param {number} bloomStrength - valor inicial del slider de bloom
 */
export function initScene(canvas, wrapEl, bloomStrength = 0.55) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping        = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace   = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070e);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 90);
  camera.position.set(2.65, 1.32, 2.65);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping    = true;
  controls.dampingFactor    = 0.075;
  controls.minDistance      = 0.25;
  controls.maxDistance      = 20;
  controls.autoRotate       = false;
  controls.autoRotateSpeed  = 1.15;
  controls.target.set(0, -0.04, 0);

  const W   = wrapEl.clientWidth  || 800;
  const H   = wrapEl.clientHeight || 600;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const maxSamples = renderer.capabilities.maxSamples || 0;

  const composerTarget = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(W * dpr)),
    Math.max(1, Math.floor(H * dpr)),
    { type: THREE.HalfFloatType, samples: Math.min(4, maxSamples) }
  );

  const composer = new EffectComposer(renderer, composerTarget);
  composer.setPixelRatio(dpr);
  composer.setSize(W, H);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(new THREE.Vector2(W, H), bloomStrength, 0.48, 0.55);
  composer.addPass(bloomPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return { renderer, scene, camera, controls, composer, bloomPass };
}

/** Ajusta renderer/composer/cámara al nuevo tamaño del contenedor */
export function resizeScene({ renderer, composer, bloomPass, camera }, wrapEl, matSets = []) {
  const W   = wrapEl.clientWidth  || 800;
  const H   = wrapEl.clientHeight || 600;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  composer.setPixelRatio(dpr);
  composer.setSize(W, H);
  bloomPass.resolution.set(W, H);

  for (const ms of matSets) {
    ms.uniforms.uPixelRatio.value = dpr;
    ms.uniforms.uResolution.value.set(W * dpr, H * dpr);
  }

  camera.aspect = W / H;
  camera.updateProjectionMatrix();
}
