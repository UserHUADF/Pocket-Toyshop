import { describe, expect, it } from 'vitest';
import {
  addExtraMoves,
  initLevel,
  performSwap,
  performTapPower,
  runBonusFinale,
  useGloveTool,
  useHammerTool,
  useShuffleTool,
} from '../src/core/engine';
import { findBestHint, findMatches } from '../src/core/matcher';
import { createBoardState } from '../src/core/board';
import { resolveGravity } from '../src/core/gravity';
import { LevelConfig, PowerType } from '../src/core/types';

function baseLevel(overrides: Partial<LevelConfig> = {}): LevelConfig {
  return {
    id: 99,
    name: '测试关卡',
    rows: 7,
    cols: 7,
    moves: 20,
    colors: [0, 1, 2, 3, 4],
    layout: [
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
    ],
    goals: [{ type: 'animal', color: 0, target: 40 }],
    ...overrides,
  };
}

/** 构造无自然匹配的棋盘基底（只用指定 4 色避免与目标测试色意外连线） */
function cleanGrid(
  rows = 7,
  cols = 7,
  excludeColor: 0 | 1 | 2 | 3 | 4 = 0,
): Array<{ r: number; c: number; kind: 'animal'; color: 0 | 1 | 2 | 3 | 4 }> {
  const pool = ([0, 1, 2, 3, 4] as const).filter(c => c !== excludeColor);
  const out: Array<{ r: number; c: number; kind: 'animal'; color: 0 | 1 | 2 | 3 | 4 }> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const color = pool[(r * 2 + c) % pool.length];
      out.push({ r, c, kind: 'animal', color });
    }
  }
  return out;
}

