import { describe, expect, it } from 'vitest';
import { executePowerChain } from '../src/core/combos';
import { initLevel } from '../src/core/engine';
import { resolveGravity } from '../src/core/gravity';
import type { GameEvent, LevelConfig, PowerType } from '../src/core/types';

const from = { r: 1, c: 1 };
const origin = { r: 1, c: 2 };
const target = { r: 5, c: 5 };

// 只结算道具链，避免把后续重力引发的新三连算作飞机伤害。
function launch(partner?: PowerType, extra: Partial<LevelConfig> = {}) {
  const state = initLevel({
    id: 99, name: '小飞机', rows: 7, cols: 7, moves: 20,
    colors: [0, 1, 2, 3, 4], layout: Array(7).fill('.......'),
    goals: [{ type: 'crate', target: 0 }], crates: [{ ...target, hp: 2 }],
    ...extra,
    presetPieces: [
      { ...origin, kind: 'power', power: 'copter' },
      ...(partner ? [{ ...from, kind: 'power' as const, power: partner }] : []),
      ...(extra.presetPieces ?? []),
    ],
  }, { seed: 14 });
  const before = structuredClone(state.grid);
  const events: GameEvent[] = [];
  if (partner) {
    executePowerChain(state, [], 1, events, { from, to: origin, powerA: partner, powerB: 'copter' });
  } else {
    executePowerChain(state, [{ pos: origin, power: 'copter' }], 1, events);
  }
  const flights = events.flatMap(e => e.type === 'copter_launch' ? e.flights : []);
  const hits = events.flatMap(e => e.type === 'damage' ? e.hits.map(h => h.pos) : []);
  return { state, before, events, flights, hits };
}

describe('小飞机只打击落点', () => {
  it('消耗本体，只打掉一层，不伤及起飞四邻、沿途障碍、隔墙或落点旁的木箱', () => {
    const { state, before, flights, hits } = launch(undefined, {
      drops: [{ r: 4, c: 5, dropType: 'acorn' }],
      crates: [{ ...target, hp: 2 }, { r: 5, c: 4, hp: 1 }, { r: 2, c: 2, hp: 1 }],
      clouds: [{ r: 3, c: 3, hp: 2 }],
      walls: [{ r: 2, c: 3, side: 'bottom' }],
      presetPieces: [{ r: 1, c: 3, kind: 'power', power: 'rocket_h' }],
    });
    expect(flights.map(f => f.to)).toEqual([target]);
    expect(hits).toEqual([target]);
    before[origin.r][origin.c].piece = null;
    before[target.r][target.c].blocker!.hp--;
    expect(state.grid).toEqual(before);
  });

  it('相邻格本身是目标时也只命中一次，草皮仅铺到落点', () => {
    const { state, flights, hits } = launch(undefined, { crates: [{ ...from, hp: 2 }], carpet: [origin] });
    expect(flights.map(f => f.to)).toEqual([from]);
    expect(hits).toEqual([from]);
    expect(state.grid.flat().filter(c => c.underlay)).toHaveLength(2);
  });

  it('运送通道没有障碍时，优先打掉收集物下方的一格，让它落入出口', () => {
    const { state, hits } = launch(undefined, {
      crates: [], drops: [{ ...target, dropType: 'acorn' }],
      goals: [{ type: 'drop', dropType: 'acorn', target: 1 }],
      presetPieces: [{ ...from, kind: 'power', power: 'rocket_h' }],
    });
    expect(hits).toEqual([{ r: 6, c: target.c }]);
    resolveGravity(state);
    expect(state.goals[0].current).toBe(1);
  });

  it.each(['copter', 'rainbow', 'super_rainbow'] as const)('与 %s 组合时每架只有一个落点', partner => {
    const { events, flights, hits } = launch(partner, { crates: [], goals: [{ type: 'carpet', target: 0 }] });
    const converted = events.flatMap(e => e.type === 'rainbow_zap' ? e.targets : []);
    expect(flights).toHaveLength(partner === 'copter' ? 3 : converted.length);
    expect(flights.length).toBeGreaterThan(1);
    expect(hits).toEqual(flights.map(f => f.to));
  });

  it.each(['rocket_h', 'rocket_v', 'bomb'] as const)('运送 %s 时只在落点释放一次载荷', partner => {
    const { events, flights, hits } = launch(partner);
    expect(flights).toMatchObject([{ from: origin, to: target, payloadPower: partner }]);
    const effect = events[2];
    expect(events.map(e => e.type)).toEqual([
      'combo_merge', 'copter_launch', partner === 'bomb' ? 'bomb_explode' : 'rocket_fire', 'damage',
    ]);
    expect(effect).toMatchObject(partner === 'bomb'
      ? { origin: target, radius: 2 }
      : { origin: target, axes: [partner === 'rocket_h' ? 'h' : 'v'], bandWidth: 1 });
    if (effect.type === 'rocket_fire' || effect.type === 'bomb_explode') expect(hits).toEqual(effect.affected);
  });

  it('落点为特殊道具时，从该格继续连锁', () => {
    const { events, flights } = launch(undefined, {
      crates: [], presetPieces: [{ ...target, kind: 'power', power: 'rocket_v' }],
    });
    expect(flights.map(f => f.to)).toEqual([target]);
    expect(events[1]).toMatchObject({ type: 'rocket_fire', origin: target, axes: ['v'] });
  });
});
