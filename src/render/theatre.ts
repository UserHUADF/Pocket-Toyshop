import { dialCorners } from '../core/board';
import type { BoardState, Cell, Pos } from '../core/types';
import type { PlayScene } from './playScene';
import { footlights } from './terrain';

const lights = ['#ffe3a3', '#7fc8c9', '#ff9b45', '#9eb9ff'];
const gold = ['#ff8757', '#ffda66', '#5ce9cb', '#96caff', '#efa0ff'];
const tau = 2 * Math.PI;

// 时间以秒计。灯带和发条投影都使用缓存精灵，不逐帧上传整块画布。
export class Theatre {
  bulbs: ReturnType<typeof footlights> = [];
  turns = new Map<Pos, { wind: number; rotation: number }>();
  hint: Pos | null = null;
  private litAt = -10;
  private chain = 1;
  private reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  light(time: number, combo: number): void {
    this.litAt = time;
    this.chain = combo;
  }

  marquee(scene: PlayScene, state: BoardState, size: number, time: number, winding: boolean): void {
    const base = lights[Math.floor((state.level.id - 1) / 5) % 4] ?? lights[0];
    const pulse = Math.max(0, 1 - (time - this.litAt) / 1.15);
    const win = state.status === 'won' && pulse > 0;
    const low = !win && state.movesLeft <= 3;
    const count = Math.min(28, this.bulbs.length);
    const speed = (time - this.litAt) * (win ? 4 : this.chain > 1 ? 2.3 : 1.25);
    const glow = this.reduced ? 0 : pulse;
    for (let i = 0; i < count; i++) {
      const { x, y } = this.bulbs[Math.floor(i * this.bulbs.length / count)];
      const chase = glow || winding ? Math.max(0, Math.cos(tau * (i * 3 / count - speed))) ** 4 : 0;
      const color = low ? '#ff9b45' : glow && this.chain >= 3 ? gold[i % gold.length] : base;
      const diameter = Math.min(13, Math.max(7, size * .175)) * (1 + chase * .26 + glow * .44);
      const brightness = .7 + .28 * chase + glow * .35 + (winding ? .15 : 0);
      scene.sprite(`fx:lamp:${color}`, x, y, diameter, diameter, 0, Math.min(1, brightness));
    }
  }

  dial(scene: PlayScene, grid: Cell[][], key: Pos, x: number, y: number, size: number, time: number,
    hold: number, usable: boolean): void {
    const turning = this.turns.get(key);
    const selected = this.hint === key || hold >= 0;
    const pulse = this.reduced ? 0 : Math.sin(time * 5);
    const ring = 2.14 * size;
    const angle = (turning?.rotation ?? 0) * Math.PI / 2;
    const pressed = Math.max(0, Math.min(1, hold * 4));
    scene.sprite('fx:dial', x, y, ring, ring, angle, usable || turning !== undefined ? 1 : .48);
    if (selected || turning !== undefined) {
      scene.sprite('fx:halo', x, y, size, size, 0, .61 + .18 * pulse);
      for (let i = 0; i < 4; i++) {
        const a = i * tau / 4 + angle;
        scene.sprite('fx:glimmer', x + Math.cos(a) * size, y + Math.sin(a) * size, size * .5);
      }
    }
    const d = size * (.56 + .08 * pressed + (selected ? .07 + .045 * pulse : 0));
    scene.sprite('fx:hub', x, y, d * 1.36);
    const frame = Math.round((turning?.wind ?? pressed * .12) * 24) % 24;
    const twist = turning ? (turning.wind - turning.rotation) * .52 : 0;
    scene.sprite('enamel', x, y, d, d, -.26 - twist, usable || turning !== undefined ? 1 : .48, 40 + frame);
    if (hold < .25 || !usable) return;
    // 长按只画落点，不改动实际木片。小图放在外角，避免被手指遮住。
    const corners = dialCorners(key);
    for (const [i, cell] of corners.entries()) {
      const piece = grid[cell.r][cell.c].piece!;
      const to = corners[(i + 1) % 4];
      const px = x + (to.c - key.c - .5) * 1.55 * size;
      const py = y + (to.r - key.r - .5) * 1.55 * size;
      const icon = piece.kind === 'animal' ? `animal:${piece.color}` as const
        : piece.kind === 'power' ? `power:${piece.power}` as const : `drop:${piece.dropType}` as const;
      scene.sprite('fx:hub', px, py, size * .8, size * .8, 0, .82);
      scene.sprite(icon, px, py, size * .51, size * .51, 0, .91);
    }
  }
}
