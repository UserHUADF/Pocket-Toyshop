// 离线烘焙。前五行是五种棋子的翻转姿态，最后三行是转盘钥匙。
import * as T from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';

const silhouettes = [
  'M-49 -70H49Q72 -70 72 -47V47Q72 70 49 70H-49Q-72 70 -72 47V-47Q-72 -70 -49 -70Z',
  'M-33 -69H33Q41 -69 46 -60L78 -8Q83 0 78 8L46 60Q41 69 33 69H-33Q-41 69 -46 60L-78 8Q-83 0 -78 -8L-46 -60Q-41 -69 -33 -69Z',
  'M-10 -76Q0 -85 10 -76L78 -10Q88 0 78 10L10 76Q0 85 -10 76L-78 10Q-88 0 -78 -10Z',
  'M-12 -71Q0 -92 12 -71L76 40Q90 63 64 63H-64Q-90 63 -76 40Z',
  'M-74 0A74 73 0 1 0 74 0A74 73 0 1 0 -74 0Z',
];
const stamps = [
  'M-9 -13C-9 -32 9 -32 9 -13C27 -19 33 -2 15 5C26 20 11 31 0 16C-11 31 -26 20 -15 5C-33 -2 -27 -19 -9 -13ZM-6 0A6 6 0 1 0 6 0A6 6 0 1 0 -6 0Z',
  'M-2 -28Q0 -32 2 -28L8 -18L19 -21Q23 -22 21 -18L18 -8L28 -2Q32 0 28 2L18 8L21 18Q23 22 19 21L8 18L2 28Q0 32 -2 28L-8 18L-19 21Q-23 22 -21 18L-18 8L-28 2Q-32 0 -28 -2L-18 -8L-21 -18Q-23 -22 -19 -21L-8 -18ZM-14 0A14 14 0 1 0 14 0A14 14 0 1 0 -14 0ZM-10 0A10 10 0 1 0 10 0A10 10 0 1 0 -10 0Z',
  'M-23 12C-32 -19 -1 -23 28 -26C26 4 16 30 -14 20Q-2 5 13 -13Q-7 0 -23 12Z',
  'M0 -33C-5 -22 -25 -6 -25 6A25 24 0 0 0 25 6C25 -6 5 -22 0 -33Z',
  'M5 -27C-10 -4 6 13 26 7A27 27 0 1 1 5 -27Z',
];
const paints = [
  ['#d8433b', '#8f2a26', '#ff8e61'], ['#f2b632', '#a8741a', '#ffe596'],
  ['#2fa58a', '#1c6b5a', '#84e3af'], ['#3c7fd0', '#24528f', '#91d6ff'],
  ['#8a4fb5', '#583076', '#e49ceb'],
];

