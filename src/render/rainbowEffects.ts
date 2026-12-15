import type { Pos } from '../core/types';
import { discoAtlas } from './sprites';

type Context = CanvasRenderingContext2D;
const tau = 2 * Math.PI;
const colors = ['#ff6477', '#ffb347', '#fff38e', '#58edbf', '#5dc9ff', '#ab83ff'];
const clamp = (v: number) => Math.max(0, Math.min(1, v));

// 扩散半径和格子受击共用这一段时间，单位为毫秒。
export const waveTiming = { charge: 300, travel: 420, fade: 180 };

export type RainbowEffect = {
  origin: Pos;
  superMode: boolean;
  elapsed: number;
  duration: number;
} & (
  | { kind: 'wave'; reach: number }
  | { kind: 'cast'; color: string; rays: { pos: Pos; arrival: number }[] }
);

function halo(ctx: Context, x: number, y: number, radius: number, color: string): void {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, '#fffde9');
  light.addColorStop(.32, color + 'ab');
  light.addColorStop(1, color + '00');
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function glint(ctx: Context, x: number, y: number, size: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x, y, x + size * .8, y);
  ctx.quadraticCurveTo(x, y, x, y + size);
  ctx.quadraticCurveTo(x, y, x - size * .8, y);
  ctx.quadraticCurveTo(x, y, x, y - size);
  ctx.fillStyle = '#fffde6';
  ctx.fill();
}

// 激光沿直线从球面射出，光芯先到，彩色余辉再沿同一路径收起。
function laser(ctx: Context, angle: number, length: number, index: number, age: number, cell: number, target?: string): void {
  if (age < -100 || age > 60 || length < .1) return;
  const t = clamp(1 + age / 100);
  const tip = length * (1 - (1 - t) ** 1.5);
  const pulse = 1 - clamp(age / 60);
  const tail = length * clamp(age / 60);
  const start = colors[index % colors.length], end = target ?? colors[(index + 2) % colors.length];
  ctx.save();
  ctx.rotate(angle);
  const alpha = ctx.globalAlpha * pulse;
  const beam = ctx.createLinearGradient(0, 0, length, 0);
  beam.addColorStop(0, start);
  beam.addColorStop(.53, colors[(index + 1) % colors.length]);
  beam.addColorStop(1, end);
  ctx.fillStyle = beam;
  for (const width of [8, 4, 2]) {
    ctx.globalAlpha = alpha * (width === 8 ? .38 : .96);
    if (width === 2) ctx.fillStyle = '#ffffff';
    ctx.fillRect(tail, -width / (2 * cell), tip - tail, width / cell);
  }
  halo(ctx, tip, 0, .54, end);
  glint(ctx, tip, 0, .28);
  if (age >= 0) {
    ctx.strokeStyle = end;
    ctx.lineWidth = .055;
    ctx.beginPath();
    ctx.arc(length, 0, .34 + .28 * (1 - pulse), 0, tau);
    ctx.stroke();
    glint(ctx, length + .29, -.25, .17);
  }
  ctx.restore();
}

// 五连合成时星屑向球面收拢。
export function drawRainbowShine(ctx: Context, age: number): void {
  const t = clamp(age / .55);
  if (t < 1) {
    ctx.globalAlpha *= Math.sin(t * Math.PI);
    for (let i = 0; i < colors.length; i++) {
      const angle = i * tau / colors.length + t * 2.4;
      const radius = .45 + .8 * (1 - t) ** 2;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      halo(ctx, x, y, .27, colors[i]);
      glint(ctx, x, y, .15);
    }
  }
}

// 双球的八束光向外旋转，光圈与每个格子的受击时间共用相同的半径。
function drawWave(ctx: Context, radius: number, cell: number): void {
  if (radius <= 0) return;
  for (let i = 0; i < 8; i++) {
    laser(ctx, i * tau / 8 + radius * .45, radius, i, 0, cell);
  }
  const ring = ctx.createRadialGradient(0, 0, Math.max(0, radius - 3 / cell), 0, 0, radius + 3 / cell);
  ring.addColorStop(0, '#b377ff');
  ring.addColorStop(.5, '#fffdea');
  ring.addColorStop(1, '#80faff');
  ctx.globalAlpha *= .55;
  ctx.strokeStyle = ring;
  ctx.lineWidth = 6 / cell;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, tau);
  ctx.stroke();
}

// 原点在球心，长度均以一格为单位，旋转屏幕时仍对准落点。
export function drawRainbow(ctx: Context, fx: RainbowEffect, cell: number): void {
  const ms = fx.elapsed;
  const double = fx.kind === 'wave';
  const release = fx.duration - 185;
  const charge = clamp(ms / 180);
  const fade = clamp((ms - release) / 175);
  // 角速度从静止匀加速到每秒两圈，300ms 后保持峰值。
  const turns = ms < 300 ? ms * ms / 300000 : (ms - 150) / 500;
  const spin = tau * turns;
  const power = double ? 1.35 : fx.superMode ? 1.13 : 1;
  ctx.save();
  ctx.globalAlpha = clamp((fx.duration - ms) / 145);
  if (fx.kind === 'wave') {
    const radius = fx.reach * (ms - waveTiming.charge) / waveTiming.travel;
    drawWave(ctx, Math.min(fx.reach, radius), cell);
  } else {
    fx.rays.forEach(({ pos, arrival }, i) => {
      const x = pos.c - fx.origin.c;
      const y = pos.r - fx.origin.r;
      laser(ctx, Math.atan2(y, x), Math.hypot(x, y), i, ms - arrival, cell, fx.color);
    });
  }
  ctx.restore();

  if (fade >= 1) return;
  ctx.save();
  ctx.globalAlpha = (1 - fade) * (.2 + .8 * charge);
  halo(ctx, 0, 0, 1 + .2 * charge, fx.superMode ? '#ffba46' : '#9772ff');
  for (let i = 0; i < 18; i++) {
    const a = spin * .25 + i * tau / 18;
    const r = power * (1.3 - .49 * charge + .22 * Math.cos(i * 8 + spin) + fade * .85);
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    halo(ctx, x, y, .2, colors[i % colors.length]);
    glint(ctx, x, y, .09 + .05 * Math.sin(spin * 2 + i));
  }
  ctx.globalAlpha = 1 - fade;
  const back = 1 + 2.70158 * (charge - 1) ** 3 + 1.70158 * (charge - 1) ** 2;
  const size = .94 * (1 + .3 * back) * power * (1 - fade);
  const frame = Math.floor(turns * 48) % 48;
  ctx.drawImage(discoAtlas, frame % 8 * 160, Math.floor(frame / 8) * 160, 160, 160,
    -size / 2, -size / 2, size, size);
  if (fade > 0) {
    const flash = Math.sin(fade * Math.PI);
    halo(ctx, 0, 0, 1.15 * flash, '#ffbc47');
    glint(ctx, 0, 0, flash * power);
  }
  ctx.restore();
}
