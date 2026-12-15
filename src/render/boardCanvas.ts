import {
  BoardState,
  Cell,
  GameEvent,
  TargetTool,
  ToolType,
  Piece,
  Pos,
} from '../core/types';
import { canPieceMove, cloneGrid, hasWallBetween } from '../core/board';
import { SpriteKey, tileColor } from './sprites';
import type { PlayScene } from './playScene';
import type { EffectKey } from './effects';
import { drawBoardTerrain, drawDropArrows, traceBoardLoops } from './terrain';
import { drawToolEffect, ToolEffect } from './toolEffects';
import { drawRainbow, drawRainbowShine, RainbowEffect, waveTiming } from './rainbowEffects';
import { sfx } from '../audio/sfx';

const swipeDistance = .26; // 普通拖动所需的格数

interface VisualPiece {
  id: number;
  piece: Piece;
  r: number;
  c: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
  rot: number;
  glow?: number;
  shakeAmp: number;
  formedAt?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  rot: number;
  vrot: number;
  shape: 'circle' | 'chip' | 'star' | 'wood' | 'ice' | 'impact';
}

interface BeamEffect {
  x: number;
  y: number;
  axis: 'h' | 'v';
  bandWidth: number;
  reach: number;
  t: number;
  duration: number;
}

interface ShockwaveEffect {
  x: number;
  y: number;
  maxRadius: number;
  t: number;
  duration: number;
}

interface FlyingBoomerang {
  fromX: number;
  fromY: number;
  ctrlX: number;
  ctrlY: number;
  toX: number;
  toY: number;
  payloadPower?: 'rocket_h' | 'rocket_v' | 'bomb';
  volley: boolean;
  t: number;
  duration: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  stroke: string;
  size: number;
  t: number;
  duration: number;
}

interface ActiveTween {
  duration: number;
  elapsed: number;
  onUpdate: (u: number) => void;
  resolve: () => void;
}

export interface BoardCanvasCallbacks {
  onSwapAttempt: (a: Pos, b: Pos) => void;
  onTapCell: (pos: Pos) => void;
  onGoalVisualProgress?: (
    goalKey: string,
    amount: number,
    clientX: number,
    clientY: number,
  ) => Promise<void>;
  onScoreVisual?: (delta: number) => void;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function pieceSpriteKey(piece: Piece): SpriteKey {
  if (piece.kind === 'animal') return `animal:${piece.color}`;
  if (piece.kind === 'power') return `power:${piece.power}`;
  return `drop:${piece.dropType}`;
}

// 只占用动画实际会改动的格子。回旋镖掠过的棋子可以照常滑动。
function touchedCells(ev: GameEvent, grid: Cell[][]): Pos[] {
  switch (ev.type) {
    case 'swap': return [ev.a, ev.b];
    case 'combo_merge': return [ev.from, ev.to];
    case 'match_merge': case 'carpet_spread': return ev.cells;
    case 'rocket_fire': case 'bomb_explode': return [ev.origin, ...ev.affected];
    case 'copter_launch': return [ev.origin, ...ev.flights.map(f => f.to)];
    case 'rainbow_zap': return [ev.origin, ...ev.targets];
    case 'rainbow_rainbow': return ev.affected;
    case 'damage': return ev.hits.map(h => h.pos);
    case 'drop_collect': return [ev.from];
    case 'fall': return ev.moves.flatMap(m => m.path);
    case 'honey_spread': return [ev.to];
    case 'hammer_hit': return [ev.pos];
    case 'shuffle': return grid.flat();
    case 'goal_collect': case 'combo_banner': return [];
  }
}

export class BoardCanvas {
  private canvas: HTMLCanvasElement;
  private cb: BoardCanvasCallbacks;

  private state: BoardState | null = null;
  private syncedScore = 0;
  private cancelled = false;
  private laying = new Map<Cell, number>();
  private visGrid: Cell[][] = [];
  private visPieces = new Map<number, VisualPiece>();
  private terrainKey = '';
  private terrainClip?: Path2D;

  private width = 600;
  private height = 600;
  private cellSize = 64;
  private originX = 24;
  private originY = 24;
  private dpr = 1;

  private selected: Pos | null = null;
  private hinted: [Pos, Pos] | null = null;
  private hoverPos: Pos | null = null;
  private activeTool: TargetTool | null = null;
  private dragStart: {
    pos: Pos; x: number; y: number; pointerId: number; time: number; peak: number; target: Pos | null;
  } | null = null;
  private dragMotion = new Map<VisualPiece, Pos>();
  private busy = false;
  private playing = new Map<Map<Cell, number>, Promise<void>>();
  private collections = new Set<Promise<void>>();

  private tweens: ActiveTween[] = [];
  private particles: Particle[] = [];
  private beams: BeamEffect[] = [];
  private waves: ShockwaveEffect[] = [];
  private rainbows = new Set<RainbowEffect>();
  private boomerangs: FlyingBoomerang[] = [];
  private texts: FloatingText[] = [];
  private toolEffect: ToolEffect | null = null;
  private shakeTimer = 0;
  private shakeIntensity = 0;

  private totalTime = 0;
  private resizeObserver: ResizeObserver;
  private pointers = new AbortController();

