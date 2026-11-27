// Golden Hour Flight — the aircraft: a low-poly prop plane built
// from primitives, cream and teal with a spinning prop and lit nav
// lights. One clear job: build the mesh and animate its moving parts.

import * as THREE from 'three';
import { COLORS } from './config.js';

export function buildAircraft() {
  const plane = new THREE.Group();
  const cream = new THREE.MeshStandardMaterial({ color: COLORS.planeCream, roughness: 0.55, metalness: 0.15 });
  const teal = new THREE.MeshStandardMaterial({ color: COLORS.planeTeal, roughness: 0.5, metalness: 0.2 });
  const accent = new THREE.MeshStandardMaterial({ color: COLORS.planeAccent, roughness: 0.5, metalness: 0.2 });
  const glass = new THREE.MeshStandardMaterial({
    color: COLORS.canopyGlass, roughness: 0.15, metalness: 0.6,
    emissive: 0x2a4a6a, emissiveIntensity: 0.35,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.7 });

  // Fuselage: a tapered tube, nose at +z.
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.55, 7.2, 12), cream);
  body.rotation.x = Math.PI / 2;
  body.position.z = 0.4;
  plane.add(body);
  // Nose cone.
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.8, 12), accent);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 4.9;
  plane.add(nose);
  // Tail cone.
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.2, 12), teal);
  tail.rotation.x = -Math.PI / 2;
  tail.position.z = -4.2;
  plane.add(tail);

  // Canopy: a glass bubble over the cockpit.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.0, 16, 12), glass);
  canopy.scale.set(0.85, 0.75, 1.7);
  canopy.position.set(0, 1.05, 1.4);
  plane.add(canopy);

  // Main wing: long, slightly swept, teal with cream tips.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.28, 2.4), teal);
  wing.position.set(0, -0.15, 0.9);
  plane.add(wing);
  for (const s of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.3, 2.2), cream);
    tip.position.set(s * 6.9, -0.15, 0.9);
    plane.add(tip);
    // Winglet.
    const wl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.1, 1.6), accent);
    wl.position.set(s * 7.3, 0.35, 0.9);
    plane.add(wl);
  }

  // Tailplane and fin.
  const stab = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 1.5), teal);
  stab.position.set(0, 0.25, -4.4);
  plane.add(stab);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.1, 1.9), accent);
  fin.position.set(0, 1.0, -4.5);
  plane.add(fin);

  // Propeller: hub + two blades, spins around z.
  const prop = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.7, 10), dark);
  hub.rotation.x = Math.PI / 2;
  prop.add(hub);
  for (const a of [0, Math.PI]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 3.4, 0.12), dark);
    blade.position.y = 0;
    const holder = new THREE.Group();
    holder.rotation.z = a;
    blade.position.y = 1.7;
    holder.add(blade);
    prop.add(holder);
  }
  prop.position.z = 5.95;
  plane.add(prop);

  // Fixed landing gear: two wheels + a tail wheel.
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.1, 8), dark);
    leg.position.set(s * 1.1, -1.15, 1.2);
    plane.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(s * 1.1, -1.7, 1.2);
    plane.add(wheel);
  }

  // Nav lights: red left, green right, white tail — always lit.
  const navLight = (color, x, y, z) => {
    const l = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 6),
      new THREE.MeshBasicMaterial({ color })
    );
    l.position.set(x, y, z);
    plane.add(l);
    return l;
  };
  navLight(0xff2a2a, -7.3, -0.1, 0.9);
  navLight(0x2aff5a, 7.3, -0.1, 0.9);
  navLight(0xffffff, 0, 0.3, -5.3);

  // A warm landing light under the nose.
  const landing = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8 })
  );
  landing.position.set(0, -0.7, 4.6);
  plane.add(landing);

  plane.traverse((o) => {
    if (o.isMesh) o.castShadow = false;
  });

  return { group: plane, prop };
}

// Spin the prop with speed. (Bank is set by main.js on the group.)
export function animateAircraft(aircraft, dt, throttle) {
  aircraft.prop.rotation.z -= dt * (6 + throttle * 42);
}
