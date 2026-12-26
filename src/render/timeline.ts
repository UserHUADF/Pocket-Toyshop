import type { Cell, GameEvent, Pos } from '../core/types';

// 只占用动画实际会改动的格子。回旋镖掠过的棋子可以照常滑动。
function touchedCells(ev: GameEvent, grid: Cell[][]): Pos[] {
  switch (ev.type) {
    case 'turn': return ev.cells;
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

// 每手预先登记各格的最后一次使用。只有与前一手相交的阶段才创建等待对象。
export class MotionTrack {
  readonly waits = new Map<GameEvent, Set<Promise<void>>>();
  private last = new Map<Cell, number>();
  private releases = new Map<number, { done: Promise<void>; resolve: () => void }>();
  private through = -1;

  constructor(events: GameEvent[], grid: Cell[][], playing: Set<MotionTrack>) {
    let phase = events[0];
    for (const [i, ev] of events.entries()) {
      const prev = events[i - 1]?.type;
      if (prev === 'swap' || prev === 'turn' || prev === 'fall' || ev.type === 'fall' || ev.type === 'shuffle') phase = ev;
      for (const { r, c } of touchedCells(ev, grid)) {
        const cell = grid[r]?.[c];
        if (!cell) continue;
        const first = !this.last.has(cell);
        this.last.set(cell, i);
        if (!first) continue;
        for (const prior of playing) {
          if (!prior.holds(cell)) continue;
          if (!this.waits.has(phase)) this.waits.set(phase, new Set());
          this.waits.get(phase)!.add(prior.whenReleased(cell));
        }
      }
    }
  }

  holds(cell: Cell): boolean {
    return (this.last.get(cell) ?? -1) > this.through;
  }

  private whenReleased(cell: Cell): Promise<void> {
    const index = this.last.get(cell)!;
    const pending = this.releases.get(index);
    if (pending) return pending.done;
    let resolve!: () => void;
    const done = new Promise<void>(r => { resolve = r; });
    this.releases.set(index, { done, resolve });
    return done;
  }

  releaseThrough(index: number): void {
    this.through = index;
    for (const [end, slot] of this.releases) if (end <= index) {
      this.releases.delete(end);
      slot.resolve();
    }
  }
}
