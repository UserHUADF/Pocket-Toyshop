import type { Pos } from '../core/types';
import { discoAtlas } from './sprites';

type Context = CanvasRenderingContext2D;
const tau = 2 * Math.PI;
const colors = ['#ff6477', '#ffb347', '#fff38e', '#58edbf', '#5dc9ff', '#ab83ff'];
const clamp = (v: number) => Math.max(0, Math.min(1, v));

// 扩散半径和格子受击共用这一段时间，单位为毫秒。
export const waveTiming = { charge: 480, travel: 680, fade: 300 };

export type RainbowEffect = {
  origin: Pos;
  superMode: boolean;
  elapsed: number;
  duration: number;
} & (
  | { kind: 'wave'; reach: number }
  | { kind: 'cast'; volley?: boolean; color: string; rays: { pos: Pos; arrival: number }[] }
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

// 两侧交替弯曲的二次贝塞尔光束，白芯、彩色光梭和外晕共用一条轨迹。
function laser(ctx: Context, angle: number, length: number, index: number, age: number, cell: number, target: string): void {
  if (age < -180 || age >= 180 || length < .1) return;
  const start = colors[index % colors.length], end = colors[(index + 2) % colors.length];
  const head = 1 - clamp(-age / 180) ** 4;
  const tail = clamp((age + 55) / 170) ** 2;
  const bend = length * (index % 2 ? -.4 : .4);
  const y = (t: number) => bend * t * (1 - t);
  const alpha = ctx.globalAlpha;
  ctx.save();
  ctx.rotate(angle);
  if (tail < head) {
    // 截取曲线上的一段，光尾追上光头时不会弹成直线。
    const beam = ctx.createLinearGradient(tail * length, 0, head * length, 0);
    beam.addColorStop(0, start + '00');
    beam.addColorStop(.22, start);
    beam.addColorStop(.72, end);
    beam.addColorStop(.93, '#ffda77');
    beam.addColorStop(1, '#fffde5');
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tail * length, y(tail));
    ctx.quadraticCurveTo((tail + head) * length / 2, y(tail) + (head - tail) * bend * (.5 - tail), head * length, y(head));
    const opacity = alpha * (1 - clamp(age / 115));
    ctx.strokeStyle = target;
    ctx.globalAlpha = opacity * .36;
    ctx.lineWidth = 10 / cell;
    ctx.stroke();
    ctx.strokeStyle = beam;
    ctx.globalAlpha = opacity;
    ctx.lineWidth = 5 / cell;
    ctx.stroke();
    ctx.strokeStyle = '#fff5cf';
    ctx.globalAlpha = opacity * .92;
    ctx.lineWidth = 1.55 / cell;
    ctx.stroke();
  }
  const fade = clamp(age / 180);
  ctx.globalAlpha = alpha * (1 - fade) * clamp(head * 4);
  halo(ctx, head * length, y(head), .38 + .24 * head, end);
  glint(ctx, head * length, y(head), .19 + .13 * head);
  if (age >= 0) {
    const radius = .25 + .44 * (1 - (1 - fade) ** 2);
    ctx.lineWidth = .055 * (1 - fade) + .014;
    ctx.strokeStyle = '#ffdb87';
    halo(ctx, length, 0, radius * 1.28, '#ffc85b');
    ctx.beginPath();
    ctx.arc(length, 0, radius, 0, tau);
    ctx.stroke();
    glint(ctx, length + radius * .75, -radius * .66, .14);
  }
  ctx.restore();
}

// 合成时六粒彩光向内聚拢，落稳后球面保持静止。
export function drawRainbowShine(ctx: Context, age: number): void {
  const t = clamp(age / .55);
  if (t >= 1) return;
  const alpha = ctx.globalAlpha * Math.sin(t * Math.PI);
  ctx.globalAlpha = alpha * .35;
  halo(ctx, 0, 0, 1.15 - .3 * t, '#fff5df');
  ctx.globalAlpha = alpha;
  for (let i = 0; i < colors.length; i++) {
    const angle = i * tau / colors.length + 1.8 * (1 - (1 - t) ** 3);
    const radius = .45 + .68 * (1 - t) ** 2;
    const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
    halo(ctx, x, y, .21, colors[i]);
    glint(ctx, x, y, .105);
  }
}

