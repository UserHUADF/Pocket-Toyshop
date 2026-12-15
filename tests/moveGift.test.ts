import { describe, expect, it } from 'vitest';
import {
  MOVE_GIFT_CHANCE,
  addExtraMoves,
  collectMoveGift,
  initLevel,
  performSwap,
  performTapPower,
  runBonusFinale,
  useGloveTool,
  useHammerTool,
  useShuffleTool,
} from '../src/core/engine';
import { findBestHint } from '../src/core/matcher';
import { BoardState, LevelConfig } from '../src/core/types';
import { LEVELS } from '../src/levels/levels';

// 此种子的第 1、2、4、10 步命中。抬高目标，避免在测试上限前过关。
const seed = 5427;
const level: LevelConfig = {
  ...LEVELS[4],
  goals: [{ type: 'animal', color: 1, target: 1000 }],
};

function step(state: BoardState) {
  const { a, b } = findBestHint(state)!;
  const turn = a.r === b.r && a.c === b.c
    ? performTapPower(state, a)
    : performSwap(state, a, b);
  expect(turn.valid).toBe(true);
}

describe('随机加步道具', () => {
  it('每个有效回合独立判定 5%，不影响棋盘随机序列', () => {
    expect(MOVE_GIFT_CHANCE).toBe(0.05);
    const state = initLevel(level, { seed });
    const control = initLevel(level, { seed });
    control.moveGiftsOffered = 3;
    expect(collectMoveGift(state)).toBe(false);
    step(state);
    step(control);
    expect(state).toMatchObject({ moveGiftReady: true, moveGiftsOffered: 1 });
    expect(state.rngState).toBe(control.rngState);
    expect(state.grid).toEqual(control.grid);
    expect(control.moveGiftReady).toBe(false);
  });

  it('未领取时持续保留且不叠加，领取一次只加两步，其他棋局状态不变', () => {
    const state = initLevel(level, { seed });
    for (let i = 0; i < 4; i++) step(state);
    expect(state).toMatchObject({ moveGiftReady: true, moveGiftsOffered: 1 });
    const before = structuredClone(state);
    expect(collectMoveGift(state)).toBe(true);
    expect(collectMoveGift(state)).toBe(false);
    expect(state).toEqual({ ...before, moveGiftReady: false, movesLeft: before.movesLeft + 2 });
  });

  it('同一步产生两波消除只判定一次，第二次机会留到下次有效操作', () => {
    const state = initLevel({ ...LEVELS[0], goals: level.goals }, { seed: 115 });
    const first = performSwap(state, ...LEVELS[0].tutorial!.arrow!);
    expect(first.events.filter(event => event.type === 'damage')).toHaveLength(2);
    expect(state.moveGiftReady).toBe(false);
    step(state);
    expect(state.moveGiftReady).toBe(true);
  });

  it('每局最多出现三次，领完后不再出现', () => {
    const state = initLevel(level, { seed });
    const received = [];
    for (let i = 1; i <= 10; i++) {
      step(state);
      if (collectMoveGift(state)) received.push(i);
    }
    expect(received).toEqual([1, 2, 4]);
    expect(state).toMatchObject({ moveGiftsOffered: 3, movesLeft: level.moves - 10 + 6 });
  });

  it('开局、无效交换和不耗步工具都不触发', () => {
    const state = initLevel(LEVELS[0], { seed });
    expect(performSwap(state, { r: 0, c: 0 }, { r: 6, c: 6 }).valid).toBe(false);
    expect(useGloveTool(state, ...LEVELS[0].tutorial!.arrow!).valid).toBe(true);
    expect(useHammerTool(state, { r: 0, c: 0 }).valid).toBe(true);
    expect(useShuffleTool(state).valid).toBe(true);
    expect(state).toMatchObject({ movesUsed: 0, moveGiftReady: false, moveGiftsOffered: 0 });
  });

  it('结束时清除未领取的道具，金币续步不恢复已过期道具', () => {
    const state = initLevel({ ...level, moves: 2 }, { seed });
    step(state);
    expect(state.moveGiftReady).toBe(true);
    step(state);
    expect(state).toMatchObject({ status: 'lost', moveGiftReady: false, moveGiftsOffered: 1 });
    expect(collectMoveGift(state)).toBe(false);
    addExtraMoves(state);
    expect(state).toMatchObject({ status: 'playing', movesLeft: 5, moveGiftReady: false });
  });

  it('胜利与剩余步数结算均不产生奖励', () => {
    const state = initLevel({
      ...LEVELS[0],
      goals: [{ type: 'animal', color: 0, target: 1 }],
    }, { seed });
    performSwap(state, ...LEVELS[0].tutorial!.arrow!);
    expect(state.status).toBe('won');
    expect(runBonusFinale(state).valid).toBe(true);
    expect(state).toMatchObject({ moveGiftReady: false, moveGiftsOffered: 0 });
    expect(collectMoveGift(state)).toBe(false);
  });
});
