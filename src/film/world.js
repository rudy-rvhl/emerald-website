import * as THREE from 'three';
import { facadeMaterial, nightGlowMaterial, beamMaterial, waterMaterial, shared } from './materials.js';
import { MAN, samplePath } from './path.js';

// Deterministic RNG so the city is identical on every visit.
function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const R = rng(1642); // founding year of Ville-Marie

function vnoise(x, z) {
  const s = Math.sin(x * 0.081 + z * 0.047) * 0.5 + Math.sin(x * 0.173 - z * 0.121) * 0.3 + Math.sin(x * 0.37 + z * 0.29) * 0.2;
  return s;
}

// ---------------------------------------------------------------- Mount Royal terrain
const PEAKS = [
  { x: -116, z: -100, h: 21.5, r: 52 },  // Mont Royal summit (the cross side)
  { x: -178, z: -72, h: 18.5, r: 34 },   // Westmount summit
  { x: -150, z: -168, h: 19.5, r: 38 },  // Outremont summit
  { x: -140, z: -118, h: 8, r: 70 },     // broad massif
];
export function terrainHeight(x, z) {
  let h = 0;
  for (const p of PEAKS) {
    const d2 = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.r * p.r);
    h += p.h * Math.exp(-d2 * 1.15);
  }
  h += vnoise(x, z) * 1.3 * Math.min(1, h / 6);
  return Math.max(0, h - 0.4);
}

function buildMountain(group, lowPower) {
  const size = 300, seg = lowPower ? 110 : 170;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  geo.translate(-135, 0, -115);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const autumn = ['#7a3b1c', '#9b5a22', '#b5782c', '#5a4a22', '#3d4a2a', '#8a2f1a'].map((h) => new THREE.Color(h));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const y = terrainHeight(x, z);
    pos.setY(i, y);
    const n = (vnoise(x * 3.1, z * 2.7) + 1) / 2;
    c.copy(autumn[Math.floor(n * autumn.length) % autumn.length]).lerp(new THREE.Color('#2a2b26'), y < 1.2 ? 0.8 : 0.1);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  mesh.receiveShadow = true;
  group.add(mesh);

  // autumn canopy
  const count = lowPower ? 4500 : 11000;
  const tgeo = new THREE.IcosahedronGeometry(0.38, 1);
  const tmat = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
  const trees = new THREE.InstancedMesh(tgeo, tmat, count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const palette = ['#b4521f', '#c9822e', '#8e2e17', '#d6a03a', '#5b6b2e', '#7d3a1a', '#3f5a2c', '#a8641e'].map((h) => new THREE.Color(h));
  let n = 0, guard = 0;
  while (n < count && guard++ < count * 8) {
    const x = -135 + (R() - 0.5) * size * 0.9, z = -115 + (R() - 0.5) * size * 0.9;
    const y = terrainHeight(x, z);
    if (y < 1.6) continue;
    // keep the belvedere terrace and the cross clearing open
    if ((x + 100) ** 2 + (z + 72) ** 2 < 30) continue;
    if ((x + 106) ** 2 + (z + 92) ** 2 < 6) continue;
    const sc = 0.65 + R() * 0.8;
    s.set(sc, sc * (0.8 + R() * 0.6), sc);
    q.setFromEuler(new THREE.Euler(0, R() * 6.28, 0));
    p.set(x, y + 0.25 * sc, z);
    m.compose(p, q, s);
    trees.setMatrixAt(n, m);
    trees.setColorAt(n, palette[Math.floor(R() * palette.length)]);
    n++;
  }
  trees.count = n;
  trees.castShadow = !lowPower;
  trees.receiveShadow = true;
  group.add(trees);

  // The Mount Royal cross (31 m) — lit at night
  const crossMat = nightGlowMaterial({ color: '#d8d4c8', emissive: '#fff4dc', dayGlow: 0.15, nightGlow: 3.2, metalness: 0.6, roughness: 0.4 });
  const cx = -106, cz = -92, cy = terrainHeight(cx, cz);
  const cross = new THREE.Group();
  const lattice = (w, h, d) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), crossMat);
  const v = lattice(0.22, 3.14, 0.22); v.position.y = 1.57;
  const hbar = lattice(1.12, 0.22, 0.22); hbar.position.y = 2.3;
  cross.add(v, hbar);
  cross.position.set(cx, cy - 0.05, cz);
  cross.rotation.y = Math.PI / 4;
  cross.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  group.add(cross);

  // Kondiaronk Belvedere: terrace + the chalet
  const by = terrainHeight(-100, -72);
  const terrace = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 0.4, 40, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: '#8c8476', roughness: 0.9 }));
  terrace.position.set(-100, by - 0.1, -72);
  terrace.rotation.y = Math.PI * 0.75;
  terrace.receiveShadow = true;
  group.add(terrace);
  const chalet = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.1, 2.2), nightGlowMaterial({ color: '#b8a88e', emissive: '#ffcf8a', nightGlow: 0.25 }));
  body.position.y = 0.55;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 0.9, 4), new THREE.MeshStandardMaterial({ color: '#4c5a52', roughness: 0.7, metalness: 0.3 }));
  roof.scale.set(1.15, 1, 0.72); roof.rotation.y = Math.PI / 4; roof.position.y = 1.55;
  chalet.add(body, roof);
  chalet.position.set(-103.5, by, -75.5);
  chalet.rotation.y = -Math.PI / 4;
  chalet.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  group.add(chalet);
}

