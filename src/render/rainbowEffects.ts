import type { Pos } from '../core/types';
import { getSprite } from './sprites';

type Context = CanvasRenderingContext2D;
const tau = 2 * Math.PI;
const colors = ['#ff6477', '#ffb347', '#fff38e', '#58edbf', '#5dc9ff', '#ab83ff'];
const clamp = (v: number) => Math.max(0, Math.min(1, v));

// 扩散半径和格子受击共用这一段时间，单位为毫秒。
export const waveTiming = { charge: 290, travel: 860, fade: 180 };

export type RainbowEffect = {
  origin: Pos;
  superMode: boolean;
  elapsed: number;
  duration: number;
} & (
  | { kind: 'wave'; reach: number }
  | { kind: 'cast'; rays: { pos: Pos; arrival: number }[] }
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

// 各色带沿同一条抛物线飞行，尾巴随飞星前进收窄，抵达后从后往前消散。
function drawRibbon(ctx: Context, x: number, y: number, index: number, age: number, flight: number): void {
  const t = clamp(1 + age / flight);
  const length = Math.hypot(x, y);
  const tail = Math.max(0, 1 + (age - 148) / flight, t - 2.6 / length);
  const bow = Math.min(.78, length * .19) * (index % 2 ? 1 : -1);
  const curve = (u: number) => 4 * bow * u * (1 - u);
  const head = length * t;
  const top = curve(t);
  ctx.save();
  ctx.rotate(Math.atan2(y, x));
  if (tail < t) {
    const width = Math.min(.28, length * .16) * Math.min(1, (t - tail) * 4);
    const base = curve(tail);
    const mid = (tail + t) * length / 2;
    const control = base + 2 * bow * (1 - 2 * tail) * (t - tail);
    for (let i = 0; i < colors.length; i++) {
      const edge = width * (i / colors.length - .5);
      const next = edge + width / colors.length + .012;
      ctx.fillStyle = colors[i];
      ctx.beginPath();
      ctx.moveTo(tail * length, base);
      ctx.quadraticCurveTo(mid, control + edge * 1.25, head, top + edge * .62);
      ctx.lineTo(head, top + next * .62);
      ctx.quadraticCurveTo(mid, control + next * 1.25, tail * length, base);
      ctx.fill();
    }
    for (let j = 1; j <= 3; j++) {
      const u = t - (t - tail) * j / 4;
      glint(ctx, length * u, curve(u) + Math.sin(index + j * 4) * .19, .035 + .05 * t);
    }
  }
  const pulse = clamp(1 - Math.max(0, age) / 200);
  if (pulse > 0) {
    halo(ctx, head, top, .52 * pulse, '#ffcf64');
    glint(ctx, head, top, .27 * pulse);
  }
  if (age > 0) {
    const angle = age * .005 + index * 2.4;
    glint(ctx, length + .39 * Math.cos(angle), .39 * Math.sin(angle), .095 + .1 * pulse);
  }
  ctx.restore();
}

// 五连合成时星屑向球面收拢，待机时仅让漆面偶尔闪光。
export function drawRainbowShine(ctx: Context, age: number, phase: number): void {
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
  } else {
    const pulse = Math.max(0, Math.cos(phase)) ** 12;
    if (pulse > .01) glint(ctx, -.23, -.27, .13 * pulse);
  }
}

function drawWave(ctx: Context, radius: number): void {
  const width = Math.min(radius, .96);
  const ring = ctx.createRadialGradient(0, 0, radius - width, 0, 0, radius + .13);
  ring.addColorStop(0, '#edbfff00');
  colors.forEach((color, i) => ring.addColorStop(.18 + .63 * (1 - i / (colors.length - 1)), color + 'de'));
  ring.addColorStop(.88, '#fff8cb');
  ring.addColorStop(1, '#fff4b400');
  ctx.fillStyle = ring;
  ctx.fillRect(-radius - .13, -radius - .13, 2 * radius + .26, 2 * radius + .26);

  // 光浪内侧散开一圈旋转的彩色星屑，外沿始终贴着当前受击的格子。
  ctx.globalAlpha *= clamp(radius / 1.6);
  for (let i = 0; i < 42; i++) {
    const a = i * tau / 42 + radius * .13;
    const r = radius * (.81 + .18 * Math.sin(i * 17));
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    const size = .13 + .09 * Math.sin(i * 3 + radius * 4);
    halo(ctx, x, y, size * 1.9, colors[i % colors.length]);
    glint(ctx, x, y, size);
    if (i % 3 === 0) glint(ctx, x * .52, y * .52, .52 * size);
  }
}

// 原点在球心，长度均以一格为单位，旋转屏幕时仍对准落点。
export function drawRainbow(ctx: Context, fx: RainbowEffect, time: number): void {
  const ms = fx.elapsed;
  const double = fx.kind === 'wave';
  const release = double ? waveTiming.charge : fx.duration - 165;
  const charge = clamp(ms / (double ? waveTiming.charge : 285));
  const fade = clamp((ms - release) / 175);
  const spin = ms * .005 + charge * charge * 1.9;
  const power = double ? 1.35 : fx.superMode ? 1.13 : 1;
  ctx.save();
  ctx.globalAlpha = clamp((fx.duration - ms) / 145);
  if (fx.kind === 'wave') {
    const radius = fx.reach * (ms - waveTiming.charge) / waveTiming.travel;
    if (radius > 0) drawWave(ctx, radius);
  } else {
    fx.rays.forEach(({ pos, arrival }, i) => {
      const x = pos.c - fx.origin.c;
      const y = pos.r - fx.origin.r;
      const flight = Math.min(330, 185 + Math.hypot(x, y) * 28);
      const age = ms - arrival;
      if (age > -flight && (x || y)) drawRibbon(ctx, x, y, i, age, flight);
    });
  }
  ctx.restore();

  if (fade >= 1) return;
  ctx.save();
  ctx.globalAlpha = (1 - fade) * (.2 + .8 * charge);
  halo(ctx, 0, 0, (1.24 + .48 * charge + fade) * power, '#ffcf67');
  for (let i = 0; i < 18; i++) {
    const a = spin * .25 + i * tau / 18;
    const r = power * (1.3 - .49 * charge + .22 * Math.cos(i * 8 + spin) + fade * .85);
    const x = r * Math.cos(a);
    const y = r * Math.sin(a);
    halo(ctx, x, y, .2, colors[i % colors.length]);
    glint(ctx, x, y, .09 + .05 * Math.sin(spin * 2 + i));
  }
  ctx.globalAlpha = 1 - fade;
  const size = (.94 + .46 * Math.sin(charge * Math.PI * .68)) * power * (1 - fade);
  const angle = time * (fx.superMode ? 1.5 : .7) + spin;
  ctx.rotate(angle);
  const sprite = getSprite(fx.superMode ? 'power:super_rainbow' : 'power:rainbow');
  ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
  ctx.rotate(-angle);
  glint(ctx, -.21 * size, -.26 * size, size * .16);
  if (fade > 0) {
    const flash = Math.sin(fade * Math.PI);
    halo(ctx, 0, 0, 1.15 * flash, '#ffbc47');
    glint(ctx, 0, 0, flash * power);
  }
  ctx.restore();
}