describe('梦想城镇四层三消核心引擎', () => {
  function pattern(rows: string[], extra: Partial<LevelConfig> = {}, superRainbow = false) {
    const tiles = rows.flatMap((line, r) => [...line].flatMap((ch, c) =>
      ch === 'x' ? [{ r, c, kind: 'animal' as const, color: 0 as const }] : []));
    return initLevel(baseLevel({ presetPieces: [...cleanGrid(), ...tiles], ...extra }), { seed: 1, superRainbow });
  }

  it.each([
    ['三连', ['xxx'], [null]],
    ['方形', ['xx', 'xx'], ['copter', 'rocket_h', 'rocket_v']],
    ['四连', ['xxxx'], ['copter', 'rocket_h']],
    ['竖四连', ['x', 'x', 'x', 'x'], ['copter', 'rocket_v']],
    ['三连带一格', ['xxx', '.x.'], ['copter', 'rocket_h']],
    ['横五连', ['xxxxx'], ['bomb', 'rainbow']],
    ['竖五连', ['x', 'x', 'x', 'x', 'x'], ['bomb', 'rainbow']],
    ['T 形五消', ['xxx', '.x.', '.x.'], ['bomb', 'rainbow']],
    ['交叠的两个方形', ['xxx', 'xxx'], ['rainbow']],
    ['六连', ['xxxxxx'], ['rainbow']],
    ['六格阶梯', ['xx', '.xx', '..xx'], ['rainbow']],
    ['缺角七格环', ['.xx', 'x.x', 'xxx'], ['rainbow']],
    ['七格阶梯', ['xx', '.xx', '..xx', '...x'], ['rainbow']],
    ['八格环', ['xxx', 'x.x', 'xxx'], ['rainbow']],
  ] as const)('%s 按整组同色格数合成一次', (_, rows, powers) => {
    const groups = findMatches(pattern([...rows]));
    expect(groups).toHaveLength(1);
    expect(groups[0].cells).toHaveLength(rows.join('').replaceAll('.', '').length);
    expect(powers).toContain(groups[0].power);
  });

  it('五格阶梯不消除，斜角和隔墙外的木片不计入六消', () => {
    expect(findMatches(pattern(['xx', '.xx', '..x', '...x']))).toEqual([]);
    const split = pattern(['xx', '.xx', '..xx'], { walls: [{ r: 2, c: 2, side: 'right' }] });
    expect(findMatches(split)).toEqual([]);
    const separate = findMatches(pattern(['xxxx', '....xxx']));
    expect(separate.map(g => g.cells.length)).toEqual([4, 3]);
    expect(separate[1].power).toBeNull();
  });

  it('并排两组独立抽取，四消各半，五消约两成彩球，预览不改变随机状态', () => {
    const state = pattern(['xxxx', '....', 'xxxxx']);
    let rockets = 0, rainbows = 0, both = 0;
    for (let seed = 1; seed <= 4000; seed++) {
      state.rngState = seed;
      const [four, five] = findMatches(state);
      if (four.power === 'rocket_h') rockets++;
      if (five.power === 'rainbow') rainbows++;
      if (four.power === 'rocket_h' && five.power === 'rainbow') both++;
      if (state.rngState !== seed) throw Error('预览改变了随机状态');
    }
    expect(rockets / 4000).toBeCloseTo(.5, 1);
    expect(rainbows / 4000).toBeCloseTo(.2, 1);
    expect(both / 4000).toBeCloseTo(.1, 1);
  });

  it('六格阶梯直接起消，提示与读档不改变合成结果', () => {
    for (const superRainbow of [false, true]) {
      const state = pattern(['xx', '.xx', '..x.x'], {}, superRainbow);
      const before = structuredClone(state);
      for (let i = 0; i < 4; i++) findBestHint(state);
      expect(state).toEqual(before);
      const source = { r: 2, c: 4 }, target = { r: 2, c: 3 };
      const move = performSwap(state, source, target);
      expect(move.events.find(e => e.type === 'match_merge')).toMatchObject({
        target, created: { power: superRainbow ? 'super_rainbow' : 'rainbow' },
      });
      expect(move).toEqual(performSwap(before, source, target));
    }
  });

  it('一步接通七格阶梯，普通球和超级球都在交换落点合成', () => {
    for (const superRainbow of [false, true]) {
      const state = pattern(['xx', '.xx', '..x.x', '...x'], {}, superRainbow);
      expect(findMatches(state)).toHaveLength(0);
      const target = { r: 2, c: 3 };
      const turn = performSwap(state, { r: 2, c: 4 }, target);
      const merge = turn.events.find(e => e.type === 'match_merge');
      expect(merge).toMatchObject({ target, created: { power: superRainbow ? 'super_rainbow' : 'rainbow' } });
      expect(merge?.cells).toHaveLength(7);
    }
  });

  const allTenCombos: Array<[PowerType, PowerType, string]> = [
    ['rocket_h', 'rocket_h', 'rocket_rocket'],
    ['bomb', 'bomb', 'bomb_bomb'],
    ['rocket_v', 'bomb', 'rocket_bomb'],
    ['copter', 'copter', 'copter_copter'],
    ['copter', 'rocket_h', 'copter_rocket'],
    ['copter', 'bomb', 'copter_bomb'],
    ['rainbow', 'rocket_h', 'rainbow_rocket'],
    ['rainbow', 'bomb', 'rainbow_bomb'],
    ['rainbow', 'copter', 'rainbow_copter'],
    ['rainbow', 'rainbow', 'rainbow_rainbow'],
  ];

  it.each(allTenCombos)('双道具超级组合 %s + %s → %s 能完整触发并结算', (pA, pB, expectedKind) => {
    const state = initLevel(
      baseLevel({
        crates: [
          { r: 0, c: 0, hp: 1 },
          { r: 0, c: 6, hp: 1 },
          { r: 6, c: 6, hp: 1 },
        ],
        goals: [{ type: 'crate', target: 0 }],
        presetPieces: [
          ...cleanGrid(),
          { r: 3, c: 3, kind: 'power', power: pA },
          { r: 3, c: 4, kind: 'power', power: pB },
        ],
      }),
      { seed: 42 },
    );
    const res = performSwap(state, { r: 3, c: 3 }, { r: 3, c: 4 });
    expect(res.valid).toBe(true);
    expect(state.movesLeft).toBe(19);
    const mergeEv = res.events.find(e => e.type === 'combo_merge');
    expect(mergeEv && mergeEv.type === 'combo_merge' ? mergeEv.comboKind : null).toBe(expectedKind);
    expect(res.scoreGained).toBeGreaterThan(0);

    if (expectedKind === 'copter_copter') {
      const copterEv = res.events.find(e => e.type === 'copter_launch');
      expect(copterEv && copterEv.type === 'copter_launch' ? copterEv.flights.length : 0).toBe(3);
      // 3 个 1 血木箱全被 3 架飞机防重精准打击掉！
      expect(state.goals[0].current).toBe(3);
    }
    if (expectedKind === 'rainbow_rainbow') {
      expect(state.goals[0].current).toBe(3);
    }
  });

  const center = { r: 3, c: 3 };
  const right = { r: 3, c: 4 };
  function rainbowBoard(ball: 'rainbow' | 'super_rainbow', partner?: PowerType) {
    return initLevel(baseLevel({
      presetPieces: [
        ...cleanGrid(),
        { ...center, kind: 'power', power: ball },
        ...(partner ? [{ ...right, kind: 'power' as const, power: partner }] : []),
      ],
    }), { seed: 42 });
  }

  it.each(['rainbow', 'super_rainbow'] as const)('%s 单点或交换普通木片只清除一种颜色一次', ball => {
    for (const tap of [true, false]) {
      const state = rainbowBoard(ball);
      const before = structuredClone(state.grid).flat();
      const result = tap ? performTapPower(state, center) : performSwap(state, center, right);
      const zaps = result.events.filter(e => e.type === 'rainbow_zap');
      expect(zaps).toHaveLength(1);
      const { targetColor, targets } = zaps[0];
      if (!tap) expect(before.find(c => c.r === right.r && c.c === right.c)?.piece).toMatchObject({ color: targetColor });
      expect(targets).toHaveLength(before.filter(c => c.piece?.kind === 'animal' && c.piece.color === targetColor).length);
    }
  });

  it('彩虹组合不抽走冰罩下的棋子，普通彩虹球仍能消冰', () => {
    for (const partner of ['copter', undefined] as const) {
      const state = rainbowBoard('rainbow', partner);
      for (const cell of state.grid.flat()) {
        if (cell.piece?.kind === 'animal' && cell.r !== 0) cell.overlay = { type: 'ice', hp: 2, maxHp: 2 };
      }
      const { events } = partner ? performSwap(state, center, right) : performTapPower(state, center);
      const zap = events.find(e => e.type === 'rainbow_zap')!;
      expect(zap.targets.length).toBeGreaterThan(0);
      expect(zap.targets.some(p => p.r !== 0)).toBe(!partner);
      expect(state.grid.flat().some(cell => cell.overlay && !cell.piece)).toBe(false);
    }
  });

  it.each(['rocket_h', 'rocket_v', 'bomb', 'copter'] as const)('彩球与 %s 组合将同一种颜色全部转化，普通球和超级球数量一致', partner => {
    for (const ball of ['rainbow', 'super_rainbow'] as const) {
      const state = rainbowBoard(ball, partner);
      const before = structuredClone(state.grid);
      const result = performSwap(state, right, center);
      const zaps = result.events.filter(e => e.type === 'rainbow_zap');
      expect(zaps).toHaveLength(1);
      const { targets, createdPowers, targetColor } = zaps[0];
      expect(targetColor).toBe(1);
      expect(targets).toHaveLength(14);
      expect(new Set(targets.map(p => p.r + ',' + p.c)).size).toBe(targets.length);
      expect(createdPowers?.map(cp => cp.pos)).toEqual(targets);
      for (const p of targets) expect(before[p.r][p.c].piece).toMatchObject({ kind: 'animal', color: targetColor });
      const effect = partner === 'copter' ? 'copter_launch' : partner === 'bomb' ? 'bomb_explode' : 'rocket_fire';
      expect(result.events.filter(e => e.type === effect)).toHaveLength(targets.length);
      const start = result.events.indexOf(zaps[0]) + 1;
      expect(result.events.slice(start, start + targets.length).map(e => e.type)).toEqual(targets.map(() => effect));
    }
  });

  it('转化的木片只计一次收集和得分，最后一步也能靠转化过关', () => {
    const state = rainbowBoard('rainbow', 'copter');
    state.movesLeft = 1;
    state.goals = [{ type: 'animal', color: 1, target: 14, current: 0, key: 'animal:1' }];
    const { events, status } = performSwap(state, center, right);
    const firstWave = events.slice(0, events.findIndex(e => e.type === 'fall'));
    const damage = firstWave.find(e => e.type === 'damage')!;
    expect(damage.hits).toHaveLength(14);
    expect(damage.waveScore).toBe(15 * (14 + 14));
    expect(firstWave.filter(e => e.type === 'goal_collect').map(e => e.current))
      .toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    expect(status).toBe('won');
  });

  it.each(['copter', 'rocket_h', 'bomb'] as const)('彩球与 %s 组合时，起点地板随转化和齐射铺开', partner => {
    const state = rainbowBoard('rainbow', partner);
    state.grid[center.r][center.c].underlay = { type: 'carpet' };
    state.goals = [{ type: 'carpet', target: 49, current: 1, key: 'carpet' }];
    const { events } = performSwap(state, center, right);
    const cast = events.find(e => e.type === 'rainbow_zap')!;
    const batch = events.slice(events.indexOf(cast) + 1, events.indexOf(cast) + 1 + cast.targets.length);
    expect(batch.every(e => ['copter_launch', 'rocket_fire', 'bomb_explode'].includes(e.type))).toBe(true);
    for (const pos of [right, ...cast.targets, ...batch.flatMap(e => e.type === 'copter_launch' ? e.flights.map(f => f.to) : [])]) {
      expect(state.grid[pos.r][pos.c].underlay?.type).toBe('carpet');
    }
    const spread = events.flatMap(e => e.type === 'carpet_spread' ? e.cells : []);
    expect(new Set(spread.map(p => p.r * 7 + p.c)).size).toBe(spread.length);
    expect(state.goals[0].current).toBe(1 + spread.length);
  });

  it('全部木片转成回旋镖后没有落点，仍结算转化分数', () => {
    const state = rainbowBoard('rainbow', 'copter');
    for (const cell of state.grid.flat()) {
      if (cell.piece?.kind === 'animal') cell.piece.color = 1;
    }
    const { events } = performSwap(state, center, right);
    expect(events.find(e => e.type === 'rainbow_zap')?.createdPowers).toHaveLength(47);
    expect(events.find(e => e.type === 'damage')).toMatchObject({ hits: [], waveScore: 47 * 15 });
  });

  it('同色数量相同优先未完成目标，冰封木片不参与转化', () => {
    const state = rainbowBoard('rainbow', 'rocket_h');
    state.grid[0][0].overlay = { type: 'ice', hp: 2, maxHp: 2 };
    state.goals = [{ type: 'animal', color: 3, target: 20, current: 0, key: 'animal:3' }];
    const zap = performSwap(state, center, right).events.find(e => e.type === 'rainbow_zap')!;
    expect(zap.targetColor).toBe(3);
    expect(zap.targets).toHaveLength(13);
  });

  it.each([
    ['rainbow', 'rainbow'], ['rainbow', 'super_rainbow'], ['super_rainbow', 'super_rainbow'],
  ] as const)('%s 与 %s 交换一次覆盖全盘', (a, b) => {
    const state = rainbowBoard(a, b);
    const { events } = performSwap(state, center, right);
    const waves = events.filter(e => e.type === 'rainbow_rainbow');
    expect(waves).toHaveLength(1);
    expect(waves[0].affected).toHaveLength(49);
    expect(events.some(e => e.type === 'rainbow_zap')).toBe(false);
    expect(events.find(e => e.type === 'damage')?.hits).toHaveLength(47);
  });

  it('连消补棋只压低新木片送出的匹配，保留旧木片自然落成的三连', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const state = initLevel(baseLevel({ presetPieces: cleanGrid() }), { seed });
      for (const cell of state.grid.flat()) if (cell.r < 4) cell.piece = null;
      for (let c = 0; c < 3; c++) {
        const piece = state.grid[c === 1 ? 5 : 6][c].piece!;
        if (piece.kind === 'animal') piece.color = 0;
      }
      state.grid[6][1].piece = null;
      const { fallMoves } = resolveGravity(state, 2);
      const spawned = new Set(fallMoves.filter(m => m.spawned).map(m => m.pieceId));
      const matches = findMatches(state);
      expect(matches.some(g => g.color === 0 && g.cells.length === 3)).toBe(true);
      for (const { cells } of matches) {
        expect(cells.every(({ r, c }) => !spawned.has(state.grid[r][c].piece!.id))).toBe(true);
      }
    }
  });

  it('小飞机优先打击挡住掉落收集物的障碍', () => {
    const state = initLevel(
      baseLevel({
        drops: [{ r: 1, c: 5, dropType: 'milk' }],
        crates: [
          { r: 2, c: 5, hp: 1 }, // 卡住牛奶瓶的 P0 障碍
          { r: 5, c: 0, hp: 2 }, // 普通障碍
        ],
        goals: [
          { type: 'drop', dropType: 'milk', target: 1 },
          { type: 'crate', target: 0 },
        ],
        presetPieces: [
          ...cleanGrid().filter(p => p.r !== 1 || p.c !== 5),
          { r: 5, c: 5, kind: 'power', power: 'copter' },
        ],
      }),
      { seed: 7 },
    );

    expect(state.grid[1][5].piece?.kind).toBe('drop');
    const res = performTapPower(state, { r: 5, c: 5 });
    expect(res.valid).toBe(true);
    const launch = res.events.find(e => e.type === 'copter_launch');
    expect(launch && launch.type === 'copter_launch' ? launch.flights[0].to : null).toEqual({
      r: 2,
      c: 5,
    });
  });

  it('重力支持斜向滑落（Diagonal Slide）绕过木箱填满下方空位', () => {
    const state = initLevel(
      baseLevel({
        crates: [{ r: 1, c: 3, hp: 2 }],
        presetPieces: cleanGrid(),
      }),
      { seed: 11 },
    );
    // 清空木箱正下方的所有格
    for (let r = 2; r < 7; r++) {
      state.grid[r][3].piece = null;
    }
    const { fallMoves } = resolveGravity(state);
    expect(fallMoves.length).toBeGreaterThan(0);
    // 所有被木箱遮挡的下方格子均通过斜滑 + 垂直下落被完全填满！
    for (let r = 2; r < 7; r++) {
      expect(state.grid[r][3].piece).not.toBeNull();
    }
  });

  it('草皮铺展、冰罩吸伤、蜂蜜蔓延与掉落收集正常运作', () => {
    // 1. 草皮铺展 + 冰罩吸收一次伤害
    const state = initLevel(
      baseLevel({
        carpet: [{ r: 3, c: 2 }],
        ice: [{ r: 3, c: 4, hp: 1 }],
        goals: [
          { type: 'carpet', target: 49 },
          { type: 'ice', target: 1 },
        ],
        presetPieces: [
          ...cleanGrid(),
          { r: 3, c: 2, kind: 'animal', color: 0 },
          { r: 3, c: 3, kind: 'animal', color: 0 },
          { r: 3, c: 4, kind: 'animal', color: 0 },
          // 将 (3,3) 与 (2,3) 互换达成 (3,2)-(3,3)-(3,4) 三连
          { r: 3, c: 3, kind: 'animal', color: 4 },
          { r: 2, c: 3, kind: 'animal', color: 0 },
        ],
      }),
      { seed: 19 },
    );
    const res = performSwap(state, { r: 2, c: 3 }, { r: 3, c: 3 });
    expect(res.valid).toBe(true);
    // (3,3) 和 (3,4) 都铺上了草皮
    expect(state.grid[3][3].underlay?.type).toBe('carpet');
    expect(state.grid[3][4].underlay?.type).toBe('carpet');
    // 冰罩已破除
    expect(state.grid[3][4].overlay).toBeNull();
    expect(state.goals.find(g => g.type === 'ice')?.current).toBe(1);

    // 2. 蜂蜜未受击时回合末自动蔓延
    const honeyState = initLevel(
      baseLevel({
        honey: [{ r: 0, c: 0 }],
        goals: [{ type: 'honey', target: 0 }],
        presetPieces: [
          ...cleanGrid(),
          { r: 6, c: 3, kind: 'animal', color: 2 },
          { r: 6, c: 4, kind: 'animal', color: 2 },
          { r: 6, c: 5, kind: 'animal', color: 1 },
          { r: 5, c: 5, kind: 'animal', color: 2 },
        ],
      }),
      { seed: 23 },
    );
    const hRes = performSwap(honeyState, { r: 5, c: 5 }, { r: 6, c: 5 });
    expect(hRes.valid).toBe(true);
    expect(hRes.events.some(e => e.type === 'honey_spread')).toBe(true);
  });

  it('局内工具（锤子、手套、重排）、+5步续命与过关加分均正确', () => {
    const state = initLevel(
      baseLevel({
        crates: [{ r: 3, c: 3, hp: 1 }],
        goals: [{ type: 'crate', target: 1 }],
        moves: 6,
        presetPieces: cleanGrid(),
      }),
      { seed: 31 },
    );

    // 手套不耗步强制交换
    const gloveRes = useGloveTool(state, { r: 0, c: 0 }, { r: 0, c: 1 });
    expect(gloveRes.valid).toBe(true);
    expect(state.movesLeft).toBe(6);

    // 重排不耗步
    const shufRes = useShuffleTool(state);
    expect(shufRes.valid).toBe(true);
    expect(state.movesLeft).toBe(6);

    // 锤子敲碎最后一个木箱不耗步直接过关！
    const hamRes = useHammerTool(state, { r: 3, c: 3 });
    expect(hamRes.valid).toBe(true);
    expect(state.movesLeft).toBe(6);
    expect(state.status).toBe('won');

    // 剩余 6 步直接加分
    const bonusRes = runBonusFinale(state);
    expect(bonusRes.valid).toBe(true);
    expect(bonusRes.events).toEqual([]);
    expect(state.movesLeft).toBe(0);
    expect(bonusRes.scoreGained).toBe(900);

    // 续命测试
    const lostState = initLevel(baseLevel({ moves: 1 }), { seed: 55 });
    lostState.status = 'lost';
    lostState.movesLeft = 0;
    addExtraMoves(lostState, 5);
    expect(lostState.status).toBe('playing');
    expect(lostState.movesLeft).toBe(5);
  });

  it.each([0, 1, 20])('过关剩余 %i 步只加分一次，保留棋盘道具和随机状态', movesLeft => {
    const state = initLevel(baseLevel({
      presetPieces: [{ r: 3, c: 3, kind: 'power', power: 'bomb' }],
    }), { seed: 42 });
    state.status = 'won';
    state.movesLeft = movesLeft;
    state.score = 275;
    const expected = structuredClone(state);
    expected.movesLeft = 0;
    expected.score += movesLeft * 150;
    const result = { valid: true, events: [], scoreGained: movesLeft * 150, status: 'won', shuffled: false };
    expect(runBonusFinale(state)).toEqual(result);
    expect(state).toEqual(expected);
    expect(runBonusFinale(state)).toEqual({ ...result, scoreGained: 0 });
    expect(state).toEqual(expected);
  });

  it.each(['playing', 'lost'] as const)('状态为 %s 时不结算剩余步数', status => {
    const state = initLevel(baseLevel(), { seed: 42 });
    state.status = status;
    const before = structuredClone(state);
    expect(runBonusFinale(state)).toEqual({ valid: false, events: [], scoreGained: 0, status, shuffled: false });
    expect(state).toEqual(before);
  });
});

