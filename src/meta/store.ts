import { areGoalsComplete } from '../core/board';
import { BoardState, LevelConfig, PreBoosterType, ToolType } from '../core/types';

export interface PlayerProfile {
  unlockedLevel: number;
  coins: number;
  stars: number;
  winStreak: number;
  soundEnabled: boolean;
  levelStars: Record<number, number>;
  levelBestScore: Record<number, number>;
  tools: Record<ToolType, number>;
  preBoosters: Record<PreBoosterType, number>;
  customLevels: LevelConfig[];
  run?: BoardState;
}

const STORAGE_KEY = 'cloudpop_isles_v3';
const LEGACY_KEY = 'cloudpop_township_profile_v2';

export const TOOL_PRICES: Record<ToolType, number> = {
  hammer: 120,
  row: 100,
  column: 100,
  shuffle: 80,
};

export const PRE_BOOSTER_PRICES: Record<PreBoosterType, number> = {
  rocket: 100,
  bomb: 140,
  copter: 110,
  rainbow: 180,
};

export const EXTRA_MOVES_PRICE = 150;

function defaultProfile(): PlayerProfile {
  return {
    unlockedLevel: 1,
    coins: 500,
    stars: 0,
    winStreak: 0,
    soundEnabled: true,
    levelStars: {},
    levelBestScore: {},
    tools: {
      hammer: 3,
      row: 2,
      column: 1,
      shuffle: 3,
    },
    preBoosters: {
      rocket: 2,
      bomb: 2,
      copter: 2,
      rainbow: 1,
    },
    customLevels: [],
  };
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_KEY);
    if (!raw) return defaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const base = defaultProfile();
    let unlockedLevel = parsed.unlockedLevel ?? base.unlockedLevel;
    if (!Number.isSafeInteger(unlockedLevel) || unlockedLevel < 1) unlockedLevel = 1;
    if (unlockedLevel === 20 && parsed.levelStars?.[20]) unlockedLevel = 21;
    const run = parsed.run;
    // 目标达成到动画播完之间退出，下次启动仍能补发结算。
    const canResume = run && run.goals?.length
      && (run.status === 'playing' || run.status === 'lost' || (run.status === 'won' && areGoalsComplete(run)))
      && Number.isSafeInteger(run.level?.id) && run.level.id >= 1 && run.level.id <= unlockedLevel
      && run.grid?.length === run.rows && run.grid.every(row => row.length === run.cols);
    // 旧版手套按原价折成横向和纵向清除，合计库存不变。
    const tools = { ...base.tools, ...parsed.tools };
    if (parsed.tools && 'glove' in parsed.tools && typeof parsed.tools.glove === 'number') {
      tools.row = Math.ceil(parsed.tools.glove / 2);
      tools.column = Math.floor(parsed.tools.glove / 2);
      Reflect.deleteProperty(tools, 'glove');
    }
    return {
      ...base,
      unlockedLevel,
      coins: parsed.coins ?? base.coins,
      stars: Math.max(parsed.stars ?? 0, Object.values(parsed.levelStars ?? {}).reduce((sum, n) => sum + n, 0)),
      soundEnabled: parsed.soundEnabled ?? true,
      winStreak: parsed.winStreak ?? 0,
      tools,
      preBoosters: { ...base.preBoosters, ...(parsed.preBoosters ?? {}) },
      levelStars: { ...(parsed.levelStars ?? {}) },
      levelBestScore: { ...(parsed.levelBestScore ?? {}) },
      run: canResume ? run : undefined,
      customLevels: Array.isArray(parsed.customLevels) ? parsed.customLevels : [],
    };
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // 隐私模式静默忽略
  }
}

/** 计算当前连胜开局赠送的免费道具 & 是否激活超级迪斯科球 */
export function getStreakBonus(winStreak: number): {
  freeBoosters: PreBoosterType[];
  superRainbow: boolean;
  label: string;
} {
  if (winStreak >= 5) {
    return {
      freeBoosters: ['rocket', 'bomb', 'rainbow'],
      superRainbow: true,
      label: '赠送火箭、炸弹和超级迪斯科球',
    };
  }
  if (winStreak === 4) {
    return {
      freeBoosters: ['rocket', 'bomb', 'rainbow'],
      superRainbow: false,
      label: '赠送火箭、炸弹和迪斯科球',
    };
  }
  if (winStreak === 3) {
    return {
      freeBoosters: ['rocket', 'bomb'],
      superRainbow: false,
      label: '赠送火箭和炸弹',
    };
  }
  if (winStreak === 2) {
    return {
      freeBoosters: ['copter', 'rocket'],
      superRainbow: false,
      label: '赠送回旋镖和火箭',
    };
  }
  if (winStreak === 1) {
    return {
      freeBoosters: ['copter'],
      superRainbow: false,
      label: '赠送一枚回旋镖',
    };
  }
  return {
    freeBoosters: [],
    superRainbow: false,
    label: '赢下这关，下一局赠送回旋镖',
  };
}

/** 过关结算奖励并保存存档 */
export function recordLevelWin(
  profile: PlayerProfile,
  level: LevelConfig,
  score: number,
  remainingMovesBeforeBonus: number,
): {
  starsEarned: number;
  gainedStars: number;
  coinsEarned: number;
  streakBonusCoins: number;
} {
  if (!Number.isSafeInteger(level.id) || level.id < 1 || level.id > profile.unlockedLevel) {
    return { starsEarned: 0, gainedStars: 0, coinsEarned: 0, streakBonusCoins: 0 };
  }

  // 根据剩余步数与分数评 1~3 星
  const starsEarned =
    remainingMovesBeforeBonus >= 6 || score >= 2800
      ? 3
      : remainingMovesBeforeBonus >= 3 || score >= 1700
        ? 2
        : 1;

  const prevStars = profile.levelStars[level.id] ?? 0;
  const gainedStars = Math.max(0, starsEarned - prevStars);

  profile.levelStars[level.id] = Math.max(prevStars, starsEarned);
  profile.levelBestScore[level.id] = Math.max(profile.levelBestScore[level.id] ?? 0, score);
  delete profile.run;
  profile.winStreak += 1;

  const baseCoins = level.rewardCoins ?? 100;
  const streakBonusCoins = Math.min(80, profile.winStreak * 15);
  const coinsEarned = baseCoins + streakBonusCoins + remainingMovesBeforeBonus * 8;
  profile.coins += coinsEarned;
  profile.stars += gainedStars;

  if (level.id === profile.unlockedLevel) {
    profile.unlockedLevel = level.id + 1;
  }

  saveProfile(profile);
  return { starsEarned, gainedStars, coinsEarned, streakBonusCoins };
}

export function recordLevelLoss(profile: PlayerProfile): void {
  delete profile.run;
  profile.winStreak = 0;
  saveProfile(profile);
}
