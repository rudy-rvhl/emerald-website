import * as THREE from 'three';

// World units: 1u = 10 m. x = east (downriver), z = south (toward the St. Lawrence), y = up.
// Layout follows "Montreal north" (the street grid), the way Montrealers read the city.

export const MAN = new THREE.Vector3(22.16, 15.0, -7.84); // feet position of the man in the corner office
const EYE = 0.172;

// Camera keyframes: [progress, position, lookAt]
const keys = [
  // 1 — Mount Royal at dawn: behind the summit cross, the skyline glowing beyond
  [0.000, [-142, 47, -134], [-25, 8, -4]],
  [0.060, [-119, 36, -108], [-12, 8, 2]],
  [0.120, [-95, 29, -78], [-2, 9, 6]],
  // 2 — descent into downtown, threading the towers
  [0.180, [-62, 17, -46], [12, 9, 10]],
  [0.235, [-30, 12.5, -26], [20, 13, -6]],
  [0.285, [6, 15.6, -19.5], [MAN.x, MAN.y + EYE, MAN.z]],
  // 3 — the corner office (human scale: 0.1u = 1 m)
  [0.318, [20.85, 15.2, -9.2], [MAN.x, MAN.y + EYE, MAN.z]],
  [0.348, [21.5, 15.19, -8.62], [MAN.x, MAN.y + EYE - 0.005, MAN.z]],
  [0.372, [22.47, 15.19, -8.14], [MAN.x, MAN.y + EYE - 0.01, MAN.z]],
  [0.395, [22.29, 15.188, -7.74], [20.0, 15.14, -9.98]],
  [0.418, [22.85, 15.2, -7.12], [20.4, 15.12, -9.6]],
  [0.443, [24.55, 15.24, -5.05], [32, 14.9, 1.5]],
  [0.468, [28.45, 14.9, -1.55], [55, 6, 40]],
  // 4 — Old Montreal, late afternoon
  [0.520, [46, 8.5, 31], [70, 3.2, 58]],
  [0.565, [63.5, 3.6, 46.5], [70.5, 3.6, 57]],
  [0.615, [82, 4.4, 58], [101, 2.6, 75]],
  // 5 — Old Port at golden hour
  [0.670, [90, 3.4, 95], [62, 2.6, 111]],
  [0.725, [116, 3.6, 99], [150, 8, 126]],
  [0.780, [136, 5.5, 104], [153, 9.5, 165]],
  // 6 — Montreal at night: rise and pull back
  [0.860, [160, 28, 150], [40, 9, -10]],
  [0.930, [205, 52, 205], [55, 8, -25]],
  [1.000, [240, 72, 238], [80, 8, -40]],
];

const posCurve = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k[1])), false, 'centripetal');
const tgtCurve = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k[2])), false, 'centripetal');
const keyP = keys.map((k) => k[0]);

// Map global progress -> curve parameter (piecewise linear between keyframes, eased within).
function curveT(p) {
  p = THREE.MathUtils.clamp(p, 0, 1);
  const n = keyP.length - 1;
  let i = 0;
  while (i < n - 1 && p > keyP[i + 1]) i++;
  const a = keyP[i], b = keyP[i + 1];
  let f = (p - a) / (b - a);
  f = f * f * (3 - 2 * f) * 0.35 + f * 0.65; // gentle ease, keeps velocity continuous-ish
  return (i + f) / n;
}

export function cameraAt(p, outPos, outTgt) {
  const t = curveT(p);
  posCurve.getPoint(t, outPos);
  tgtCurve.getPoint(t, outTgt);
}

export function samplePath(count = 600) {
  const pts = [];
  for (let i = 0; i <= count; i++) pts.push(posCurve.getPoint(i / count));
  return pts;
}

export function fovAt(p) {
  // slightly tighter lens inside the office
  const inOffice = THREE.MathUtils.smoothstep(p, 0.30, 0.34) * (1 - THREE.MathUtils.smoothstep(p, 0.43, 0.465));
  return 44 - inOffice * 6 + THREE.MathUtils.smoothstep(p, 0.82, 1.0) * 2;
}

