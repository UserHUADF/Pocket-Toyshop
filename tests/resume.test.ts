import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../src/levels/levels';
import { shapeLevel } from '../src/levels/shape';
import { collectMoveGift, initLevel, performSwap } from '../src/core/engine';
import { loadProfile, recordLevelLoss, recordLevelWin, saveProfile } from '../src/meta/store';

describe('对局断点', () => {
  beforeEach(() => {
    const db = new Map();
    vi.stubGlobal('localStorage', { getItem: db.get.bind(db), setItem: db.set.bind(db) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('保留轮廓、棋子、随机状态与赠步领取记录，下一步结果一致', () => {
    const profile = loadProfile();
    const state = initLevel(shapeLevel(LEVELS[0], 45), { seed: 45 });
    state.moveGiftReady = true;
    state.moveGiftsOffered = 1;
    expect(collectMoveGift(state)).toBe(true);
    profile.run = state;
    saveProfile(profile);
    const restored = loadProfile().run!;
    expect(restored).toEqual(state);
    expect(collectMoveGift(restored)).toBe(false);
    const [a, b] = state.level.tutorial!.arrow!;
    const step = performSwap(state, a, b);
    expect(step.valid).toBe(true);
    expect(performSwap(restored, a, b)).toEqual(step);
    expect(restored).toEqual(state);
  });

  it('最后一步已完成但动画尚未结束时可恢复，结算后只发一次奖励', () => {
    const profile = loadProfile();
    const state = initLevel(LEVELS[0], { seed: 17 });
    state.status = 'won';
    profile.run = state;
    saveProfile(profile);
    expect(loadProfile().run).toBeUndefined();
    state.goals.forEach(g => { g.current = g.target; });
    saveProfile(profile);
    const pending = loadProfile();
    expect(pending.run).toEqual(state);
    recordLevelWin(pending, state.level, 3200, 5);
    expect(loadProfile().run).toBeUndefined();
    expect(loadProfile().winStreak).toBe(1);
    expect(loadProfile().unlockedLevel).toBe(2);
  });

  it('耗尽步数时能回到续步选择，胜负结算后都不再恢复旧局', () => {
    const profile = loadProfile();
    const state = initLevel(LEVELS[0], { seed: 7 });
    state.status = 'lost';
    state.movesLeft = 0;
    profile.run = state;
    saveProfile(profile);
    expect(loadProfile().run?.status).toBe('lost');
    recordLevelLoss(profile);
    expect(loadProfile().run).toBeUndefined();
    profile.run = initLevel(LEVELS[0], { seed: 4 });
    recordLevelWin(profile, LEVELS[0], 2300, 1);
    expect(loadProfile().run).toBeUndefined();
  });
});
