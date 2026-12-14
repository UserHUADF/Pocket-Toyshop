import { nextRandom } from '../core/board';
import { COLOR_NAMES, LevelConfig, Pos } from '../core/types';

export const LEVELS: LevelConfig[] = [
  // 第 1 关：庭院初晴
  {
    id: 1,
    name: '庭院初晴',
    subtitle: '四块同色木片连成直线，合成火箭。',
    difficulty: 'normal',
    rows: 7,
    cols: 7,
    moves: 15,
    colors: [0, 1, 2, 3],
    layout: [
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
    ],
    presetPieces: [
      { r: 2, c: 1, kind: 'animal', color: 2 },
      { r: 2, c: 2, kind: 'animal', color: 3 },
      { r: 2, c: 3, kind: 'animal', color: 0 },
      { r: 2, c: 4, kind: 'animal', color: 2 },
      { r: 3, c: 0, kind: 'animal', color: 2 },
      { r: 3, c: 1, kind: 'animal', color: 0 },
      { r: 3, c: 2, kind: 'animal', color: 0 },
      { r: 3, c: 3, kind: 'animal', color: 1 },
      { r: 3, c: 4, kind: 'animal', color: 0 },
      { r: 3, c: 5, kind: 'animal', color: 3 },
      { r: 4, c: 1, kind: 'animal', color: 3 },
      { r: 4, c: 2, kind: 'animal', color: 2 },
      { r: 4, c: 3, kind: 'animal', color: 3 },
      { r: 4, c: 4, kind: 'animal', color: 1 },
    ],
    goals: [
      { type: 'animal', color: 0, target: 20 },
      { type: 'animal', color: 1, target: 20 },
    ],
    tutorial: {
      text: '将发光的红色方块向下拖一格，合成横向火箭。',
      arrow: [{ r: 2, c: 3 }, { r: 3, c: 3 }],
    },
    rewardCoins: 80,
  },

  // 第 2 关：花园试飞
  {
    id: 2,
    name: '花园试飞',
    subtitle: '在木箱旁消除，或用小飞机逐个击破。',
    difficulty: 'normal',
    rows: 7,
    cols: 7,
    moves: 16,
    colors: [0, 1, 2, 3],
    layout: [
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
    ],
    crates: [
      { r: 2, c: 2, hp: 1 },
      { r: 2, c: 3, hp: 3 },
      { r: 2, c: 4, hp: 1 },
      { r: 4, c: 2, hp: 1 },
      { r: 4, c: 3, hp: 3 },
      { r: 4, c: 4, hp: 1 },
    ],
    presetPieces: [{ r: 3, c: 3, kind: 'power', power: 'copter' }],
    goals: [{ type: 'crate', target: 0 }],
    tutorial: {
      text: '同色木片拼成 2×2 方阵，合成小飞机。点击起飞，只打击落点那一格。',
    },
    rewardCoins: 90,
  },

  // 第 3 关：花架烟火
  {
    id: 3,
    name: '花架烟火',
    subtitle: '打碎木箱，收集 24 个绿菱形。',
    difficulty: 'normal',
    rows: 7,
    cols: 7,
    moves: 15,
    colors: [0, 1, 2, 3],
    layout: [
      '#.....#',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '#.....#',
    ],
    crates: [
      { r: 1, c: 1, hp: 2 },
      { r: 1, c: 5, hp: 2 },
      { r: 5, c: 1, hp: 2 },
      { r: 5, c: 5, hp: 2 },
      { r: 3, c: 0, hp: 1 },
      { r: 3, c: 6, hp: 1 },
    ],
    presetPieces: [
      { r: 3, c: 3, kind: 'power', power: 'bomb' },
      { r: 3, c: 4, kind: 'power', power: 'rocket_h' },
    ],
    goals: [
      { type: 'crate', target: 0 },
      { type: 'animal', color: 2, target: 24 },
    ],
    tutorial: {
      text: '交换中间的星星盒和火箭，一次扫过三行三列。',
      arrow: [{ r: 3, c: 3 }, { r: 3, c: 4 }],
    },
    rewardCoins: 100,
  },

  // 第 4 关：木板露台
  {
    id: 4,
    name: '木板露台',
    subtitle: '从浅色木地板开始消除，把地板铺满棋盘。',
    difficulty: 'normal',
    rows: 7,
    cols: 7,
    moves: 22,
    colors: [0, 1, 2, 3],
    layout: [
      '#.....#',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '#.....#',
    ],
    carpet: [
      { r: 3, c: 2 },
      { r: 3, c: 3 },
      { r: 3, c: 4 },
    ],
    crates: [
      { r: 2, c: 3, hp: 1 },
      { r: 4, c: 3, hp: 1 },
    ],
    goals: [{ type: 'carpet', target: 0 }],
    tutorial: {
      text: '消除或道具效果碰到木地板，覆盖的格子都会铺上地板。',
    },
    rewardCoins: 100,
  },

  // 第 5 关：庭院寻色
  {
    id: 5,
    name: '庭院寻色',
    subtitle: '收集红方块和蓝三角，各 22 个。',
    difficulty: 'normal',
    rows: 8,
    cols: 8,
    moves: 20,
    colors: [0, 1, 2, 3, 4],
    layout: [
      '#......#',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '#......#',
    ],
    presetPieces: [
      { r: 3, c: 3, kind: 'power', power: 'copter' },
      { r: 4, c: 4, kind: 'power', power: 'rocket_v' },
    ],
    goals: [
      { type: 'animal', color: 0, target: 22 },
      { type: 'animal', color: 3, target: 22 },
    ],
    rewardCoins: 120,
  },

  // 第 6 关：桥头薄冰
  {
    id: 6,
    name: '桥头薄冰',
    subtitle: '打碎冰晶，收集 18 个红方块。',
    difficulty: 'normal',
    rows: 8,
    cols: 8,
    moves: 22,
    colors: [0, 1, 2, 3],
    layout: [
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
    ],
    ice: [
      { r: 2, c: 2, hp: 1 },
      { r: 2, c: 3, hp: 2 },
      { r: 2, c: 4, hp: 2 },
      { r: 2, c: 5, hp: 1 },
      { r: 5, c: 2, hp: 1 },
      { r: 5, c: 3, hp: 2 },
      { r: 5, c: 4, hp: 2 },
      { r: 5, c: 5, hp: 1 },
    ],
    goals: [
      { type: 'ice', target: 0 },
      { type: 'animal', color: 0, target: 18 },
    ],
    tutorial: {
      text: '冻住的木片不能拖动，仍能凑三连。厚冰要打两次。',
    },
    rewardCoins: 110,
  },

  // 第 7 关：石桥薄雾
  {
    id: 7,
    name: '石桥薄雾',
    subtitle: '在云团旁消除，让石桥重见阳光。',
    difficulty: 'normal',
    rows: 8,
    cols: 8,
    moves: 22,
    colors: [0, 1, 2, 3, 4],
    layout: [
      '#......#',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '#......#',
    ],
    clouds: [
      { r: 3, c: 1, hp: 1 },
      { r: 3, c: 2, hp: 2 },
      { r: 3, c: 3, hp: 2 },
      { r: 3, c: 4, hp: 2 },
      { r: 3, c: 5, hp: 2 },
      { r: 3, c: 6, hp: 1 },
      { r: 4, c: 2, hp: 1 },
      { r: 4, c: 3, hp: 2 },
      { r: 4, c: 4, hp: 2 },
      { r: 4, c: 5, hp: 1 },
    ],
    goals: [{ type: 'cloud', target: 0 }],
    rewardCoins: 110,
  },

  // 第 8 关：星光码头
  {
    id: 8,
    name: '星光码头',
    subtitle: '把两个星光瓶送到底部的金色出口。',
    difficulty: 'normal',
    rows: 8,
    cols: 7,
    moves: 22,
    colors: [0, 1, 2, 3],
    layout: [
      'SSSSSSS',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      'EEEEEEE',
    ],
    drops: [
      { r: 0, c: 2, dropType: 'milk' },
      { r: 0, c: 4, dropType: 'milk' },
    ],
    crates: [
      { r: 4, c: 1, hp: 1 },
      { r: 4, c: 2, hp: 2 },
      { r: 4, c: 3, hp: 1 },
      { r: 4, c: 4, hp: 2 },
      { r: 4, c: 5, hp: 1 },
      { r: 6, c: 2, hp: 1 },
      { r: 6, c: 4, hp: 1 },
    ],
    goals: [{ type: 'drop', dropType: 'milk', target: 2 }],
    tutorial: {
      text: '星光瓶不能直接消除。清掉下方的木箱和木片，让瓶子落到出口。',
    },
    rewardCoins: 120,
  },

  // 第 9 关：河畔糖铺
  {
    id: 9,
    name: '河畔糖铺',
    subtitle: '每步尽量消到蜂蜜，否则它会向旁边蔓延。',
    difficulty: 'normal',
    rows: 8,
    cols: 8,
    moves: 22,
    colors: [0, 1, 2, 3, 4],
    layout: [
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
    ],
    honey: [
      { r: 1, c: 1 },
      { r: 1, c: 6 },
      { r: 6, c: 1 },
      { r: 6, c: 6 },
    ],
    presetPieces: [
      { r: 3, c: 3, kind: 'power', power: 'rainbow' },
      { r: 3, c: 4, kind: 'power', power: 'copter' },
    ],
    goals: [
      { type: 'honey', target: 0 },
      { type: 'animal', color: 1, target: 24 },
    ],
    tutorial: {
      text: '交换彩虹球和小飞机，派出一队飞机优先清理蜂蜜。',
    },
    rewardCoins: 130,
  },

  // 第 10 关：环河栈道（困难关）
  {
    id: 10,
    name: '环河栈道',
    subtitle: '打碎木箱，沿运河铺满木地板。',
    difficulty: 'hard',
    rows: 8,
    cols: 8,
    moves: 22,
    colors: [0, 1, 2, 3],
    layout: [
      '........',
      '........',
      '........',
      '...##...',
      '...##...',
      '........',
      '........',
      '........',
    ],
    carpet: [
      { r: 0, c: 3 },
      { r: 0, c: 4 },
      { r: 7, c: 3 },
      { r: 7, c: 4 },
    ],
    crates: [
      { r: 2, c: 2, hp: 2 },
      { r: 2, c: 5, hp: 2 },
      { r: 5, c: 2, hp: 2 },
      { r: 5, c: 5, hp: 2 },
      { r: 3, c: 1, hp: 3 },
      { r: 4, c: 6, hp: 3 },
    ],
    goals: [
      { type: 'carpet', target: 0 },
      { type: 'crate', target: 0 },
    ],
    rewardCoins: 160,
  },

  // 第 11 关：橡果木桥
  {
    id: 11,
    name: '橡果木桥',
    subtitle: '火箭能穿过栅栏，为三颗金橡果开路。',
    difficulty: 'normal',
    rows: 8,
    cols: 7,
    moves: 24,
    colors: [0, 1, 2, 3],
    layout: [
      'SSSSSSS',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      'EEEEEEE',
    ],
    drops: [
      { r: 0, c: 1, dropType: 'acorn' },
      { r: 0, c: 3, dropType: 'acorn' },
      { r: 0, c: 5, dropType: 'acorn' },
    ],
    walls: [
      { r: 3, c: 2, side: 'right' },
      { r: 4, c: 2, side: 'right' },
      { r: 3, c: 4, side: 'right' },
      { r: 4, c: 4, side: 'right' },
    ],
    ice: [
      { r: 5, c: 1, hp: 1 },
      { r: 5, c: 3, hp: 2 },
      { r: 5, c: 5, hp: 1 },
    ],
    crates: [
      { r: 6, c: 1, hp: 1 },
      { r: 6, c: 3, hp: 2 },
      { r: 6, c: 5, hp: 1 },
    ],
    goals: [{ type: 'drop', dropType: 'acorn', target: 3 }],
    rewardCoins: 130,
  },

  // 第 12 关：枫林小径
  {
    id: 12,
    name: '枫林小径',
    subtitle: '驱散所有云团，收集 26 个蓝三角。',
    difficulty: 'normal',
    rows: 8,
    cols: 8,
    moves: 22,
    colors: [0, 1, 2, 3, 4],
    layout: [
      '#......#',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '#......#',
    ],
    clouds: [
      { r: 2, c: 3, hp: 2 },
      { r: 2, c: 4, hp: 2 },
      { r: 3, c: 2, hp: 1 },
      { r: 3, c: 5, hp: 1 },
      { r: 4, c: 2, hp: 1 },
      { r: 4, c: 5, hp: 1 },
      { r: 5, c: 3, hp: 2 },
      { r: 5, c: 4, hp: 2 },
    ],
    goals: [
      { type: 'cloud', target: 0 },
      { type: 'animal', color: 3, target: 26 },
    ],
    rewardCoins: 140,
  },

  // 第 13 关：木亭初霜
  {
    id: 13,
    name: '木亭初霜',
    subtitle: '打碎中央木箱，再用星星盒清掉四周的冰晶。',
    difficulty: 'normal',
    rows: 8,
    cols: 8,
    moves: 26,
    colors: [0, 1, 2, 3, 4],
    layout: [
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
    ],
    ice: [
      { r: 1, c: 2, hp: 1 },
      { r: 1, c: 3, hp: 2 },
      { r: 1, c: 4, hp: 2 },
      { r: 1, c: 5, hp: 1 },
      { r: 3, c: 1, hp: 1 },
      { r: 3, c: 6, hp: 1 },
      { r: 4, c: 1, hp: 1 },
      { r: 4, c: 6, hp: 1 },
      { r: 6, c: 2, hp: 1 },
      { r: 6, c: 3, hp: 2 },
      { r: 6, c: 4, hp: 2 },
      { r: 6, c: 5, hp: 1 },
    ],
    crates: [
      { r: 3, c: 3, hp: 2 },
      { r: 3, c: 4, hp: 2 },
      { r: 4, c: 3, hp: 2 },
      { r: 4, c: 4, hp: 2 },
    ],
    goals: [
      { type: 'ice', target: 0 },
      { type: 'crate', target: 0 },
    ],
    rewardCoins: 140,
  },

  // 第 14 关：秋日蜂房
  {
    id: 14,
    name: '秋日蜂房',
    subtitle: '清理蔓延的蜂蜜，把木地板铺满棋盘。',
    difficulty: 'normal',
    rows: 8,
    cols: 8,
    moves: 25,
    colors: [0, 1, 2, 3],
    layout: [
      '#......#',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '#......#',
    ],
    carpet: [
      { r: 3, c: 3 },
      { r: 3, c: 4 },
      { r: 4, c: 3 },
      { r: 4, c: 4 },
    ],
    honey: [
      { r: 0, c: 3 },
      { r: 0, c: 4 },
      { r: 7, c: 3 },
      { r: 7, c: 4 },
    ],
    goals: [
      { type: 'honey', target: 0 },
      { type: 'carpet', target: 0 },
    ],
    rewardCoins: 150,
  },

  // 第 15 关：枫林夜航（困难关）
  {
    id: 15,
    name: '枫林夜航',
    subtitle: '清掉两排木箱，把三个星光瓶送到出口。',
    difficulty: 'hard',
    rows: 9,
    cols: 7,
    moves: 30,
    colors: [0, 1, 2, 3],
    layout: [
      'SSSSSSS',
      '.......',
      '.......',
      '.#...#.',
      '.......',
      '.......',
      '.#...#.',
      '.......',
      'EEEEEEE',
    ],
    drops: [
      { r: 0, c: 0, dropType: 'milk' },
      { r: 0, c: 3, dropType: 'milk' },
      { r: 0, c: 6, dropType: 'milk' },
    ],
    crates: [
      { r: 2, c: 2, hp: 2 },
      { r: 2, c: 3, hp: 3 },
      { r: 2, c: 4, hp: 2 },
      { r: 5, c: 2, hp: 2 },
      { r: 5, c: 3, hp: 2 },
      { r: 5, c: 4, hp: 2 },
    ],
    ice: [
      { r: 7, c: 2, hp: 2 },
      { r: 7, c: 3, hp: 1 },
      { r: 7, c: 4, hp: 2 },
    ],
    goals: [
      { type: 'drop', dropType: 'milk', target: 3 },
      { type: 'crate', target: 0 },
    ],
    rewardCoins: 180,
  },

  // 第 16 关：街灯初亮
  {
    id: 16,
    name: '街灯初亮',
    subtitle: '交换两颗彩虹球，再瞄准街角残留的云团。',
    difficulty: 'normal',
    rows: 8,
    cols: 8,
    moves: 22,
    colors: [0, 1, 2, 3, 4],
    layout: [
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
    ],
    clouds: [
      { r: 0, c: 0, hp: 2 },
      { r: 0, c: 1, hp: 2 },
      { r: 0, c: 6, hp: 2 },
      { r: 0, c: 7, hp: 2 },
      { r: 7, c: 0, hp: 2 },
      { r: 7, c: 1, hp: 2 },
      { r: 7, c: 6, hp: 2 },
      { r: 7, c: 7, hp: 2 },
    ],
    presetPieces: [
      { r: 3, c: 3, kind: 'power', power: 'rainbow' },
      { r: 3, c: 4, kind: 'power', power: 'rainbow' },
    ],
    goals: [
      { type: 'cloud', target: 0 },
      { type: 'animal', color: 0, target: 32 },
      { type: 'animal', color: 2, target: 32 },
    ],
    rewardCoins: 140,
  },

  // 第 17 关：冰上橡果
  {
    id: 17,
    name: '冰上橡果',
    subtitle: '打碎所有冰晶，将两颗金橡果送到出口。',
    difficulty: 'normal',
    rows: 8,
    cols: 8,
    moves: 29,
    colors: [0, 1, 2, 3, 4],
    layout: [
      'SSSSSSSS',
      '........',
      '........',
      '........',
      '........',
      '........',
      '........',
      'EEEEEEEE',
    ],
    drops: [
      { r: 0, c: 2, dropType: 'acorn' },
      { r: 0, c: 5, dropType: 'acorn' },
    ],
    ice: [
      { r: 3, c: 2, hp: 2 },
      { r: 3, c: 3, hp: 1 },
      { r: 3, c: 4, hp: 1 },
      { r: 3, c: 5, hp: 2 },
      { r: 5, c: 2, hp: 1 },
      { r: 5, c: 5, hp: 1 },
    ],
    goals: [
      { type: 'drop', dropType: 'acorn', target: 2 },
      { type: 'ice', target: 0 },
    ],
    rewardCoins: 160,
  },

  // 第 18 关：蜂蜜仓库（困难关）
  {
    id: 18,
    name: '蜂蜜仓库',
    subtitle: '用星星盒打击木箱，别让蜂蜜蔓延。',
    difficulty: 'hard',
    rows: 9,
    cols: 9,
    moves: 26,
    colors: [0, 1, 2, 3, 4],
    layout: [
      '#.......#',
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      '.........',
      '#.......#',
    ],
    crates: [
      { r: 3, c: 3, hp: 3 },
      { r: 3, c: 4, hp: 3 },
      { r: 3, c: 5, hp: 3 },
      { r: 4, c: 3, hp: 3 },
      { r: 4, c: 5, hp: 3 },
      { r: 5, c: 3, hp: 3 },
      { r: 5, c: 4, hp: 3 },
      { r: 5, c: 5, hp: 3 },
    ],
    honey: [
      { r: 4, c: 4 },
      { r: 1, c: 4 },
      { r: 7, c: 4 },
    ],
    presetPieces: [
      { r: 2, c: 4, kind: 'power', power: 'bomb' },
      { r: 6, c: 4, kind: 'power', power: 'bomb' },
    ],
    goals: [
      { type: 'crate', target: 0 },
      { type: 'honey', target: 0 },
    ],
    rewardCoins: 190,
  },

  // 第 19 关：双塔长桥（困难关）
  {
    id: 19,
    name: '双塔长桥',
    subtitle: '横向火箭能穿过缺口，小飞机能打到角落。',
    difficulty: 'hard',
    rows: 8,
    cols: 9,
    moves: 30,
    colors: [0, 1, 2, 3, 4],
    layout: [
      '....#....',
      '....#....',
      '.........',
      '.........',
      '.........',
      '.........',
      '....#....',
      '....#....',
    ],
    presetPieces: [
      { r: 3, c: 1, kind: 'power', power: 'rocket_h' },
      { r: 4, c: 7, kind: 'power', power: 'copter' },
    ],
    crates: [
      { r: 0, c: 0, hp: 1 },
      { r: 0, c: 8, hp: 1 },
      { r: 7, c: 0, hp: 1 },
      { r: 7, c: 8, hp: 1 },
      { r: 3, c: 4, hp: 3 },
      { r: 4, c: 4, hp: 3 },
    ],
    clouds: [
      { r: 1, c: 1, hp: 2 },
      { r: 1, c: 7, hp: 2 },
      { r: 6, c: 1, hp: 2 },
      { r: 6, c: 7, hp: 2 },
    ],
    ice: [
      { r: 3, c: 2, hp: 2 },
      { r: 3, c: 6, hp: 2 },
      { r: 4, c: 2, hp: 2 },
      { r: 4, c: 6, hp: 2 },
    ],
    goals: [
      { type: 'crate', target: 0 },
      { type: 'cloud', target: 0 },
      { type: 'ice', target: 0 },
    ],
    rewardCoins: 200,
  },

  // 第 20 关：点亮橱窗（挑战关）
  {
    id: 20,
    name: '点亮橱窗',
    subtitle: '清掉蜂蜜和木箱，送出两个星光瓶，点亮橱窗。',
    difficulty: 'super_hard',
    rows: 9,
    cols: 9,
    moves: 30,
    colors: [0, 1, 2, 3, 4],
    layout: [
      'SSSSSSSSS',
      '.........',
      '.........',
      '.........',
      '....#....',
      '.........',
      '.........',
      '.........',
      'EEEEEEEEE',
    ],
    drops: [
      { r: 0, c: 2, dropType: 'milk' },
      { r: 0, c: 6, dropType: 'milk' },
    ],
    carpet: [
      { r: 2, c: 4 },
      { r: 6, c: 4 },
    ],
    crates: [
      { r: 3, c: 2, hp: 2 },
      { r: 3, c: 6, hp: 2 },
      { r: 5, c: 2, hp: 3 },
      { r: 5, c: 6, hp: 3 },
      { r: 6, c: 3, hp: 2 },
      { r: 6, c: 5, hp: 2 },
    ],
    honey: [
      { r: 4, c: 1 },
      { r: 4, c: 7 },
    ],
    presetPieces: [
      { r: 1, c: 4, kind: 'power', power: 'rainbow' },
      { r: 7, c: 4, kind: 'power', power: 'copter' },
    ],
    goals: [
      { type: 'drop', dropType: 'milk', target: 2 },
      { type: 'crate', target: 0 },
      { type: 'honey', target: 0 },
    ],
    rewardCoins: 300,
  },
];