describe('回合结束时的棋盘状态', () => {
  it.each([
    [3, 0, 'won'], [6, 5, 'won'], [0, 0, 'lost'],
  ] as const)('最后一步先结算横、竖火箭连锁，再按木箱 (%i, %i) 是否被击中判定 %s', (r, c, status) => {
    const state = initLevel(baseLevel({
      moves: 1,
      crates: [{ r, c, hp: 1 }],
      goals: [{ type: 'crate', target: 0 }],
      presetPieces: [
        ...cleanGrid(),
        { r: 3, c: 3, kind: 'power', power: 'rocket_h' },
        { r: 3, c: 5, kind: 'power', power: 'rocket_v' },
      ],
    }), { seed: 42 });
    const turn = performTapPower(state, { r: 3, c: 3 });
    expect(turn.events.filter(e => e.type === 'rocket_fire').map(e => e.origin))
      .toEqual([{ r: 3, c: 3 }, { r: 3, c: 5 }]);
    const hits = turn.events.flatMap(e => e.type === 'damage' ? e.hits.map(h => h.pos) : []);
    expect(hits).toContainEqual({ r: 6, c: 5 });
    expect(state).toMatchObject({ movesLeft: 0, status });
    expect(turn.status).toBe(status);
  });

  it('单道具换位炸掉同一步形成的三连后仍会补满空格', () => {
    const state = initLevel(baseLevel({
      presetPieces: [
        ...cleanGrid(),
        { r: 3, c: 2, kind: 'animal', color: 0 },
        { r: 3, c: 3, kind: 'power', power: 'bomb' },
        { r: 3, c: 4, kind: 'animal', color: 0 },
        { r: 4, c: 3, kind: 'animal', color: 0 },
      ],
    }), { seed: 4 });
    const turn = performSwap(state, { r: 3, c: 3 }, { r: 4, c: 3 });
    expect(turn.valid).toBe(true);
    expect(turn.events.some(e => e.type === 'fall')).toBe(true);
    expect(state.grid.flat().every(cell => cell.piece)).toBe(true);
    expect(findMatches(state)).toHaveLength(0);
  });

  it('大棋盘重排保留原有棋子，不留下未经操作的消除组合', () => {
    const state = initLevel(baseLevel({
      rows: 9, cols: 9, layout: Array(9).fill('.........'), colors: [0, 1, 2, 3],
    }), { seed: 1 });
    const pieces = () => state.grid.flat().map(c => c.piece!.id).sort((a, b) => a - b);
    const original = pieces();
    for (let n = 0; n < 10; n++) {
      expect(useShuffleTool(state).valid).toBe(true);
      expect(pieces()).toEqual(original);
      expect(findMatches(state)).toHaveLength(0);
    }
  });
});

