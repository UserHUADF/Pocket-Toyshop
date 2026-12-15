import discoUrl from '../assets/disco.webp';
import flightUrl from '../assets/flight.webp';
import toysUrl from '../assets/toys.webp';
import { ColorId, DropType, PowerType } from '../core/types';

export type SpriteKey =
  | `animal:${ColorId}`
  | `power:${PowerType}`
  | `drop:${DropType}`
  | 'crate:3'
  | 'crate:2'
  | 'crate:1'
  | 'ice:2'
  | 'ice:1'
  | 'cloud:2'
  | 'cloud:1'
  | 'carpet'
  | 'ticket'
  | 'honey'
  | 'tool:hammer'
  | 'tool:row'
  | 'tool:column'
  | 'tool:shuffle'
  | 'icon:coin'
  | 'icon:star'
  | 'icon:streak';

const SPRITE_SIZE = 192;
const cache = new Map<SpriteKey, HTMLCanvasElement>();
const dataUrlCache = new Map<SpriteKey, string>();
const externalOverrides = new Map<SpriteKey, HTMLImageElement | HTMLCanvasElement>();

/** 预留外部图片热替换插槽，后续接入外部 WebP 图集时可直接替换任意图标 */
export function registerExternalSprite(
  key: SpriteKey,
  image: HTMLImageElement | HTMLCanvasElement,
): void {
  externalOverrides.set(key, image);
  dataUrlCache.delete(key);
}

export function getSprite(key: SpriteKey): HTMLCanvasElement | HTMLImageElement {
  const ext = externalOverrides.get(key);
  if (ext) return ext;
  let canvas = cache.get(key);
  if (!canvas) {
    canvas = bakeSprite(key);
    cache.set(key, canvas);
  }
  return canvas;
}

export function getSpriteDataUrl(key: SpriteKey): string {
  let url = dataUrlCache.get(key);
  if (!url) {
    const sprite = getSprite(key);
    if (sprite instanceof HTMLCanvasElement) {
      url = sprite.toDataURL('image/png');
    } else {
      const c = document.createElement('canvas');
      c.width = SPRITE_SIZE;
      c.height = SPRITE_SIZE;
      c.getContext('2d')!.drawImage(sprite, 0, 0, SPRITE_SIZE, SPRITE_SIZE);
      url = c.toDataURL('image/png');
    }
    dataUrlCache.set(key, url);
  }
  return url;
}

function makeCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = SPRITE_SIZE;
  c.height = SPRITE_SIZE;
  const ctx = c.getContext('2d')!;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return [c, ctx];
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawGlossHighlight(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  alpha = 0.65,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry));
  g.addColorStop(0, `rgba(255,255,255,${alpha})`);
  g.addColorStop(0.65, `rgba(255,255,255,${alpha * 0.4})`);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStarShape(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  points: number,
  outerR: number,
  innerR: number,
  rot = -Math.PI / 2,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 === 0 ? outerR : innerR;
    const angle = rot + (i * Math.PI) / points;
    const x = cx + Math.cos(angle) * rad;
    const y = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

// 棋面与斜边共用轮廓，中心浅印单独绘制。三角形以重心为原点。
const tiles = [
  {
    outline: 'M-47 -76H47Q79 -76 79 -44V44Q79 76 47 76H-47Q-79 76 -79 44V-44Q-79 -76 -47 -76Z',
    stamp: 'M-9 -13C-9 -32 9 -32 9 -13C27 -19 33 -2 15 5C26 20 11 31 0 16C-11 31 -26 20 -15 5C-33 -2 -27 -19 -9 -13ZM-6 0A6 6 0 1 0 6 0A6 6 0 1 0 -6 0Z',
    rim: '#f6b38a', light: '#e67459', mid: '#C8564C', shade: '#A4473E', depth: '#672927',
    glint: [-45, -62, -0.14],
  },
  {
    outline: 'M-33 -75H33Q45 -75 51 -64L84 -10Q90 0 84 10L51 64Q45 75 33 75H-33Q-45 75 -51 64L-84 10Q-90 0 -84 -10L-51 -64Q-45 -75 -33 -75Z',
    stamp: 'M-2 -28Q0 -32 2 -28L8 -18L19 -21Q23 -22 21 -18L18 -8L28 -2Q32 0 28 2L18 8L21 18Q23 22 19 21L8 18L2 28Q0 32 -2 28L-8 18L-19 21Q-23 22 -21 18L-18 8L-28 2Q-32 0 -28 -2L-18 -8L-21 -18Q-23 -22 -19 -21L-8 -18ZM-14 0A14 14 0 1 0 14 0A14 14 0 1 0 -14 0ZM-10 0A10 10 0 1 0 10 0A10 10 0 1 0 -10 0Z',
    rim: '#ffe2a2', light: '#f5c564', mid: '#E2AE52', shade: '#B98F43', depth: '#80461c',
    glint: [-51, -45, -1.03],
  },
  {
    outline: 'M-19 -72Q0 -90 19 -72L78 -17Q96 0 78 17L19 72Q0 90 -19 72L-78 17Q-96 0 -78 -17Z',
    stamp: 'M-23 12C-32 -19 -1 -23 28 -26C26 4 16 30 -14 20Q-2 5 13 -13Q-7 0 -23 12Z',
    rim: '#bfe5bf', light: '#76c2a1', mid: '#3E9A7F', shade: '#337E68', depth: '#194c45',
    glint: [-43, -41, -0.75],
  },
  {
    outline: 'M-21 -78Q0 -114 21 -78L81 20Q101 54 62 54H-62Q-101 54 -81 20Z',
    stamp: 'M0 -33C-5 -22 -25 -6 -25 6A25 24 0 0 0 25 6C25 -6 5 -22 0 -33Z',
    rim: '#b9d8e6', light: '#79acd1', mid: '#4A7FB6', shade: '#3D6895', depth: '#203b5f',
    glint: [-38, -41, -1.02],
  },
  {
    outline: 'M-82 0A82 80 0 1 0 82 0A82 80 0 1 0 -82 0Z',
    stamp: 'M5 -27C-10 -4 6 13 26 7A27 27 0 1 1 5 -27Z',
    rim: '#efc3cd', light: '#c68eaf', mid: '#9469A8', shade: '#79568A', depth: '#512e4f',
    glint: [-43, -51, -0.67],
  },
];

export function tileColor(id: ColorId): string {
  return tiles[id].mid;
}

function drawTile(ctx: CanvasRenderingContext2D, id: number): void {
  const { outline, stamp, rim, light, mid, shade, depth, glint } = tiles[id];
  const path = new Path2D(outline);
  ctx.save();
  ctx.translate(96, id === 3 ? 108 : 90);

  function layer(scale: number, y: number, fill: string | CanvasGradient, shape = path) {
    ctx.save();
    ctx.translate(0, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = fill;
    ctx.fill(shape, 'evenodd');
    ctx.restore();
  }

  // 下沿暗部为主色亮度的 82%，压印与木纹仍用深色。
  const side = ctx.createLinearGradient(-83, 0, 83, 0);
  side.addColorStop(0, mid);
  side.addColorStop(0.22, shade);
  side.addColorStop(0.55, mid);
  side.addColorStop(0.93, shade);
  ctx.save();
  ctx.shadowColor = '#071820aa';
  ctx.shadowOffsetY = 5;
  ctx.shadowBlur = 8;
  layer(1, 11, shade);
  ctx.restore();
  layer(1, 8, side);

  const bevel = ctx.createLinearGradient(-28, -69, 41, 66);
  bevel.addColorStop(0, rim);
  bevel.addColorStop(0.19, light);
  bevel.addColorStop(0.49, mid);
  bevel.addColorStop(0.87, shade);
  bevel.addColorStop(1, mid);
  layer(1, 0, bevel);

  const face = ctx.createRadialGradient(-29, -38, 2, 1, 4, 96);
  face.addColorStop(0, light);
  face.addColorStop(0.74, mid);
  face.addColorStop(1, shade);
  layer(0.88, -2, face);

  // 细木纹只烘焙在漆面内，避开压印和下沿。
  ctx.save();
  ctx.translate(0, -2);
  ctx.scale(0.88, 0.88);
  ctx.clip(path);
  ctx.rotate(-0.22);
  for (const y of [-57, -51, -37, 34, 46, 51, 65]) {
    ctx.beginPath();
    ctx.moveTo(-90, y);
    ctx.bezierCurveTo(-25, y - 13, 22, y + 12, 90, y - 2);
    ctx.strokeStyle = y % 2 ? '#fff0c916' : depth + '20';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
  drawGlossHighlight(ctx, glint[0], glint[1], 27, 9, glint[2], 0.28);

  // 短暗边在上，细亮边在下，让浅印沉入棋面。
  const icon = new Path2D(stamp);
  const mark = ctx.createLinearGradient(0, -36, 0, 72);
  mark.addColorStop(0, light);
  mark.addColorStop(1, rim);
  layer(1, -4.5, depth + '88', icon);
  layer(1, 0.5, '#fff1ce94', icon);
  layer(1, -2, mark, icon);
  ctx.restore();
}

// 木制道具图集和三维模型的透明动画帧。
const toys = new Image();
export const flightAtlas = new Image();
export const discoAtlas = new Image();

export async function loadToys(): Promise<void> {
  toys.src = toysUrl;
  flightAtlas.src = flightUrl;
  discoAtlas.src = discoUrl;
  await Promise.all([toys.decode(), flightAtlas.decode(), discoAtlas.decode()]);
}

function drawToy(ctx: CanvasRenderingContext2D, index: number): void {
  const size = SPRITE_SIZE;
  ctx.drawImage(toys, index % 3 * 240, Math.floor(index / 3) * 240, 240, 240, 0, 0, size, size);
}

/** 掉落收集物 1：星光瓶 */
function drawMilk(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.shadowColor = 'rgba(25, 65, 115, 0.38)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 8;

  // 瓶身轮廓
  ctx.beginPath();
  ctx.moveTo(76, 38);
  ctx.lineTo(116, 38);
  ctx.lineTo(118, 66);
  ctx.bezierCurveTo(138, 80, 144, 98, 144, 132);
  ctx.quadraticCurveTo(144, 170, 116, 172);
  ctx.lineTo(76, 172);
  ctx.quadraticCurveTo(48, 170, 48, 132);
  ctx.bezierCurveTo(48, 98, 54, 80, 74, 66);
  ctx.closePath();

  const glass = ctx.createLinearGradient(48, 40, 144, 170);
  glass.addColorStop(0, '#eef9ff');
  glass.addColorStop(0.5, '#ffffff');
  glass.addColorStop(1, '#cbe7fa');
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.strokeStyle = '#5389b8';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // 瓶内星光
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(56, 102);
  ctx.quadraticCurveTo(96, 110, 136, 102);
  ctx.lineTo(136, 132);
  ctx.quadraticCurveTo(136, 163, 114, 165);
  ctx.lineTo(78, 165);
  ctx.quadraticCurveTo(56, 163, 56, 132);
  ctx.closePath();
  const milk = ctx.createLinearGradient(56, 102, 136, 165);
  milk.addColorStop(0, '#70fffc');
  milk.addColorStop(0.65, '#547aff');
  milk.addColorStop(1, '#702ce5');
  ctx.fillStyle = milk;
  ctx.fill();

  drawStarShape(ctx, 96, 126, 5, 26, 14);
  ctx.fillStyle = '#ffed8a';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // 瓶塞
  ctx.beginPath();
  ctx.moveTo(68, 42);
  ctx.quadraticCurveTo(68, 18, 96, 18);
  ctx.quadraticCurveTo(124, 18, 124, 42);
  ctx.lineTo(130, 52);
  ctx.quadraticCurveTo(96, 60, 62, 52);
  ctx.closePath();
  ctx.fillStyle = '#7f6aff';
  ctx.fill();
  ctx.strokeStyle = '#8f1313';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // 金色绑带蝴蝶结
  ctx.strokeStyle = '#ffcb30';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(68, 49);
  ctx.quadraticCurveTo(96, 56, 124, 49);
  ctx.stroke();

  drawGlossHighlight(ctx, 68, 118, 8, 28, 0.08, 0.72);
}

/** 掉落收集物 2：金色大橡果 */
function drawAcorn(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.shadowColor = 'rgba(110, 62, 12, 0.4)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 8;

  // 温暖金棕果身
  ctx.beginPath();
  ctx.moveTo(46, 78);
  ctx.bezierCurveTo(42, 134, 68, 166, 96, 174);
  ctx.bezierCurveTo(124, 166, 150, 134, 146, 78);
  ctx.closePath();
  const nut = ctx.createRadialGradient(78, 102, 8, 96, 120, 68);
  nut.addColorStop(0, '#ffe47a');
  nut.addColorStop(0.45, '#eba028');
  nut.addColorStop(0.85, '#b86214');
  nut.addColorStop(1, '#7a3b08');
  ctx.fillStyle = nut;
  ctx.fill();
  ctx.strokeStyle = '#693207';
  ctx.lineWidth = 4;
  ctx.stroke();

  // 深棕色格纹橡果帽
  ctx.beginPath();
  ctx.moveTo(34, 82);
  ctx.bezierCurveTo(36, 36, 156, 36, 158, 82);
  ctx.quadraticCurveTo(96, 98, 34, 82);
  ctx.closePath();
  const cap = ctx.createLinearGradient(96, 38, 96, 94);
  cap.addColorStop(0, '#a8602c');
  cap.addColorStop(0.55, '#733c16');
  cap.addColorStop(1, '#4a240b');
  ctx.fillStyle = cap;
  ctx.fill();
  ctx.strokeStyle = '#3d1c07';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // 果柄与绿叶
  ctx.beginPath();
  ctx.moveTo(96, 46);
  ctx.quadraticCurveTo(96, 22, 112, 16);
  ctx.strokeStyle = '#5c2f10';
  ctx.lineWidth = 9;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(100, 36);
  ctx.bezierCurveTo(124, 16, 156, 28, 142, 50);
  ctx.bezierCurveTo(126, 56, 108, 48, 100, 36);
  ctx.fillStyle = '#5fd138';
  ctx.fill();
  ctx.strokeStyle = '#20751c';
  ctx.lineWidth = 3;
  ctx.stroke();

  drawGlossHighlight(ctx, 74, 112, 14, 22, -0.25, 0.62);
}

/** 欧美农场板条木箱（hp = 3 完整 / 2 裂纹 / 1 濒碎） */
function drawCrate(ctx: CanvasRenderingContext2D, hp: 1 | 2 | 3): void {
  const pad = 16;
  const s = SPRITE_SIZE - pad * 2;

  ctx.save();
  ctx.shadowColor = 'rgba(72, 38, 10, 0.42)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 6;

  // 木箱底板
  roundRectPath(ctx, pad, pad, s, s, 20);
  const bg = ctx.createLinearGradient(pad, pad, pad, pad + s);
  bg.addColorStop(0, hp === 1 ? '#b87a42' : '#e0a458');
  bg.addColorStop(0.5, hp === 1 ? '#8f592a' : '#c7833a');
  bg.addColorStop(1, '#7d4b1e');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = '#5c3412';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();

  // 刨光的木板，侧边留出压暗的接缝。
  ctx.save();
  roundRectPath(ctx, pad + 15, pad + 15, s - 30, s - 30, 10);
  ctx.clip();
  for (let i = 0; i < 4; i++) {
    const y = 30 + i * 33;
    const wood = ctx.createLinearGradient(0, y, 0, y + 33);
    wood.addColorStop(0, '#ffd294');
    wood.addColorStop(.14, hp === 1 ? '#d49559' : '#e8a45b');
    wood.addColorStop(.84, hp === 1 ? '#a26239' : '#bb703b');
    wood.addColorStop(1, '#713e24');
    ctx.fillStyle = wood;
    ctx.fillRect(30, y, 132, 33);
    ctx.strokeStyle = '#8c461c44';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(30, y + 18);
    ctx.bezierCurveTo(48 + i * 16, y + 4, 76 + i * 14, y + 27, 162, y + 13);
    ctx.stroke();
  }

  // 每打掉一层，斜撑少一根。最后只剩裂开的底板。
  for (let i = 1; i < hp; i++) {
    ctx.save();
    ctx.translate(96, 96);
    ctx.rotate((i === 1 ? -1 : 1) * Math.PI / 4);
    const brace = ctx.createLinearGradient(-16, 0, 16, 0);
    brace.addColorStop(0, '#ffe3a0');
    brace.addColorStop(.18, '#f9c579');
    brace.addColorStop(.85, '#dd9347');
    brace.addColorStop(1, '#ad5926');
    ctx.shadowColor = '#51241099';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 5;
    ctx.strokeStyle = '#87431e';
    ctx.lineWidth = 6;
    ctx.strokeRect(-16, -96, 32, 192);
    ctx.fillStyle = brace;
    ctx.fillRect(-16, -96, 32, 192);
    ctx.restore();
  }
  ctx.restore();

  const rim = ctx.createLinearGradient(0, pad, 0, pad + s);
  rim.addColorStop(0, '#fff1b8');
  rim.addColorStop(.2, '#f7c070');
  rim.addColorStop(.85, '#dc8a44');
  rim.addColorStop(1, '#b16331');
  ctx.strokeStyle = rim;
  ctx.lineWidth = 14;
  roundRectPath(ctx, pad + 9, pad + 9, s - 18, s - 18, 14);
  ctx.stroke();
  ctx.strokeStyle = '#88461e';
  ctx.lineWidth = 4;
  roundRectPath(ctx, pad + 17, pad + 17, s - 34, s - 34, 10);
  ctx.stroke();

  // 四角银灰铁钉
  const nails = [
    [pad + 14, pad + 14],
    [pad + s - 14, pad + 14],
    [pad + 14, pad + s - 14],
    [pad + s - 14, pad + s - 14],
  ];
  for (const [nx, ny] of nails) {
    ctx.fillStyle = '#6b7580';
    ctx.beginPath();
    ctx.arc(nx, ny, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dce6f0';
    ctx.beginPath();
    ctx.arc(nx - 1.5, ny - 1.5, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  if (hp === 1) {
    ctx.beginPath();
    ctx.moveTo(74, 33);
    ctx.lineTo(103, 71);
    ctx.lineTo(79, 102);
    ctx.lineTo(114, 128);
    ctx.lineTo(103, 159);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffe0a0';
    ctx.lineWidth = 11;
    ctx.stroke();
    ctx.strokeStyle = '#6b311c';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.restore();
  }
}

/** 晶莹冰晶覆罩（罩在动物上方，中心高透亮绝不遮挡识别） */
function drawIce(ctx: CanvasRenderingContext2D, hp: 1 | 2): void {
  const pad = 10;
  const s = SPRITE_SIZE - pad * 2;

  ctx.save();
  roundRectPath(ctx, pad, pad, s, s, 26);
  const g = ctx.createRadialGradient(96, 96, 26, 96, 96, 96);
  g.addColorStop(0, hp === 2 ? 'rgba(182, 242, 255, 0.22)' : 'rgba(182, 242, 255, 0.12)');
  g.addColorStop(0.68, hp === 2 ? 'rgba(116, 218, 255, 0.52)' : 'rgba(116, 218, 255, 0.34)');
  g.addColorStop(1, hp === 2 ? 'rgba(42, 165, 242, 0.85)' : 'rgba(56, 175, 242, 0.68)');
  ctx.fillStyle = g;
  ctx.fill();

  // 厚实晶莹冰框描边
  ctx.strokeStyle = hp === 2 ? 'rgba(235, 252, 255, 0.95)' : 'rgba(225, 248, 255, 0.82)';
  ctx.lineWidth = hp === 2 ? 12 : 7;
  ctx.stroke();

  ctx.strokeStyle = '#2b9be0';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // 左上与右下斜切冰晶反光条
  ctx.beginPath();
  ctx.moveTo(28, 66);
  ctx.lineTo(66, 28);
  ctx.moveTo(126, 164);
  ctx.lineTo(164, 126);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 8;
  ctx.stroke();

  if (hp === 1) {
    // 冰裂纹
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(22, 42);
    ctx.lineTo(54, 68);
    ctx.lineTo(42, 92);
    ctx.moveTo(170, 144);
    ctx.lineTo(138, 124);
    ctx.lineTo(150, 98);
    ctx.stroke();
  }
  ctx.restore();
}

/** 绵密白云奶泡障碍块 */
function drawCloudBlocker(ctx: CanvasRenderingContext2D, hp: 1 | 2): void {
  ctx.save();
  ctx.shadowColor = 'rgba(65, 118, 178, 0.35)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 7;

  const puffs: Array<[number, number, number]> =
    hp === 2
      ? [
          [60, 116, 36],
          [132, 116, 36],
          [96, 124, 42],
          [66, 78, 38],
          [126, 78, 38],
          [96, 68, 42],
        ]
      : [
          [68, 108, 30],
          [124, 108, 30],
          [96, 94, 34],
        ];

  for (const [x, y, r] of puffs) {
    const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, 4, x, y, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.7, '#eef8ff');
    g.addColorStop(1, '#bdddf5');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9ac4e6';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();
}

/** 浅色枫木地板，棋盘、目标和工坊共用同一张底图。 */
function drawCarpet(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  roundRectPath(ctx, 3, 3, 186, 186, 17);
  ctx.fillStyle = '#EAD7B3';
  ctx.fill();
  ctx.clip();

  // 标准 46px 格内的铺板宽 44px，接缝显示为 1px。
  const seam = SPRITE_SIZE / 44;
  for (const [row, joint] of [63, 134, 79].entries()) {
    const y = row * 64;
    ctx.fillStyle = '#b5632c16';
    ctx.fillRect(joint, y, row === 1 ? SPRITE_SIZE - joint : -joint, 64);
    ctx.fillStyle = '#C4A273';
    if (row) ctx.fillRect(0, y - seam / 2, SPRITE_SIZE, seam);
    ctx.fillRect(joint - seam / 2, y, seam, 64);
    ctx.fillStyle = '#ffefc6';
    ctx.fillRect(joint + seam / 2, y + seam / 2, 3, 64 - seam);
  }

  // 棋子会挡住板心，保留侧边的细木纹和两处结疤。
  const grain = new Path2D(
    'M0 19Q23 13 54 19M0 48C21 53 27 33 63 42M0 35Q19 35 32 29' +
    'M76 19C111 31 117 8 147 19S166 28 192 20M69 42C111 48 118 16 149 35S173 34 192 37' +
    'M0 77C46 90 84 61 125 85M0 94Q22 86 45 93M34 111Q102 84 134 102' +
    'M136 78Q160 87 192 82M149 112Q162 98 192 99' +
    'M0 145C24 150 36 123 77 144M0 157C22 169 32 132 69 152M10 176Q47 154 75 163' +
    'M89 145Q143 154 192 144M139 162C162 154 171 164 192 154M88 173Q113 161 133 172',
  );
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#99532447';
  ctx.stroke(grain);
  ctx.translate(0, 2.5);
  ctx.strokeStyle = '#fff7da8c';
  ctx.stroke(grain);
  ctx.translate(0, -2.5);
  ctx.fillStyle = '#a8572a50';
  ctx.fill(new Path2D(
    'M111 31Q130 12 150 29Q130 24 111 31ZM119 30Q130 25 138 30Q128 34 119 30Z' +
    'M27 162Q42 141 61 152Q49 149 27 162ZM34 162Q47 150 55 156Q51 160 34 162Z' +
    'M138 95Q167 86 189 90Q164 91 138 95ZM7 23Q37 18 58 31Q39 24 7 23Z',
  ));

  const sheen = ctx.createLinearGradient(14, 8, 130, 170);
  sheen.addColorStop(0, '#fffbdf38');
  sheen.addColorStop(.6, '#fff5d600');
  sheen.addColorStop(1, '#a95d2014');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  ctx.strokeStyle = '#C4A273';
  ctx.lineWidth = seam * 2;
  ctx.stroke();
  ctx.restore();
}

/** 金色粘稠蔓延蜂蜜块 */
function drawHoney(ctx: CanvasRenderingContext2D): void {
  const pad = 16;
  const s = SPRITE_SIZE - pad * 2;
  ctx.save();
  ctx.shadowColor = 'rgba(155, 76, 0, 0.42)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 6;

  roundRectPath(ctx, pad, pad, s, s, 32);
  const g = ctx.createRadialGradient(74, 68, 10, 96, 100, 92);
  g.addColorStop(0, '#E7A23E');
  g.addColorStop(0.78, '#E7A23E');
  g.addColorStop(1, '#ad4c00');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#994000';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  // 淡淡六边形蜂巢暗纹
  ctx.strokeStyle = 'rgba(150, 58, 0, 0.22)';
  ctx.lineWidth = 3;
  for (const [hx, hy] of [
    [72, 82],
    [118, 82],
    [95, 118],
  ]) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 + Math.PI / 6;
      const x = hx + Math.cos(a) * 20;
      const y = hy + Math.sin(a) * 20;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  drawGlossHighlight(ctx, 64, 58, 22, 12, -0.45, 0.35);
  drawGlossHighlight(ctx, 134, 132, 12, 8, -0.3, 0.35);
}

function drawCoin(ctx: CanvasRenderingContext2D): void {
  const cx = 96;
  const cy = 96;
  ctx.save();
  ctx.shadowColor = 'rgba(145, 78, 0, 0.4)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 7;

  const rim = ctx.createLinearGradient(30, 30, 162, 162);
  rim.addColorStop(0, '#fff799');
  rim.addColorStop(0.5, '#ffba1a');
  rim.addColorStop(1, '#c46a00');
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(cx, cy, 68, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#994e00';
  ctx.lineWidth = 5;
  ctx.stroke();

  const inner = ctx.createRadialGradient(80, 76, 8, cx, cy, 56);
  inner.addColorStop(0, '#ffe866');
  inner.addColorStop(0.65, '#f7a40a');
  inner.addColorStop(1, '#cf7400');
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffef99';
  ctx.lineWidth = 4;
  ctx.stroke();

  drawStarShape(ctx, cx, cy, 5, 32, 15);
  ctx.fillStyle = '#fff5a8';
  ctx.fill();
  ctx.strokeStyle = '#b55e00';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function drawStarIcon(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  // 圆角星的厚边、亮面和上沿反光在所有尺寸共用。
  const star = new Path2D('M85 21Q96 2 107 21L127 59L170 66Q192 70 175 87L145 116L151 157Q154 179 134 169L96 150L58 169Q38 179 41 157L47 116L17 87Q0 70 22 66L65 59Z');
  ctx.lineJoin = 'round';
  ctx.lineWidth = 6;
  ctx.translate(0, 8);
  ctx.fillStyle = '#bc5d16';
  ctx.strokeStyle = '#94471b';
  ctx.stroke(star);
  ctx.fill(star);
  ctx.translate(0, -8);
  const g = ctx.createLinearGradient(74, 12, 110, 164);
  g.addColorStop(0, '#fff994');
  g.addColorStop(.46, '#ffd453');
  g.addColorStop(1, '#f39116');
  ctx.fillStyle = g;
  ctx.strokeStyle = '#de811c';
  ctx.stroke(star);
  ctx.fill(star);
  ctx.clip(star);
  ctx.strokeStyle = '#fff7b98f';
  ctx.lineWidth = 11;
  ctx.stroke(star);
  ctx.fillStyle = '#fff9b05e';
  ctx.fill(new Path2D('M0 0H192V58Q127 66 88 95Q49 121 0 108Z'));
  ctx.restore();
  drawGlossHighlight(ctx, 81, 52, 25, 8, -1.04, .92);
}

function drawBundle(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.translate(94, 107);
  ctx.rotate(.2);
  const spark = new Path2D('M0 -46Q-6 -90 37 -78');
  ctx.lineWidth = 13;
  ctx.strokeStyle = '#733331';
  ctx.stroke(spark);
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#ffbd50';
  ctx.stroke(spark);

  for (const x of [-44, 44, 0]) {
    const top = x ? -57 : -64;
    const paint = ctx.createLinearGradient(x - 25, 0, x + 25, 0);
    paint.addColorStop(0, '#b42b30');
    paint.addColorStop(.24, '#ff6750');
    paint.addColorStop(.57, '#D9463E');
    paint.addColorStop(1, '#8d2031');
    roundRectPath(ctx, x - 25, top, 50, 124, 17);
    ctx.fillStyle = paint;
    ctx.strokeStyle = '#832135';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, top + 11, 22, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#ff8870';
    ctx.fill();
    ctx.strokeStyle = '#f04b3d';
    ctx.lineWidth = 3;
    ctx.stroke();
    drawGlossHighlight(ctx, x - 10, top + 9, 9, 3, -.13, .64);
  }

  const band = ctx.createLinearGradient(-72, 0, 72, 0);
  band.addColorStop(0, '#ad501d');
  band.addColorStop(.25, '#ffdc76');
  band.addColorStop(.64, '#D39A3A');
  band.addColorStop(1, '#b55521');
  const bandHeight = SPRITE_SIZE * .24;
  const bandTop = 8 - bandHeight / 2;
  roundRectPath(ctx, -72, bandTop, 144, bandHeight, 12);
  ctx.strokeStyle = '#8e3021';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = band;
  ctx.fill();
  ctx.strokeStyle = '#fff1ac';
  ctx.lineWidth = 3;
  ctx.stroke(new Path2D(`M-61 ${bandTop + 3}H60`));
  drawStarShape(ctx, 0, 8, 5, 27, 14);
  ctx.strokeStyle = '#b14a1c';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fillStyle = '#fff5c9';
  ctx.fill();
  ctx.restore();

  drawStarShape(ctx, 148, 34, 6, 28, 13, -1.36);
  ctx.fillStyle = '#ffc339';
  ctx.strokeStyle = '#dd7125';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fill();
  drawStarShape(ctx, 148, 34, 6, 17, 8, -1.36);
  ctx.fillStyle = '#fffbe3';
  ctx.fill();
}

function drawStreakCrown(ctx: CanvasRenderingContext2D): void {
  // 火焰光晕
  const flame = ctx.createRadialGradient(96, 102, 14, 96, 96, 82);
  flame.addColorStop(0, '#fff580');
  flame.addColorStop(0.45, '#ff8014');
  flame.addColorStop(0.8, 'rgba(235, 36, 36, 0.55)');
  flame.addColorStop(1, 'rgba(235, 36, 36, 0)');
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.arc(96, 96, 82, 0, Math.PI * 2);
  ctx.fill();

  // 金色皇冠
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(42, 138);
  ctx.lineTo(30, 68);
  ctx.lineTo(66, 94);
  ctx.lineTo(96, 46);
  ctx.lineTo(126, 94);
  ctx.lineTo(162, 68);
  ctx.lineTo(150, 138);
  ctx.closePath();
  const g = ctx.createLinearGradient(96, 46, 96, 138);
  g.addColorStop(0, '#fff794');
  g.addColorStop(0.5, '#ffbe1a');
  g.addColorStop(1, '#cf6f00');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#7d3a00';
  ctx.lineWidth = 5;
  ctx.stroke();

  // 红宝石装饰
  ctx.fillStyle = '#ff2e4c';
  ctx.beginPath();
  ctx.arc(96, 108, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff4b8';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function bakeSprite(key: SpriteKey): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas();
  switch (key) {
    case 'animal:0':
    case 'animal:1':
    case 'animal:2':
    case 'animal:3':
    case 'animal:4':
      drawTile(ctx, Number(key.slice(-1)));
      break;
    case 'power:rocket_h':
    case 'power:rocket_v':
      if (key === 'power:rocket_v') {
        ctx.translate(0, SPRITE_SIZE);
        ctx.rotate(-Math.PI / 2);
      }
      drawToy(ctx, 4);
      break;
    case 'power:copter':
      ctx.drawImage(flightAtlas, 0, 0, 160, 160, 0, 0, SPRITE_SIZE, SPRITE_SIZE);
      break;
    case 'power:bomb':
      drawBundle(ctx);
      break;
    case 'power:rainbow':
    case 'power:super_rainbow':
      if (key === 'power:super_rainbow') {
        ctx.strokeStyle = '#ffda74';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(96, 96, 90, 0, Math.PI * 2);
        ctx.stroke();
        ctx.translate(11, 11);
        ctx.scale(.885, .885);
      }
      ctx.drawImage(discoAtlas, 0, 0, 160, 160, 0, 0, SPRITE_SIZE, SPRITE_SIZE);
      if (key === 'power:super_rainbow') {
        drawStarShape(ctx, 154, 154, 5, 35, 19);
        ctx.fillStyle = '#fff4b7';
        ctx.fill();
        ctx.strokeStyle = '#b96a28';
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      break;
    case 'ticket':
      drawToy(ctx, 8);
      break;
    case 'drop:milk':
      drawMilk(ctx);
      break;
    case 'drop:acorn':
      drawAcorn(ctx);
      break;
    case 'crate:3':
      drawCrate(ctx, 3);
      break;
    case 'crate:2':
      drawCrate(ctx, 2);
      break;
    case 'crate:1':
      drawCrate(ctx, 1);
      break;
    case 'ice:2':
      drawIce(ctx, 2);
      break;
    case 'ice:1':
      drawIce(ctx, 1);
      break;
    case 'cloud:2':
      drawCloudBlocker(ctx, 2);
      break;
    case 'cloud:1':
      drawCloudBlocker(ctx, 1);
      break;
    case 'carpet':
      drawCarpet(ctx);
      break;
    case 'honey':
      drawHoney(ctx);
      break;
    case 'tool:hammer':
      drawToy(ctx, 0);
      break;
    case 'tool:row':
    case 'tool:column':
      drawToy(ctx, key === 'tool:row' ? 1 : 2);
      break;
    case 'tool:shuffle':
      drawToy(ctx, 3);
      break;
    case 'icon:coin':
      drawCoin(ctx);
      break;
    case 'icon:star':
      drawStarIcon(ctx);
      break;
    case 'icon:streak':
      drawStreakCrown(ctx);
      break;
  }
  return canvas;
}