export function getLevelById(id: number): LevelConfig {
  if (!Number.isSafeInteger(id) || id < 1) return LEVELS[0];
  if (id <= LEVELS.length) return LEVELS[id - 1];

  const index = id - LEVELS.length - 1;
  const tier = Math.min(6, Math.floor(index / 15));
  const finale = id % 5 === 0;
  const rng = { rngState: Math.imul(id, 0x9e3779b1) };
  const pick = (n: number) => Math.floor(nextRandom(rng) * n);
  const size = 8 + pick(2);
  const colors: LevelConfig['colors'] = [0, 1, 2, 3, 4];
  const color = colors[pick(colors.length)];
  const target = 26 + tier * 2 + pick(4);
  const chapter = Math.floor(index / 5);
  const theme = (index % 5 + chapter) % 5;
  const level: LevelConfig = {
    id,
    name: ['风铃', '水岸', '枫叶', '雪夜'][chapter % 4] + ['邮局', '糖铺', '车站', '小径', '货栈'][theme],
    difficulty: finale ? 'super_hard' : id % 5 === 3 || (tier >= 3 && id % 5 === 4) ? 'hard' : 'normal',
    rows: size, cols: size, layout: Array(size).fill('.'.repeat(size)),
    moves: [28, 28, 30, 33, 32][theme] - Math.floor(tier / 2) - Number(finale),
    colors,
    goals: [{ type: 'animal', color, target }],
    rewardCoins: 150 + tier * 10 + (finale ? 50 : 0),
  };

  // 半盘选点，再绕中心旋转成对放置，留出两侧供轮廓变化。
  const slots: Pos[] = [];
  for (let r = 1; r < Math.floor(size / 2); r++) {
    for (let c = 1; c < size - 1; c++) slots.push({ r, c });
  }
  const pairs = (count: number) => Array.from({ length: count }, () => {
    const [p] = slots.splice(pick(slots.length), 1);
    return [p, { r: size - 1 - p.r, c: size - 1 - p.c }];
  }).flat();
  const obstacles = pairs(3 + Math.floor(tier / 3)).map((p, i) =>
    ({ ...p, hp: i < 4 ? 2 as const : 1 as const }));
  if (theme === 1 || theme === 3) {
    level.clouds = obstacles;
    level.goals.push({ type: 'cloud', target: 0 });
  } else if (theme === 2) {
    level.ice = obstacles;
    level.goals.push({ type: 'ice', target: 0 });
  } else {
    level.crates = obstacles;
    level.goals.push({ type: 'crate', target: 0 });
  }
  if (theme === 3) {
    level.carpet = pairs(4);
    level.goals.push({ type: 'carpet', target: 0 });
  } else if (theme === 4) {
    const c = 2 + pick(2);
    level.drops = [c, size - 1 - c].map(c => ({ r: 0, c, dropType: 'acorn' }));
    level.goals.push({ type: 'drop', dropType: 'acorn', target: 2 });
  } else if (finale || tier >= 2) {
    level.goals.push({ type: 'animal', color: colors[(color + 1 + pick(4)) % 5], target: 18 + tier * 2 });
  }
  level.subtitle = ['在箱子旁凑三连', '用小飞机追击角落的云团', '让冰里的木片参与三连',
    '从木地板上发起消除', '优先打通金橡果下方的通道'][theme] + '，同时收集' + COLOR_NAMES[color] + '。';
  return level;
}