// ---------------------------------------------------------------- ground, streets & river
function groundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 2048;
  const g = c.getContext('2d');
  g.fillStyle = '#26282a'; g.fillRect(0, 0, 2048, 2048);
  const e = document.createElement('canvas');
  e.width = e.height = 2048;
  const ge = e.getContext('2d');
  ge.fillStyle = '#000'; ge.fillRect(0, 0, 2048, 2048);
  // 1600u wide => 1.28 px per unit
  const toPx = (u) => (u + 800) * (2048 / 1600);
  const step = 9.2;
  const lr = rng(77);
  const fall = (x, z) => Math.exp(-Math.hypot(x - 20, (z - 10) * 1.2) / 210);
  for (let x = -400; x < 400; x += step) {
    const major = Math.abs(Math.round(x / step)) % 4 === 0;
    g.fillStyle = major ? '#3a3c3e' : '#313335';
    g.fillRect(toPx(x), 0, major ? 2 : 1, 2048);
    for (let z = -400; z < 88; z += step) {
      const a = (major ? 0.95 : 0.4) * fall(x, z) * (0.35 + lr() * 0.65);
      ge.fillStyle = `rgba(255,${150 + Math.floor(lr() * 40)},80,${a.toFixed(3)})`;
      ge.fillRect(toPx(x), toPx(z), 1, step * 1.28);
    }
  }
  for (let z = -400; z < 88; z += step) {
    const major = Math.abs(Math.round(z / step)) % 3 === 0;
    g.fillStyle = major ? '#3a3c3e' : '#313335';
    g.fillRect(0, toPx(z), 2048, major ? 2 : 1);
    for (let x = -400; x < 400; x += step) {
      const a = (major ? 0.95 : 0.4) * fall(x, z) * (0.35 + lr() * 0.65);
      ge.fillStyle = `rgba(255,${150 + Math.floor(lr() * 40)},80,${a.toFixed(3)})`;
      ge.fillRect(toPx(x), toPx(z), step * 1.28, 1);
    }
  }
  const map = new THREE.CanvasTexture(g.canvas); map.colorSpace = THREE.SRGBColorSpace;
  const emap = new THREE.CanvasTexture(ge.canvas); emap.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = emap.anisotropy = 8;
  return { map, emap };
}

function buildGround(group) {
  const { map, emap } = groundTexture();
  const mat = nightGlowMaterial({ color: '#ffffff', emissive: '#ffffff', dayGlow: 0, nightGlow: 1.0, roughness: 0.95 });
  mat.map = map; mat.emissiveMap = emap;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), mat);
  const outer = new THREE.Mesh(new THREE.RingGeometry(790, 5000, 64), new THREE.MeshStandardMaterial({ color: '#1e2020', roughness: 1 }));
  outer.rotation.x = -Math.PI / 2; outer.position.y = -0.05; group.add(outer);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const water = waterMaterial();
  const river = new THREE.Mesh(new THREE.PlaneGeometry(6000, 900, 1, 1), water.material);
  river.rotation.x = -Math.PI / 2;
  river.position.set(0, 0.06, 88 + 450);
  group.add(river);

  // Cité du Havre (Habitat 67), Île Sainte-Hélène, the south shore
  const land = new THREE.MeshStandardMaterial({ color: '#2b2e2a', roughness: 0.95 });
  const havre = new THREE.Mesh(new THREE.BoxGeometry(70, 0.3, 14), land);
  havre.position.set(52, 0.1, 113); havre.rotation.y = 0.12; havre.receiveShadow = true;
  const helene = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.3, 40), land);
  helene.scale.set(55, 1, 28); helene.position.set(185, 0.1, 196); helene.receiveShadow = true;
  const southShore = new THREE.Mesh(new THREE.BoxGeometry(3000, 0.3, 500), land);
  southShore.position.set(0, 0.1, 290 + 250);
  group.add(havre, helene, southShore);
  // quays of the Old Port
  const quayMat = new THREE.MeshStandardMaterial({ color: '#6d665b', roughness: 0.9 });
  const quay = new THREE.Mesh(new THREE.BoxGeometry(200, 0.3, 5), quayMat);
  quay.position.set(70, 0.15, 86); quay.receiveShadow = true;
  group.add(quay);
  for (const [x, len] of [[40, 14], [62, 18], [86, 16], [130, 22]]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(4, 0.35, len), quayMat);
    pier.position.set(x, 0.17, 86 + len / 2); pier.receiveShadow = true;
    group.add(pier);
  }

  // canopy on Île Sainte-Hélène + south shore trees
  const tgeo = new THREE.IcosahedronGeometry(0.6, 0);
  const trees = new THREE.InstancedMesh(tgeo, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), 1400);
  const m = new THREE.Matrix4(); const pal = ['#9b4a1d', '#c07a2a', '#5a6a2c', '#7a3218'].map((h) => new THREE.Color(h));
  for (let i = 0; i < 1400; i++) {
    let x, z;
    if (i < 900) { const a = R() * 6.28, r = Math.sqrt(R()); x = 185 + Math.cos(a) * r * 52; z = 196 + Math.sin(a) * r * 25; }
    else { x = (R() - 0.5) * 900; z = 295 + R() * 60; }
    const sc = 0.8 + R();
    m.makeScale(sc, sc, sc).setPosition(x, 0.5 * sc + 0.2, z);
    trees.setMatrixAt(i, m); trees.setColorAt(i, pal[i % pal.length]);
  }
  group.add(trees);
  return water;
}

