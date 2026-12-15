// 三排四色弧片。每帧烘焙同一束柔光下转动的哑光球体。
import * as THREE from 'three';

const frameSize = 160, steps = 48;
const palette = [0xc8564c, 0xe2ae52, 0x3e9a7f, 0x4a7fb6, 0x9469a8];

function colorBall() {
  const ball = new THREE.Group();
  const paints = palette.map(color => new THREE.MeshStandardMaterial({ color, metalness: 0, roughness: .55 }));
  const tiles = [[4, 1, 0, 2], [1, 3, 2, 0], [0, 2, 4, 3]];
  const step = 32;
  tiles.forEach((row, r) => row.forEach((index, c) => {
    const panel = new THREE.SphereGeometry(1, step, step, c * Math.PI / 2, Math.PI / 2, r * Math.PI / 3, Math.PI / 3);
    const pos = panel.attributes.position;
    // 将接缝处的边缘压低，转到侧面仍能保留色块的轮廓。
    for (let i = 0; i < pos.count; i++) {
      const u = i % (step + 1), v = Math.floor(i / (step + 1));
      if (!u || !v || u === step || v === step) {
        pos.setXYZ(i, pos.getX(i) * .969, pos.getY(i) * .969, pos.getZ(i) * .969);
      }
    }
    panel.computeVertexNormals();
    ball.add(new THREE.Mesh(panel, paints[index]));
  }));
  return ball;
}

export function bakeDisco() {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(frameSize * 3, frameSize * 3);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1.1, 1.1, 1.1, -1.1, .1, 10);
  camera.position.z = 4;
  const ball = colorBall();
  ball.rotation.set(.22, 0, .32, 'ZXY');
  const light = new THREE.DirectionalLight(0xfff4e7, 2.16);
  light.position.set(-3, 5, 5);
  scene.add(ball, light, new THREE.HemisphereLight(0xfffaff, 0xc8b5d9, 1.8));
  const canvas = document.createElement('canvas');
  canvas.width = 8 * frameSize;
  canvas.height = 6 * frameSize;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  for (let i = 0; i < steps; i++) {
    ball.rotation.y = .15 + i * 2 * Math.PI / steps;
    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, i % 8 * frameSize, Math.floor(i / 8) * frameSize, frameSize, frameSize);
  }
  renderer.dispose();
  return canvas;
}
