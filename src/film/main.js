import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createSky } from './sky.js';
import { buildWorld } from './world.js';
import { shared, updateNightMaterials } from './materials.js';
import { cameraAt, fovAt, timeAt, sunDirection } from './path.js';

/**
 * Real-time Montreal film. Scroll progress (0..1) drives a single continuous camera move
 * from Mount Royal at dawn to the city at night.
 */
export function createFilm(canvas, { lowPower = false, onReady } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, powerPreference: 'high-performance', logarithmicDepthBuffer: true });
  const dpr = Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : 1.75);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = !lowPower;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#c9a68a', 0.004);
  const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.004, 6000);

  const sky = createSky();
  scene.add(sky.mesh);

  const sun = new THREE.DirectionalLight('#ffd2a0', 2.5);
  sun.castShadow = !lowPower;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  const sc = sun.shadow.camera;
  sc.near = 1; sc.far = 900; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight('#a4b1cf', '#40342a', 0.7);
  scene.add(hemi);

  const world = buildWorld(scene, { lowPower });

  let composer = null, bloom = null;
  if (!lowPower) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(1024, 576), 0.5, 0.55, 0.82);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  const state = {};
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3(), sunDir = new THREE.Vector3(), shadowFocus = new THREE.Vector3();
  let target = 0, current = 0, running = true, last = performance.now(), time = 0, dirty = true;

  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    dirty = true;
  }
  window.addEventListener('resize', resize);
  resize();

  function apply(p) {
    timeAt(p, state);
    cameraAt(p, pos, tgt);
    camera.position.copy(pos);
    camera.lookAt(tgt);
    const portrait = camera.aspect < 1;
    camera.fov = fovAt(p) * (portrait ? 1.45 : 1);
    camera.updateProjectionMatrix();

    sunDirection(state.elev, state.azim, sunDir);
    sky.uniforms.uSunDir.value.copy(sunDir);
    sky.uniforms.uZenith.value.copy(state.zenith);
    sky.uniforms.uHorizon.value.copy(state.horizon);
    sky.uniforms.uSunColor.value.copy(state.sun).multiplyScalar(Math.max(0, Math.min(1, (state.elev + 6) / 8)));
    sky.uniforms.uStars.value = state.stars;
    sky.uniforms.uCityGlow.value = state.glow;
    sky.uniforms.uGround.value.copy(state.fog).multiplyScalar(0.25);

    // keep the shadow frustum around what the camera is looking at
    shadowFocus.copy(pos).lerp(tgt, 0.35);
    shadowFocus.y = 0;
    sun.position.copy(shadowFocus).addScaledVector(sunDir, 400);
    sun.target.position.copy(shadowFocus);
    sun.color.copy(state.sun);
    sun.intensity = state.sunI;
    hemi.color.copy(state.hemiSky);
    hemi.groundColor.copy(state.hemiGround);
    hemi.intensity = state.hemiI;
    scene.fog.color.copy(state.fog);
    scene.fog.density = state.fogD;
    renderer.toneMappingExposure = state.exposure;
    if (bloom) bloom.strength = state.bloom;

    shared.uNight.value = state.night;
    updateNightMaterials(state.night);
    const w = world.water.uniforms;
    w.uSky.value.copy(state.zenith);
    w.uHorizon.value.copy(state.horizon);
    w.uSunDir.value.copy(sunDir);
    w.uSunColor.value.copy(state.sun);
    w.uDeep.value.set('#0a171c').lerp(state.fog, 0.12);
  }

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    shared.uTime.value = time;
    sky.uniforms.uTime.value = time;
    const prev = current;
    current += (target - current) * (1 - Math.exp(-dt * 7));
    if (Math.abs(target - current) < 0.00002) current = target;
    if (prev !== current) dirty = true;
    // the city keeps breathing (beacon, water, bridge lights) — render continuously, cheaper when idle on low power
    if (!dirty && lowPower && Math.floor(time * 30) % 2) return;
    apply(current);
    world.update(time, state.night);
    if (composer) composer.render(); else renderer.render(scene, camera);
    dirty = false;
  }

  apply(0);
  renderer.compile(scene, camera);
  requestAnimationFrame((t) => { last = t; frame(t); onReady?.(); });

  window.__filmDebug = { scene, camera, THREE };
  return {
    setProgress(p) { target = Math.max(0, Math.min(1, p)); },
    jumpTo(p) { target = current = Math.max(0, Math.min(1, p)); dirty = true; },
    pause() { running = false; },
    resume() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } },
    get progress() { return current; },
    renderer,
  };
}

window.EmeraldFilm = { createFilm };