// ---------------------------------------------------------------- downtown towers
function buildDowntown(group, pathPts, lowPower) {
  const glass = facadeMaterial({ color: '#8f9aa0', roughness: 0.32, metalness: 0.55, cell: [0.3, 0.36], litBase: 0.1, litNight: 0.52, glow: 2.4, glassDarken: 0.42 });
  const stone = facadeMaterial({ color: '#a59c8c', roughness: 0.75, metalness: 0.05, cell: [0.28, 0.34], litBase: 0.08, litNight: 0.45, glow: 1.8, glassDarken: 0.55 });
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
  const specs = [];

  // procedural blocks
  const step = 9.2;
  for (let bx = -7; bx <= 8; bx++) {
    for (let bz = -5; bz <= 6; bz++) {
      const cx = bx * step + step / 2, cz = bz * step + step / 2;
      const d = Math.hypot(cx - 6, (cz - 8) * 1.3);
      if (cz > 40 && cx > 30) continue; // Old Montreal handled separately
      const lots = 1 + Math.floor(R() * 3);
      for (let l = 0; l < lots; l++) {
        const w = 2.2 + R() * 3.2, dd = 2.2 + R() * 3.2;
        const ox = (R() - 0.5) * (step - w - 1.6), oz = (R() - 0.5) * (step - dd - 1.6);
        const core = Math.max(0, 1 - d / 62);
        let h = 1.2 + R() * 2.5 + Math.pow(core, 1.6) * (6 + R() * 13);
        if (R() < 0.18 * core) h += 4 + R() * 4;
        specs.push({ x: cx + ox, z: cz + oz, w, d: dd, h, glass: h > 6 || R() < 0.35 });
      }
    }
  }
  // signature downtown silhouettes
  specs.push({ x: -10, z: 20, w: 4.1, d: 4.1, h: 18.5, glass: true, crown: 'pyramid' }); // 1000 De La Gauchetière
  specs.push({ x: -2, z: -2, w: 3.6, d: 3.6, h: 19.9, glass: true, crown: 'step' });     // 1250 René-Lévesque
  specs.push({ x: 18, z: 28, w: 3.2, d: 3.2, h: 19.0, glass: false });                    // Tour de la Bourse
  specs.push({ x: 13, z: 36, w: 2.8, d: 3.6, h: 20.0, glass: true });                     // Victoria sur le Parc
  specs.push({ x: -14, z: -4, w: 3.0, d: 3.0, h: 18.7, glass: true });                    // CIBC

  // keep the camera corridor and the landmark plots clear
  const reserved = [
    { x: 6, z: 8, r: 9 },        // Place Ville Marie + esplanade
    { x: 25, z: -5, r: 5.4 },    // the office tower
  ];
  const clear = (s) => {
    for (const r of reserved) if (Math.hypot(s.x - r.x, s.z - r.z) < r.r + Math.max(s.w, s.d) * 0.5) return false;
    for (const p of pathPts) {
      if (p.y > s.h + 1.5) continue;
      if (Math.abs(p.x - s.x) < s.w / 2 + 1.6 && Math.abs(p.z - s.z) < s.d / 2 + 1.6) return false;
    }
    return true;
  };

  const groups = { glass: [], stone: [] };
  for (const s of specs) if (clear(s)) groups[s.glass ? 'glass' : 'stone'].push(s);

  const tint = ['#8d969b', '#7b858a', '#a2a8a6', '#6f7a7c', '#94a09b', '#5e6b6e'].map((h) => new THREE.Color(h));
  const tintStone = ['#b0a592', '#9d917c', '#c2b8a6', '#8a8070'].map((h) => new THREE.Color(h));
  const m = new THREE.Matrix4();
  for (const [key, list] of Object.entries(groups)) {
    const mesh = new THREE.InstancedMesh(box, key === 'glass' ? glass : stone, list.length);
    list.forEach((s, i) => {
      m.makeScale(s.w, s.h, s.d).setPosition(s.x, 0, s.z);
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, (key === 'glass' ? tint : tintStone)[i % (key === 'glass' ? tint.length : tintStone.length)]);
    });
    mesh.castShadow = !lowPower; mesh.receiveShadow = true;
    group.add(mesh);
  }
  // crowns
  const copper = new THREE.MeshStandardMaterial({ color: '#3f7f6a', roughness: 0.45, metalness: 0.6 });
  for (const s of specs) {
    if (!s.crown || !clear(s)) continue;
    if (s.crown === 'pyramid') {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(s.w * 0.71, 2.4, 4), copper);
      cone.rotation.y = Math.PI / 4; cone.position.set(s.x, s.h + 1.2, s.z); cone.castShadow = true;
      group.add(cone);
    } else {
      const top = new THREE.Mesh(new THREE.BoxGeometry(s.w * 0.6, 1.2, s.d * 0.6), glass);
      top.position.set(s.x, s.h + 0.6, s.z); top.castShadow = true;
      group.add(top);
    }
  }

  // Place Ville Marie — the cruciform tower and its rotating beacon
  const pvm = new THREE.Group();
  const pvmMat = facadeMaterial({ color: '#9ea6aa', roughness: 0.4, metalness: 0.5, cell: [0.3, 0.36], litBase: 0.12, litNight: 0.6, glow: 2.6, glassDarken: 0.45 });
  const armA = new THREE.Mesh(new THREE.BoxGeometry(9.4, 18.8, 2.3), pvmMat); armA.position.y = 9.4;
  const armB = new THREE.Mesh(new THREE.BoxGeometry(2.3, 18.8, 9.4), pvmMat); armB.position.y = 9.4;
  [armA, armB].forEach((a) => { a.castShadow = true; a.receiveShadow = true; pvm.add(a); });
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(15, 0.2, 15), new THREE.MeshStandardMaterial({ color: '#8a8478', roughness: 0.85 }));
  plaza.position.y = 0.1; plaza.receiveShadow = true; pvm.add(plaza);
  pvm.position.set(6, 0, 8);
  group.add(pvm);

  const beacon = new THREE.Group();
  const bm = beamMaterial('#f7f3e8');
  const beamGeo = new THREE.CylinderGeometry(0.08, 3.4, 140, 18, 1, true);
  beamGeo.translate(0, 70, 0); // starts at the source, extends along +y (uv.y: 0 at the far end)
  const beams = [];
  for (let i = 0; i < 4; i++) {
    const holder = new THREE.Group();
    const beam = new THREE.Mesh(beamGeo, bm);
    beam.rotation.z = -Math.PI / 2 + 0.16; // nearly horizontal, tilted up
    holder.add(beam);
    holder.rotation.y = (i * Math.PI) / 2;
    beacon.add(holder);
    beams.push(beam);
  }
  beacon.position.set(6, 19.05, 8);
  group.add(beacon);

  return { beacon, beamMaterial: bm };
}