// 分层绘制彩弧与细亮边，旋转时光斑沿弧线滑过。
function orbit(ctx: Context, radius: number, angle: number, width: number): void {
  ctx.save();
  ctx.rotate(angle);
  const arc = ctx.createLinearGradient(-radius, -.5 * radius, radius, .5 * radius);
  colors.forEach((color, i) => arc.addColorStop(i / (colors.length - 1), color));
  ctx.lineCap = 'round';
  ctx.strokeStyle = arc;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = i * tau / 3;
    ctx.moveTo(radius * Math.cos(a), radius * Math.sin(a));
    ctx.arc(0, 0, radius, a, a + 1.95);
  }
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * .24;
  ctx.lineWidth = width * 2.5;
  ctx.stroke();
  ctx.globalAlpha = alpha;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.globalAlpha = alpha * .85;
  ctx.strokeStyle = '#fffef0';
  ctx.lineWidth = width * .28;
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const a = i * tau / 3;
    const x = radius * Math.cos(a), y = radius * Math.sin(a);
    halo(ctx, x, y, width * 3, colors[i * 2]);
    glint(ctx, x, y, width * 1.8);
  }
  ctx.restore();
}

function drawWave(ctx: Context, ms: number, reach: number): void {
  const { charge, travel, fade } = waveTiming;
  if (ms < charge) {
    const t = ms / charge;
    ctx.globalAlpha = clamp(t * 4) * .82;
    for (let i = 0; i < 3; i++) {
      orbit(ctx, .78 + (1 - t) ** 2 * (.6 + i * .6), i * 2 + (i === 1 ? -1 : 1) * 4 * t, .062);
    }
    return;
  }
  const t = (ms - charge) / travel;
  const tail = clamp((ms - charge - travel) / fade);
  const radius = reach * (1 - (1 - clamp(t)) ** 3);
  ctx.globalAlpha = .85 * (1 - tail);
  orbit(ctx, radius + tail * .7, 4.2 * t, .135);
  const echo = reach * (1 - (1 - clamp(t - .12)) ** 3);
  if (echo > 0) {
    ctx.globalAlpha *= .55;
    orbit(ctx, echo * .89 + tail * .6, -3.5 * t, .086);
  }
}

// 原点在球心，长度均以一格为单位，旋转屏幕时仍对准落点。
export function drawRainbow(ctx: Context, fx: RainbowEffect, cell: number): void {
  const ms = fx.elapsed;
  const double = fx.kind === 'wave';
  const charge = clamp(ms / 480);
  const fade = clamp((ms - fx.duration + 300) / 300);
  const power = double ? 1.28 : fx.superMode ? 1.1 : 1;
  // 积分二次加速曲线，达到两圈/秒时连续切换为匀速旋转。
  const t = ms / 600;
  const turns = 1.2 * (t < 1 ? t ** 3 / 3 : t - 2 / 3);
  const spin = tau * turns;
  ctx.save();
  if (fx.kind === 'wave') {
    drawWave(ctx, ms, fx.reach);
  } else {
    fx.rays.forEach(({ pos, arrival }, i) => {
      const age = ms - arrival;
      if (age < -180 || age >= 180) return;
      const x = pos.c - fx.origin.c;
      const y = pos.r - fx.origin.r;
      laser(ctx, Math.atan2(y, x), Math.hypot(x, y), i, age, cell, fx.color);
    });
  }
  ctx.restore();

  if (fade >= 1) return;
  ctx.save();
  const lift = 1 - (1 - charge) ** 3;
  const release = fade * fade * (3 - 2 * fade);
  ctx.globalAlpha = (.25 + .5 * lift) * (1 - release);
  halo(ctx, 0, 0, 1.15 * power, fx.superMode ? '#ffbd68' : '#a499ff');
  const radius = power * (.69 + .66 * (1 - lift) + .2 * release);
  if (!double || ms >= waveTiming.charge) {
    ctx.globalAlpha = .88 * lift * (1 - release);
    orbit(ctx, radius, spin * .36, .052);
  }
  ctx.globalAlpha = 1 - release;
  const size = .94 * (1 + .18 * lift) * power * (1 - release);
  const frame = Math.floor(turns * 48) % 48;
  ctx.drawImage(discoAtlas, frame % 8 * 160, Math.floor(frame / 8) * 160, 160, 160,
    -size / 2, -size / 2, size, size);
  if (fade > 0) {
    const flash = Math.sin(fade * Math.PI);
    ctx.globalAlpha = flash * .86;
    halo(ctx, 0, 0, .96 * power, '#ffdb88');
    glint(ctx, 0, 0, .62 * flash * power);
  }
  ctx.restore();
}
