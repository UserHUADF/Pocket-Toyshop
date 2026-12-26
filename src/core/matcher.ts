import {
  BoardState,
  Cell,
  ColorId,
  Pos,
  PowerType,
} from './types';
import {
  canPieceMove,
  connectedColorGroup,
  createsMatchAt,
  getCell,
  getMatchableColor,
  hasWallBetween,
  isMatchingGroup,
  isPower,
  nextRandom,
} from './board';

export interface MatchGroup {
  color: ColorId;
  cells: Pos[];
  power: PowerType | null;
  spawnPos: Pos;
}

/** 预览使用随机状态副本，只有实际消除才传入对局的随机状态。 */
export function findMatches(
  state: BoardState, moved: Pos[] = [], rng: Pick<BoardState, 'rngState'> = { rngState: state.rngState },
): MatchGroup[] {
  const matches: MatchGroup[] = [];
  const seen = new Set<Cell>();
  for (const row of state.grid) {
    for (const start of row) {
      const color = getMatchableColor(start);
      if (color === null || seen.has(start)) continue;
      const group = connectedColorGroup(state, start, color);
      for (const cell of group) seen.add(cell);
      if (!isMatchingGroup(state, group, color)) continue;
      const cells = [...group].map(({ r, c }) => ({ r, c }));

      let power: PowerType | null = null;
      if (cells.length >= 6 || (cells.length === 5 && nextRandom(rng) < .2)) {
        power = state.superRainbowActive ? 'super_rainbow' : 'rainbow';
      } else if (cells.length === 5) {
        power = 'bomb';
      } else if (cells.length === 4) {
        const roll = nextRandom(rng);
        if (roll < .5) power = 'copter';
        else {
          const width = new Set(cells.map(p => p.c)).size;
          const height = new Set(cells.map(p => p.r)).size;
          // 方形的横、竖火箭等概率，仍只用一次抽取。
          const horizontal = width === height ? roll < .75 : width > height;
          power = horizontal ? 'rocket_h' : 'rocket_v';
        }
      }

      // 优先在玩家落子的无冰罩格上合成。
      const free = cells.filter(p => !state.grid[p.r][p.c].overlay);
      const pool = free.length ? free : cells;
      const spawnPos = moved.find(p => free.some(q => q.r === p.r && q.c === p.c))
        ?? pool[Math.floor(pool.length / 2)];
      matches.push({ color, cells, power, spawnPos });
    }
  }
  return matches;
}

export interface HintMove {
  a: Pos;
  b: Pos;
  score: number;
  reason: 'combo' | 'power_create' | 'match' | 'power_tap';
}

/** 已换位的两端至少有一端加入匹配。已有的无关组不能让这步成立。 */
export function swapMatched(state: BoardState, a: Cell, b: Cell): boolean {
  const first = getMatchableColor(a);
  const second = getMatchableColor(b);
  return first !== second && (
    (first !== null && createsMatchAt(state, a.r, a.c, first)) ||
    (second !== null && createsMatchAt(state, b.r, b.c, second))
  );
}

/**
 * 寻找最佳可行提示：
 * 双道具交换、整组大小和目标进度共同决定提示分数。
 */
export function findBestHint(state: BoardState): HintMove | null {
  const { rows, cols, grid } = state;
  const pending = state.goals.filter(g => g.current < g.target);
  const needsColor = (color: ColorId) => pending.some(g => g.type === 'animal' && g.color === color);
  const layingFloor = pending.some(g => g.type === 'carpet');
  let best: HintMove | null = null;

  const consider = (move: HintMove) => {
    if (!best || move.score > best.score) best = move;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ca = grid[r][c];
      if (!canPieceMove(ca)) continue;

      // 单击道具作为兜底选项
      if (isPower(ca.piece)) {
        consider({
          a: { r, c },
          b: { r, c },
          score: 15,
          reason: 'power_tap',
        });
      }

      for (const [nr, nc] of [
        [r, c + 1],
        [r + 1, c],
      ]) {
        const cb = getCell(state, nr, nc);
        if (!cb || !canPieceMove(cb)) continue;
        if (hasWallBetween(state, { r, c }, { r: nr, c: nc })) continue;

        const pa = ca.piece!;
        const pb = cb.piece!;

        // 1. 双道具组合
        if (isPower(pa) && isPower(pb)) {
          consider({
            a: { r, c },
            b: { r: nr, c: nc },
            score: 120,
            reason: 'combo',
          });
          continue;
        }

        // 2. 彩虹球与普通动物交换
        if (
          (isPower(pa) && (pa.power === 'rainbow' || pa.power === 'super_rainbow') && pb.kind === 'animal') ||
          (isPower(pb) && (pb.power === 'rainbow' || pb.power === 'super_rainbow') && pa.kind === 'animal')
        ) {
          consider({
            a: { r, c },
            b: { r: nr, c: nc },
            score: pa.kind === 'animal' && needsColor(pa.color) ||
              pb.kind === 'animal' && needsColor(pb.color) ? 115 : 105,
            reason: 'combo',
          });
          continue;
        }

        // 3. 普通道具与普通块交换（也合法）
        if (isPower(pa) || isPower(pb)) {
          consider({
            a: { r, c },
            b: { r: nr, c: nc },
            score: 22,
            reason: 'power_tap',
          });
          continue;
        }

        // 4. 异色动物互换，或动物和无颜色的掉落收集物互换。
        if (getMatchableColor(ca) !== getMatchableColor(cb)) {
          ca.piece = pb;
          cb.piece = pa;
          const groups = swapMatched(state, ca, cb) ? findMatches(state).filter(g =>
            g.cells.some(p => (p.r === r && p.c === c) || (p.r === nr && p.c === nc)),
          ) : [];
          ca.piece = pa;
          cb.piece = pb;

          if (groups.length > 0) {
            let moveScore = 30;
            let hasPower = false;
            for (const g of groups) {
              moveScore += g.cells.length * 4;
              if (needsColor(g.color)) moveScore += 6;
              if (g.cells.some(p => grid[p.r][p.c].overlay)) moveScore += 5;
              if (layingFloor && g.cells.some(p => grid[p.r][p.c].underlay) &&
                g.cells.some(p => !grid[p.r][p.c].underlay)) moveScore += 10;
              // 提示只根据消除数量估值，不提前挑选会抽中彩球的走法。
              if (g.cells.length >= 4) {
                moveScore += g.cells.length >= 6 ? 75 : g.cells.length === 5 ? 63 : 47.5;
                hasPower = true;
              }
            }
            consider({
              a: { r, c },
              b: { r: nr, c: nc },
              score: moveScore,
              reason: hasPower ? 'power_create' : 'match',
            });
          }
        }
      }
    }
  }

  return best;
}
