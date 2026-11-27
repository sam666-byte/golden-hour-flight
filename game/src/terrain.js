// Golden Hour Flight — the world: island terrain, ocean, runway,
// coastal city, lighthouse and clouds, all under a golden-hour sky.
// One clear job: build every static piece of scenery and answer
// terrainHeight(x, z) for the flight model.

import * as THREE from 'three';
import { WORLD, SKY, RUNWAY, COLORS } from './config.js';
import { makeNoise2D, clamp, lerp } from './noise.js';

const noise = makeNoise2D(1337);

// Island mask: 1 in the middle, fading to 0 at the shore.
function islandMask(x, z) {
  const d = Math.sqrt(x * x + z * z) / (WORLD.size / 2);
  const edge = clamp(1 - d, 0, 1);
  return edge * edge * (3 - 2 * edge);
}

// Height of the island at (x, z). Ocean floor is below sea level.
export function terrainHeight(x, z) {
  const mask = islandMask(x, z);
  if (mask <= 0.001) return -6;
  const hills = noise.fbm(x * 0.0011 + 7.3, z * 0.0011 + 2.9, 4);
  const peaks = noise.fbm(x * 0.00045 + 1.7, z * 0.00045 + 8.4, 3);
  const ridge = Math.max(0, peaks) * Math.max(0, peaks);
  let h = (hills * 0.5 + 0.5) * 70 + ridge * 260;
  h *= 0.35 + 0.65 * mask;
  // Flatten the runway shelf so landings are possible.
  const dx = x - RUNWAY.center.x;
  const dz = z - RUNWAY.center.z;
  const nearRunway = clamp(1 - Math.sqrt(dx * dx + dz * dz) / 320, 0, 1);
  const shelf = nearRunway * nearRunway * (3 - 2 * nearRunway);
  return lerp(h, 14, shelf);
}

function terrainColor(h, slope) {
  const c = new THREE.Color();
  if (h < 4) c.setHex(COLORS.terrainSand);
  else if (h < 90) c.setHex(COLORS.terrainGrass);
  else c.setHex(COLORS.terrainRock);
  if (slope > 0.55) c.setHex(COLORS.terrainRock);
  // Warm sunset tint with height.
  c.lerp(new THREE.Color(0xff9a5c), clamp(h / WORLD.maxHeight, 0, 1) * 0.25);
  return c;
}

