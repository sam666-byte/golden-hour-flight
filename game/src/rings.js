// Golden Hour Flight — the ring course: ten glowing golden rings
// along a scenic route, a beacon over the next one, and pass
// detection. One clear job: build the rings and score fly-throughs.

import * as THREE from 'three';
import { RINGS, GAME, COLORS } from './config.js';

export function buildRings(scene) {
  const group = new THREE.Group();
  const meshes = [];

  const ringGeo = new THREE.TorusGeometry(RINGS.radius, 1.6, 12, 40);
  const ringMat = new THREE.MeshStandardMaterial({
    color: COLORS.ringGold,
    emissive: COLORS.ringGold,
    emissiveIntensity: 0.85,
    roughness: 0.3,
    metalness: 0.4,
  });
  const passedMat = new THREE.MeshStandardMaterial({
    color: 0x9fd6a0,
    emissive: 0x3d8f4f,
    emissiveIntensity: 0.5,
    roughness: 0.4,
    metalness: 0.3,
  });

  for (let i = 0; i < GAME.course.length; i++) {
    const p = GAME.course[i];
    const next = GAME.course[(i + 1) % GAME.course.length];
    const mesh = new THREE.Mesh(ringGeo, ringMat.clone());
    mesh.position.set(p[0], p[1], p[2]);
    // Face the ring towards the next waypoint.
    mesh.lookAt(next[0], next[1], next[2]);
    mesh.userData.index = i;
    mesh.userData.passed = false;
    group.add(mesh);
    meshes.push(mesh);
  }

  // Beacon beam over the next ring so the pilot can find it.
  const beaconGeo = new THREE.CylinderGeometry(2.2, 2.2, 420, 10, 1, true);
  const beaconMat = new THREE.MeshBasicMaterial({
    color: COLORS.ringNext,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beacon = new THREE.Mesh(beaconGeo, beaconMat);
  group.add(beacon);

  scene.add(group);
  return { group, meshes, beacon, passedMat };
}

// Point the beacon at the next ring and tint rings by state.
export function updateRings(rings, nextIndex) {
  const target = rings.meshes[nextIndex];
  if (!target) return;
  rings.beacon.position.set(target.position.x, target.position.y + 210, target.position.z);
  rings.beacon.visible = true;
  for (const m of rings.meshes) {
    const isNext = m.userData.index === nextIndex;
    m.material.emissiveIntensity = m.userData.passed ? 0.5 : isNext ? 1.4 : 0.85;
    m.scale.setScalar(isNext ? 1.06 : 1);
  }
}

// True when the plane crossed this ring's plane inside its radius.
export function checkRingPass(ring, prevPos, pos) {
  if (ring.userData.passed) return false;
  // Ring plane normal: the ring faces its next waypoint (its +z).
  const normal = new THREE.Vector3();
  ring.getWorldDirection(normal);
  const toPrev = new THREE.Vector3().subVectors(prevPos, ring.position);
  const toNow = new THREE.Vector3().subVectors(pos, ring.position);
  const dPrev = toPrev.dot(normal);
  const dNow = toNow.dot(normal);
  if (dPrev === 0 || dNow === 0) return false;
  if (Math.sign(dPrev) === Math.sign(dNow)) return false; // never crossed the plane
  // Crossing point, interpolated between the two positions.
  const t = dPrev / (dPrev - dNow);
  const cross = new THREE.Vector3().lerpVectors(prevPos, pos, t);
  const dist = cross.distanceTo(ring.position);
  return dist < RINGS.radius;
}

export function resetRings(rings) {
  for (const m of rings.meshes) {
    m.userData.passed = false;
    m.material = m.material.clone();
    m.material.color.setHex(COLORS.ringGold);
    m.material.emissive.setHex(COLORS.ringGold);
  }
}
