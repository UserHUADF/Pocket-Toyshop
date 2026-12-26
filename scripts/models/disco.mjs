// 圆角彩釉灯片独立起伏，转动时让每片的倒角依次接住光线。
import * as THREE from 'three';

const frameSize = 160, steps = 48;

function colorBall() {
  const ball = new THREE.Group();
  const palette = [0xe87465, 0xffc45b, 0x54bcae, 0x538bd4, 0xaf78c3];
  const paints = palette.map(color => new THREE.MeshStandardMaterial({ color, roughness: .51 }));
  const trim = new THREE.MeshStandardMaterial({ color: 0xf5b753, roughness: .46 });
  ball.add(new THREE.Mesh(new THREE.SphereGeometry(.954, 72, 48),
    new THREE.MeshStandardMaterial({ color: 0x4c3653 })));
  const rows = [[1, 0, 3, 2, 4], [2, 1, 4, 3, 1, 0, 3],
    [4, 3, 0, 1, 2, 4, 1], [1, 2, 4, 0, 3]];
  const latitudes = [.36, .93, Math.PI / 2, Math.PI - .93, Math.PI - .36];
  const step = 28;
  rows.forEach((row, r) => row.forEach((color, c) => {
    const height = latitudes[r + 1] - latitudes[r];
    const width = 2 * Math.PI / row.length;
    const tile = new THREE.SphereGeometry(1, step, step,
      (c - .5) * width + Math.PI / 2, width, latitudes[r], height);
    const pos = tile.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = Math.abs((i % (step + 1)) / step * 2 - 1);
      const v = Math.abs(Math.floor(i / (step + 1)) / step * 2 - 1);
      const edge = Math.hypot(Math.max(0, u - .75), Math.max(0, v - .75));
      const radius = 1.012 - .018 * (u * u + v * v) - .062 * (edge / .25) ** 3;
      pos.setXYZ(i, pos.getX(i) * radius, pos.getY(i) * radius, pos.getZ(i) * radius);
    }
    tile.computeVertexNormals();
    ball.add(new THREE.Mesh(tile, paints[color]));
  }));
  for (const side of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 18), trim);
    cap.scale.set(.365, .095, .365);
    cap.position.y = side * .912;
    ball.add(cap);
  }
  return ball;
}

export function bakeDisco() {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(frameSize * 3, frameSize * 3);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1.1, 1.1, 1.1, -1.1, .1, 10);
  camera.position.z = 4;
  const ball = colorBall();
  ball.rotation.set(.26, 0, -.33, 'ZXY');
  const light = new THREE.DirectionalLight(0xfff1df, 2.48);
  light.position.set(-3, 5, 4);
  const rim = new THREE.DirectionalLight(0xffebdb, 2.45);
  rim.position.set(4, 2, -3);
  scene.add(rim);
  scene.add(ball, light, new THREE.HemisphereLight(0xfffaff, 0xad91c8, 1.68));
  const canvas = document.createElement('canvas');
  canvas.width = 8 * frameSize;
  canvas.height = 6 * frameSize;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  for (let i = 0; i < steps; i++) {
    ball.rotation.y = .17 + i * 2 * Math.PI / steps;
    renderer.render(scene, camera);
    ctx.drawImage(renderer.domElement, i % 8 * frameSize, Math.floor(i / 8) * frameSize, frameSize, frameSize);
  }
  renderer.dispose();
  return canvas;
}