describe('小棋盘与死局', () => {
  function small(rows: string[]) {
    return createBoardState(baseLevel({
      rows: rows.length, cols: rows[0].length, layout: rows.map(s => '.'.repeat(s.length)),
      presetPieces: rows.flatMap((s, r) => [...s].map((ch, c) => ch === 'B'
        ? { r, c, kind: 'power' as const, power: 'bomb' as const }
        : { r, c, kind: 'animal' as const, color: Number(ch) as 0 | 1 | 2 | 3 | 4 })),
    }), { seed: 1 });
  }

  it('已有的三连不能让其他两格的无效换位扣步或被提示', () => {
    const state = small(['000', '123', '231']);
    const before = structuredClone(state);
    expect(findBestHint(state)).toBeNull();
    expect(performSwap(state, { r: 2, c: 0 }, { r: 2, c: 1 }).valid).toBe(false);
    expect(performSwap(state, { r: 0, c: 0 }, { r: 0, c: 1 }).valid).toBe(false);
    expect(state).toEqual(before);
  });

  it('免费换位同样不能穿过栅栏', () => {
    const state = small(['01B']);
    state.grid[0][0].walls.right = true;
    expect(useGloveTool(state, { r: 0, c: 0 }, { r: 0, c: 1 }).valid).toBe(false);
  });

  it.each(['00B', '012'])('棋盘 %s 重排结果没有可见变化时不消耗工具或随机数', row => {
    const state = small([row]);
    const before = structuredClone(state);
    expect(useShuffleTool(state).valid).toBe(false);
    expect(state).toEqual(before);
  });

  it('续步前先解开原色不足三枚的死局，不能立即天降消除', () => {
    const state = small(['012', '340']);
    expect(findBestHint(state)).toBeNull();
    state.movesLeft = 0;
    state.status = 'lost';
    addExtraMoves(state);
    expect(state.movesLeft).toBe(5);
    expect(findMatches(state)).toEqual([]);
    expect(findBestHint(state)).not.toBeNull();
  });

  it('无解的小棋盘不能购买空转的五步', () => {
    const state = small(['012']);
    state.movesLeft = 0;
    state.status = 'lost';
    const before = structuredClone(state);
    addExtraMoves(state);
    expect(state).toEqual(before);
  });

  it('只剩一行四格仍能重配出一次可行交换', () => {
    const state = small(['0123']);
    state.rngState = 23;
    expect(useShuffleTool(state).valid).toBe(true);
    expect(findMatches(state)).toEqual([]);
    expect(findBestHint(state)).not.toBeNull();
  });
});