// ---------------------------------------------------------------- the office tower & the man
function buildOffice(group) {
  const tower = new THREE.Group();
  const facade = facadeMaterial({ color: '#7f8b8f', roughness: 0.28, metalness: 0.6, cell: [0.3, 0.36], litBase: 0.14, litNight: 0.55, glow: 2.4, glassDarken: 0.4 });
  const W = 6, x0 = 22, z0 = -8, floorY = 15, ceilY = 15.62;
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, floorY, W), facade);
  body.position.set(x0 + W / 2, floorY / 2, z0 + W / 2);
  body.castShadow = body.receiveShadow = true;
  tower.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W, 1.1, W), facade);
  roof.position.set(x0 + W / 2, ceilY + 0.55, z0 + W / 2);
  roof.castShadow = true;
  tower.add(roof);
  const crown = new THREE.Mesh(new THREE.BoxGeometry(W * 0.7, 0.7, W * 0.7), new THREE.MeshStandardMaterial({ color: '#155c46', roughness: 0.35, metalness: 0.7, emissive: '#0d5a40', emissiveIntensity: 0.3 }));
  crown.position.set(x0 + W / 2, ceilY + 1.45, z0 + W / 2);
  tower.add(crown);

  // interior
  const floor = new THREE.Mesh(new THREE.BoxGeometry(W - 0.02, 0.02, W - 0.02), new THREE.MeshStandardMaterial({ color: '#2e2219', roughness: 0.8, metalness: 0.0 }));
  floor.position.set(x0 + W / 2, floorY + 0.01, z0 + W / 2); floor.receiveShadow = true;
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(W - 0.02, 0.02, W - 0.02), new THREE.MeshStandardMaterial({ color: '#d9d3c7', roughness: 0.9 }));
  ceil.position.set(x0 + W / 2, ceilY - 0.01, z0 + W / 2);
  tower.add(floor, ceil);
  // core wall (keeps the interior intimate)
  const core = new THREE.Mesh(new THREE.BoxGeometry(2.2, ceilY - floorY, 2.2), new THREE.MeshStandardMaterial({ color: '#1c1d1c', roughness: 0.6 }));
  core.scale.set(0.82, 1, 0.82);
  core.position.set(26.5, floorY + (ceilY - floorY) / 2, -6.5);
  tower.add(core);

  // glass + mullions on all four sides
  const glassMat = new THREE.MeshStandardMaterial({ color: '#a9c2bd', transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.9, depthWrite: false, side: THREE.DoubleSide });
  const mullMat = new THREE.MeshStandardMaterial({ color: '#141615', roughness: 0.5, metalness: 0.6 });
  const H = ceilY - floorY;
  for (const side of [0, 1, 2, 3]) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(W, H), glassMat);
    const horiz = side % 2 === 0;
    const off = side < 2 ? 0 : W;
    if (horiz) g.position.set(x0 + W / 2, floorY + H / 2, z0 + off);
    else { g.position.set(x0 + off, floorY + H / 2, z0 + W / 2); g.rotation.y = Math.PI / 2; }
    tower.add(g);
    for (let k = 0; k <= 24; k++) {
      const mull = new THREE.Mesh(new THREE.BoxGeometry(horiz ? 0.012 : 0.03, H, horiz ? 0.03 : 0.012), mullMat);
      const t = (k / 24) * W;
      if (horiz) mull.position.set(x0 + t, floorY + H / 2, z0 + off);
      else mull.position.set(x0 + off, floorY + H / 2, z0 + t);
      tower.add(mull);
    }
  }

  // furniture: desk, chair, lamp, low credenza
  const black = new THREE.MeshStandardMaterial({ color: '#111211', roughness: 0.35, metalness: 0.4 });
  const walnut = new THREE.MeshStandardMaterial({ color: '#4a2f1d', roughness: 0.4 });
  const leather = new THREE.MeshStandardMaterial({ color: '#2a1a12', roughness: 0.55 });
  const desk = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.09), walnut); desk.position.set(22.45, floorY + 0.075, -6.85); desk.rotation.y = Math.PI / 4;
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.07), black); legs.position.set(22.45, floorY + 0.035, -6.85); legs.rotation.y = Math.PI / 4;
  const chair = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.06), leather); chair.position.set(22.62, floorY + 0.055, -6.66);
  const cred = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.25), walnut); cred.position.set(22.04, floorY + 0.03, -6.6);
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.02, 16), nightGlowMaterial({ color: '#e8dcc2', emissive: '#ffcf8a', dayGlow: 0.6, nightGlow: 2.0 }));
  lampShade.position.set(22.38, floorY + 0.11, -6.9);
  [desk, legs, chair, cred, lampShade].forEach((o) => { o.castShadow = true; o.receiveShadow = true; tower.add(o); });
  // warm practical light + cool window fill so he reads against the bright sky
  const warm = new THREE.PointLight('#ffcf9a', 0.5, 2.2, 2);
  warm.position.set(22.5, floorY + 0.45, -7.2);
  const fill = new THREE.SpotLight('#dfe8f2', 0.55, 2.6, 0.5, 0.8, 2);
  fill.position.set(21.55, floorY + 0.3, -8.45);
  fill.target.position.set(MAN.x, floorY + 0.14, MAN.z);
  tower.add(warm, fill, fill.target);

  tower.add(buildMan());
  group.add(tower);
  return { glassMat, warm };
}

