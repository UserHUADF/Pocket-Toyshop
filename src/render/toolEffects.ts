import type { Pos, ToolType } from '../core/types';
import { getSprite } from './sprites';

export interface ToolEffect {
  tool: ToolType;
  pos: Pos;
  end: Pos;
  progress: number;
  rebound: number;
}

/** 以格为单位，沿本次实际受击区域运动，随棋盘缩放。 */
export function drawToolEffect(ctx: CanvasRenderingContext2D, fx: ToolEffect): void {
  const { tool, pos, end, progress: t, rebound } = fx;
  const sprite = getSprite(`tool:${tool}`);
  ctx.translate(pos.c + .5, pos.r + .5);
  ctx.globalAlpha = Math.min(1, t * 6) * (1 - rebound * rebound);
  ctx.lineCap = 'round';

  if (tool === 'hammer') {
    // 绕握柄旋转，靠边时从棋盘内侧挥入。
    ctx.scale(pos.c === 0 ? -1 : 1, pos.r === 0 ? -1 : 1);
    ctx.translate(-1.12, -.04);
    ctx.rotate(.56 - (1 - t * t) * 1.05 - Math.sin(rebound * 2) * .38);
    ctx.drawImage(sprite, -.28, -1.37, 1.58, 1.58);
  } else if (tool === 'row') {
    const x = (end.c - pos.c + .9) * t - .45;
    ctx.globalAlpha *= Math.min(1, (1 - t) * 6);
    const paint = ctx.createLinearGradient(x - 3, 0, x, 0);
    paint.addColorStop(0, '#22968800');
    paint.addColorStop(.8, '#2dac9fbf');
    paint.addColorStop(1, '#61d5bc');
    ctx.fillStyle = paint;
    ctx.fillRect(-.5, -.36, x + .5, .72);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#005c6026' : '#d9fff49c';
      const width = Math.min(x + .5, .8 + (i * 7 % 5) * .24);
      ctx.fillRect(x - width, -.32 + .16 * i, width, .035);
    }
    ctx.translate(x, Math.sin(t * 22) * .025);
    ctx.drawImage(sprite, -.85, -.85, 1.7, 1.7);
  } else if (tool === 'column') {
    const y = (end.r - pos.r + .7) * t * t - .7;
    const trail = ctx.createLinearGradient(0, y - 2.3, 0, y);
    trail.addColorStop(0, '#f7b03e00');
    trail.addColorStop(1, '#ffe3a5c7');
    ctx.fillStyle = trail;
    ctx.fillRect(-.37, Math.max(-.5, y - 2.3), .74, Math.min(2.3, Math.max(0, y + .5)));
    ctx.translate(0, y - Math.sin(Math.PI * rebound) * .25);
    const squash = Math.sin(Math.PI * rebound * 2) * .1;
    ctx.scale(1 + squash, 1 - squash);
    ctx.drawImage(sprite, -.61, -.67, 1.22, 1.22);
  } else {
    const lift = Math.sin(Math.PI * t);
    const spin = t * Math.PI * 3;
    ctx.globalAlpha = Math.min(1, 2 * lift);
    for (let i = 0; i < 3; i++) {
      const angle = spin + i * Math.PI * 2 / 3;
      ctx.strokeStyle = ['#fff1bb', '#73decd', '#ffb568'][i];
      ctx.lineWidth = .09;
      ctx.beginPath();
      ctx.ellipse(0, .1, .95 + lift, .45 + lift * .6, -.25, angle, angle + 1.6);
      ctx.stroke();
    }
    ctx.translate(Math.cos(spin) * .17, -.16 * lift);
    ctx.rotate(-.32 + Math.sin(spin * 2) * .25);
    ctx.scale(.75 + lift * .25, .75 + lift * .25);
    ctx.drawImage(sprite, -.91, -.91, 1.82, 1.82);
  }
}
