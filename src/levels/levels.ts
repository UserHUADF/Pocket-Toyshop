import { nextRandom } from '../core/board';
import { COLOR_NAMES, LevelConfig, Pos } from '../core/types';

export const LEVELS: LevelConfig[] = [
  // 第 1 关：庭院初晴
  {
    id: 1,
    name: '庭院初晴',
    subtitle: '五消出炸弹或彩球，六消必出彩球。',
    difficulty: 'normal',
    rows: 7,
    cols: 7,
    moves: 11,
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
      { r: 1, c: 3, kind: 'animal', color: 2 },
      { r: 2, c: 1, kind: 'animal', color: 2 },
      { r: 2, c: 2, kind: 'animal', color: 3 },
      { r: 2, c: 3, kind: 'animal', color: 0 },
      { r: 2, c: 4, kind: 'animal', color: 2 },
      { r: 2, c: 5, kind: 'animal', color: 3 },
      { r: 3, c: 0, kind: 'animal', color: 2 },
      { r: 3, c: 1, kind: 'animal', color: 0 },
      { r: 3, c: 2, kind: 'animal', color: 0 },
      { r: 3, c: 3, kind: 'animal', color: 1 },
      { r: 3, c: 4, kind: 'animal', color: 0 },
      { r: 3, c: 5, kind: 'animal', color: 0 },
      { r: 4, c: 1, kind: 'animal', color: 3 },
      { r: 4, c: 2, kind: 'animal', color: 2 },
      { r: 4, c: 3, kind: 'animal', color: 3 },
      { r: 4, c: 4, kind: 'animal', color: 1 },
      { r: 4, c: 5, kind: 'animal', color: 3 },
    ],
    goals: [
      { type: 'animal', color: 0, target: 20 },
      { type: 'animal', color: 1, target: 20 },
    ],
    tutorial: {
      text: '红方块向下拖一格。五消有 20% 机会出彩球。',
      arrow: [{ r: 2, c: 3 }, { r: 3, c: 3 }],
    },
    rewardCoins: 80,
  },

  // 第 2 关：花园回旋
  {
    id: 2,
    name: '花园回旋',
    subtitle: '在木箱旁消除，或用回旋镖逐个击破。',
    difficulty: 'normal',
    rows: 7,
    cols: 7,
    moves: 11,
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
      text: '四消随机出回旋镖或火箭。轻点中央的回旋镖打木箱。',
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
    moves: 11,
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
      text: '交换中间的炸弹和火箭，一次扫过三行三列。',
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
    moves: 13,
    colors: [0, 1, 2, 3, 4],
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
      text: '消除或道具碰到地板，就会铺满命中的格子。',
    },
    rewardCoins: 100,
  },

  // 第 5 关：庭院寻色
  {
    id: 5,
    name: '庭院寻色',
    subtitle: '红方块和蓝三角各收集 22 个。木栅栏挡住换位和连线，火箭能穿过。',
    difficulty: 'normal',
    rows: 8,
    cols: 8,
    moves: 14,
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
    walls: [
      { r: 2, c: 2, side: 'right' },
      { r: 3, c: 2, side: 'right' },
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
    moves: 14,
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
      { r: 2, c: 2, hp: 2 },
      { r: 2, c: 3, hp: 2 },
      { r: 2, c: 4, hp: 2 },
      { r: 2, c: 5, hp: 2 },
      { r: 5, c: 2, hp: 2 },
      { r: 5, c: 3, hp: 2 },
      { r: 5, c: 4, hp: 2 },
      { r: 5, c: 5, hp: 2 },
    ],
    goals: [
      { type: 'ice', target: 0 },
      { type: 'animal', color: 0, target: 18 },
    ],
    tutorial: {
      text: '冰里木片能三连，不能拖。厚冰要打两次。',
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
    moves: 15,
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
    subtitle: '送出两个星光瓶，收集 18 个蓝三角。',
    difficulty: 'normal',
    rows: 8,
    cols: 7,
    moves: 15,
    colors: [0, 1, 2, 3, 4],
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
    goals: [
      { type: 'drop', dropType: 'milk', target: 2 },
      { type: 'animal', color: 3, target: 18 },
    ],
    tutorial: {
      text: '清掉瓶子下方的木箱和木片，让星光瓶落到出口。',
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
    moves: 14,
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
    walls: [
      { r: 2, c: 1, side: 'right' },
      { r: 3, c: 1, side: 'right' },
      { r: 4, c: 5, side: 'right' },
      { r: 5, c: 5, side: 'right' },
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
      { type: 'animal', color: 1, target: 32 },
    ],
    tutorial: {
      text: '交换迪斯科球和回旋镖，成批飞出清理蜂蜜。',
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
    moves: 15,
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
      { r: 2, c: 2, hp: 3 },
      { r: 2, c: 5, hp: 2 },
      { r: 5, c: 2, hp: 2 },
      { r: 5, c: 5, hp: 3 },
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
    subtitle: '用火箭给三颗金橡果开路，收集 22 个黄六边形。',
    difficulty: 'normal',
    rows: 8,
    cols: 7,
    moves: 16,
    colors: [0, 1, 2, 3, 4],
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
    goals: [
      { type: 'drop', dropType: 'acorn', target: 3 },
      { type: 'animal', color: 1, target: 22 },
    ],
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
    moves: 16,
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
    subtitle: '打碎中央木箱，再用炸弹清掉四周的冰晶。',
    difficulty: 'normal',
    rows: 8,
    cols: 8,
    moves: 18,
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
    moves: 14,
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
    walls: [
      { r: 2, c: 2, side: 'right' },
      { r: 5, c: 4, side: 'right' },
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
    moves: 15,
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
      { r: 2, c: 3, hp: 2 },
      { r: 2, c: 4, hp: 2 },
      { r: 5, c: 2, hp: 2 },
      { r: 5, c: 3, hp: 2 },
      { r: 5, c: 4, hp: 2 },
    ],
    ice: [
      { r: 7, c: 2, hp: 2 },
      { r: 7, c: 3, hp: 2 },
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
    subtitle: '交换两颗迪斯科球，再瞄准街角残留的云团。',
    difficulty: 'normal',
    rows: 8,
    cols: 8,
    moves: 14,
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
    walls: [
      { r: 2, c: 1, side: 'right' },
      { r: 3, c: 1, side: 'right' },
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
      { type: 'animal', color: 0, target: 27 },
      { type: 'animal', color: 2, target: 27 },
    ],
    rewardCoins: 140,
  },

  // 第 17 关：冰上橡果
  {
    id: 17,
    name: '冰上橡果',
    subtitle: '打碎 5 块冰晶，将两颗金橡果送到出口。',
    difficulty: 'normal',
    rows: 8,
    cols: 8,
    moves: 15,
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
      { r: 3, c: 3, hp: 2 },
      { r: 3, c: 4, hp: 2 },
      { r: 3, c: 5, hp: 2 },
      { r: 5, c: 2, hp: 2 },
      { r: 5, c: 5, hp: 2 },
    ],
    goals: [
      { type: 'drop', dropType: 'acorn', target: 2 },
      { type: 'ice', target: 5 },
    ],
    rewardCoins: 160,
  },

  // 第 18 关：蜂蜜仓库（困难关）
  {
    id: 18,
    name: '蜂蜜仓库',
    subtitle: '用炸弹清掉木箱，别让蜂蜜蔓延。',
    difficulty: 'hard',
    rows: 9,
    cols: 7,
    moves: 17,
    colors: [0, 1, 2, 3, 4],
    layout: [
      '#.....#',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '#.....#',
    ],
    crates: [
      { r: 3, c: 2, hp: 3 },
      { r: 3, c: 3, hp: 2 },
      { r: 3, c: 4, hp: 3 },
      { r: 4, c: 2, hp: 2 },
      { r: 4, c: 4, hp: 2 },
      { r: 5, c: 2, hp: 3 },
      { r: 5, c: 3, hp: 2 },
      { r: 5, c: 4, hp: 3 },
    ],
    honey: [
      { r: 4, c: 3 },
      { r: 1, c: 3 },
      { r: 7, c: 3 },
    ],
    presetPieces: [
      { r: 2, c: 3, kind: 'power', power: 'bomb' },
      { r: 6, c: 3, kind: 'power', power: 'bomb' },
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
    subtitle: '横向火箭能穿过缺口，回旋镖能打到角落。',
    difficulty: 'hard',
    rows: 8,
    cols: 9,
    moves: 20,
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
      { r: 0, c: 0, hp: 2 },
      { r: 0, c: 8, hp: 2 },
      { r: 7, c: 0, hp: 2 },
      { r: 7, c: 8, hp: 2 },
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
      { type: 'crate', target: 5 },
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
    rows: 8,
    cols: 7,
    moves: 14,
    colors: [0, 1, 2, 3, 4],
    layout: [
      'SSSSSSS',
      '.......',
      '.......',
      '.......',
      '...#...',
      '.......',
      '.......',
      'EEEEEEE',
    ],
    drops: [
      { r: 0, c: 1, dropType: 'milk' },
      { r: 0, c: 5, dropType: 'milk' },
    ],
    carpet: [
      { r: 2, c: 3 },
      { r: 6, c: 3 },
    ],
    crates: [
      { r: 3, c: 1, hp: 3 },
      { r: 3, c: 5, hp: 3 },
      { r: 5, c: 1, hp: 3 },
      { r: 5, c: 5, hp: 3 },
      { r: 6, c: 2, hp: 3 },
      { r: 6, c: 4, hp: 3 },
    ],
    honey: [
      { r: 2, c: 1 },
      { r: 2, c: 5 },
      { r: 4, c: 2 },
      { r: 4, c: 4 },
    ],
    presetPieces: [
      { r: 1, c: 3, kind: 'power', power: 'rainbow' },
      { r: 1, c: 2, kind: 'power', power: 'copter' },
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
  const rows = 7 + pick(2);
  const cols = tier >= 2 && rows === 7 ? 8 : 7 + pick(2);
  const colors: LevelConfig['colors'] = [0, 1, 2, 3, 4];
  const color = colors[pick(colors.length)];
  const target = 21 + tier + pick(4);
  const chapter = Math.floor(index / 5);
  const theme = (index % 5 + chapter) % 5;
  const level: LevelConfig = {
    id,
    name: ['风铃', '水岸', '枫叶', '雪夜'][chapter % 4] + ['邮局', '糖铺', '车站', '小径', '货栈'][theme],
    difficulty: finale ? 'super_hard' : id % 5 === 3 || (tier >= 3 && id % 5 === 4) ? 'hard' : 'normal',
    rows, cols, layout: Array(rows).fill('.'.repeat(cols)),
    moves: (theme < 3 ? 18 : 19) - (finale ? 2 : 0),
    colors,
    goals: [{ type: 'animal', color, target }],
    rewardCoins: 150 + tier * 10 + (finale ? 50 : 0),
  };

  // 回放中难以过关的关卡单独调整，备战页和实战使用同一份配置。
  if ([115, 120, 126, 140, 156, 165, 177, 265, 315, 777, 100005].includes(id)) {
    level.goals[0].target = Math.floor(target * .85);
    if (![156, 777, 100005].includes(id)) level.moves += 2;
  }

  // 半盘选点，再绕中心旋转成对放置，留出两侧供轮廓变化。
  const slots: Pos[] = [];
  for (let r = 1; r < Math.floor(rows / 2); r++) {
    for (let c = 1; c < cols - 1; c++) slots.push({ r, c });
  }
  const pairs = (count: number) => Array.from({ length: count }, () => {
    const [p] = slots.splice(pick(slots.length), 1);
    return [p, { r: rows - 1 - p.r, c: cols - 1 - p.c }];
  }).flat();
  const doubleLayers = 4 + (tier >= 2 ? 2 : 0) + (finale ? 2 : 0);
  const obstacles = pairs(3 + Math.floor(tier / 3)).map((p, i) =>
    ({ ...p, hp: i < doubleLayers ? 2 as const : 1 as const }));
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
    const c = 1 + pick(Math.floor(cols / 2) - 1);
    level.drops = [c, cols - 1 - c].map(c => ({ r: 0, c, dropType: 'acorn' }));
    level.goals.push({ type: 'drop', dropType: 'acorn', target: 2 });
  } else if (finale || tier >= 2) {
    level.goals.push({ type: 'animal', color: colors[(color + 1 + pick(4)) % 5], target: 14 + tier });
  }
  // 隔几关放一小段竖栅栏，左右错开，避开护送关的落物路线。
  if (!level.drops && id % 3 === 0) {
    const c = pick(2) ? 1 : cols - 3;
    const r = Math.floor(rows / 2) - pick(2);
    level.walls = [{ r, c, side: 'right' }, { r: r + 1, c, side: 'right' }];
  }
  level.subtitle = ['在箱子旁凑三连', '用回旋镖击散角落的云团', '让冰里的木片参与三连',
    '从木地板上发起消除', '优先打通金橡果下方的通道'][theme] + '，同时收集' + COLOR_NAMES[color] + '。';
  return level;
}
