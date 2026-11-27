import * as THREE from 'three';

// Shared uniforms driven by the time-of-day timeline.
export const shared = {
  uNight: { value: 0 },      // 0 = day, 1 = deep night (window lights, street lights)
  uTime: { value: 0 },
};

const HASH = /* glsl */ `
  float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
`;

/**
 * Facade material: procedural window grid in world space, lit windows at night.
 * cell = window spacing (x: column width, y: floor height) in world units (1u = 10 m).
 */
export function facadeMaterial({ color = '#9aa3a6', roughness = 0.45, metalness = 0.35, cell = [0.32, 0.36], litBase = 0.12, litNight = 0.55, glow = 2.2, minY = 0.25, glassDarken = 0.5 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = shared.uNight;
    shader.uniforms.uCell = { value: new THREE.Vector2(cell[0], cell[1]) };
    shader.uniforms.uLit = { value: new THREE.Vector2(litBase, litNight) };
    shader.uniforms.uGlow = { value: glow };
    shader.uniforms.uMinY = { value: minY };
    shader.uniforms.uGlassDarken = { value: glassDarken };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNormal;\nvarying float vSeed;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp = vec4(transformed, 1.0);
        vec3 wn = objectNormal;
        vSeed = 0.0;
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
          wn = mat3(instanceMatrix) * wn;
          vSeed = fract(instanceMatrix[3].x * 0.137 + instanceMatrix[3].z * 0.291);
        #endif
        wp = modelMatrix * wp;
        vWPos = wp.xyz;
        vWNormal = normalize(mat3(modelMatrix) * wn);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uNight; uniform vec2 uCell; uniform vec2 uLit; uniform float uGlow; uniform float uMinY; uniform float uGlassDarken;
        varying vec3 vWPos; varying vec3 vWNormal; varying float vSeed;
        ${HASH}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float isWall = 1.0 - step(0.6, abs(vWNormal.y));
        vec2 fc = abs(vWNormal.x) > 0.5 ? vec2(vWPos.z, vWPos.y) : vec2(vWPos.x, vWPos.y);
        vec2 cell = fc / uCell;
        vec2 fr = fract(cell);
        float win = step(0.14, fr.x) * step(fr.x, 0.88) * step(0.22, fr.y) * step(fr.y, 0.84);
        win *= isWall * step(uMinY, vWPos.y);
        vec2 cid = floor(cell) + vec2(vSeed * 97.0, sign(vWNormal.x) * 13.0 + sign(vWNormal.z) * 29.0);
        float r = h21(cid);
        float r2 = h21(cid + 7.31);
        // whole floors tend to be lit together (office towers)
        float floorR = h21(vec2(floor(cell.y), vSeed * 51.0));
        float litP = mix(uLit.x, uLit.y, uNight);
        float lit = step(r * 0.55 + floorR * 0.45, litP);
        diffuseColor.rgb *= mix(1.0, uGlassDarken, win);
        vec3 warm = mix(vec3(1.0, 0.74, 0.42), vec3(0.86, 0.93, 1.0), step(0.72, r2));
        vec3 winEmissive = warm * win * lit * uGlow * (0.08 + uNight * 0.92);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += winEmissive;`);
  };
  m.customProgramCacheKey = () => `facade-${cell.join('-')}-${litBase}-${litNight}-${glow}-${minY}-${glassDarken}`;
  return m;
}

/** Material whose emissive brightness follows the night factor (floodlights, signage, clock faces). */
export function nightGlowMaterial({ color = '#cfc6b4', emissive = '#ffcf8a', dayGlow = 0.0, nightGlow = 1.5, roughness = 0.8, metalness = 0.0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, emissive, emissiveIntensity: 0 });
  m.userData.glow = [dayGlow, nightGlow];
  nightGlowMaterial.list.push(m);
  return m;
}
nightGlowMaterial.list = [];

export function updateNightMaterials(night) {
  for (const m of nightGlowMaterial.list) {
    const [d, n] = m.userData.glow;
    m.emissiveIntensity = d + (n - d) * night;
  }
}

/** Additive light beam (Place Ville Marie beacon). */
export function beamMaterial(color = '#f4f1e6') {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uIntensity: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uIntensity;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        float along = 1.0 - vUv.y;          // 1 at source, 0 at far end
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float a = pow(along, 2.2) * edge * uIntensity * 0.55;
        gl_FragColor = vec4(uColor * a, a);
      }`,
  });
}

/** Water: fresnel sky reflection + sun glitter + gentle ripples. */
export function waterMaterial() {
  const uniforms = {
    uSky: { value: new THREE.Color('#5b6f8a') },
    uHorizon: { value: new THREE.Color('#f2a65a') },
    uDeep: { value: new THREE.Color('#0a1a1f') },
    uSunDir: { value: new THREE.Vector3(1, 0.1, 0) },
    uSunColor: { value: new THREE.Color('#ffd29a') },
    uTime: shared.uTime,
    uNight: shared.uNight,
    fogColor: { value: new THREE.Color() },
    fogDensity: { value: 0 },
  };
  const m = new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    vertexShader: /* glsl */ `
      varying vec3 vW; varying float vFogDepth;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vec4 mv = viewMatrix * w;
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSky, uHorizon, uDeep, uSunDir, uSunColor, fogColor;
      uniform float uTime, uNight, fogDensity;
      varying vec3 vW; varying float vFogDepth;
      float n2(vec2 p){ return sin(p.x)*sin(p.y); }
      void main(){
        vec2 p = vW.xz;
        float t = uTime * 0.6;
        vec3 nrm = normalize(vec3(
          n2(p*0.9 + t) * 0.04 + n2(p*2.3 - t*1.3) * 0.025 + n2(p*6.1 + t*2.0)*0.012,
          1.0,
          n2(p.yx*1.1 - t) * 0.04 + n2(p.yx*2.7 + t*1.1) * 0.025 + n2(p.yx*5.3 - t*1.7)*0.012));
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(V, nrm), 0.0), 4.0);
        vec3 R = reflect(-V, nrm);
        vec3 refl = mix(uHorizon, uSky, pow(clamp(R.y, 0.0, 1.0), 0.5));
        vec3 col = mix(uDeep, refl, 0.42 + 0.55 * fres);
        float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 220.0);
        col += uSunColor * spec * 5.0 * step(0.0, uSunDir.y + 0.03);
        // shimmering city light reflections at night
        float shimmer = pow(max(n2(p*vec2(0.7, 9.0) + vec2(0.0, t*3.0)), 0.0), 6.0);
        col += vec3(1.0, 0.75, 0.45) * shimmer * uNight * 0.35 * smoothstep(110.0, 86.0, vW.z);
        float fogF = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
        col = mix(col, fogColor, fogF);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { material: m, uniforms };
}
