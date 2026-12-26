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
export const verifiedSeeds = [1, 1, 1, 3, 1, 1, 2, 7, 1, 15, 5, 1, 17, 4, 1, 1, 2, 1, 1, 1];
const laterSeeds: Record<number, number> = {
  40: 2, 100: 1, 111: 6, 115: 2, 120: 4, 126: 4, 140: 5, 145: 2, 156: 5,
  165: 6, 177: 2, 197: 1, 265: 22, 315: 40, 500: 2, 777: 2, 100005: 12,
};

export async function prepareStage(level: LevelConfig, preBoosters: PreBoosterType[], superRainbow: boolean) {
  // 赠品只抽一次，换候选盘时保留同一件，不让通关筛选改变中奖概率。
  const [draw, ...seeds] = crypto.getRandomValues(new Uint32Array(25));
  const roll = draw / 2 ** 32;
  const gift: PreBoosterType | null = roll < .4 ? null : roll < .65 ? 'copter'
    : roll < .8 ? 'rocket' : roll < .92 ? 'rainbow' : 'bomb';
  const boosters = gift ? [...preBoosters, gift] : preBoosters;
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
      const options = { seed, preBoosters: boosters, superRainbow };
      if (canWin(initLevel(board, options))) return initLevel(board, options);
      if (performance.now() - sliceStart > 8) {
        await new Promise(resolve => setTimeout(resolve, 0));
        sliceStart = performance.now();
      }
    }
  }
}