export function buildTerrain(scene) {
  const group = new THREE.Group();

  // --- Island heightfield ---
  const seg = 150;
  const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    // Slope from neighbours for the colour choice.
    const sx = terrainHeight(x + 8, z) - terrainHeight(x - 8, z);
    const sz = terrainHeight(x, z + 8) - terrainHeight(x, z - 8);
    const slope = Math.min(1, Math.sqrt(sx * sx + sz * sz) / 16);
    const c = terrainColor(h, slope);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const land = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })
  );
  group.add(land);

  // --- Ocean ---
  const ocean = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.size * 2.4, WORLD.size * 2.4),
    new THREE.MeshStandardMaterial({
      color: COLORS.ocean, roughness: 0.25, metalness: 0.55,
      transparent: true, opacity: 0.94,
    })
  );
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = WORLD.seaLevel;
  group.add(ocean);

  // --- Runway ---
  const runway = new THREE.Group();
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(RUNWAY.length, 1.2, RUNWAY.width),
    new THREE.MeshStandardMaterial({ color: COLORS.runway, roughness: 0.9 })
  );
  strip.position.y = 0.6;
  runway.add(strip);
  // Centre line dashes.
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf5e9c8 });
  for (let d = -RUNWAY.length / 2 + 20; d < RUNWAY.length / 2 - 10; d += 40) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(18, 0.3, 2.4), dashMat);
    dash.position.set(d, 1.35, 0);
    runway.add(dash);
  }
  // Threshold chevrons at both ends.
  for (const s of [-1, 1]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, RUNWAY.width - 6), dashMat);
    bar.position.set(s * (RUNWAY.length / 2 - 12), 1.35, 0);
    runway.add(bar);
  }
  // Edge lights: warm dots along both sides.
  const lightGeo = new THREE.SphereGeometry(1.1, 8, 6);
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffb84d });
  for (let d = -RUNWAY.length / 2 + 8; d <= RUNWAY.length / 2 - 8; d += 32) {
    for (const s of [-1, 1]) {
      const l = new THREE.Mesh(lightGeo, lightMat);
      l.position.set(d, 1.8, s * (RUNWAY.width / 2 + 2));
      runway.add(l);
    }
  }
  runway.position.set(RUNWAY.center.x, 14, RUNWAY.center.z);
  runway.rotation.y = RUNWAY.heading;
  group.add(runway);

  // --- Coastal city: simple blocks with lit windows near the runway ---
  const cityRand = (() => {
    let s = 4242;
    return () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
  })();
  const city = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: COLORS.building, roughness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: COLORS.buildingGlass, roughness: 0.2, metalness: 0.4,
    emissive: 0xff9a3c, emissiveIntensity: 0.55,
  });
  for (let i = 0; i < 64; i++) {
    const w = 14 + cityRand() * 22;
    const d = 14 + cityRand() * 22;
    const h = 12 + cityRand() * 46;
    const bx = RUNWAY.center.x - 260 + cityRand() * 420;
    const bz = RUNWAY.center.z + 90 + cityRand() * 260;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    b.position.set(bx, 14 + h / 2, bz);
    city.add(b);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 1.5, d * 0.7), glassMat);
    roof.position.set(bx, 14 + h + 0.8, bz);
    city.add(roof);
  }
  group.add(city);

  // --- Lighthouse on the western point ---
  const light = new THREE.Group();
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(5, 7, 42, 12),
    new THREE.MeshStandardMaterial({ color: 0xf3e6c8, roughness: 0.7 })
  );
  tower.position.y = 21;
  light.add(tower);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 5.6, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0xd96c2c, roughness: 0.7 })
  );
  band.position.y = 26;
  light.add(band);
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff2b0 })
  );
  lamp.position.y = 44;
  light.add(lamp);
  const lx = -980;
  const lz = -260;
  light.position.set(lx, terrainHeight(lx, lz), lz);
  group.add(light);

  // --- Clouds: soft billboard puffs ---
  const cloudTex = makeCloudTexture();
  const cloudMat = new THREE.SpriteMaterial({
    map: cloudTex, transparent: true, opacity: 0.85, depthWrite: false,
    color: 0xffd9b0,
  });
  for (let i = 0; i < 42; i++) {
    const s = new THREE.Sprite(cloudMat);
    const a = (i / 42) * Math.PI * 2 + noise.noise(i, 3) * 0.4;
    const r = 500 + ((i * 137) % 1700);
    s.position.set(Math.cos(a) * r, 260 + ((i * 89) % 180), Math.sin(a) * r);
    const sc = 120 + ((i * 53) % 160);
    s.scale.set(sc, sc * 0.42, 1);
    group.add(s);
  }

  // --- Sky dome: gradient + sun glow, shader so the horizon burns gold ---
  const skyGeo = new THREE.SphereGeometry(5200, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(SKY.skyTop) },
      mid: { value: new THREE.Color(SKY.skyMid) },
      horizon: { value: new THREE.Color(SKY.skyHorizon) },
      sunDir: { value: new THREE.Vector3(...SKY.sunPosition).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -0.1, 1.0);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.25, h));
        col = mix(col, top, smoothstep(0.2, 0.7, h));
        float sun = pow(max(dot(normalize(vDir), sunDir), 0.0), 24.0);
        col += vec3(1.0, 0.75, 0.4) * sun * 0.9;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  group.add(sky);

  // --- Lights ---
  const sun = new THREE.DirectionalLight(SKY.sunColor, SKY.sunIntensity);
  sun.position.set(...SKY.sunPosition);
  group.add(sun);
  const hemi = new THREE.HemisphereLight(SKY.hemiSky, SKY.hemiGround, SKY.hemiIntensity);
  group.add(hemi);

  scene.add(group);
  scene.fog = new THREE.FogExp2(SKY.fogColor, SKY.fogDensity);
  return group;
}

// A soft round puff, painted once on a canvas, reused by every cloud sprite.
function makeCloudTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  const blob = (x, y, r, a) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(255,255,255,${a})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  };
  blob(64, 70, 52, 0.85);
  blob(38, 76, 34, 0.7);
  blob(92, 76, 36, 0.7);
  blob(64, 52, 30, 0.6);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}