function buildMan() {
  // Stylised figure, ~1.84 m: navy double-breasted suit, dark short hair, groomed beard, coffee in hand.
  const g = new THREE.Group();
  const navy = new THREE.MeshStandardMaterial({ color: '#16233d', roughness: 0.55 });
  const navyDark = new THREE.MeshStandardMaterial({ color: '#0f1a2e', roughness: 0.6 });
  const skin = new THREE.MeshStandardMaterial({ color: '#d9ad8c', roughness: 0.6 });
  const hair = new THREE.MeshStandardMaterial({ color: '#1a120d', roughness: 0.8 });
  const shirt = new THREE.MeshStandardMaterial({ color: '#f3f1ec', roughness: 0.6 });
  const gold = new THREE.MeshStandardMaterial({ color: '#c9a95c', metalness: 0.9, roughness: 0.3 });
  const shoe = new THREE.MeshStandardMaterial({ color: '#0b0908', roughness: 0.3, metalness: 0.2 });
  const cupMat = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.3 });
  const U = 0.1; // 1 m in world units
  const cap = (r, l, mat) => new THREE.Mesh(new THREE.CapsuleGeometry(r * U, l * U, 6, 14), mat);

  // legs
  for (const sx of [-1, 1]) {
    const leg = cap(0.085, 0.72, navyDark); leg.position.set(sx * 0.1 * U, 0.47 * U, 0); g.add(leg);
    const sh = new THREE.Mesh(new THREE.BoxGeometry(0.11 * U, 0.06 * U, 0.28 * U), shoe); sh.position.set(sx * 0.1 * U, 0.03 * U, 0.05 * U); g.add(sh);
  }
  // torso (jacket) — slightly tapered
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * U, 0.19 * U, 0.66 * U, 20), navy);
  torso.scale.z = 0.62; torso.position.y = 1.18 * U; g.add(torso);
  const jacketHem = new THREE.Mesh(new THREE.CylinderGeometry(0.195 * U, 0.2 * U, 0.12 * U, 20), navy);
  jacketHem.scale.z = 0.66; jacketHem.position.y = 0.84 * U; g.add(jacketHem);
  // shirt V and lapels
  const v = new THREE.Mesh(new THREE.ConeGeometry(0.07 * U, 0.26 * U, 3), shirt);
  v.rotation.x = Math.PI; v.position.set(0, 1.4 * U, 0.125 * U); v.scale.z = 0.2; g.add(v);
  // double-breasted buttons (2x2)
  for (const bx of [-0.055, 0.055]) for (const by of [1.05, 1.15]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.012 * U, 8, 8), gold);
    b.position.set(bx * U, by * U, 0.128 * U); g.add(b);
  }
  // shoulders
  const shoulders = cap(0.09, 0.3, navy); shoulders.rotation.z = Math.PI / 2; shoulders.position.y = 1.47 * U; shoulders.scale.z = 0.8; g.add(shoulders);
  // neck + head
  const neck = cap(0.055, 0.06, skin); neck.position.y = 1.58 * U; g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105 * U, 24, 20), skin); head.scale.set(0.9, 1.12, 0.98); head.position.y = 1.72 * U; g.add(head);
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.11 * U, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.42), hair);
  hairCap.scale.set(0.92, 1.0, 1.0); hairCap.position.y = 1.745 * U; hairCap.rotation.x = -0.18; g.add(hairCap);
  const beard = new THREE.Mesh(new THREE.SphereGeometry(0.1 * U, 20, 14, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), hair);
  beard.scale.set(0.88, 1.05, 1.0); beard.position.set(0, 1.72 * U, 0.006 * U); g.add(beard);
  // arms built from joint positions (metres, +z = his front)
  const V = (x, y, z) => new THREE.Vector3(x * U, y * U, z * U);
  const limb = (p1, p2, r, mat) => {
    const len = p1.distanceTo(p2);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r * U, Math.max(0.001, len - 2 * r * U), 6, 12), mat);
    mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
    g.add(mesh);
  };
  limb(V(-0.21, 1.46, 0), V(-0.24, 1.15, 0.02), 0.055, navy);
  limb(V(-0.24, 1.15, 0.02), V(-0.22, 0.9, 0.06), 0.05, navy);
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.045 * U, 12, 10), skin); handL.position.copy(V(-0.22, 0.86, 0.07)); g.add(handL);
  limb(V(0.21, 1.46, 0), V(0.25, 1.18, 0.1), 0.055, navy);
  limb(V(0.25, 1.18, 0.1), V(0.12, 1.4, 0.2), 0.05, navy);
  const handR = new THREE.Mesh(new THREE.SphereGeometry(0.045 * U, 12, 10), skin); handR.position.copy(V(0.1, 1.42, 0.21)); g.add(handR);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * U, 0.034 * U, 0.1 * U, 18), cupMat); cup.position.copy(V(0.08, 1.47, 0.24)); g.add(cup);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.043 * U, 0.043 * U, 0.012 * U, 18), new THREE.MeshStandardMaterial({ color: '#16573f', roughness: 0.5 })); lid.position.copy(V(0.08, 1.525, 0.24)); g.add(lid);

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.position.copy(MAN);
  g.rotation.y = Math.PI + Math.PI / 4; // faces north-west, toward the mountain
  return g;
}

