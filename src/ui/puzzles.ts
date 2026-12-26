import type { BoardState, Pos } from '../core/types';
import { performSwap, performTurn } from '../core/engine';
import { puzzleCount, puzzleNames, puzzleSteps, startPuzzle } from '../levels/clockwork';
import { getSprite, getSpriteDataUrl } from '../render/sprites';

export interface PuzzleMove { a: Pos; b?: Pos }

function drawMini(ctx: CanvasRenderingContext2D, state: BoardState, move?: PuzzleMove, t = 0): void {
  // 一个单位是一格。转动和交换都使用本次操作前的棋子与位置。
  ctx.clearRect(0, 0, state.cols, state.rows);
  for (const row of state.grid) for (const { r, c, active, piece } of row) {
    if (!active) continue;
    const icon = piece?.kind === 'animal' ? getSprite(`animal:${piece.color}`) :
      piece?.kind === 'power' ? getSprite(`power:${piece.power}`) : getSprite('crate:1');
    let x = c, y = r;
    if (move) {
      const { a, b } = move;
      const dx = c - a.c - .5, dy = r - a.r - .5;
      if (!b && Math.abs(dx) < 1 && Math.abs(dy) < 1) {
        const rad = t * Math.PI / 2;
        x = a.c + .5 + dx * Math.cos(rad) - dy * Math.sin(rad);
        y = a.r + .5 + dy * Math.cos(rad) + dx * Math.sin(rad);
      } else if (b && ((a.r === r && a.c === c) || (b.r === r && b.c === c))) {
        x += (a.c + b.c - 2 * c) * t;
        y += (a.r + b.r - 2 * r) * t;
      } else ctx.globalAlpha = .55;
    }
    ctx.drawImage(icon, x, y, 1, 1);
    ctx.globalAlpha = 1;
  }
  if (!move) for (const { r, c } of state.level.dials!) {
    ctx.strokeStyle = '#ffdf80';
    ctx.lineWidth = .1;
    ctx.beginPath();
    ctx.roundRect(c, r, 2, 2, .3);
    ctx.stroke();
    ctx.drawImage(getSprite('icon:key'), c + .65, r + .65, .7, .7);
  }
}

function drawArrow(ctx: CanvasRenderingContext2D, { a, b }: PuzzleMove, label?: string): void {
  ctx.save();
  ctx.translate(a.c + (b ? .5 : 1), a.r + (b ? .5 : 1));
  if (b) ctx.rotate(Math.atan2(b.r - a.r, b.c - a.c));
  ctx.lineWidth = .118;
  ctx.lineCap = 'round';
  ctx.strokeStyle = b ? '#84fff4' : '#ffe78a';
  ctx.fillStyle = ctx.strokeStyle;
  ctx.beginPath();
  if (b) { ctx.moveTo(.08, 0); ctx.lineTo(.76, 0); }
  else ctx.arc(0, 0, 1.04, .45, Math.PI * 2 - .15);
  ctx.stroke();
  ctx.beginPath();
  if (b) { ctx.moveTo(.56, -.22); ctx.lineTo(1.04, 0); ctx.lineTo(.56, .22); }
  else { ctx.moveTo(.8, -.24); ctx.lineTo(1.04, .2); ctx.lineTo(1.26, -.24); }
  ctx.fill();
  if (label) {
    if (b) ctx.rotate(-Math.atan2(b.r - a.r, b.c - a.c));
    ctx.font = '900 .54px system-ui';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#412029';
    ctx.lineWidth = .18;
    ctx.strokeText(label, 0, .2);
    ctx.fillText(label, 0, .2);
  }
  ctx.restore();
}

