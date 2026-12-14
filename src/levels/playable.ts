import { initLevel, performSwap, performTapPower } from '../core/engine';
import { findBestHint } from '../core/matcher';
import type { BoardState, LevelConfig, PreBoosterType } from '../core/types';
import { shapeLevel } from './shape';

export function stageHint(state: BoardState) {
  const arrow = !state.movesUsed && !state.score && state.level.tutorial?.arrow;
  if (arrow && performSwap(structuredClone(state), ...arrow).valid) {
    return { a: arrow[0], b: arrow[1], reason: 'tutorial' as const };
  }
  return findBestHint(state);
}

// 只在副本中按正式规则走棋，不领取赠步，也不用局内工具。
function winningLength(state: BoardState): number {
  while (state.status === 'playing') {
    const hint = stageHint(state);
    if (!hint) return 0;
    const { a, b } = hint;
    const step = a.r === b.r && a.c === b.c ? performTapPower(state, a) : performSwap(state, a, b);
    if (!step.valid) return 0;
  }
  return state.status === 'won' ? state.movesUsed : 0;
}

// 教学篇的固定后备盘也必须在当前版本重新验证。
export const verifiedSeeds = [45, 27, 9, 45, 3, 54, 30, 13, 36, 14, 54, 18, 16, 6, 36, 5, 12, 59, 21, 19];

export async function prepareStage(level: LevelConfig, preBoosters: PreBoosterType[], superRainbow: boolean) {
  const seeds = crypto.getRandomValues(new Uint32Array(40));
  if (!preBoosters.length && verifiedSeeds[level.id - 1]) seeds[5] = verifiedSeeds[level.id - 1];
  let backup: BoardState | null = null;
  let best = 0;
  let start = performance.now();
  for (const [i, seed] of seeds.entries()) {
    if (backup && i >= 3) return backup;
    const board = shapeLevel(level, seed);
    const options = { seed, preBoosters, superRainbow };
    const steps = winningLength(initLevel(board, options));
    if (steps > best) {
      backup = initLevel(board, options);
      best = steps;
      // 避免零加成开局就被一次短连锁打穿，选了道具则保留它的优势。
      if (preBoosters.length || steps >= level.moves * Math.min(.65, .38 + level.id * .004)) return backup;
    }
    if (performance.now() - start > 12) {
      await new Promise(resolve => setTimeout(resolve, 0));
      start = performance.now();
    }
  }
  return backup;
}