// ---------------------------------------------------------------- Old Montreal & the Old Port
function buildOldMontreal(group, pathPts, lowPower) {
  const stoneMat = facadeMaterial({ color: '#a39784', roughness: 0.85, metalness: 0.02, cell: [0.22, 0.32], litBase: 0.15, litNight: 0.55, glow: 1.6, glassDarken: 0.5, minY: 0.12 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#4d5651', roughness: 0.6, metalness: 0.4 });
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
  const prism = new THREE.CylinderGeometry(0.5, 0.5, 1, 3, 1); prism.rotateZ(Math.PI / 2); prism.rotateY(Math.PI / 2); prism.scale(1, 0.5, 1); prism.translate(0, 0.25, 0);
  const list = [];
  for (let x = 32; x < 128; x += 2.6) {
    for (let z = 44; z < 82; z += 3.4) {
      if (Math.abs(x - 70) < 6 && z > 49 && z < 66) continue;   // Notre-Dame + Place d'Armes
      if (Math.abs(x - 100) < 9.5 && z > 71 && z < 78) continue; // Bonsecours Market
      if (R() < 0.12) continue;
      const w = 2.0 + R() * 0.5, d = 2.6 + R() * 0.7, h = 1.1 + R() * 1.5;
      const near = pathPts.some((p) => p.y < h + 1.2 && Math.abs(p.x - x) < w / 2 + 1.0 && Math.abs(p.z - z) < d / 2 + 1.0);
      if (near) continue;
      list.push({ x, z, w, d, h });
    }
  }
  const bodies = new THREE.InstancedMesh(box, stoneMat, list.length);
  const roofs = new THREE.InstancedMesh(prism, roofMat, list.length);
  const m = new THREE.Matrix4();
  const tints = ['#b3a58e', '#9e9280', '#8f8777', '#a7947a', '#b9ad99'].map((h) => new THREE.Color(h));
  list.forEach((s, i) => {
    m.makeScale(s.w, s.h, s.d).setPosition(s.x, 0, s.z); bodies.setMatrixAt(i, m); bodies.setColorAt(i, tints[i % tints.length]);
    m.makeScale(s.w, 1.1, s.d).setPosition(s.x, s.h, s.z); roofs.setMatrixAt(i, m);
  });
  bodies.castShadow = roofs.castShadow = !lowPower;
  bodies.receiveShadow = roofs.receiveShadow = true;
  group.add(bodies, roofs);

  // Place d'Armes
  const square = new THREE.Mesh(new THREE.BoxGeometry(9, 0.08, 7), new THREE.MeshStandardMaterial({ color: '#6f6a62', roughness: 0.95 }));
  square.position.set(70, 0.04, 51.5); square.receiveShadow = true; group.add(square);
  const monument = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 1.4, 8), new THREE.MeshStandardMaterial({ color: '#3a4a40', metalness: 0.6, roughness: 0.4 }));
  monument.position.set(70, 0.7, 51.5); monument.castShadow = true; group.add(monument);

  // Notre-Dame Basilica — Gothic Revival twin towers (69 m), facade on Place d'Armes
  const nd = new THREE.Group();
  const ndStone = nightGlowMaterial({ color: '#9c9381', emissive: '#ffc988', dayGlow: 0, nightGlow: 0.55, roughness: 0.85 });
  const nave = new THREE.Mesh(new THREE.BoxGeometry(4.0, 3.0, 7.6), ndStone); nave.position.set(0, 1.5, 3.8);
  const naveRoof = new THREE.Mesh(prism, new THREE.MeshStandardMaterial({ color: '#3d5f55', roughness: 0.5, metalness: 0.4 }));
  naveRoof.scale.set(4.0, 2.4, 7.6); naveRoof.position.set(0, 3.0, 3.8);
  nd.add(nave, naveRoof);
  for (const sx of [-1, 1]) {
    const tw = new THREE.Mesh(new THREE.BoxGeometry(1.35, 6.9, 1.35), ndStone); tw.position.set(sx * 1.6, 3.45, 0.2);
    nd.add(tw);
    for (const cx of [-0.55, 0.55]) for (const cz of [-0.55, 0.55]) {
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.6, 4), ndStone); pin.position.set(sx * 1.6 + cx, 7.2, 0.2 + cz); nd.add(pin);
    }
  }
  const facadeArch = new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.9 });
  for (const sx of [-1, 1]) for (const ly of [2.2, 3.6, 5.0, 6.2]) {
    const lancet = new THREE.Mesh(new THREE.BoxGeometry(0.28, ly > 6 ? 0.5 : 0.8, 0.04), facadeArch);
    lancet.position.set(sx * 1.6, ly, 0.2 - 0.69); nd.add(lancet);
  }
  for (const bx of [-0.95, 0.95]) {
    const butt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.4, 0.12), ndStone); butt.position.set(bx, 1.7, -0.05); nd.add(butt);
  }
  for (const ax of [-0.65, 0, 0.65]) {
    const arch = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.1, 0.05), facadeArch); arch.position.set(ax, 0.55, -0.01); nd.add(arch);
  }
  const rose = new THREE.Mesh(new THREE.CircleGeometry(0.4, 24), nightGlowMaterial({ color: '#2b3e56', emissive: '#5f8fd0', dayGlow: 0.05, nightGlow: 1.4 }));
  rose.position.set(0, 2.2, -0.02); rose.rotation.y = Math.PI; nd.add(rose);
  nd.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  nd.position.set(70, 0, 56);
  group.add(nd);

  // Bonsecours Market — neoclassical hall with its silver dome
  const bon = new THREE.Group();
  const bStone = nightGlowMaterial({ color: '#a8a090', emissive: '#ffc988', dayGlow: 0, nightGlow: 0.35, roughness: 0.85 });
  const hall = new THREE.Mesh(new THREE.BoxGeometry(16, 2.2, 2.6), bStone); hall.position.y = 1.1;
  const hallRoof = new THREE.Mesh(prism, new THREE.MeshStandardMaterial({ color: '#59625d', metalness: 0.5, roughness: 0.4 })); hallRoof.scale.set(16, 0.8, 2.6); hallRoof.position.y = 2.2;
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.05, 0.9, 32), bStone); drum.position.y = 2.75;
  const silver = new THREE.MeshStandardMaterial({ color: '#d7dbdc', metalness: 1.0, roughness: 0.22 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.08, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), silver); dome.position.y = 3.2;
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.5, 12), silver); lantern.position.y = 4.4;
  bon.add(hall, hallRoof, drum, dome, lantern);
  for (let k = -2; k <= 2; k++) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 10), bStone); col.position.set(k * 0.32, 0.8, -1.42); bon.add(col);
  }
  bon.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  bon.position.set(100, 0, 74.5);
  group.add(bon);

  // Clock Tower (Tour de l'Horloge), 45 m, at the end of its pier
  const ct = new THREE.Group();
  const ctMat = nightGlowMaterial({ color: '#b4aa96', emissive: '#ffd59a', dayGlow: 0, nightGlow: 0.5, roughness: 0.8 });
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.9, 4.0, 0.9), ctMat); shaft.position.y = 2.0;
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.7, 1.05), ctMat); top.position.y = 4.15;
  const cupola = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.9, 4), new THREE.MeshStandardMaterial({ color: '#3d5f55', metalness: 0.4, roughness: 0.5 })); cupola.position.y = 4.95; cupola.rotation.y = Math.PI / 4;
  ct.add(shaft, top, cupola);
  const face = nightGlowMaterial({ color: '#efe6cf', emissive: '#fff0c8', dayGlow: 0.1, nightGlow: 2.2 });
  for (let k = 0; k < 4; k++) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), face);
    const a = (k * Math.PI) / 2;
    disc.position.set(Math.sin(a) * 0.53, 4.15, Math.cos(a) * 0.53); disc.rotation.y = a;
    ct.add(disc);
  }
  ct.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  ct.position.set(130, 0.3, 96);
  group.add(ct);
}