  constructor(canvas: HTMLCanvasElement, callbacks: BoardCanvasCallbacks) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.bindPointerEvents();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement ?? canvas);
    this.resize();
  }

  public destroy(): void {
    this.pointers.abort();
    this.resizeObserver.disconnect();
  }

  public setBusy(val: boolean): void {
    this.busy = val;
    if (val) {
      this.cancelDrag();
      this.selected = null;
    }
  }

  public canSlide({ r, c }: Pos): boolean {
    const state = this.state;
    const cell = this.visGrid[r]?.[c];
    if (!state || state.status !== 'playing' || state.movesLeft <= 0 || !cell || !canPieceMove(cell)) return false;
    if (!this.busy) return true;
    const final = state.grid[r][c];
    if (!this.playing.size || !canPieceMove(final) || cell.piece?.id !== final.piece?.id) return false;
    for (const cells of this.playing.keys()) if (cells.has(cell)) return false;
    return true;
  }

  public setToolMode(tool: TargetTool | null): void {
    this.cancelDrag();
    this.activeTool = tool;
    this.selected = null;
    this.hinted = null;
    this.canvas.style.cursor = tool ? 'crosshair' : 'pointer';
  }

  public setSelected(pos: Pos | null): void {
    this.selected = pos;
  }

  public setHint(hint: [Pos, Pos] | null): void {
    this.hinted = hint;
  }

  public syncFromState(state: BoardState): void {
    if (state !== this.state) this.terrainKey = '';
    this.state = state;
    this.syncedScore = state.score;
    this.visGrid = cloneGrid(state.grid);
    const previous = this.visPieces;
    this.visPieces = new Map();
    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = this.visGrid[r][c];
        if (cell.active && cell.piece) {
          const old = previous.get(cell.piece.id);
          if (old && this.dragMotion.has(old)) {
            this.visPieces.set(old.id, old);
            continue;
          }
          this.visPieces.set(cell.piece.id, {
            id: cell.piece.id,
            piece: { ...cell.piece },
            formedAt: old?.formedAt,
            r,
            c,
            scaleX: 1,
            scaleY: 1,
            alpha: 1,
            rot: 0,
            shakeAmp: 0,
          });
        }
      }
    }
    this.computeLayout();
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.width = rect.width;
    this.height = rect.height;
    this.computeLayout();
  }

  private computeLayout(): void {
    if (!this.state) return;
    const padX = Math.max(11, this.width * 0.032);
    const padTop = Math.max(11, this.height * 0.03);
    const padBottom = Math.max(16, this.height * 0.054);
    const availW = Math.max(120, this.width - padX * 2);
    const availH = Math.max(120, this.height - padTop - padBottom);
    this.cellSize = Math.floor(Math.min(availW / this.state.cols, availH / this.state.rows));
    const boardW = this.cellSize * this.state.cols;
    const boardH = this.cellSize * this.state.rows;
    this.originX = Math.round((this.width - boardW) / 2);
    this.originY = Math.round((this.height - boardH) / 2 - 2);
  }

  public cellCenter(r: number, c: number): { x: number; y: number } {
    return {
      x: this.originX + (c + 0.5) * this.cellSize,
      y: this.originY + (r + 0.5) * this.cellSize,
    };
  }

  public cellToClient(r: number, c: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const pt = this.cellCenter(r, c);
    return { x: rect.left + pt.x, y: rect.top + pt.y };
  }

  private clientToCell(clientX: number, clientY: number): Pos | null {
    if (!this.state) return null;
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const c = Math.floor((x - this.originX) / this.cellSize);
    const r = Math.floor((y - this.originY) / this.cellSize);
    if (r < 0 || r >= this.state.rows || c < 0 || c >= this.state.cols) return null;
    if (!this.state.grid[r][c].active) return null;
    return { r, c };
  }

  private previewPair(a: Pos, b: Pos, amount: number): void {
    const slide = (from: Pos, to: Pos) => {
      const piece = this.visGrid[from.r][from.c].piece;
      const vp = piece && this.visPieces.get(piece.id);
      if (!vp) return;
      this.dragMotion.set(vp, {
        r: from.r + (to.r - from.r) * amount,
        c: from.c + (to.c - from.c) * amount,
      });
    };
    slide(a, b);
    slide(b, a);
  }

  private cancelDrag(): void {
    const drag = this.dragStart;
    if (drag?.target) this.previewPair(drag.pos, drag.target, 0);
    this.dragStart = null;
  }

  private bindPointerEvents(): void {
    const options = { signal: this.pointers.signal };
    this.canvas.addEventListener('pointerdown', e => {
      if (this.dragStart || !this.state || !e.isPrimary || e.button !== 0) return;
      const pos = this.clientToCell(e.clientX, e.clientY);
      if (!pos || (this.busy && !this.canSlide(pos))) return;
      this.hinted = null;
      this.hoverPos = pos;
      this.dragStart = {
        pos, x: e.clientX, y: e.clientY, pointerId: e.pointerId, time: e.timeStamp,
        peak: 0, target: null,
      };
      // 抓起的棋子最后绘制，滑动交错时不会被邻格遮住。
      const piece = this.visGrid[pos.r][pos.c].piece;
      const vp = piece && this.visPieces.get(piece.id);
      if (vp) {
        this.visPieces.delete(vp.id);
        this.visPieces.set(vp.id, vp);
      }
      this.canvas.setPointerCapture(e.pointerId);
    }, options);

    // 拖动仅改变镜像棋子的位置，松开时再向引擎提交一次。
    const handleDrag = (e: PointerEvent, released: boolean) => {
      const start = this.dragStart;
      if (!start || start.pointerId !== e.pointerId || !this.state) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      const distance = Math.max(Math.abs(dx), Math.abs(dy));
      const amount = distance / this.cellSize;
      const { r, c } = start.pos;
      // 快划可能只有按下和松开两个事件，方向明确时允许较短的位移。
      const flick = released && e.timeStamp - start.time <= 150 &&
        distance >= 6 && Math.min(Math.abs(dx), Math.abs(dy)) <= distance * .65;
      start.peak = Math.max(start.peak, amount);
      const moved = start.peak >= swipeDistance;
      const swiping = flick || (amount >= .16 && moved);
      const atHome = this.hoverPos?.r === r && this.hoverPos.c === c;
      // 松手时回抖几像素仍算，明显拉回原格才撤销。
      const returned = atHome && start.peak - amount > .14;
      if (released && (!swiping || returned)) {
        this.cancelDrag();
        if (!moved && (!this.busy || this.canSlide(start.pos))) this.cb.onTapCell(start.pos);
        return;
      }
      if (!flick && amount < .06) {
        if (start.target) this.previewPair(start.pos, start.target, 0);
        start.target = null;
        return;
      }
      // 手指在对角线附近轻微晃动时，沿用上次方向，避免反复切换邻格。
      const alongX = Math.abs(dx) - Math.abs(dy);
      const horizontal = !flick && start.target && amount > 0.12 && Math.abs(alongX) < this.cellSize * 0.12
        ? start.target.r === r : alongX > 0;
      const target = horizontal
        ? { r, c: c + Math.sign(dx) }
        : { r: r + Math.sign(dy), c };
      // 指针可以越过画布边缘或镂空格，始终只尝试起点旁边的一格。
      if (start.target && (start.target.r !== target.r || start.target.c !== target.c)) {
        this.previewPair(start.pos, start.target, 0);
        start.target = null;
      }
      if (this.activeTool || !this.canSlide(start.pos) || !this.canSlide(target) ||
        hasWallBetween(this.state, start.pos, target)) {
        if (released) this.cancelDrag();
        return;
      }
      if (!released) {
        start.target = target;
        const along = Math.abs(target.r === r ? dx : dy) / this.cellSize;
        this.previewPair(start.pos, target, Math.min(1, along));
        return;
      }
      this.cancelDrag();
      this.cb.onSwapAttempt(start.pos, target);
    };

    this.canvas.addEventListener('pointermove', e => {
      this.hoverPos = this.clientToCell(e.clientX, e.clientY);
      handleDrag(e, false);
    }, options);
    this.canvas.addEventListener('pointerup', e => {
      this.hoverPos = this.clientToCell(e.clientX, e.clientY);
      handleDrag(e, true);
    }, options);
    const cancel = (e: PointerEvent) => {
      if (this.dragStart?.pointerId === e.pointerId) this.cancelDrag();
    };
    this.canvas.addEventListener('pointercancel', cancel, options);
    this.canvas.addEventListener('lostpointercapture', cancel, options);
    this.canvas.addEventListener('pointerleave', () => {
      this.hoverPos = null;
    }, options);
  }

  private addTween(durationMs: number, onUpdate: (u: number) => void): Promise<void> {
    if (this.cancelled) return Promise.resolve();
    return new Promise(resolve => {
      this.tweens.push({
        duration: Math.max(16, durationMs) / 1000,
        elapsed: 0,
        onUpdate,
        resolve,
      });
    });
  }

  private wait(ms: number): Promise<void> {
    return this.addTween(ms, () => {});
  }

  private triggerShake(intensity: number, duration = 0.24): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private spawnParticles(
    r: number,
    c: number,
    count: number,
    color: string,
    shape: Particle['shape'],
    speed = 180,
  ): void {
    const pt = this.cellCenter(r, c);
    // 优先保留每个命中点的爆闪，让后续波次也有碎屑预算。
    if (shape !== 'impact') {
      const load = this.particles.length;
      count = load > 185 ? 0 : load > 105 ? Math.ceil(count * .35) : load > 55 ? Math.ceil(count * .65) : count;
    }
    const solid = shape === 'wood' || shape === 'chip' || shape === 'ice';
    const offset = Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const ang = offset + (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.7;
      const spd = speed * (0.45 + Math.random() * 0.85);
      if (shape === 'impact') {
        this.particles.push({ ...pt, vx: 0, vy: 0, gravity: 0, size: this.cellSize * speed,
          color, alpha: 1, life: 0, maxLife: .245, rot: ang, vrot: 0, shape });
        continue;
      }
      this.particles.push({
        x: pt.x + (Math.random() - 0.5) * this.cellSize * 0.35,
        y: pt.y + (Math.random() - 0.5) * this.cellSize * 0.35,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - this.cellSize * (solid ? 1.7 : .9),
        gravity: this.cellSize * (solid ? 14 : 6),
        size: this.cellSize * (shape === 'star' ? .145 : .115) * (0.7 + Math.random() * 0.6),
        color,
        alpha: 1,
        life: 0,
        maxLife: (solid ? .33 : .26) + Math.random() * .13,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 11,
        shape,
      });
    }
  }

  private spawnText(
    r: number,
    c: number,
    text: string,
    color = '#fff459',
    stroke = '#a64300',
    sizeRatio = 0.44,
    duration = 0.53,
  ): void {
    const pt = this.cellCenter(r, c);
    this.texts.push({
      x: Math.max(this.originX + 60, Math.min(this.width - 60, pt.x)),
      y: pt.y,
      text,
      color,
      stroke,
      size: Math.max(20, this.cellSize * sizeRatio),
      t: 0,
      duration,
    });
  }

  private async formPower(ev: Extract<GameEvent, { type: 'match_merge' }>): Promise<void> {
    const movers = ev.cells.flatMap(({ r, c }) => {
      const piece = this.visGrid[r][c].piece;
      const vp = piece && this.visPieces.get(piece.id);
      return vp ? [{ vp, r: vp.r, c: vp.c }] : [];
    });
    const { r, c } = ev.target;
    await this.addTween(275, u => {
      const e = easeInOutQuad(Math.max(0, (u - .16) / .84));
      const lift = .12 * Math.sin(Math.min(1, u * 2) * Math.PI);
      for (const m of movers) {
        m.vp.r = m.r + (r - m.r) * e;
        m.vp.c = m.c + (c - m.c) * e;
        m.vp.scaleX = m.vp.scaleY = 1 + lift - e * .62;
        m.vp.glow = .6 * e;
      }
    });
    if (this.cancelled) return;
    for (const m of movers) this.visPieces.delete(m.vp.id);
    if (ev.created.power === 'rainbow' || ev.created.power === 'super_rainbow') sfx.rainbowPickup();
    else sfx.powerCreate();
    this.visGrid[r][c].piece = { ...ev.created };
    this.visPieces.set(ev.created.id, {
      id: ev.created.id, piece: { ...ev.created }, r, c, formedAt: this.totalTime,
      scaleX: 1, scaleY: 1, alpha: 1, rot: 0, shakeAmp: 0,
    });
    this.spawnParticles(r, c, 7, '#fff1ac', 'star', this.cellSize * 2.1);
    await this.wait(175);
  }

  private async launchBoomerangs(ev: Extract<GameEvent, { type: 'copter_launch' }>, duration: number, volley = false): Promise<void> {
    const originCell = this.visGrid[ev.origin.r]?.[ev.origin.c];
    if (originCell?.piece?.kind === 'power') {
      this.visPieces.delete(originCell.piece.id);
      originCell.piece = null;
    }
    const start = this.cellCenter(ev.origin.r, ev.origin.c);
    const flights: FlyingBoomerang[] = ev.flights.map((f, i) => {
      const target = this.cellCenter(f.to.r, f.to.c);
      const lane = i - (ev.flights.length - 1) / 2;
      const high = Math.min(start.y, target.y);
      const arc = high < this.cellSize * 1.6 ? 1.35 : -1.65;
      // 纵向短航线向棋盘内侧绕行，避免在目标上方急停掉头。
      const vertical = Math.abs(target.y - start.y) > Math.abs(target.x - start.x);
      const midX = (start.x + target.x) / 2;
      const midY = (start.y + target.y) / 2;
      let bend = vertical ? (midX > this.width / 2 ? -1 : 1) * 1.12 + lane * .65 : lane * 1.6;
      let ctrlY = vertical ? midY : high + this.cellSize * (arc + .55 * lane);
      // 彩虹编队从各自所在的半边绕行，减少相邻回旋镖在棋盘中央的交叠。
      if (volley && vertical && start.x !== target.x) bend = start.x < this.width / 2 ? -1.55 : 1.55;
      if (volley && !vertical) ctrlY = midY + this.cellSize * (start.y < this.height / 2 ? -1.45 : 1.45);
      return {
        fromX: start.x, fromY: start.y, toX: target.x, toY: target.y,
        ctrlX: Math.max(this.cellSize / 2, Math.min(this.width - this.cellSize / 2, midX + bend * this.cellSize)),
        ctrlY: Math.max(this.cellSize / 2, Math.min(this.height - this.cellSize / 2, ctrlY)),
        payloadPower: f.payloadPower, volley, t: 0, duration: duration + i * .105,
      };
    });
    this.boomerangs.push(...flights);
    this.spawnParticles(ev.origin.r, ev.origin.c, 3, '#fff0ae', 'star', this.cellSize * 1.3);
    await this.wait(duration * 1000 - 35);
  }

  private async playTargetTool(tool: TargetTool, pos: Pos, end = pos): Promise<void> {
    const fx = { tool, pos, end, progress: 0, rebound: 0 };
    this.toolEffect = fx;
    if (tool !== 'hammer') sfx.tool(tool);
    const duration = tool === 'hammer' ? 155 : tool === 'column' ? 280 : 355;
    await this.addTween(duration, u => { fx.progress = u; });
    if (!this.cancelled && tool !== 'row') {
      if (tool === 'hammer') {
        sfx.tool(tool);
        this.spawnParticles(pos.r, pos.c, 10, '#d89451', 'wood', this.cellSize * 4);
      } else {
        this.spawnParticles(end.r, end.c, 14, '#ffcf6e', 'circle', this.cellSize * 4);
      }
      this.triggerShake(tool === 'hammer' ? 4 : 6, 0.18);
      await this.addTween(90, u => { fx.rebound = u; });
    }
    this.toolEffect = null;
  }

  /** 引擎已按输入顺序落子。镜像棋盘并行播放，最后完成的一手负责同步和结算。 */
  public async playTimeline(events: GameEvent[], finalState: BoardState, signal?: AbortSignal, tool?: ToolType): Promise<boolean> {
    const lastUse = new Map<Cell, number>();
    const waits = new Map<GameEvent, Set<Promise<void>>>();
    let phase = events[0];
    for (const [i, ev] of events.entries()) {
      // 换位、消除、下落分开等待。即使后续补棋会相交，手下的换位仍立即开始。
      const prev = events[i - 1]?.type;
      if (prev === 'swap' || prev === 'fall' || ev.type === 'fall' || ev.type === 'shuffle') phase = ev;
      for (const { r, c } of touchedCells(ev, this.visGrid)) {
        const cell = this.visGrid[r]?.[c];
        if (!cell) continue;
        const seen = lastUse.has(cell);
        lastUse.set(cell, i);
        if (seen) continue;
        for (const [occupied, done] of this.playing) {
          if (!occupied.has(cell)) continue;
          if (!waits.has(phase)) waits.set(phase, new Set());
          waits.get(phase)!.add(done);
        }
      }
    }
    const done = this.animateEvents(events, finalState, waits, lastUse, signal, tool);
    this.playing.set(lastUse, done);
    await done;
    this.playing.delete(lastUse);
    if (this.playing.size) return false;
    if (finalState.score > this.syncedScore) this.cb.onScoreVisual?.(finalState.score - this.syncedScore);
    this.syncFromState(finalState);
    return true;
  }

  private async animateEvents(events: GameEvent[], finalState: BoardState,
    waits: Map<GameEvent, Set<Promise<void>>>, lastUse: Map<Cell, number>,
    signal?: AbortSignal, tool?: ToolType): Promise<void> {
    this.hinted = null;
    this.selected = null;
    // 仅供演示页切换场景时取消，正式对局按完整时间轴播放。
    const finish = () => {
      this.cancelled = true;
      for (const tween of this.tweens.splice(0)) tween.resolve();
    };
    signal?.addEventListener('abort', finish, { once: true });
    const sweeps: Promise<void>[] = [];

    // 彩虹球转化的道具同帧出发。相交处按抵达时间依次打掉冰层、木箱或棋子。
    let volleyEnd = -1;
    const arrivals = new Map<Cell, number[]>();
    const recordArrival = (p: Pos, ms: number) => {
      const cell = this.visGrid[p.r][p.c];
      if (!arrivals.has(cell)) arrivals.set(cell, []);
      arrivals.get(cell)!.push(Math.round(ms));
    };
    let featured = false;
    let finishRainbow: ReturnType<typeof sfx.rainbowStart> | undefined;
    let hitDelay: ((pos: Pos) => number) | undefined;
    for (let idx = 0; idx < events.length; idx++) {
      if (signal?.aborted || this.cancelled) break;
      const ev = events[idx];
      const inVolley = idx <= volleyEnd;
      if (sweeps.length && !inVolley && ev.type !== 'damage') {
        arrivals.clear();
        await Promise.all(sweeps);
        sweeps.length = 0;
        if (this.cancelled) break;
      }
      if (finishRainbow && !inVolley && ev.type !== 'damage') {
        finishRainbow(false);
        finishRainbow = undefined;
      }
      const blockers = waits.get(ev);
      if (blockers) await Promise.all(blockers);
      if (ev.type === 'combo_merge') featured = true;
      if (ev.type === 'fall') featured = false;
      if (ev.type !== 'damage') hitDelay = undefined;
      switch (ev.type) {
        case 'swap': {
          const vpA = ev.pieceA ? this.visPieces.get(ev.pieceA.id) : undefined;
          const vpB = ev.pieceB ? this.visPieces.get(ev.pieceB.id) : undefined;
          const held = vpA && this.dragMotion.has(vpA);
          // 从屏幕上的实际位置接续，切换拖动方向后也不会闪回原格。
          const remaining = vpA ? Math.min(1, Math.hypot(vpA.r - ev.b.r, vpA.c - ev.b.c)) : 1;
          const pair = [
            { vp: vpA, from: ev.a, to: ev.b },
            { vp: vpB, from: ev.b, to: ev.a },
          ].flatMap(({ vp, from, to }) => {
            if (!vp) return [];
            this.dragMotion.delete(vp);
            return [{ vp, from, to, r: vp.r, c: vp.c }];
          });
          const dr = ev.b.r - ev.a.r, dc = ev.b.c - ev.a.c;
          let landingPending = ev.valid;
          if (!ev.valid) sfx.invalid();
          const duration = ev.valid ? Math.max(85, 180 * Math.sqrt(remaining)) : 255;
          await this.addTween(duration, u => {
            // 木扣声约 34 毫秒后达到峰值，另留半帧给动画采样。
            if (landingPending && (1 - u) * duration <= 42) {
              landingPending = false;
              sfx.swap();
            }
            // 接住手指松开时的速度；两块棋子沿相反的浅弧错开。
            const t = held && ev.valid ? u * (1 + u * (1 - u)) : u * u * (3 - 2 * u);
            const arc = ev.valid ? .105 * remaining * Math.sin(Math.PI * t) : 0;
            const bump = ev.valid ? 0 : Math.sin(u * Math.PI) ** 2 * remaining * 0.65;
            for (const { vp, from, to, r, c } of pair) {
              const end = ev.valid ? to : from;
              const bend = vp === vpA ? arc : -arc;
              vp.r = r + (end.r - r) * t + (to.r - from.r) * bump - dc * bend;
              vp.c = c + (end.c - c) * t + (to.c - from.c) * bump + dr * bend;
            }
            if (held) vpA.scaleX = vpA.scaleY = 1 + 0.12 * (1 - t);
          });
          if (ev.valid) {
            // 更新镜像格引用
            const ca = this.visGrid[ev.a.r]?.[ev.a.c];
            const cb = this.visGrid[ev.b.r]?.[ev.b.c];
            if (ca && cb) {
              const tmp = ca.piece;
              ca.piece = cb.piece;
              cb.piece = tmp;
            }
          }
          break;
        }

        case 'combo_merge': {
          if (ev.comboKind.startsWith('rainbow_')) sfx.rainbowPickup();
          else sfx.comboSuper();
          const ca = this.visGrid[ev.from.r]?.[ev.from.c];
          const cb = this.visGrid[ev.to.r]?.[ev.to.c];
          const vpFrom = ca?.piece ? this.visPieces.get(ca.piece.id) : undefined;
          const vpTo = cb?.piece ? this.visPieces.get(cb.piece.id) : undefined;
          const double = ev.comboKind === 'rainbow_rainbow';
          await this.addTween(double ? 465 : 340, u => {
            const e = easeInOutQuad(u);
            if (double && vpFrom && vpTo) {
              // 双球沿相反的弧线绕向中点，合并后开始旋转。
              const dr = ev.to.r - ev.from.r;
              const dc = ev.to.c - ev.from.c;
              const arc = .46 * Math.sin(u * Math.PI);
              vpFrom.r = ev.from.r + dr * e / 2 + dc * arc;
              vpFrom.c = ev.from.c + dc * e / 2 - dr * arc;
              vpTo.r = ev.to.r - dr * e / 2 - dc * arc;
              vpTo.c = ev.to.c - dc * e / 2 + dr * arc;
              for (const vp of [vpFrom, vpTo]) {
                vp.scaleX = vp.scaleY = 1 + .32 * e;
                vp.glow = e;
              }
              return;
            }
            if (vpFrom) {
              vpFrom.r = ev.from.r + (ev.to.r - ev.from.r) * e;
              vpFrom.c = ev.from.c + (ev.to.c - ev.from.c) * e;
              vpFrom.scaleX = vpFrom.scaleY = 1 + (ev.comboKind.startsWith('rainbow_') ? Math.sin(u * Math.PI) : e) * .35;
            }
            if (vpTo) {
              vpTo.scaleX = vpTo.scaleY = 1 + Math.sin(u * Math.PI) * 0.4;
            }
          });
          if (vpFrom) this.visPieces.delete(vpFrom.id);
          if (vpTo) this.visPieces.delete(vpTo.id);
          if (ca) ca.piece = null;
          if (cb) cb.piece = null;
          if (!double) this.spawnParticles(ev.to.r, ev.to.c, 11, '#ffe694', 'star', this.cellSize * 3.8);
          break;
        }

        case 'match_merge': {
          // 同一轮同时合成，后续旋转与重力、连消并行。
          const merges = [this.formPower(ev)];
          while (events[idx + 1]?.type === 'match_merge') {
            const next = events[++idx];
            if (next.type === 'match_merge') merges.push(this.formPower(next));
          }
          await Promise.all(merges);
          break;
        }

        case 'rocket_fire': {
          if (idx === 0 && (tool === 'row' || tool === 'column')) {
            await this.playTargetTool(tool, ev.affected[0], ev.affected[ev.affected.length - 1]);
            break;
          }
          if (!inVolley) sfx.rocket();
          this.triggerShake(ev.bandWidth >= 3 ? 8 : 4, 0.22);
          const originCell = this.visGrid[ev.origin.r]?.[ev.origin.c];
          if (originCell?.piece?.kind === 'power') {
            this.visPieces.delete(originCell.piece.id);
            originCell.piece = null;
          }
          const pt = this.cellCenter(ev.origin.r, ev.origin.c);
          const distance = (p: Pos) => Math.max(Math.abs(p.r - ev.origin.r), Math.abs(p.c - ev.origin.c));
          const reach = Math.max(1, ...ev.affected.map(distance));
          const travel = featured ? 625 : 390;
          // 火箭的位移是 .48t + .52t²。用同一条曲线反解每格的命中时间。
          const arrival = (p: Pos) => {
            const d = distance(p) / (reach + .5);
            return travel * 2 * d / (.48 + Math.sqrt(.48 ** 2 + 2.08 * d));
          };
          for (const axis of ev.axes) {
            this.beams.push({
              x: pt.x,
              y: pt.y,
              axis,
              bandWidth: ev.bandWidth, reach: (reach + .5) * this.cellSize,
              t: 0,
              duration: travel / 820,
            });
          }
          if (inVolley) {
            for (const p of ev.affected) recordArrival(p, arrival(p));
            sweeps.push(this.wait(travel / .82));
          } else if (events[idx + 1]?.type === 'damage') {
            hitDelay = p => Math.round(arrival(p));
          } else {
            await this.wait(150);
          }
          break;
        }

        case 'bomb_explode': {
          if (!inVolley) sfx.bomb();
          this.triggerShake(ev.radius >= 3 ? 6 : 4, 0.2);
          const originCell = this.visGrid[ev.origin.r]?.[ev.origin.c];
          if (originCell?.piece?.kind === 'power') {
            this.visPieces.delete(originCell.piece.id);
            originCell.piece = null;
          }
          const pt = this.cellCenter(ev.origin.r, ev.origin.c);
          const travel = featured ? 570 : 325;
          this.waves.push({
            x: pt.x, y: pt.y, maxRadius: (ev.radius + .55) * this.cellSize,
            t: 0, duration: travel / 820,
          });
          this.spawnParticles(ev.origin.r, ev.origin.c, 10, '#ffcf64', 'star', this.cellSize * 3);
          const impact = (p: Pos) => Math.round(travel * Math.max(Math.abs(p.r - ev.origin.r), Math.abs(p.c - ev.origin.c)) / ev.radius);
          if (inVolley) {
            for (const p of ev.affected) recordArrival(p, impact(p));
            sweeps.push(this.wait(travel / .82));
          } else if (events[idx + 1]?.type === 'damage') {
            hitDelay = impact;
          } else {
            await this.wait(180);
          }
          break;
        }

        case 'copter_launch': {
          if (inVolley) {
            const to = ev.flights[0]?.to;
            const distance = to ? Math.hypot(to.r - ev.origin.r, to.c - ev.origin.c) : 0;
            const duration = .72 + Math.min(.36, distance * .045);
            if (to) recordArrival(to, duration * 1000 - 35);
            sweeps.push(this.launchBoomerangs(ev, duration, true));
          } else {
            sfx.boomerang();
            const duration = featured ? .85 : .7;
            const landed = this.launchBoomerangs(ev, duration);
            if (events[idx + 1]?.type === 'damage' && !ev.flights[0]?.payloadPower) {
              ev.flights.forEach((f, i) => recordArrival(f.to, duration * 1000 + i * 105 - 35));
            } else {
              await landed;
            }
          }
          break;
        }

        case 'rainbow_zap': {
          if (!ev.targets.length) break;
          finishRainbow = sfx.rainbowStart();
          const source = this.visGrid[ev.origin.r][ev.origin.c];
          if (source.piece?.kind === 'power') {
            this.visPieces.delete(source.piece.id);
            source.piece = null;
          }
          // 按顺时针扫描。每条光束携带原目标的道具信息，排序不改变转化位置。
          const angle = (p: Pos) => Math.atan2(p.c - ev.origin.c, ev.origin.r - p.r);
          const interval = ev.createdPowers ? Math.min(78, 610 / Math.max(1, ev.targets.length - 1)) : 40;
          const rays = ev.targets.map((pos, i) => ({ pos, created: ev.createdPowers?.[i] }))
            .sort((a, b) => angle(a.pos) - angle(b.pos))
            .map((ray, i) => ({ ...ray, arrival: 410 + interval * i }));
          const fx: RainbowEffect = {
            kind: 'cast', origin: ev.origin, superMode: ev.superMode, color: tileColor(ev.targetColor),
            elapsed: 0, duration: rays[rays.length - 1].arrival + 225, rays,
          };
          this.rainbows.add(fx);
          let lit = 0;
          const cast = this.addTween(fx.duration, u => {
            fx.elapsed = u * fx.duration;
            const previous = lit;
            while (lit < rays.length && rays[lit].arrival <= fx.elapsed) {
              const { pos, created } = rays[lit++];
              if (!created) continue;
              const cell = this.visGrid[pos.r][pos.c];
              if (cell.piece) this.visPieces.delete(cell.piece.id);
              cell.piece = { ...created.piece };
              this.visPieces.set(created.piece.id, {
                id: created.piece.id, piece: { ...created.piece }, ...pos,
                scaleX: 1, scaleY: 1, alpha: 1, rot: 0, shakeAmp: 0,
                formedAt: this.totalTime,
              });
              this.spawnParticles(pos.r, pos.c, 4, '#fff4ba', 'star', this.cellSize * 2);
            }
            if (lit > previous) {
              if (ev.createdPowers) sfx.rainbowChime((lit - 1) / Math.max(1, rays.length - 1));
              else if (lit === rays.length) sfx.rainbowRelease();
            }
          }).then(() => {
            this.rainbows.delete(fx);
            if (!this.cancelled) this.triggerShake(ev.superMode ? 5 : 3, .18);
          });
          if (ev.createdPowers) {
            await cast;
            if (this.cancelled) break;
            volleyEnd = idx + ev.createdPowers.length;
            sfx.rainbowRelease();
          } else {
            // 木片在爆开前先压缩 106ms，冰层即时碎裂。激光抵达时才出现爆点。
            for (const { pos, arrival } of rays) {
              recordArrival(pos, arrival - (this.visGrid[pos.r][pos.c].overlay ? 0 : 106));
            }
            sweeps.push(cast);
          }
          break;
        }

        case 'rainbow_rainbow': {
          const origin = { r: (ev.originA.r + ev.originB.r) / 2, c: (ev.originA.c + ev.originB.c) / 2 };
          const distance = (p: Pos) => Math.hypot(p.r - origin.r, p.c - origin.c);
          const reach = Math.max(1, ...ev.affected.map(distance));
          const { charge, travel, fade } = waveTiming;
          const fx: RainbowEffect = {
            kind: 'wave', origin, reach, superMode: ev.superMode, elapsed: 0, duration: charge + travel + fade,
          };
          this.rainbows.add(fx);
          finishRainbow = sfx.rainbowStart();
          const release = charge + travel * .7;
          sweeps.push(this.addTween(fx.duration, u => {
            const ms = u * fx.duration;
            if (fx.elapsed < charge && ms >= charge) {
              sfx.rainbowChime(0);
              this.triggerShake(6, .26);
              this.spawnParticles(origin.r, origin.c, 16, '#fff1aa', 'star', this.cellSize * 4.2);
            }
            if (fx.elapsed < release && ms >= release) sfx.rainbowRelease();
            fx.elapsed = ms;
          }).then(() => { this.rainbows.delete(fx); }));
          hitDelay = p => {
            const cell = this.visGrid[p.r][p.c];
            return Math.round(charge + travel * distance(p) / reach) - (cell.overlay || cell.blocker ? 0 : 106);
          };
          break;
        }

        case 'hammer_hit': {
          await this.playTargetTool('hammer', ev.pos);
          break;
        }

        case 'damage': {
          const groups = new Map<number, typeof ev.hits>();
          if (arrivals.size) {
            for (const times of arrivals.values()) times.sort((a, b) => a - b);
            hitDelay = p => arrivals.get(this.visGrid[p.r][p.c])?.shift() ?? 0;
          }
          for (const hit of ev.hits) {
            const delay = hitDelay?.(hit.pos) ?? 0;
            if (!groups.has(delay)) groups.set(delay, []);
            groups.get(delay)!.push(hit);
          }
          arrivals.clear();
          // 各圈可以同时收缩，全部落完再补棋。得分只记一次。
          const rings = [...groups].sort(([a], [b]) => a - b);
          const sweep = Promise.all(rings.map(async ([delay, hits], ring) => {
            if (delay) await this.wait(delay);
            if (this.cancelled) return;
            let playedCrate = false;
            let playedIce = false;
            const shrinking: VisualPiece[] = [];

            for (const hit of hits) {
              const cell = this.visGrid[hit.pos.r]?.[hit.pos.c];
              if (!cell) continue;

              if (hit.layer === 'overlay') {
                if (!playedIce) {
                  sfx.iceBreak();
                  playedIce = true;
                }
                if (hit.destroyed) cell.overlay = null;
                else if (cell.overlay) cell.overlay.hp = Math.min(cell.overlay.hp, hit.remainingHp);
                this.spawnParticles(hit.pos.r, hit.pos.c, 7, '#9beeff', 'ice', this.cellSize * 3.4);
              } else if (hit.layer === 'blocker') {
                if (!playedCrate) {
                  sfx.crateBreak();
                  playedCrate = true;
                }
                if (hit.destroyed) cell.blocker = null;
                else if (cell.blocker) cell.blocker.hp = Math.min(cell.blocker.hp, hit.remainingHp);
                const col =
                  hit.detail === 'crate'
                    ? '#c97e38'
                    : hit.detail === 'honey'
                      ? '#ffb81c'
                      : '#eef8ff';
                const shape = hit.detail === 'crate' ? 'wood' : 'circle';
                this.spawnParticles(hit.pos.r, hit.pos.c, 7, col, shape, this.cellSize * 3.25);
              } else if (hit.layer === 'piece' && hit.piece) {
                const vp = this.visPieces.get(hit.piece.id);
                if (vp) shrinking.push(vp);
                if (cell.piece?.id === hit.piece.id) cell.piece = null;
              }
            }

            if (shrinking.length > 0) {
              const big = ev.hits.length > 6 || ev.combo > 1;
              const stagger = rings.length === 1 && shrinking.length <= 5 ? 12 : 0;
              const last = (shrinking.length - 1) * stagger;
              let bursts = 0;
              await this.addTween(285 + last, u => {
                for (let i = 0; i < shrinking.length; i++) {
                  const vp = shrinking[i];
                  const ms = Math.max(0, u * (285 + last) - i * stagger);
                  const wind = Math.min(1, ms / 106);
                  const press = Math.sin(Math.PI * wind);
                  const pop = wind * wind;
                  const shrink = easeOutCubic(Math.min(1, Math.max(0, (ms - 106) / 155)));
                  if (ms >= 106 && i === bursts) {
                    bursts++;
                    if (!i) {
                      if (finishRainbow) sfx.rainbowChime(ring / Math.max(1, rings.length - 1));
                      else sfx.match(ev.combo + Math.min(4, ring));
                    }
                    const col = vp.piece.kind === 'animal' ? tileColor(vp.piece.color) : '#f6b954';
                    this.spawnParticles(vp.r, vp.c, 1, col, 'impact', big ? 1 : .87);
                    this.spawnParticles(vp.r, vp.c, 6, col, 'chip', this.cellSize * (big ? 6.1 : 5.1));
                    this.spawnParticles(vp.r, vp.c, 3, '#fff4c7', 'star', this.cellSize * 4.25);
                  }
                  vp.scaleX = (1 - press * .045 + pop * .17) * (1 - shrink);
                  vp.scaleY = (1 - press * .14 + pop * .18) * (1 - shrink);
                  vp.glow = pop * .8;
                  vp.alpha = 1 - shrink;
                }
              });
              for (const vp of shrinking) this.visPieces.delete(vp.id);
            } else {
              if (finishRainbow) sfx.rainbowChime(ring / Math.max(1, rings.length - 1));
              await this.wait(105);
            }
          })).then(() => {
            if (ev.waveScore > 0 && !this.cancelled) {
              this.syncedScore += ev.waveScore;
              this.cb.onScoreVisual?.(ev.waveScore);
              const anchor = ev.hits[Math.floor(ev.hits.length / 2)]?.pos;
              if (anchor) {
                const txt =
                  ev.combo > 1 ? `${ev.combo}连消 +${ev.waveScore}` : `+${ev.waveScore}`;
                this.spawnText(anchor.r, anchor.c, txt);
              }
            }
          });
          await sweep;
          featured = false;
          break;
        }

        case 'carpet_spread': {
          const cells = ev.cells.map(p => this.visGrid[p.r][p.c]);
          const stagger = Math.min(38, 180 / Math.max(1, cells.length - 1));
          const duration = 190 + stagger * (cells.length - 1);
          for (const cell of cells) {
            cell.underlay = { type: 'carpet' };
            this.laying.set(cell, 0);
          }
          await this.addTween(duration, u => {
            cells.forEach((cell, i) => {
              const t = Math.max(0, Math.min(1, (u * duration - i * stagger) / 190));
              this.laying.set(cell, easeOutCubic(t));
            });
          });
          for (const cell of cells) this.laying.delete(cell);
          break;
        }

        case 'goal_collect': {
          // 同波只飞回一枚，按本批数量入账，避免跨波抢先计入仍在飞行的目标。
          const batch = new Map([[ev.goalKey, ev]]);
          while (idx + 1 < events.length) {
            const next = events[idx + 1];
            if (next.type !== 'goal_collect') break;
            const amount = (batch.get(next.goalKey)?.amount ?? 0) + next.amount;
            batch.set(next.goalKey, { ...next, amount });
            idx++;
          }
          for (const goal of batch.values()) {
            const client = this.cellToClient(goal.from.r, goal.from.c);
            const collection = this.cb.onGoalVisualProgress?.(
              goal.goalKey, goal.amount, client.x, client.y,
            );
            if (collection) {
              this.collections.add(collection);
              collection.then(() => this.collections.delete(collection));
            }
          }
          break;
        }

        case 'drop_collect': {
          sfx.coin();
          const vp = this.visPieces.get(ev.pieceId);
          if (vp) {
            const sr = vp.r;
            await this.addTween(220, u => {
              vp.r = sr + u * 1.1;
              vp.scaleX = vp.scaleY = 1 + u * 0.25;
              vp.alpha = 1 - u;
            });
            this.visPieces.delete(ev.pieceId);
          }
          const cell = this.visGrid[ev.from.r]?.[ev.from.c];
          if (cell && cell.piece?.id === ev.pieceId) cell.piece = null;
          this.spawnParticles(ev.from.r, ev.from.c, 12, '#ffe552', 'star', 220);
          break;
        }

        case 'fall': {
          // 为所有新生成的方块创建视觉实体
          const items: Array<{ vp: VisualPiece; path: Pos[]; spawned: boolean }> = [];
          let maxSegments = 1;
          for (const m of ev.moves) {
            maxSegments = Math.max(maxSegments, m.path.length - 1);
            let vp = this.visPieces.get(m.pieceId);
            if (!vp) {
              vp = {
                id: m.pieceId,
                piece: { ...m.piece },
                r: m.path[0].r,
                c: m.path[0].c,
                scaleX: 0.9,
                scaleY: 0.9,
                alpha: m.spawned ? 0.3 : 1,
                rot: 0,
                shakeAmp: 0,
              };
              this.visPieces.set(vp.id, vp);
            }
            // 清空起点镜像格引用
            const startPos = m.path[0];
            if (startPos.r >= 0 && this.visGrid[startPos.r]?.[startPos.c]?.piece?.id === m.pieceId) {
              this.visGrid[startPos.r][startPos.c].piece = null;
            }
            items.push({ vp, path: m.path, spawned: m.spawned });
          }

          // 补入的木片逐个进场，顺着实际落点路径加速，再轻轻回弹。
          const duration = Math.min(470, 190 + maxSegments * 40);
          await this.addTween(duration + 100, u => {
            const ms = u * (duration + 100);
            for (const { vp, path, spawned } of items) {
              const segs = path.length - 1;
              if (segs <= 0) continue;
              // 同列最下方先着地。短路径提前一两帧，整波仍在同一时间收稳。
              const land = duration - Math.min(34, (maxSegments - segs) * 9);
              const lag = spawned ? land * (1 - Math.sqrt(segs / maxSegments)) : 0;
              const t = Math.max(0, Math.min(1, (ms - lag) / (land - lag)));
              const settle = Math.max(0, Math.min(1, (ms - land) / 100));
              const bounce = Math.sin(settle * Math.PI * 2) * (1 - settle) ** 1.4;
              const progress = t * (.22 + t * (2.06 - 1.28 * t)) * segs;
              const segIdx = Math.min(segs - 1, Math.floor(progress));
              const localU = progress - segIdx;
              const a = path[segIdx];
              const b = path[segIdx + 1];
              vp.r = a.r + (b.r - a.r) * localU;
              vp.c = a.c + (b.c - a.c) * localU;
              vp.alpha = spawned ? Math.min(1, t * 3.6) : 1;
              const stretch = .068 * Math.sin(Math.PI * t) - .15 * bounce;
              vp.scaleX = 1 - stretch;
              vp.scaleY = 1 + stretch;
              vp.r += .04 * bounce;
            }
          });

          for (const { vp, path } of items) {
            const end = path[path.length - 1];
            const destCell = this.visGrid[end.r]?.[end.c];
            if (destCell) destCell.piece = { ...vp.piece };
          }
          break;
        }

        case 'honey_spread': {
          sfx.crateBreak();
          const cell = this.visGrid[ev.to.r]?.[ev.to.c];
          if (cell) {
            if (cell.piece) this.visPieces.delete(cell.piece.id);
            cell.piece = null;
            cell.blocker = { type: 'honey', hp: 1, maxHp: 1 };
          }
          this.spawnParticles(ev.to.r, ev.to.c, 10, '#ffbf1f', 'circle', 150);
          await this.wait(160);
          break;
        }

        case 'shuffle': {
          sfx.tool('shuffle');
          if (idx === 0 && tool === 'shuffle') {
            const pos = { r: (finalState.rows - 1) / 2, c: (finalState.cols - 1) / 2 };
            this.toolEffect = { tool, pos, end: pos, progress: 0, rebound: 0 };
          }
          const movers = ev.moves
            .map(m => ({ vp: this.visPieces.get(m.pieceId), from: m.from, to: m.to }))
            .filter((x): x is { vp: VisualPiece; from: Pos; to: Pos } => Boolean(x.vp));
          await this.addTween(320, u => {
            if (this.toolEffect) this.toolEffect.progress = u;
            const e = easeInOutQuad(u);
            for (const m of movers) {
              m.vp.r = m.from.r + (m.to.r - m.from.r) * e;
              m.vp.c = m.from.c + (m.to.c - m.from.c) * e;
              m.vp.rot = Math.sin(u * Math.PI) * 0.35;
            }
          });
          this.toolEffect = null;
          for (const m of movers) m.vp.rot = 0;
          break;
        }

        case 'combo_banner': {
          const words =
            ev.combo >= 5 ? '不可思议!' : ev.combo === 4 ? '太棒了!' : '漂亮连击!';
          this.spawnText(ev.pos.r, ev.pos.c, words, '#fff980', '#b82500', 0.62, 0.92);
          break;
        }

      }
      // 本轮后面不会再碰到的格子可立即接下一划，并行特效全部落完前仍保留占用。
      if (!sweeps.length) {
        for (const [cell, last] of lastUse) if (last <= idx) lastUse.delete(cell);
      }
    }

    if (sweeps.length) await Promise.all(sweeps);
    finishRainbow?.(this.cancelled || !!signal?.aborted);
    // 结算只等待实际在播的效果。循环待机动画不参与等待。
    if (finalState.status !== 'playing' && !signal?.aborted) {
      const tail = Math.max(0, this.shakeTimer,
        ...this.particles.map(p => p.maxLife - p.life),
        ...[...this.boomerangs, ...this.waves, ...this.beams, ...this.texts]
          .map(fx => fx.duration - fx.t),
        ...Array.from(this.visPieces.values(), vp =>
          vp.formedAt === undefined ? 0 : vp.formedAt + .55 - this.totalTime),
      );
      if (tail > 0) await this.wait(tail * 1000);
      await Promise.all(this.collections);
    }
    signal?.removeEventListener('abort', finish);
    if (this.cancelled || signal?.aborted) {
      this.terrainKey = '';
      this.particles.length = this.texts.length = 0;
      this.boomerangs.length = this.waves.length = this.beams.length = 0;
      this.rainbows.clear();
    }
    this.cancelled = false;
  }

  public frame(scene: PlayScene, dt: number): void {
    this.totalTime += dt;
    this.update(dt);
    this.render(scene);
  }

  private update(dt: number): void {
    // 每帧跟随最近一次指针位置；约 40ms 内追上 95% 的距离。
    if (this.dragMotion.size) {
      const follow = 1 - Math.exp(-75 * dt);
      for (const [vp, dest] of this.dragMotion) {
        vp.r += (dest.r - vp.r) * follow;
        vp.c += (dest.c - vp.c) * follow;
        if (Math.abs(vp.r - dest.r) + Math.abs(vp.c - dest.c) < 0.001) {
          vp.r = dest.r;
          vp.c = dest.c;
          if (!this.dragStart) this.dragMotion.delete(vp);
        }
      }
    }
    // 推进 tweens
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.elapsed += dt;
      const u = Math.min(1, tw.elapsed / tw.duration);
      tw.onUpdate(u);
      if (u >= 1) {
        this.tweens.splice(i, 1);
        tw.resolve();
      }
    }

    for (const vp of this.visPieces.values()) {
      if (vp.shakeAmp > 0) {
        vp.shakeAmp = Math.max(0, vp.shakeAmp - dt * 16);
      }
    }

    // 震屏衰减
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }

    // 阻力和重力解析积分，30/60/120 Hz 都沿同一条轨迹。单趟压紧数组。
    let live = 0;
    const drag = 4.8;
    const decay = Math.exp(-drag * dt);
    const travel = (1 - decay) / drag;
    for (const p of this.particles) {
      p.life += dt;
      if (p.life >= p.maxLife) continue;
      const terminal = p.gravity / drag;
      p.x += p.vx * travel;
      p.y += (p.vy - terminal) * travel + terminal * dt;
      p.vx *= decay;
      p.vy = (p.vy - terminal) * decay + terminal;
      p.rot += p.vrot * dt;
      p.alpha = 1 - (p.life / p.maxLife) ** 2;
      this.particles[live++] = p;
    }
    this.particles.length = live;

    // 双向火箭
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].t += dt;
      if (this.beams[i].t >= this.beams[i].duration) this.beams.splice(i, 1);
    }

    // 冲击波
    for (let i = this.waves.length - 1; i >= 0; i--) {
      this.waves[i].t += dt;
      if (this.waves[i].t >= this.waves[i].duration) this.waves.splice(i, 1);
    }

    // 回旋镖沿各自航线抵达落点
    for (let i = this.boomerangs.length - 1; i >= 0; i--) {
      const c = this.boomerangs[i];
      c.t += dt;
      if (c.t >= c.duration) {
        this.boomerangs.splice(i, 1);
      }
    }

    // 飘字
    for (let i = this.texts.length - 1; i >= 0; i--) {
      this.texts[i].t += dt;
      if (this.texts[i].t >= this.texts[i].duration) this.texts.splice(i, 1);
    }
  }

  private render(scene: PlayScene): void {
    if (!this.state || !this.visGrid.length) return;
    const state = this.state;
    const shake = this.shakeIntensity * this.shakeTimer / .3;
    scene.layout(this.width, this.height, this.dpr,
      Math.sin(this.shakeTimer * 68) * shake * .48,
      Math.sin(this.shakeTimer * 95) * shake * .63);
    const key = [this.width, this.height, this.dpr, this.originX, this.originY, this.cellSize].join(',');
    scene.paint('floor', this.terrainKey !== key, ctx => {
      const visual = { ...state, grid: this.visGrid };
      this.terrainClip = drawBoardTerrain(ctx, visual, traceBoardLoops(visual), this.originX, this.originY, this.cellSize);
      this.terrainKey = key;
    });

    // 2. 木地板
    for (let r = 0; r < this.state.rows; r++) {
      for (let c = 0; c < this.state.cols; c++) {
        const cell = this.visGrid[r][c];
        if (!cell.active || cell.underlay?.type !== 'carpet') continue;
        const x = this.originX + c * this.cellSize;
        const y = this.originY + r * this.cellSize;
        const t = this.laying.get(cell) ?? 1;
        if (t === 0) continue;
        const edge = (this.cellSize - 2) * t;
        const inset = (this.cellSize - edge) / 2;
        scene.sprite('carpet', x + inset + edge / 2, y + inset + edge / 2 - 6 * (1 - t), edge);
      }
    }

    // 3. 选中/提示/工具悬停高亮底框
    if (this.selected || this.dragStart || this.hinted || this.activeTool || state.goals.some(g => g.type === 'drop')) {
      scene.paint('guides', true, ctx => {
        drawDropArrows(ctx, state, this.originX, this.originY, this.cellSize, this.totalTime);
        this.drawSelectionHighlights(ctx);
      });
    }

    // 4. 中层固定障碍物（木箱、云团、蜂蜜）
    for (let r = 0; r < this.state.rows; r++) {
      for (let c = 0; c < this.state.cols; c++) {
        const cell = this.visGrid[r][c];
        if (!cell.active || !cell.blocker) continue;
        const x = this.originX + c * this.cellSize;
        const y = this.originY + r * this.cellSize;
        let key: SpriteKey = 'honey';
        if (cell.blocker.type === 'crate') {
          const hp = Math.max(1, Math.min(3, cell.blocker.hp)) as 1 | 2 | 3;
          key = `crate:${hp}`;
        } else if (cell.blocker.type === 'cloud') {
          const hp = Math.max(1, Math.min(2, cell.blocker.hp)) as 1 | 2;
          key = `cloud:${hp}`;
        }
        scene.sprite(key, x + this.cellSize / 2, y + this.cellSize / 2, this.cellSize);
      }
    }

    let hasPrism = false;
    // 5. 实体棋子与道具
    for (const vp of this.visPieces.values()) {
      const pt = this.cellCenter(vp.r, vp.c);
      let sx = vp.scaleX;
      let sy = vp.scaleY;
      let offsetY = 0;
      let rot = vp.rot;

      if (this.hinted?.some(p => p.r === vp.r && p.c === vp.c)) {
        const pulse = Math.sin(this.totalTime * 5) * .045;
        sx *= 1 + pulse;
        sy *= 1 + pulse;
      }

      // 拖动中的棋子保持在最上方，悬停只放大非拖动态。
      const held = this.dragStart?.pos;
      if (
        held && !this.activeTool &&
        this.visGrid[held.r][held.c].piece?.id === vp.id
      ) {
        sx *= 1.12;
        sy *= 1.12;
      } else if (
        !held &&
        this.hoverPos &&
        Math.round(vp.r) === this.hoverPos.r &&
        Math.round(vp.c) === this.hoverPos.c &&
        this.canSlide(this.hoverPos)
      ) {
        sx *= 1.07;
        sy *= 1.07;
      }

      let spinFrame = 0;
      if (vp.piece.kind === 'power') {
        const age = vp.formedAt === undefined ? 1 : this.totalTime - vp.formedAt;
        const t = Math.min(1, age / .55);
        const lift = Math.sin(Math.PI * t);
        const entry = Math.min(1, age / .32);
        // 先弹开再收稳。旋转单独使用真实时间，不随连消加速。
        const pop = 1 + .68 * (entry - 1) ** 2 * (3 * entry - 1);
        const disco = vp.piece.power === 'rainbow' || vp.piece.power === 'super_rainbow';
        const scale = disco ? 1 - (1 - entry) ** 3 : pop * (1 + Math.sin(this.totalTime * 3.3 + vp.id) * .024);
        sx *= scale;
        sy *= scale;
        if (vp.piece.power === 'rocket_h') {
          sx *= 1 + lift * .18;
          sy *= 1 - lift * .09;
        } else if (vp.piece.power === 'rocket_v') {
          sy *= 1 + lift * .18;
          sx *= 1 - lift * .09;
        } else if (vp.piece.power === 'bomb') {
          rot += Math.sin(t * Math.PI * 3) * .32 * (1 - t);
          offsetY -= lift * this.cellSize * .08;
        } else if (disco) {
          hasPrism ||= t < 1;
        } else if (vp.piece.power === 'copter') {
          const turn = (1 - t) ** 3 * (1 + 3 * t);
          spinFrame = Math.round(108 * (1 - turn)) % 108;
          rot += .07 * Math.sin(this.totalTime * 2 + vp.id);
          offsetY -= (.085 * lift + .024 * Math.sin(this.totalTime * 3 + vp.id)) * this.cellSize;
        }
      }

      const jx = vp.shakeAmp > 0 ? (Math.random() - 0.5) * vp.shakeAmp * 2 : 0;
      const jy = vp.shakeAmp > 0 ? (Math.random() - 0.5) * vp.shakeAmp * 2 : 0;

      const x = pt.x + jx, y = pt.y + offsetY + jy;
      const size = this.cellSize * .94;
      const power = vp.piece.kind === 'power';
      const glow = vp.glow || (power ? .53 : 0);
      if (glow) scene.sprite('fx:halo', x, y, size * 1.5, size * 1.5, 0, glow * vp.alpha);
      if (vp.piece.kind === 'power' && vp.piece.power === 'copter') {
        scene.sprite('flight', x, y, size * sx, size * sy, rot, vp.alpha, spinFrame);
      } else {
        scene.sprite(pieceSpriteKey(vp.piece), x, y, size * sx, size * sy, rot, vp.alpha);
      }
    }

    // 6. 表层冰晶覆罩（Overlay）
    for (let r = 0; r < this.state.rows; r++) {
      for (let c = 0; c < this.state.cols; c++) {
        const cell = this.visGrid[r][c];
        if (!cell.active || !cell.overlay) continue;
        const x = this.originX + c * this.cellSize;
        const y = this.originY + r * this.cellSize;
        const hp = Math.max(1, Math.min(2, cell.overlay.hp)) as 1 | 2;
        scene.sprite(`ice:${hp}`, x + this.cellSize / 2, y + this.cellSize / 2, this.cellSize);
      }
    }

    // 栅栏在地板和木片之上，铺满地板后仍看得清阻隔方向。
    for (const { r, c, side } of state.level.walls ?? []) {
      const vertical = side === 'left' || side === 'right';
      const offset = side === 'right' || side === 'bottom' ? .5 : -.5;
      const { x, y } = this.cellCenter(r + (vertical ? 0 : offset), c + (vertical ? offset : 0));
      scene.sprite('fx:fence', x, y, this.cellSize, this.cellSize, vertical ? 0 : Math.PI / 2);
    }

    if (this.hinted || hasPrism || this.toolEffect || this.rainbows.size) {
      scene.paint('overlay', true, ctx => this.drawGuides(ctx, hasPrism));
    }
    this.drawEffects(scene);
  }

  private drawGuides(ctx: CanvasRenderingContext2D, hasPrism: boolean): void {
    if (hasPrism) {
      for (const vp of this.visPieces.values()) {
        if (vp.formedAt === undefined || vp.piece.kind !== 'power' || (vp.piece.power !== 'rainbow' && vp.piece.power !== 'super_rainbow')) continue;
        const pt = this.cellCenter(vp.r, vp.c);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.scale(this.cellSize * vp.scaleX, this.cellSize * vp.scaleY);
        ctx.globalAlpha = vp.alpha;
        drawRainbowShine(ctx, this.totalTime - vp.formedAt);
        ctx.restore();
      }
    }
    if (this.hinted) {
      const [a, b] = this.hinted;
      if (a.r !== b.r || a.c !== b.c) {
        // 箭头在两格交界处轻推，不遮挡木片中心图案。
        const mid = this.cellCenter((a.r + b.r) / 2, (a.c + b.c) / 2);
        ctx.save();
        ctx.translate(mid.x, mid.y);
        ctx.rotate(Math.atan2(b.r - a.r, b.c - a.c));
        ctx.scale(this.cellSize / 48, this.cellSize / 48);
        ctx.translate(Math.sin(this.totalTime * 5) * 2.5, 0);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-8, 0);
        ctx.lineTo(8, 0);
        ctx.moveTo(2, -6);
        ctx.lineTo(8, 0);
        ctx.lineTo(2, 6);
        ctx.lineWidth = 8;
        ctx.strokeStyle = '#7d441f';
        ctx.stroke();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#fff9dd';
        ctx.stroke();
        ctx.restore();
      }
    }
    if (this.toolEffect) {
      ctx.save();
      ctx.translate(this.originX, this.originY);
      ctx.scale(this.cellSize, this.cellSize);
      drawToolEffect(ctx, this.toolEffect);
      ctx.restore();
    }
    for (const fx of this.rainbows) {
      const pt = this.cellCenter(fx.origin.r, fx.origin.c);
      ctx.save();
      // 光环和暗部严格沿异形棋盘裁切，镂空处保留街景。
      if (this.terrainClip) ctx.clip(this.terrainClip, 'evenodd');
      ctx.globalAlpha = .18 * Math.min(1, fx.elapsed / 230, (fx.duration - fx.elapsed) / 175);
      ctx.fillStyle = '#141828';
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.globalAlpha = 1;
      ctx.translate(pt.x, pt.y);
      ctx.scale(this.cellSize, this.cellSize);
      drawRainbow(ctx, fx, this.cellSize);
      ctx.restore();
    }

  }

  private drawSelectionHighlights(ctx: CanvasRenderingContext2D): void {
    const drawBox = (pos: Pos, fill: string, stroke: string) => {
      const x = this.originX + pos.c * this.cellSize;
      const y = this.originY + pos.r * this.cellSize;
      const pad = 2;
      ctx.save();
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = Math.max(2, this.cellSize * .065);
      ctx.beginPath();
      ctx.roundRect(x + pad, y + pad, this.cellSize - pad * 2, this.cellSize - pad * 2, 12);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    if (this.selected) {
      drawBox(this.selected, 'rgba(255, 227, 152, .48)', '#fff2c2');
    }
    if (this.dragStart && !this.activeTool) {
      drawBox(this.dragStart.pos, 'rgba(255, 246, 216, .32)', '#fff2c2');
      if (this.dragStart.target && this.dragStart.peak >= swipeDistance) {
        drawBox(this.dragStart.target, 'rgba(255, 210, 125, .36)', '#ffcf7e');
      }
    }
    if (this.hinted) {
      const alpha = 0.28 + Math.abs(Math.sin(this.totalTime * 5)) * 0.25;
      drawBox(this.hinted[0], `rgba(255, 220, 130, ${alpha})`, '#ffe69d');
      if (this.hinted[1].r !== this.hinted[0].r || this.hinted[1].c !== this.hinted[0].c) {
        drawBox(this.hinted[1], `rgba(255, 220, 130, ${alpha})`, '#ffe69d');
      }
    }
    if (this.activeTool && this.hoverPos && !this.busy) {
      const { r, c } = this.hoverPos;
      if (this.activeTool === 'hammer') {
        drawBox(this.hoverPos, '#ff604959', '#ff725b');
      } else {
        const row = this.activeTool === 'row';
        for (let i = 0; i < (row ? this.visGrid[r].length : this.visGrid.length); i++) {
          const pos = row ? { r, c: i } : { r: i, c };
          if (this.visGrid[pos.r][pos.c].active) drawBox(pos, '#ffdb793e', '#ffeaa2');
        }
      }
    }
  }

  private drawEffects(scene: PlayScene): void {
    const unit = this.cellSize;
    for (const beam of this.beams) {
      const u = beam.t / beam.duration, t = Math.min(1, u / .82);
      const reach = beam.reach * t * (.48 + .52 * t);
      const alpha = Math.min(1, (1 - u) * 5.56);
      const vertical = beam.axis === 'v';
      const turn = vertical ? Math.PI / 2 : 0;
      const opening = easeOutCubic(Math.min(1, t * 4));
      for (let i = 0; i < beam.bandWidth; i++) {
        const lane = (i - (beam.bandWidth - 1) / 2) * unit;
        const x = beam.x + (vertical ? lane : 0), y = beam.y + (vertical ? 0 : lane);
        const flash = Math.max(0, 1 - u * 3.6);
        if (flash) scene.sprite('fx:flash', x, y, unit * 2, unit * 2, turn, flash);
        for (const dir of [-1, 1]) {
          const angle = turn + (dir < 0 ? Math.PI : 0);
          const dx = vertical ? 0 : dir, dy = vertical ? dir : 0;
          const cx = x + dx * reach, cy = y + dy * reach;
          const flame = unit * (.72 + 1.55 * t + .13 * Math.sin(beam.t * 57)) * opening;
          const nozzle = unit * (.21 + .1 * opening);
          const tail = nozzle + flame / 2;
          scene.sprite('fx:trail', cx - dx * tail, cy - dy * tail, flame, unit * .63, angle, alpha);
          scene.sprite('fx:flash', cx - dx * nozzle, cy - dy * nozzle, unit * .74, unit * .58, angle, alpha * opening);
          for (let j = 0; j < 4; j++) {
            const age = (j * .25 + beam.t * 3.5) % 1;
            const distance = nozzle + flame * age;
            const drift = (j % 2 ? 1 : -1) * (.12 + .19 * age) * unit;
            scene.sprite('fx:twinkle', cx - dx * distance - dy * drift, cy - dy * distance + dx * drift,
              unit * .25, unit * .12, angle, (1 - age) * alpha * opening);
          }
          const size = unit * (.54 + .43 * opening);
          scene.sprite('flight', cx, cy, size, size, angle, alpha, 108 + Math.floor(beam.t * 54) % 24);
        }
      }
    }

    for (const w of this.waves) {
      const u = w.t / w.duration, rad = w.maxRadius * u;
      const alpha = Math.min(1, (1 - u) * 2.6);
      scene.sprite('fx:wave', w.x, w.y, rad * 2, rad * 2, 0, alpha * .86);
      scene.sprite('fx:wave', w.x, w.y, rad * 1.68, rad * 1.68, 0, alpha * .48);
      scene.sprite('fx:flash', w.x, w.y, unit * 3.5, unit * 3.5, u, Math.max(0, 1 - u * 2.5));
      for (let i = 0; i < 12; i++) {
        const angle = u * .44 + i * Math.PI / 6;
        const size = unit * (i % 2 ? .33 : .58) * (1 - .4 * u);
        scene.sprite('icon:star', w.x + rad * Math.cos(angle), w.y + rad * Math.sin(angle), size, size, angle, alpha);
      }
    }

    for (const c of this.boomerangs) this.drawFlight(scene, c);

    for (const p of this.particles) {
      const u = p.life / p.maxLife;
      if (p.shape === 'impact') {
        const diameter = p.size * (.44 + 1.54 * easeOutCubic(u));
        scene.sprite('fx:ring', p.x, p.y, diameter, diameter, p.rot + .15 * u, (1 - u) ** 1.4);
        const flare = p.size * (1.4 - u);
        scene.sprite('fx:flash', p.x, p.y, flare, flare, p.rot, Math.max(0, 1 - u * 2.2));
        continue;
      }
      const size = p.size * (1 + p.alpha);
      const solid = p.shape === 'chip' || p.shape === 'wood';
      const key: EffectKey = solid ? `fx:chip:${p.color}`
        : p.shape === 'ice' ? `fx:ice:${p.color}` : p.shape === 'star' ? 'fx:twinkle' : `fx:dot:${p.color}`;
      const stretch = solid ? .4 + .6 * Math.abs(Math.cos(p.rot)) : 1;
      scene.sprite(key, p.x, p.y, size, size * stretch, p.rot, p.alpha);
    }

    for (const t of this.texts) {
      const u = t.t / t.duration;
      const y = t.y - easeOutCubic(u) * unit * 1.12;
      const scale = .72 + .28 * easeOutCubic(Math.min(1, u * 5)) + .13 * Math.sin(Math.PI * Math.min(1, u * 3));
      scene.caption(t.text, t.x, y, t.color, t.stroke, t.size, scale, Math.min(1, (1 - u) * 3));
    }
  }

  private drawFlight(scene: PlayScene, c: FlyingBoomerang): void {
    const phase = c.t / c.duration;
    const t = Math.min(1, Math.max(0, (phase - .06) / .89));
    const u = t * t * (2.55 - 1.55 * t);
    const unit = this.cellSize;
    const lift = Math.sin(phase * Math.PI);
    const size = unit * (.94 + (c.volley ? .19 : .42) * lift - .34 * t ** 8);
    const alpha = Math.min(1, (1 - phase) * 12);
    const x = (1 - u) ** 2 * c.fromX + 2 * (1 - u) * u * c.ctrlX + u * u * c.toX;
    const y = (1 - u) ** 2 * c.fromY + 2 * (1 - u) * u * c.ctrlY + u * u * c.toY;
    scene.sprite('fx:shadow', x, y + unit * (.23 + lift * .35), size, size * .47, 0, .48 * alpha);

    // 每圈 108 帧。两道淡影跟随旋转，合成多枚时只保留一层。
    const spin = Math.round(108 * c.t * (1.9 + phase));
    for (let i = c.volley ? 1 : 2; i > 0; i--) {
      const past = spin - i * 7;
      if (past < 0) continue;
      scene.sprite('flight', x, y, size, size, 0, .21 * lift * alpha / i, past % 108);
    }
    scene.sprite('flight', x, y, size, size, 0, alpha, spin % 108);
    if (c.payloadPower) {
      scene.sprite(`power:${c.payloadPower}`, x, y + size * .25, size * .49, size * .49, 0, alpha);
    }
    const hit = Math.max(0, (phase - .88) / .12);
    if (hit) scene.sprite('fx:flash', c.toX, c.toY, unit * hit * 1.4, unit * hit * 1.4, .3, hit);
  }
}
