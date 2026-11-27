import * as THREE from 'three';

// Gradient sky dome with sun disc, horizon glow, stars and a faint emerald city glow at night.
export function createSky() {
  const uniforms = {
    uZenith: { value: new THREE.Color('#1b2a4a') },
    uHorizon: { value: new THREE.Color('#f2a65a') },
    uGround: { value: new THREE.Color('#0b0c0c') },
    uSunDir: { value: new THREE.Vector3(1, 0.05, 0).normalize() },
    uSunColor: { value: new THREE.Color('#ffd29a') },
    uSunSize: { value: 1.0 },
    uStars: { value: 0.0 },
    uCityGlow: { value: 0.0 },
    uTime: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith, uHorizon, uGround, uSunDir, uSunColor;
      uniform float uSunSize, uStars, uCityGlow, uTime;
      varying vec3 vDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        // sky gradient: horizon band then zenith
        float t = pow(clamp(h, 0.0, 1.0), 0.42);
        vec3 col = mix(uHorizon, uZenith, t);
        // below horizon fades to ground haze
        col = mix(col, mix(uHorizon, uGround, 0.6), smoothstep(0.0, -0.08, h));

        // sun glow + disc
        float sd = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sd, 10.0) * 0.22;
        col += uSunColor * pow(sd, 90.0) * 0.4;
        col += uSunColor * smoothstep(0.9993 - 0.0004 * uSunSize, 0.9997, sd) * 3.0;

        // horizon warm scatter on sun side
        float side = pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0), 3.0);
        col += uSunColor * side * exp(-abs(h) * 9.0) * 0.25;

        // emerald city glow near horizon at night
        col += vec3(0.03, 0.12, 0.08) * uCityGlow * exp(-max(h, 0.0) * 14.0);

        // stars
        if (uStars > 0.001 && h > 0.0) {
          vec3 g = floor(d * 420.0);
          float s = hash(g);
          float star = step(0.9965, s) * (0.5 + 0.5 * sin(uTime * 2.0 + s * 100.0));
          float big = step(0.9993, s);
          col += vec3(0.85, 0.9, 1.0) * (star * 0.7 + big * 1.4) * uStars * smoothstep(0.0, 0.25, h);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(2600, 48, 24), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}
