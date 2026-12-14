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
import { SpriteKey, getSprite, drawPlane, tileColor } from './sprites';
import { drawBoardTerrain, drawDropArrows, traceBoardLoops } from './terrain';
import { drawToolEffect, ToolEffect } from './toolEffects';
import { drawRainbow, drawRainbowShine, RainbowEffect, waveTiming } from './rainbowEffects';
import { sfx } from '../audio/sfx';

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
  shape: 'circle' | 'chip' | 'star' | 'wood' | 'ice';
}

interface BeamEffect {
  x: number;
  y: number;
  axis: 'h' | 'v';
  bandWidth: number;
  reach: number;
  t: number;
  duration: number;
  color: string;
}

interface ShockwaveEffect {
  x: number;
  y: number;
  maxRadius: number;
  t: number;
  duration: number;
}

interface FlyingPlane {
  fromX: number;
  fromY: number;
  ctrlX: number;
  ctrlY: number;
  toX: number;
  toY: number;
  payloadPower?: 'rocket_h' | 'rocket_v' | 'bomb';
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

// 只占用动画实际会改动的格子。飞机掠过的棋子可以照常滑动。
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
  private ctx: CanvasRenderingContext2D;
  private cb: BoardCanvasCallbacks;

  private state: BoardState | null = null;
  private syncedScore = 0;
  private cancelled = false;
  private laying = new Map<Cell, number>();
  private visGrid: Cell[][] = [];
  private visPieces = new Map<number, VisualPiece>();
  private terrainLayer = document.createElement('canvas');
  private terrainKey = '';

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
    pos: Pos; x: number; y: number; pointerId: number; moved: boolean; leftHome: boolean; target: Pos | null;
  } | null = null;
  private dragMotion = new Map<VisualPiece, Pos>();
  private busy = false;
  private playing = new Map<Set<Cell>, Promise<void>>();
  private collections = new Set<Promise<void>>();

  private tweens: ActiveTween[] = [];
  private particles: Particle[] = [];
  private beams: BeamEffect[] = [];
  private waves: ShockwaveEffect[] = [];
  private rainbows = new Set<RainbowEffect>();
  private planes: FlyingPlane[] = [];
  private texts: FloatingText[] = [];
  private toolEffect: ToolEffect | null = null;
  private shakeTimer = 0;
  private shakeIntensity = 0;

  private rafId = 0;
  private lastTime = 0;
  private totalTime = 0;
  private resizeObserver: ResizeObserver;

  constructor(canvas: HTMLCanvasElement, callbacks: BoardCanvasCallbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.cb = callbacks;

    this.bindPointerEvents();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas.parentElement ?? canvas);
    this.resize();

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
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
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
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
    this.canvas.addEventListener('pointerdown', e => {
      if (this.dragStart || !this.state || !e.isPrimary || e.button !== 0) return;
      const pos = this.clientToCell(e.clientX, e.clientY);
      if (!pos || (this.busy && !this.canSlide(pos))) return;
      this.hinted = null;
      this.hoverPos = pos;
      this.dragStart = { pos, x: e.clientX, y: e.clientY, pointerId: e.pointerId, moved: false, leftHome: false, target: null };
      // 抓起的棋子最后绘制，滑动交错时不会被邻格遮住。
      const piece = this.visGrid[pos.r][pos.c].piece;
      const vp = piece && this.visPieces.get(piece.id);
      if (vp) {
        this.visPieces.delete(vp.id);
        this.visPieces.set(vp.id, vp);
      }
      this.canvas.setPointerCapture(e.pointerId);
    });

    // 拖动仅改变镜像棋子的位置，松开时再向引擎提交一次。
    const handleDrag = (e: PointerEvent, released: boolean) => {
      const start = this.dragStart;
      if (!start || start.pointerId !== e.pointerId || !this.state) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      const amount = Math.max(Math.abs(dx), Math.abs(dy)) / this.cellSize;
      const { r, c } = start.pos;
      // 以按下点为准，贴着格边轻触时即使跨线也仍是点选。
      const swiping = amount >= .26;
      const atHome = this.hoverPos?.r === r && this.hoverPos.c === c;
      if (swiping) {
        start.moved = true;
        if (!atHome) start.leftHome = true;
      }
      if (released && (!swiping || (start.leftHome && atHome))) {
        this.cancelDrag();
        if (!start.moved && (!this.busy || this.canSlide(start.pos))) this.cb.onTapCell(start.pos);
        return;
      }
      if (amount < .06) {
        if (start.target) this.previewPair(start.pos, start.target, 0);
        start.target = null;
        return;
      }
      // 手指在对角线附近轻微晃动时，沿用上次方向，避免反复切换邻格。
      const alongX = Math.abs(dx) - Math.abs(dy);
      const horizontal = start.target && amount > 0.12 && Math.abs(alongX) < this.cellSize * 0.12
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
        const distance = Math.abs(target.r === r ? dx : dy) / this.cellSize;
        this.previewPair(start.pos, target, Math.min(1, distance));
        return;
      }
      this.cancelDrag();
      this.cb.onSwapAttempt(start.pos, target);
    };

    this.canvas.addEventListener('pointermove', e => {
      this.hoverPos = this.clientToCell(e.clientX, e.clientY);
      handleDrag(e, false);
    });
    this.canvas.addEventListener('pointerup', e => {
      this.hoverPos = this.clientToCell(e.clientX, e.clientY);
      handleDrag(e, true);
    });
    const cancel = (e: PointerEvent) => {
      if (this.dragStart?.pointerId === e.pointerId) this.cancelDrag();
    };
    this.canvas.addEventListener('pointercancel', cancel);
    this.canvas.addEventListener('lostpointercapture', cancel);
    this.canvas.addEventListener('pointerleave', () => {
      this.hoverPos = null;
    });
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
    const solid = shape === 'wood' || shape === 'chip' || shape === 'ice';
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.7;
      const spd = speed * (0.45 + Math.random() * 0.85);
      this.particles.push({
        x: pt.x + (Math.random() - 0.5) * this.cellSize * 0.35,
        y: pt.y + (Math.random() - 0.5) * this.cellSize * 0.35,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - this.cellSize * (solid ? 1.7 : .9),
        gravity: this.cellSize * (solid ? 14 : 6),
        size: this.cellSize * (shape === 'wood' ? 0.16 : 0.13) * (0.7 + Math.random() * 0.6),
        color,
        alpha: 1,
        life: 0,
        maxLife: (solid ? .36 : .28) + Math.random() * .16,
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
    duration = 0.78,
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

  private async launchPlanes(ev: Extract<GameEvent, { type: 'copter_launch' }>, duration: number, laneOffset = 0): Promise<void> {
    const originCell = this.visGrid[ev.origin.r]?.[ev.origin.c];
    if (originCell?.piece?.kind === 'power') {
      this.visPieces.delete(originCell.piece.id);
      originCell.piece = null;
    }
    const start = this.cellCenter(ev.origin.r, ev.origin.c);
    const flights: FlyingPlane[] = ev.flights.map((f, i) => {
      const target = this.cellCenter(f.to.r, f.to.c);
      const lane = i - (ev.flights.length - 1) / 2 + laneOffset;
      const high = Math.min(start.y, target.y);
      const arc = high < this.cellSize * 1.6 ? 1.35 : -1.65;
      return {
        fromX: start.x, fromY: start.y, toX: target.x, toY: target.y,
        ctrlX: Math.max(this.cellSize / 2, Math.min(this.width - this.cellSize / 2,
          (start.x + target.x) / 2 + lane * this.cellSize * 1.6)),
        ctrlY: high + this.cellSize * (arc + .55 * lane),
        payloadPower: f.payloadPower, t: 0, duration: duration + i * .105,
      };
    });
    this.planes.push(...flights);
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
    const cells = new Set<Cell>();
    const waits = new Map<GameEvent, Set<Promise<void>>>();
    let phase = events[0];
    for (const [i, ev] of events.entries()) {
      // 换位、消除、下落分开等待。即使后续补棋会相交，手下的换位仍立即开始。
      const prev = events[i - 1]?.type;
      if (prev === 'swap' || prev === 'fall' || ev.type === 'fall' || ev.type === 'shuffle') phase = ev;
      for (const { r, c } of touchedCells(ev, this.visGrid)) {
        const cell = this.visGrid[r]?.[c];
        if (!cell || cells.has(cell)) continue;
        cells.add(cell);
        for (const [occupied, done] of this.playing) {
          if (!occupied.has(cell)) continue;
          if (!waits.has(phase)) waits.set(phase, new Set());
          waits.get(phase)!.add(done);
        }
      }
    }
    const done = this.animateEvents(events, finalState, waits, signal, tool);
    this.playing.set(cells, done);
    await done;
    this.playing.delete(cells);
    if (this.playing.size) return false;
    if (finalState.score > this.syncedScore) this.cb.onScoreVisual?.(finalState.score - this.syncedScore);
    this.syncFromState(finalState);
    return true;
  }

  private async animateEvents(events: GameEvent[], finalState: BoardState,
    waits: Map<GameEvent, Set<Promise<void>>>, signal?: AbortSignal, tool?: ToolType): Promise<void> {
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
          if (ev.valid) sfx.swap();
          else sfx.invalid();
          const duration = ev.valid ? Math.max(85, 180 * Math.sqrt(remaining)) : 255;
          await this.addTween(duration, u => {
            const t = u * u * (3 - 2 * u);
            const bump = ev.valid ? 0 : Math.sin(u * Math.PI) ** 2 * remaining * 0.65;
            for (const { vp, from, to, r, c } of pair) {
              const end = ev.valid ? to : from;
              vp.r = r + (end.r - r) * t + (to.r - from.r) * bump;
              vp.c = c + (end.c - c) * t + (to.c - from.c) * bump;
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
              // 双球沿相反的弧线绕向中点，光浪从相遇处开始。
              const dr = ev.to.r - ev.from.r;
              const dc = ev.to.c - ev.from.c;
              const arc = .46 * Math.sin(u * Math.PI);
              vpFrom.r = ev.from.r + dr * e / 2 + dc * arc;
              vpFrom.c = ev.from.c + dc * e / 2 - dr * arc;
              vpTo.r = ev.to.r - dr * e / 2 - dc * arc;
              vpTo.c = ev.to.c - dc * e / 2 + dr * arc;
              vpFrom.rot = u * Math.PI;
              vpTo.rot = -vpFrom.rot;
              for (const vp of [vpFrom, vpTo]) {
                vp.scaleX = vp.scaleY = 1 + .32 * e;
                vp.glow = e;
              }
              return;
            }
            if (vpFrom) {
              vpFrom.r = ev.from.r + (ev.to.r - ev.from.r) * e;
              vpFrom.c = ev.from.c + (ev.to.c - ev.from.c) * e;
              vpFrom.scaleX = vpFrom.scaleY = 1 + e * 0.35;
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
          const travel = featured ? 610 : 355;
          for (const axis of ev.axes) {
            this.beams.push({
              x: pt.x,
              y: pt.y,
              axis,
              bandWidth: ev.bandWidth, reach: (reach + .5) * this.cellSize,
              t: 0,
              duration: travel / 820,
              color: ev.bandWidth >= 3 ? '#ff9924' : '#ffef85',
            });
          }
          if (inVolley) {
            for (const p of ev.affected) recordArrival(p, travel * distance(p) / (reach + .5));
            sweeps.push(this.wait(travel / .82));
          } else if (events[idx + 1]?.type === 'damage') {
            hitDelay = p => Math.round(travel * distance(p) / (reach + .5));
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
            sweeps.push(this.launchPlanes(ev, duration, (idx % 3 - 1) * .6));
          } else {
            sfx.copter();
            const duration = featured ? .85 : .7;
            const landed = this.launchPlanes(ev, duration);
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
          const distance = (p: Pos) => Math.hypot(p.r - ev.origin.r, p.c - ev.origin.c);
          const rays = ev.targets.map((pos, i) => ({ pos, created: ev.createdPowers?.[i] }))
            .sort((a, b) => distance(a.pos) - distance(b.pos))
            .map((ray, i) => ({ ...ray, arrival: 520 + 390 * i / Math.max(1, ev.targets.length - 1) }));
          const fx: RainbowEffect = {
            kind: 'cast', origin: ev.origin, superMode: ev.superMode,
            elapsed: 0, duration: rays[rays.length - 1].arrival + 225, rays,
          };
          this.rainbows.add(fx);
          let lit = 0;
          await this.addTween(fx.duration, u => {
            fx.elapsed = u * fx.duration;
            const previous = lit;
            while (lit < rays.length && rays[lit].arrival <= fx.elapsed) {
              const { pos, created } = rays[lit++];
              const cell = this.visGrid[pos.r][pos.c];
              const old = cell.piece && this.visPieces.get(cell.piece.id);
              if (created) {
                if (old) this.visPieces.delete(old.id);
                cell.piece = { ...created.piece };
                this.visPieces.set(created.piece.id, {
                  id: created.piece.id, piece: { ...created.piece }, ...pos,
                  scaleX: 1, scaleY: 1, alpha: 1, rot: 0, shakeAmp: 0,
                  formedAt: this.totalTime,
                });
                this.spawnParticles(pos.r, pos.c, 4, '#fff4ba', 'star', this.cellSize * 2);
              } else if (old && !cell.overlay) {
                old.glow = .87;
              }
            }
            if (lit > previous) {
              sfx.rainbowChime((lit - 1) / Math.max(1, rays.length - 1));
              if (lit === rays.length && !ev.createdPowers) sfx.rainbowRelease();
            }
          });
          this.rainbows.delete(fx);
          if (this.cancelled) break;
          this.triggerShake(ev.superMode ? 5 : 3, .18);
          if (ev.createdPowers) {
            volleyEnd = idx + ev.createdPowers.length;
            sfx.rainbowRelease();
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
          hitDelay = p => Math.round(charge + travel * distance(p) / reach);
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
              let burst = false;
              await this.addTween(285, u => {
                const pop = Math.sin(Math.PI * Math.min(1, u / .56));
                const shrink = easeInOutQuad(Math.max(0, (u - .34) / .66));
                if (!burst && u >= .36) {
                  burst = true;
                  if (finishRainbow) sfx.rainbowChime(ring / Math.max(1, rings.length - 1));
                  else sfx.match(ev.combo + Math.min(4, ring));
                  for (const vp of shrinking) {
                    const col = vp.piece.kind === 'animal' ? tileColor(vp.piece.color) : '#f6b954';
                    this.spawnParticles(vp.r, vp.c, 5, col, 'chip', this.cellSize * 2.75);
                    this.spawnParticles(vp.r, vp.c, 2, '#fff4c7', 'star', this.cellSize * 1.65);
                  }
                }
                for (const vp of shrinking) {
                  vp.scaleX = (1 + pop * .14) * (1 - shrink);
                  vp.scaleY = (1 + pop * .09) * (1 - shrink);
                  vp.glow = pop * .48;
                  vp.alpha = 1 - shrink ** 2;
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
          const duration = Math.min(435, 186 + maxSegments * 39);
          await this.addTween(duration + 100, u => {
            const ms = u * (duration + 100);
            const landing = Math.max(0, (ms - duration) / 100);
            const bounce = Math.sin(landing * Math.PI * 2) * (1 - landing);
            for (const { vp, path, spawned } of items) {
              const segs = path.length - 1;
              if (segs <= 0) continue;
              const lag = spawned ? duration * (1 - Math.sqrt(segs / maxSegments)) : 0;
              const t = Math.max(0, Math.min(1, (ms - lag) / (duration - lag)));
              const progress = (.22 + .78 * t) * t * segs;
              const segIdx = Math.min(segs - 1, Math.floor(progress));
              const localU = progress - segIdx;
              const a = path[segIdx];
              const b = path[segIdx + 1];
              vp.r = a.r + (b.r - a.r) * localU;
              vp.c = a.c + (b.c - a.c) * localU;
              vp.alpha = spawned ? Math.min(1, t * 3.6) : 1;
              const stretch = .055 * Math.sin(Math.PI * t) - .115 * bounce;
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
    }

    if (sweeps.length) await Promise.all(sweeps);
    finishRainbow?.(this.cancelled || !!signal?.aborted);
    // 结算只等待实际在播的效果。循环待机动画不参与等待。
    if (finalState.status !== 'playing' && !signal?.aborted) {
      const tail = Math.max(0, this.shakeTimer,
        ...this.particles.map(p => p.maxLife - p.life),
        ...[...this.planes, ...this.waves, ...this.beams, ...this.texts]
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
      this.planes.length = this.waves.length = this.beams.length = 0;
      this.rainbows.clear();
    }
    this.cancelled = false;
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.totalTime += dt;

    this.update(dt);
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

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

    // 粒子更新
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      p.alpha = 1 - (p.life / p.maxLife) ** 2;
    }

    // 激光光束
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].t += dt;
      if (this.beams[i].t >= this.beams[i].duration) this.beams.splice(i, 1);
    }

    // 冲击波
    for (let i = this.waves.length - 1; i >= 0; i--) {
      this.waves[i].t += dt;
      if (this.waves[i].t >= this.waves[i].duration) this.waves.splice(i, 1);
    }

    // 飞机沿各自航线抵达落点
    for (let i = this.planes.length - 1; i >= 0; i--) {
      const c = this.planes[i];
      c.t += dt;
      if (c.t >= c.duration) {
        this.planes.splice(i, 1);
      }
    }

    // 飘字
    for (let i = this.texts.length - 1; i >= 0; i--) {
      this.texts[i].t += dt;
      if (this.texts[i].t >= this.texts[i].duration) this.texts.splice(i, 1);
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, this.width, this.height);

    if (!this.state || this.visGrid.length === 0) {
      ctx.restore();
      return;
    }

    // 微震屏偏移
    if (this.shakeTimer > 0) {
      const decay = this.shakeTimer / 0.3;
      const sx = Math.sin(this.shakeTimer * 68) * this.shakeIntensity * decay * .48;
      const sy = Math.sin(this.shakeTimer * 95) * this.shakeIntensity * decay * .63;
      ctx.translate(sx, sy);
    }

    // 1. 只在地形或布局变化时重画底板，出口箭头仍逐帧跳动。
    const { width, height } = this.canvas;
    const key = `${width},${height},${this.dpr},${this.originX},${this.originY},${this.cellSize}`;
    if (this.terrainKey !== key) {
      this.terrainLayer.width = width;
      this.terrainLayer.height = height;
      const layer = this.terrainLayer.getContext('2d')!;
      layer.scale(this.dpr, this.dpr);
      const visual = { ...this.state, grid: this.visGrid };
      drawBoardTerrain(layer, visual, traceBoardLoops(visual), this.originX, this.originY, this.cellSize);
      this.terrainKey = key;
    }
    ctx.drawImage(this.terrainLayer, 0, 0, width / this.dpr, height / this.dpr);
    drawDropArrows(ctx, this.state, this.originX, this.originY, this.cellSize, this.totalTime);

    // 2. 木地板
    const carpetSprite = getSprite('carpet');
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
        ctx.drawImage(carpetSprite, x + inset, y + inset - 6 * (1 - t), edge, edge);
      }
    }

    // 3. 选中/提示/工具悬停高亮底框
    this.drawSelectionHighlights(ctx);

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
        ctx.drawImage(getSprite(key), x, y, this.cellSize, this.cellSize);
      }
    }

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

      let propAngle = 0;
      if (vp.piece.kind === 'power') {
        const age = vp.formedAt === undefined ? 1 : this.totalTime - vp.formedAt;
        const t = Math.min(1, age / .55);
        const lift = Math.sin(Math.PI * t);
        const entry = Math.min(1, age / .32);
        // 先弹开再收稳。旋转单独使用真实时间，不随连消加速。
        const pop = 1 + .68 * (entry - 1) ** 2 * (3 * entry - 1);
        const breath = 1 + Math.sin(this.totalTime * 3.3 + vp.id) * .024;
        sx *= pop * breath;
        sy *= pop * breath;
        const turn = (1 - t) ** 3 * (1 + 3 * t);
        if (vp.piece.power === 'rocket_h') {
          sx *= 1 + lift * .18;
          sy *= 1 - lift * .09;
        } else if (vp.piece.power === 'rocket_v') {
          sy *= 1 + lift * .18;
          sx *= 1 - lift * .09;
        } else if (vp.piece.power === 'bomb') {
          rot += Math.sin(t * Math.PI * 3) * .32 * (1 - t);
          offsetY -= lift * this.cellSize * .08;
        }
        if (vp.piece.power === 'rainbow' || vp.piece.power === 'super_rainbow') {
          rot += -Math.PI * turn + this.totalTime * (vp.piece.power === 'super_rainbow' ? 1.5 : 0.7);
        } else if (vp.piece.power === 'copter') {
          propAngle = this.totalTime * 3.6 + vp.id - Math.PI * 4 * turn;
          rot -= .18 * lift;
          offsetY -= (.085 * lift + .024 * Math.sin(this.totalTime * 3 + vp.id)) * this.cellSize;
        }
      }

      const jx = vp.shakeAmp > 0 ? (Math.random() - 0.5) * vp.shakeAmp * 2 : 0;
      const jy = vp.shakeAmp > 0 ? (Math.random() - 0.5) * vp.shakeAmp * 2 : 0;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, vp.alpha));
      ctx.translate(pt.x + jx, pt.y + offsetY + jy);
      ctx.rotate(rot);
      ctx.scale(sx, sy);

      if (vp.glow) {
        const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, this.cellSize * .72);
        glow.addColorStop(0, '#fffcd3');
        glow.addColorStop(.56, '#ffe397');
        glow.addColorStop(1, '#ffde7500');
        ctx.globalAlpha *= vp.glow;
        ctx.fillStyle = glow;
        ctx.fillRect(-this.cellSize, -this.cellSize, this.cellSize * 2, this.cellSize * 2);
        ctx.globalAlpha = vp.alpha;
      }
      // 道具底层微光光环
      if (vp.piece.kind === 'power') {
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, this.cellSize * 0.56);
        glow.addColorStop(
          0,
          vp.piece.power === 'super_rainbow'
            ? 'rgba(218, 128, 255, 0.72)'
            : 'rgba(255, 236, 128, 0.55)',
        );
        glow.addColorStop(1, 'rgba(255, 236, 128, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, this.cellSize * 0.56, 0, Math.PI * 2);
        ctx.fill();
      }

      const drawSize = this.cellSize * 0.94;
      if (vp.piece.kind === 'power' && vp.piece.power === 'copter') {
        drawPlane(ctx, drawSize, propAngle);
      } else {
        const sprite = getSprite(pieceSpriteKey(vp.piece));
        ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
        if (vp.piece.kind === 'power' && (vp.piece.power === 'rainbow' || vp.piece.power === 'super_rainbow')) {
          ctx.rotate(-rot);
          ctx.scale(this.cellSize, this.cellSize);
          drawRainbowShine(ctx, vp.formedAt === undefined ? 1 : this.totalTime - vp.formedAt, this.totalTime * 2.8 + vp.id);
        }
      }
      ctx.restore();
    }

    // 6. 表层冰晶覆罩（Overlay）
    for (let r = 0; r < this.state.rows; r++) {
      for (let c = 0; c < this.state.cols; c++) {
        const cell = this.visGrid[r][c];
        if (!cell.active || !cell.overlay) continue;
        const x = this.originX + c * this.cellSize;
        const y = this.originY + r * this.cellSize;
        const hp = Math.max(1, Math.min(2, cell.overlay.hp)) as 1 | 2;
        ctx.drawImage(getSprite(`ice:${hp}`), x, y, this.cellSize, this.cellSize);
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
    this.drawEffects(ctx);

    ctx.restore();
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
      if (this.dragStart.target && this.dragStart.moved) {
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

  private drawEffects(ctx: CanvasRenderingContext2D): void {
    if (this.toolEffect) {
      ctx.save();
      ctx.translate(this.originX, this.originY);
      ctx.scale(this.cellSize, this.cellSize);
      drawToolEffect(ctx, this.toolEffect);
      ctx.restore();
    }
    // 双头木火箭从中间分开，每条受击线都有自己的轨迹。
    for (const b of this.beams) {
      const u = b.t / b.duration;
      const reach = b.reach * Math.min(1, u / .82);
      const unit = this.cellSize;
      const rocket = getSprite('power:rocket_h');
      ctx.save();
      ctx.translate(b.x, b.y);
      if (b.axis === 'v') ctx.rotate(Math.PI / 2);
      ctx.globalAlpha = Math.min(1, (1 - u) * 4);
      for (let side = 0; side < 2; side++) {
        ctx.scale(-1, 1);
        const trail = ctx.createLinearGradient(reach - 2.8 * unit, 0, reach, 0);
        trail.addColorStop(0, '#fcc65900');
        trail.addColorStop(.69, b.color);
        trail.addColorStop(1, '#fffbe0');
        for (let i = 0; i < b.bandWidth; i++) {
          const y = (i - (b.bandWidth - 1) / 2) * unit;
          ctx.fillStyle = trail;
          ctx.fillRect(0, y - unit * .11, reach, unit * .22);
          ctx.fillRect(0, y + unit * .16, reach, unit * .036);
          const half = rocket.width / 2;
          ctx.drawImage(rocket, half, 0, half, rocket.height, reach - .22 * unit, y - unit / 2, unit / 2, unit);
        }
      }
      ctx.restore();
    }

    for (const fx of this.rainbows) {
      const pt = this.cellCenter(fx.origin.r, fx.origin.c);
      ctx.save();
      // 只压暗棋盘已有像素，保留镂空处的场景。
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = .27 * Math.min(1, fx.elapsed / 230, (fx.duration - fx.elapsed) / 175);
      ctx.fillStyle = '#181538';
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.translate(pt.x, pt.y);
      ctx.scale(this.cellSize, this.cellSize);
      drawRainbow(ctx, fx, this.totalTime);
      ctx.restore();
    }

    // 星星盒的扩散波
    for (const w of this.waves) {
      const u = w.t / w.duration;
      const rad = w.maxRadius * u;
      const alpha = 1 - u;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      const grad = ctx.createRadialGradient(w.x, w.y, rad * 0.3, w.x, w.y, Math.max(1, rad));
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.65, 'rgba(255, 194, 52, 0.55)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.95)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(w.x, w.y, rad, 0, Math.PI * 2);
      ctx.fill();
      const star = getSprite('icon:star');
      ctx.translate(w.x, w.y);
      ctx.rotate(u * .44);
      ctx.globalAlpha = Math.min(1, (1 - u) * 2.6);
      for (let i = 0; i < 12; i++) {
        ctx.rotate(Math.PI / 6);
        const size = this.cellSize * (i % 2 ? .36 : .61) * (1 - .4 * u);
        ctx.drawImage(star, rad - size / 2, -size / 2, size, size);
      }
      ctx.restore();
    }

    // 先转桨抬头，再沿曲线飞行。按航向翻转机身，接近落点时收小。
    for (const c of this.planes) {
      const phase = c.t / c.duration;
      const u = easeInOutQuad(Math.max(0, (phase - .13) / .87));
      const point = (t: number) => ({
        x: (1 - t) ** 2 * c.fromX + 2 * (1 - t) * t * c.ctrlX + t * t * c.toX,
        y: (1 - t) ** 2 * c.fromY + 2 * (1 - t) * t * c.ctrlY + t * t * c.toY,
      });
      const { x, y } = point(u);
      const dx = (1 - u) * (c.ctrlX - c.fromX) + u * (c.toX - c.ctrlX);
      const dy = (1 - u) * (c.ctrlY - c.fromY) + u * (c.toY - c.ctrlY);
      const dir = c.toX < c.fromX ? -1 : 1;
      const tilt = Math.atan2(dy, Math.abs(dx)) * .68 - .18;
      const lift = Math.sin(phase * Math.PI);
      const size = this.cellSize * (1 + .55 * lift);
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1 - phase) * 7);
      if (u > 0) {
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#fff6dba6';
        ctx.lineWidth = this.cellSize * .052;
        ctx.setLineDash([this.cellSize * .065, this.cellSize * .14]);
        ctx.beginPath();
        for (let j = 6; j >= 0; j--) {
          const p = point(Math.max(0, u - j * .045));
          ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.translate(x, y);
      ctx.scale(dir, 1);
      ctx.rotate(tilt * Math.min(1, phase * 6));
      drawPlane(ctx, size, c.t * 35);
      if (c.payloadPower) {
        const cargo = getSprite(`power:${c.payloadPower}`);
        ctx.drawImage(cargo, -size * .26, size * .13, size * .59, size * .59);
      }
      ctx.restore();
    }

    // 5. 碎屑与星光粒子
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'chip' || p.shape === 'wood') {
        // 碎片翻滚时露出浅木色的切面。
        const size = p.size * (.45 + .55 * p.alpha);
        ctx.scale(size, size * (.35 + .65 * Math.abs(Math.cos(p.rot))));
        ctx.beginPath();
        ctx.moveTo(-.85, -.56);
        ctx.lineTo(.56, -.66);
        ctx.quadraticCurveTo(1.24, -.24, .77, .52);
        ctx.lineTo(-.55, .69);
        ctx.closePath();
        ctx.fill();
        ctx.clip();
        ctx.fillStyle = '#58291059';
        ctx.fillRect(-1, .25, 2, .5);
        ctx.fillStyle = p.shape === 'wood' ? '#f1b76c' : '#fff6d58c';
        ctx.fillRect(-1, -.7, 2, .28);
      } else if (p.shape === 'ice') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.75, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.75, 0);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'star') {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const r = i % 2 === 0 ? p.size : p.size * 0.38;
          const a = (i * Math.PI) / 4;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 6. 金色描边飘字与连击播报
    for (const t of this.texts) {
      const u = t.t / t.duration;
      const y = t.y - easeOutCubic(u) * this.cellSize * 1.25;
      const scale = u < 0.22 ? 0.6 + (u / 0.22) * 0.5 : 1.1 - (u - 0.22) * 0.15;
      const alpha = u > 0.68 ? 1 - (u - 0.68) / 0.32 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.translate(t.x, y);
      ctx.scale(scale, scale);
      ctx.font = `900 ${Math.round(t.size)}px "Arial Rounded MT Bold", "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(5, t.size * 0.22);
      ctx.strokeStyle = t.stroke;
      ctx.strokeText(t.text, 0, 0);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, 0, 0);
      ctx.restore();
    }
  }
}
