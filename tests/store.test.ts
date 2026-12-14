import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LEVELS } from '../src/levels/levels';
import { loadProfile, recordLevelWin } from '../src/meta/store';

describe('正式关卡结算边界', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([0, 1.5, LEVELS.length + 1, 930])('关卡编号 %s 不改变正式进度或写入存档', id => {
    const profile = loadProfile();
    profile.winStreak = 4;
    const before = structuredClone(profile);
    const result = recordLevelWin(profile, { ...LEVELS[0], id }, 4043, 21);
    expect(result).toEqual({ starsEarned: 0, gainedStars: 0, coinsEarned: 0, streakBonusCoins: 0 });
    expect(profile).toEqual(before);
    expect(localStorage.setItem).not.toHaveBeenCalled();
  });

  it('第 20 关照常发奖，继续解锁新关', () => {
    const profile = loadProfile();
    profile.unlockedLevel = LEVELS.length;
    const result = recordLevelWin(profile, LEVELS.at(-1)!, 4043, 21);
    expect(result.starsEarned).toBe(3);
    expect(profile.unlockedLevel).toBe(LEVELS.length + 1);
    expect(profile.winStreak).toBe(1);
    expect(localStorage.setItem).toHaveBeenCalledOnce();
  });
});
