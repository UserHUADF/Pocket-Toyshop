// Offline baking only. Phaser indexes these poses directly on the phone.
import * as THREE from 'three';
import { createBoomerang } from './boomerang.mjs';
import { createRocket } from './rocket.mjs';

const size = 160;
const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(size * 2, size * 2);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1.22, 1.22, 1.22, -1.22, .1, 32);
const sun = new THREE.DirectionalLight(0xfff3df, 2.25);
sun.position.set(-3, 7, 5);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -1.5, right: 1.5, top: 1.5, bottom: -1.5, near: 4, far: 14 });
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.normalBias = .008;
sun.shadow.bias = -.0002;
const rim = new THREE.DirectionalLight(0xffdc91, 2.7);
rim.position.set(2, 4, -5);
scene.add(sun, rim, new THREE.HemisphereLight(0xfff7ef, 0xffc49f, 1.85));

const boomerang = createBoomerang(THREE);
const rocket = createRocket(THREE);
scene.add(boomerang, rocket);
scene.traverse(m => {
  if (m.isMesh) m.castShadow = m.receiveShadow = !m.material.transparent;
});

function frame(index, target, x, y) {
  boomerang.visible = index < 108;
  rocket.visible = !boomerang.visible;
  if (boomerang.visible) {
    camera.position.set(0, 0, 8);
    const turn = index * Math.PI / 54;
    boomerang.rotation.set(-.32 + .19 * Math.sin(turn), .17 * Math.cos(turn), -.58 - turn);
  } else {
    camera.position.set(0, 0, 8);
    rocket.rotation.x = (index - 108) * Math.PI / 48;
  }
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
  target.drawImage(renderer.domElement, x, y, size, size);
}

export function bake(indices = Array.from({ length: 132 }, (_, i) => i)) {
  const canvas = document.createElement('canvas');
  const cols = Math.min(indices.length, 12);
  canvas.width = size * cols;
  canvas.height = size * Math.ceil(indices.length / cols);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  indices.forEach((index, i) => frame(index, ctx, i % cols * size, Math.floor(i / cols) * size));
  return canvas;
}
