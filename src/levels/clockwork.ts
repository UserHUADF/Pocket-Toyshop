import { dialCells, isPower } from '../core/board';
import { initLevel, performSwap, performTurn } from '../core/engine';
import type { BoardState, ColorId, LevelConfig, Pos, PowerType } from '../core/types';

// # 缺口，X 木箱，0–4 为五色木片，V 纵向火箭，B 炸弹，C 回旋镖，O 彩球。
const puzzles = [
  {
    name: '第一把钥匙', tip: '点金钥匙转动四格，连起红方块。', steps: 1,
    seed: 11, dials: [[1, 3]], goal: [[0, 3]],
    rows: ['##...##', '.00....', '...0...', '.......', '##...##'],
  },
  {
    name: '两扇花窗', tip: '只转钥匙。让五块蜂蜜黄连在一起。', steps: 2,
    seed: 7, dials: [[1, 1], [1, 4]], goal: [[1, 5]],
    rows: ['#.1.1.#', '.1.1...', '....1..', '.......', '#.....#'],
  },
  {
    name: '双色织带', tip: '只转钥匙。红蓝各一排，哪边要转两次？', steps: 3,
    seed: 21, dials: [[1, 1], [1, 4]], goal: [[0, 3], [3, 3]],
    rows: ['#.....#', '.3.0...', '.0.303.', '.......', '#.....#'],
  },
  {
    name: '十字焰火', tip: '先转钥匙，再把左边的火箭滑向右边。', steps: 2,
    seed: 1, dials: [[2, 2]],
    rows: ['##..X.##', '#......#', 'X.V.V..X', '........', '#......#', '##..X.##'],
  },
  {
    name: '礼炮列车', tip: '把炸弹送到火箭旁，瞄准木箱最密的一列。', steps: 2,
    seed: 1, dials: [[2, 2]],
    rows: ['##.XXX##', 'X......X', '..B.V...', 'X......X', '#......#', '##.XXX##'],
  },
  {
    name: '群星回旋', tip: '把彩球和回旋镖送到一起，试试同色齐发。', steps: 2,
    seed: 1, dials: [[2, 3]],
    rows: ['#X...X.#', 'X......X', '..C.....', '...O....', 'X......X', '#.X...X#'],
  },
  {
    name: '双倍惊喜', tip: '大爆炸以滑动终点为中心。让它刚好盖住四角。', steps: 3,
    seed: 3, dials: [[2, 1], [1, 3]],
    rows: ['X.....X', '.......', '.B..B..', '.......', '.......', 'X.....X'],
  },
  {
    name: '压轴光环', tip: '用两颗彩球点亮整座剧场。先观察它们的轨道。', steps: 4,
    seed: 2, dials: [[2, 2], [1, 4], [3, 5]],
    rows: ['#X.X..X#', 'X......X', '.....O..', '..O.....', 'X......X', '#.X..X.#'],
  },
];
export const puzzleCount = puzzles.length;
export const puzzleNames = puzzles.map(p => p.name);
export const puzzleSteps = puzzles.map(p => p.steps);

export function startPuzzle(number: number): BoardState {
  const p = puzzles[number - 1];
  const powers: Record<string, PowerType> = { V: 'rocket_v', B: 'bomb', C: 'copter', O: 'rainbow' };
  const presetPieces: NonNullable<LevelConfig['presetPieces']> = [];
  const crates: NonNullable<LevelConfig['crates']> = [];
  p.rows.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === 'X') crates.push({ r, c, hp: 1 });
    else if (powers[ch]) presetPieces.push({ r, c, kind: 'power', power: powers[ch] });
    else if (/\d/.test(ch)) presetPieces.push({ r, c, kind: 'animal', color: Number(ch) as ColorId });
  }));
  return initLevel({
    id: Math.floor((number - 1) / 2) * 5 + 1, puzzle: number, name: p.name, subtitle: p.tip,
    rows: p.rows.length, cols: p.rows[0].length, layout: p.rows.map(row => row.replace(/[^#]/g, '.')),
    moves: p.steps, colors: [0, 1, 2, 3, 4], crates, presetPieces, dials: p.dials.map(([r, c]) => ({ r, c })),
    goals: p.goal?.map(([color, target]) => ({ type: 'animal', color: color as ColorId, target }))
      ?? [{ type: 'crate', target: 0 }],
  }, { seed: p.seed });
}

// 按当前盘面寻找限步内的上弦与组合路线。错误走法不会得到失效的预设箭头。
export function puzzleHint(state: BoardState): { a: Pos; b?: Pos } | null {
  if (!state.level.puzzle || state.status !== 'playing') return null;
  const actions: { a: Pos; b?: Pos }[] = [];
  if (state.level.puzzle > 3) {
    for (const row of state.grid) for (const { r, c, piece } of row) {
      if (!isPower(piece)) continue;
      for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        if (isPower(state.grid[r + dr]?.[c + dc]?.piece ?? null)) {
          actions.push({ a: { r, c }, b: { r: r + dr, c: c + dc } });
        }
      }
    }
  }
  for (const a of state.level.dials ?? []) if (dialCells(state, a)) actions.push({ a });
  for (const action of actions) {
    const copy = structuredClone(state);
    const step = action.b ? performSwap(copy, action.a, action.b) : performTurn(copy, action.a);
    if (step.valid && (step.status === 'won' || puzzleHint(copy))) return action;
  }
  return null;
}
