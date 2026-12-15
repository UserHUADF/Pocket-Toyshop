import { nextRandom } from '../core/board';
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
function canWin(state: BoardState): boolean {
  while (state.status === 'playing') {
    const hint = stageHint(state);
    if (!hint) return false;
    const { a, b } = hint;
    const step = a.r === b.r && a.c === b.c ? performTapPower(state, a) : performSwap(state, a, b);
    if (!step.valid) return false;
  }
  return state.status === 'won';
}

// 固定后备盘也要带上本局奖励重新验证。
export const verifiedSeeds = [1, 1, 1, 3, 9, 2, 1, 7, 6, 4, 31, 4, 17, 4, 2, 1, 31, 33, 13, 3];
const laterSeeds: Record<number, number> = {
  40: 5, 100: 5, 111: 6, 115: 5, 120: 4, 126: 4, 140: 22, 145: 1, 156: 3,
  165: 29, 177: 7, 197: 9, 265: 22, 315: 40, 500: 1, 777: 15, 100005: 12,
};

export async function prepareStage(level: LevelConfig, preBoosters: PreBoosterType[], superRainbow: boolean) {
  const seeds = crypto.getRandomValues(new Uint32Array(24));
  const fallback = verifiedSeeds[level.id - 1] ?? laterSeeds[level.id];
  if (fallback) seeds[seeds.length - 1] = fallback;
  let sliceStart = performance.now();
  const deadline = sliceStart + 1500;
  for (let batch = 0; ; batch++) {
    // 首批保留随机轮廓。后续批次按关号复现，共用首次点击的时间预算。
    if (batch) {
      const rng = { rngState: Math.imul(level.id, 0x9e3779b1) + batch };
      for (let i = 0; i < seeds.length; i++) seeds[i] = nextRandom(rng) * 2 ** 32;
    }
    for (const seed of seeds) {
      if (performance.now() >= deadline) return null;
      const board = shapeLevel(level, seed);
      const options = { seed, preBoosters, superRainbow };
      if (canWin(initLevel(board, options))) return initLevel(board, options);
      if (performance.now() - sliceStart > 8) {
        await new Promise(resolve => setTimeout(resolve, 0));
        sliceStart = performance.now();
      }
    }
  }
}