// ---------------------------------------------------------------- Habitat 67
function buildHabitat(group) {
  const mat = new THREE.MeshStandardMaterial({ color: '#cfc7b6', roughness: 0.9 });
  const litMat = nightGlowMaterial({ color: '#cfc7b6', emissive: '#ffc98a', dayGlow: 0, nightGlow: 0.9, roughness: 0.9 });
  const geo = new THREE.BoxGeometry(1.17, 0.31, 0.53);
  const cells = [];
  // three stepped clusters, modules offset and rotated 90° on alternating layers
  for (const [cx, cz, levels] of [[54, 113, 10], [64, 111.5, 12], [74, 110, 9]]) {
    for (let l = 0; l < levels; l++) {
      const span = Math.max(1, Math.round((levels - l) * 0.75));
      for (let k = 0; k < span; k++) {
        const rot = (l + k) % 2 ? Math.PI / 2 : 0;
        const x = cx + (k - span / 2) * 0.9 + (l % 2) * 0.35 + (R() - 0.5) * 0.3;
        const z = cz + Math.sin(k * 1.7 + l) * 0.7 + (l % 3) * 0.3;
        cells.push({ x, y: 0.25 + l * 0.31 + 0.155, z, rot });
      }
    }
  }
  const lit = cells.filter(() => R() < 0.35);
  const dark = cells.filter((c) => !lit.includes(c));
  const make = (list, material) => {
    const im = new THREE.InstancedMesh(geo, material, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    list.forEach((c, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), c.rot + 0.12); p.set(c.x, c.y, c.z); m.compose(p, q, s); im.setMatrixAt(i, m); });
    im.castShadow = true; im.receiveShadow = true;
    group.add(im);
  };
  make(dark, mat); make(lit, litMat);
}