// 小窗只读取解题动作，在独立棋盘上重演，不动正式存档、步数、音效和奖励。
export function showRecap(modal: HTMLElement, number: number, moves: PuzzleMove[]): void {
  const button = modal.querySelector<HTMLButtonElement>('.recap')!;
  const label = button.querySelector('span')!;
  const canvas = button.querySelector('canvas')!;
  const state = startPuzzle(number);
  const frames = moves.map(({ a, b }) => {
    const before = structuredClone(state);
    if (b) performSwap(state, a, b);
    else performTurn(state, a);
    return before;
  });
  canvas.width = state.cols * 52;
  canvas.height = state.rows * 52;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(52, 52);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    drawMini(ctx, frames[0]);
    const steps = new Map<string, number[]>();
    moves.forEach(({ a, b }, i) => {
      const key = `${a.r},${a.c},${!!b}`;
      if (!steps.has(key)) steps.set(key, []);
      steps.get(key)!.push(i + 1);
    });
    for (const indices of steps.values()) drawArrow(ctx, moves[indices[0] - 1], indices.join('·'));
    label.textContent = `共 ${moves.length} 步 · 解法`;
    button.disabled = true;
    return;
  }

  let animation = 0;
  const play = () => {
    cancelAnimationFrame(animation);
    const start = performance.now();
    const render = (time: number) => {
      if (!button.isConnected) return;
      const index = (time - start - 300) / 820;
      if (index >= moves.length) {
        drawMini(ctx, state);
        label.textContent = `共 ${moves.length} 步 · 重看`;
        return;
      }
      if (index < 0) {
        drawMini(ctx, state);
        label.textContent = '谢幕回放';
      } else {
        const i = Math.floor(index), t = Math.max(0, Math.min(1, (index - i - .23) * 1.9));
        drawMini(ctx, frames[i], moves[i], t * t * (3 - 2 * t));
        drawArrow(ctx, moves[i]);
        label.textContent = `${i + 1} / ${moves.length} · ${moves[i].b ? '交换' : '转动'}`;
      }
      animation = requestAnimationFrame(render);
    };
    render(start);
  };
  button.onclick = play;
  play();
}

// 菜单取真实开局中机关和目标最集中的区域，缩小后仍可分辨关键道具。
const previews = new Map<number, string>();
function miniature(number: number): string {
  const cached = previews.get(number);
  if (cached) return cached;
  const state = startPuzzle(number);
  const { r, c } = state.level.dials![0];
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(48, 48);
  ctx.translate(1 - c, -r);
  drawMini(ctx, state);
  const src = canvas.toDataURL();
  previews.set(number, src);
  return src;
}


const storageKey = 'pocket_clockwork';
const progress = new Set<number>();
let seen = false;

try {
  const saved = localStorage.getItem(storageKey);
  if (saved) {
    seen = true;
    for (const id of JSON.parse(saved)) if (Number.isInteger(id) && id > 0 && id <= puzzleCount) progress.add(id);
  }
} catch { /* 隐私浏览时只在本次游玩期间记录。 */ }

export function puzzleProgress() {
  return { solved: progress.size, seen };
}

export function markPuzzle(solved?: number): void {
  seen = true;
  if (solved) progress.add(solved);
  try { localStorage.setItem(storageKey, JSON.stringify([...progress])); } catch { /* 仅保留内存进度。 */ }
}

export function puzzleMenu(): string {
  return `<button class="btn-close-sm" id="m-close" aria-label="关闭">✕</button>
    <h2 class="modal-title">发条谜局 <small>${progress.size} / ${puzzleCount}</small></h2>
    <p class="modal-sub">点钥匙转四格，按住预览，移开取消。</p>
    <div class="puzzle-grid">
      ${puzzleNames.map((name, i) => `<button data-puzzle="${i + 1}" class="${progress.has(i + 1) ? 'solved' : ''}">
        <small>0${i + 1}</small><img src="${miniature(i + 1)}" alt="">
        <b>${name}</b><em>${i < 3 ? '转动' : '组合'} · ${puzzleSteps[i]} 步</em>
        ${progress.has(i + 1) ? '<span aria-label="已完成">已解</span>' : ''}</button>`).join('')}
    </div>
    <p class="puzzle-caption">${progress.size === puzzleCount ? '★ 八关全通，获得金钥匙徽章' : '前 3 关只转钥匙，后 5 关还能交换相邻道具。'}</p>`;
}

export function puzzleResult(number: number, won: boolean): string {
  const all = progress.size === puzzleCount;
  return `<section class="result ${won ? 'win' : 'out'} puzzle-result">
    <div class="result-scene">
      ${won ? '<button class="recap" aria-label="重看解法"><canvas></canvas><span></span></button>'
          : `<img class="winner-key" src="${getSpriteDataUrl('icon:key')}" alt="">` }
    </div>
    <div class="result-body">
      <div class="result-level">谜局第 ${number} 关 · ${puzzleNames[number - 1]}</div>
      <h2 class="modal-title">${won ? all ? '八关全通！' : '机关解开了！' : '还差一点'}</h2>
      <p>${won ? all ? '金钥匙徽章已挂上橱窗' : `已解开 ${progress.size} / ${puzzleCount} 道谜局` : '试试按住钥匙，看看每块木片会落在哪里。'}</p>
      <div class="result-actions">
        <button id="p-back">选谜局</button>
        <button class="result-primary" id="p-next">${won ? all ? '回到橱窗' : '下一关' : '再试一次'}</button>
      </div>
    </div>
  </section>`;
}

export function nextUnsolved(number: number): number | undefined {
  return Array.from({ length: puzzleCount }, (_, i) => (number + i) % puzzleCount + 1).find(n => !progress.has(n));
}