// 用独立贴图压出同色印记；倒角和底座的亮暗跟随实体姿态变化。
function glaze(index) {
  const [mid, dark, bright] = paints[index];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 576;
  const ctx = canvas.getContext('2d');
  ctx.scale(3, 3);
  ctx.translate(96, 96);
  const paint = ctx.createRadialGradient(-19, -51, 2, 0, 8, 120);
  paint.addColorStop(0, bright);
  paint.addColorStop(.62, mid);
  paint.addColorStop(1, dark);
  ctx.fillStyle = paint;
  ctx.fillRect(-96, -96, 192, 192);
  ctx.save();
  ctx.rotate(-.18);
  for (let i = -7; i < 8; i++) {
    const y = i * 12;
    ctx.strokeStyle = i % 2 ? '#ffe2a214' : dark + '16';
    ctx.lineWidth = 1.25 + Math.sin(i);
    ctx.beginPath();
    ctx.moveTo(-114, y);
    ctx.bezierCurveTo(-51, y - 9, 20, y + 11, 116, y - 7);
    ctx.stroke();
  }
  ctx.restore();
  const edge = new Path2D(silhouettes[index]);
  ctx.save();
  ctx.scale(.93, .93);
  ctx.strokeStyle = '#fff2ca56';
  ctx.lineWidth = 2.2;
  ctx.stroke(edge);
  ctx.restore();
  ctx.translate(0, index === 3 ? 12 : 0);
  ctx.scale(1.08, 1.08);
  const icon = new Path2D(stamps[index]);
  ctx.fillStyle = '#fffbd5ae';
  ctx.translate(0, 3);
  ctx.fill(icon, 'evenodd');
  ctx.translate(0, -6);
  ctx.shadowColor = dark;
  ctx.shadowBlur = 6;
  ctx.fillStyle = dark;
  ctx.fill(icon, 'evenodd');
  ctx.shadowBlur = 0;
  ctx.translate(0, 3);
  const ink = ctx.createLinearGradient(0, -24, 0, 27);
  ink.addColorStop(0, dark);
  ink.addColorStop(.34, mid);
  ink.addColorStop(1, bright);
  ctx.fillStyle = ink;
  ctx.fill(icon, 'evenodd');
  const map = new T.CanvasTexture(canvas);
  map.flipY = false;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function block(index) {
  const model = new T.Group();
  const path = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${silhouettes[index]}"/></svg>`).paths[0];
  const shape = path.toShapes(true)[0];
  function layer(depth, bevel, z, material) {
    const mesh = new T.ExtrudeGeometry(shape, {
      depth, bevelSegments: 8, bevelThickness: bevel, bevelSize: bevel, curveSegments: 18,
    });
    const { position, uv } = mesh.attributes;
    for (let i = 0; i < position.count; i++)
      uv.setXY(i, .5 + position.getX(i) / 192, .5 + position.getY(i) / 192);
    const piece = new T.Mesh(mesh, material);
    piece.scale.y = -1;
    piece.position.set(0, index === 3 ? -6 : 0, z);
    model.add(piece);
  }
  const [, dark] = paints[index];
  layer(20, 6, -18, new T.MeshStandardMaterial({ color: dark, roughness: .65 }));
  layer(3, 8, 3, new T.MeshStandardMaterial({ map: glaze(index), roughness: .4 }));
  return model;
}

function windupKey() {
  const model = new T.Group();
  const gold = new T.MeshStandardMaterial({ color: 0xffc155, roughness: .3, metalness: .23 });
  const bronze = new T.MeshStandardMaterial({ color: 0x965020, roughness: .45 });
  function add(geom, material, x, y, z) {
    const mesh = new T.Mesh(geom, material);
    mesh.position.set(x, y, z);
    model.add(mesh);
    return mesh;
  }
  for (const x of [-34, 34]) {
    add(new T.TorusGeometry(33, 13, 20, 56), bronze, x, 23, -5);
    add(new T.TorusGeometry(33, 13, 20, 56), gold, x, 23, 4);
  }
  add(new T.CylinderGeometry(14, 16, 78, 32), gold, 0, -21, 0);
  for (const y of [-60, -42]) {
    add(new T.CylinderGeometry(32, 32, 9, 48), bronze, 0, y, 0);
    add(new T.TorusGeometry(26, 7, 14, 48), gold, 0, y + 3, 0).rotation.x = Math.PI / 2;
  }
  return model;
}

export function bakeEnamel() {
  const size = 160;
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(size * 3, size * 3);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-96, 96, 96, -96, .1, 800);
  camera.position.z = 400;
  const sun = new T.DirectionalLight(0xffefdc, 2.3);
  sun.position.set(-4, 6, 7);
  const edge = new T.DirectionalLight(0xffda9e, 3);
  edge.position.set(2, 4, -4);
  scene.add(sun, edge, new T.HemisphereLight(0xfffcff, 0xc3b2cd, 1.85));
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = size * 8;
  const ctx = atlas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  for (let row = 0; row < 6; row++) {
    const key = row === 5;
    const model = key ? windupKey() : block(row);
    scene.add(model);
    for (let f = 0; f < (key ? 24 : 8); f++) {
      if (key) model.rotation.set(-.22, f * Math.PI / 12, .17, 'ZXY');
      else model.rotation.set(-.31 + .11 * f, .225 * f, -.025 * f);
      renderer.render(scene, camera);
      ctx.drawImage(renderer.domElement, f % 8 * size, (row + (f >> 3)) * size, size, size);
    }
    scene.remove(model);
  }
  renderer.dispose();
  return atlas;
}