// ---------------------------------------------------------------- Jacques Cartier Bridge
function buildBridge(group) {
  const steel = new THREE.MeshStandardMaterial({ color: '#3d5650', roughness: 0.5, metalness: 0.7 });
  const X = 150, z0 = 70, z1 = 300, deckY = 4.9;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, z1 - z0), steel);
  deck.position.set(X, deckY, (z0 + z1) / 2); deck.castShadow = true;
  group.add(deck);
  // piers
  for (let z = z0 + 8; z < z1; z += 16) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.4, deckY, 1.0), new THREE.MeshStandardMaterial({ color: '#6a655c', roughness: 0.9 }));
    pier.position.set(X, deckY / 2, z); pier.castShadow = true; group.add(pier);
  }
  // cantilever truss over the main channel
  const a = 96, b = 170;
  const topY = (z) => deckY + 0.6 + Math.sin(((z - a) / (b - a)) * Math.PI) * 7.5;
  const lightPts = [];
  const bar = (p1, p2, t = 0.12) => {
    const len = p1.distanceTo(p2);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(t, len, t), steel);
    mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
    mesh.castShadow = true;
    group.add(mesh);
  };
  for (const sx of [-1.25, 1.25]) {
    const N = 30;
    for (let i = 0; i < N; i++) {
      const za = a + ((b - a) * i) / N, zb = a + ((b - a) * (i + 1)) / N;
      const pA = new THREE.Vector3(X + sx, topY(za), za), pB = new THREE.Vector3(X + sx, topY(zb), zb);
      bar(pA, pB, 0.18);
      bar(new THREE.Vector3(X + sx, deckY, za), pA, 0.1);
      bar(new THREE.Vector3(X + sx, deckY, za), pB, 0.07);
      lightPts.push(pA.x, pA.y + 0.1, pA.z);
    }
    for (let z = z0; z < z1; z += 2.4) lightPts.push(X + sx * 1.1, deckY + 0.25, z);
  }
  for (let i = 0; i < 30; i++) {
    const z = a + ((b - a) * i) / 30;
    bar(new THREE.Vector3(X - 1.25, topY(z), z), new THREE.Vector3(X + 1.25, topY(z), z), 0.08);
  }
  // illumination (the bridge's colour-changing lights)
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(lightPts, 3));
  const cols = new Float32Array(lightPts.length);
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const mat = new THREE.PointsMaterial({ size: 0.55, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const pts = new THREE.Points(geo, mat);
  group.add(pts);
  return { points: pts, colors: cols, material: mat };
}

// ---------------------------------------------------------------- Olympic Stadium
function buildStadium(group) {
  const concrete = new THREE.MeshStandardMaterial({ color: '#d8d4cb', roughness: 0.75 });
  const st = new THREE.Group();
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(10, 12.5, 3.2, 48, 1, true), concrete); bowl.scale.z = 0.8; bowl.position.y = 1.6;
  const roof = new THREE.Mesh(new THREE.SphereGeometry(10.2, 48, 12, 0, Math.PI * 2, 0, 0.32), concrete); roof.scale.set(1, 0.4, 0.8); roof.position.y = 1.2;
  st.add(bowl, roof);
  // the inclined tower (165 m at 45°)
  const towerGeo = new THREE.BoxGeometry(2.2, 17.5, 3.2); towerGeo.translate(0, 8.75, 0);
  const tower = new THREE.Mesh(towerGeo, concrete);
  tower.position.set(-11.5, 0, 0); tower.rotation.z = -0.78; st.add(tower);
  const obs = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.4, 3.6), nightGlowMaterial({ color: '#cfcac0', emissive: '#e8f2ff', dayGlow: 0, nightGlow: 1.2 }));
  obs.position.set(-11.5 + Math.sin(0.78) * 17.2, Math.cos(0.78) * 17.2, 0); obs.rotation.z = -0.78; st.add(obs);
  const red = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 8), new THREE.MeshBasicMaterial({ color: '#ff3020' }));
  red.position.set(-11.5 + Math.sin(0.78) * 18.3, Math.cos(0.78) * 18.3, 0); st.add(red);
  st.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  st.position.set(255, 0, -125);
  st.rotation.y = 0.35;
  group.add(st);
  return { red };
}

// ---------------------------------------------------------------- assemble
export function buildWorld(scene, { lowPower = false } = {}) {
  const group = new THREE.Group();
  const pathPts = samplePath(700);
  buildMountain(group, lowPower);
  const water = buildGround(group);
  const downtown = buildDowntown(group, pathPts, lowPower);
  const office = buildOffice(group);
  buildOldMontreal(group, pathPts, lowPower);
  buildHabitat(group);
  const bridge = buildBridge(group);
  const stadium = buildStadium(group);
  scene.add(group);

  const c = new THREE.Color();
  return {
    water,
    update(time, night) {
      downtown.beacon.rotation.y = time * 0.45;
      downtown.beamMaterial.uniforms.uIntensity.value = THREE.MathUtils.smoothstep(night, 0.35, 0.95);
      bridge.material.opacity = THREE.MathUtils.smoothstep(night, 0.3, 0.8);
      const n = bridge.colors.length / 3;
      for (let i = 0; i < n; i++) {
        const hue = (0.42 + 0.12 * Math.sin(time * 0.25 + i * 0.045)) % 1; // emerald → teal → gold drift
        c.setHSL(hue < 0.2 ? hue + 0.1 : hue, 0.75, 0.6);
        bridge.colors[i * 3] = c.r; bridge.colors[i * 3 + 1] = c.g; bridge.colors[i * 3 + 2] = c.b;
      }
      bridge.points.geometry.attributes.color.needsUpdate = true;
      stadium.red.visible = Math.sin(time * 3) > 0;
      office.warm.intensity = 0.5 + night * 0.6;
    },
  };
}