// Time of day across the film: dawn -> morning -> afternoon -> golden hour -> blue hour -> night
const C = (h) => new THREE.Color(h);
export const timeline = [
  { p: 0.00, elev: 1.5, azim: -8, zenith: C('#1d2b4c'), horizon: C('#f0a25c'), sun: C('#ffbe7a'), sunI: 2.0, hemiSky: C('#8a8fb0'), hemiGround: C('#3a2d24'), hemiI: 0.55, fog: C('#c9a68a'), fogD: 0.0042, night: 0.42, exposure: 0.92, bloom: 0.55, stars: 0.1, glow: 0.1 },
  { p: 0.13, elev: 7, azim: -2, zenith: C('#2f4672'), horizon: C('#f3c08d'), sun: C('#ffd2a0'), sunI: 2.6, hemiSky: C('#a4b1cf'), hemiGround: C('#40342a'), hemiI: 0.7, fog: C('#d3b9a2'), fogD: 0.0032, night: 0.2, exposure: 0.95, bloom: 0.45, stars: 0.0, glow: 0.0 },
  { p: 0.28, elev: 20, azim: 18, zenith: C('#3f6697'), horizon: C('#d9d2c4'), sun: C('#fff0da'), sunI: 3.0, hemiSky: C('#b9c8de'), hemiGround: C('#3d3a33'), hemiI: 0.85, fog: C('#b8bec4'), fogD: 0.0026, night: 0.04, exposure: 1.0, bloom: 0.35, stars: 0.0, glow: 0.0 },
  { p: 0.42, elev: 26, azim: 40, zenith: C('#3d6596'), horizon: C('#d6d3c9'), sun: C('#fff1dc'), sunI: 3.0, hemiSky: C('#b9c8de'), hemiGround: C('#3d3a33'), hemiI: 0.85, fog: C('#b9bfc4'), fogD: 0.0024, night: 0.03, exposure: 1.0, bloom: 0.35, stars: 0.0, glow: 0.0 },
  { p: 0.56, elev: 14, azim: 120, zenith: C('#3a5e8e'), horizon: C('#e8c89c'), sun: C('#ffd9a8'), sunI: 2.8, hemiSky: C('#b5bfd0'), hemiGround: C('#4a3b2c'), hemiI: 0.75, fog: C('#cdb8a0'), fogD: 0.0026, night: 0.06, exposure: 1.0, bloom: 0.42, stars: 0.0, glow: 0.0 },
  { p: 0.70, elev: 3.5, azim: 165, zenith: C('#33476f'), horizon: C('#ff9a4c'), sun: C('#ffa45a'), sunI: 2.4, hemiSky: C('#9c8fae'), hemiGround: C('#4b3422'), hemiI: 0.6, fog: C('#d39a72'), fogD: 0.0032, night: 0.32, exposure: 0.98, bloom: 0.6, stars: 0.0, glow: 0.05 },
  { p: 0.80, elev: -4, azim: 178, zenith: C('#16244a'), horizon: C('#b0627a'), sun: C('#ff7a4a'), sunI: 0.5, hemiSky: C('#4d5a86'), hemiGround: C('#1f1a1e'), hemiI: 0.45, fog: C('#4d4a68'), fogD: 0.0028, night: 0.72, exposure: 1.0, bloom: 0.85, stars: 0.25, glow: 0.4 },
  { p: 0.90, elev: -12, azim: 190, zenith: C('#070d1d'), horizon: C('#1d2a48'), sun: C('#5a6a9a'), sunI: 0.0, hemiSky: C('#26314f'), hemiGround: C('#0d0d10'), hemiI: 0.32, fog: C('#121a2a'), fogD: 0.0022, night: 0.95, exposure: 1.05, bloom: 1.0, stars: 0.8, glow: 0.9 },
  { p: 1.00, elev: -20, azim: 200, zenith: C('#03060d'), horizon: C('#0e1a2a'), sun: C('#4a5a8a'), sunI: 0.0, hemiSky: C('#1b2440'), hemiGround: C('#08080a'), hemiI: 0.28, fog: C('#0b1220'), fogD: 0.0018, night: 1.0, exposure: 1.08, bloom: 1.05, stars: 1.0, glow: 1.0 },
];

const tmpA = new THREE.Color();
export function timeAt(p, out) {
  let i = 0;
  while (i < timeline.length - 2 && p > timeline[i + 1].p) i++;
  const a = timeline[i], b = timeline[i + 1];
  const f = THREE.MathUtils.smoothstep(THREE.MathUtils.clamp((p - a.p) / (b.p - a.p), 0, 1), 0, 1);
  for (const k of Object.keys(a)) {
    if (k === 'p') continue;
    if (a[k] instanceof THREE.Color) {
      out[k] = out[k] || new THREE.Color();
      out[k].copy(a[k]).lerp(tmpA.copy(b[k]), f);
    } else out[k] = a[k] + (b[k] - a[k]) * f;
  }
  return out;
}

// azim: 0 = east (+x), 90 = south (+z), 180 = west (-x)
export function sunDirection(elevDeg, azimDeg, out) {
  const e = THREE.MathUtils.degToRad(elevDeg), a = THREE.MathUtils.degToRad(azimDeg);
  return out.set(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)).normalize();
}
