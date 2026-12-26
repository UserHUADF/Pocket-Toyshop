import {
  BoardState,
  ColorId,
  ComboKind,
  CopterFlight,
  GameEvent,
  Pos,
  PowerPiece,
  PowerType,
  posKey,
} from './types';
import {
  allocId,
  getCell,
  hasWallBetween,
  isAnimal,
  isPower,
  nextRandom,
} from './board';
import { damageCellDirect, trySpreadCarpet } from './obstacles';

export interface PendingPower {
  pos: Pos;
  power: PowerType;
  /** 彩虹球与指定颜色交换时携带 */
  targetColor?: ColorId;
  /** 是否已经被从棋盘移除 */
  alreadyRemoved?: boolean;
}

function isRocket(p: PowerType): boolean {
  return p === 'rocket_h' || p === 'rocket_v';
}

function isRainbow(p: PowerType): boolean {
  return p === 'rainbow' || p === 'super_rainbow';
}

export function classifyCombo(a: PowerType, b: PowerType): ComboKind {
  if (isRainbow(a) && isRainbow(b)) return 'rainbow_rainbow';
  if ((isRainbow(a) && isRocket(b)) || (isRainbow(b) && isRocket(a))) return 'rainbow_rocket';
  if ((isRainbow(a) && b === 'bomb') || (isRainbow(b) && a === 'bomb')) return 'rainbow_bomb';
  if ((isRainbow(a) && b === 'copter') || (isRainbow(b) && a === 'copter')) return 'rainbow_copter';
  if (isRocket(a) && isRocket(b)) return 'rocket_rocket';
  if (a === 'bomb' && b === 'bomb') return 'bomb_bomb';
  if ((isRocket(a) && b === 'bomb') || (isRocket(b) && a === 'bomb')) return 'rocket_bomb';
  if (a === 'copter' && b === 'copter') return 'copter_copter';
  if ((a === 'copter' && isRocket(b)) || (b === 'copter' && isRocket(a))) return 'copter_rocket';
  return 'copter_bomb';
}

/** 单点照顾未完成的目标，组合选择可转化木片最多的一种颜色。 */
function pickRainbowTargets(state: BoardState, choice?: ColorId | 'transform') {
  const groups = new Map<ColorId, Pos[]>(state.level.colors.map(color => [color, []]));
  for (const row of state.grid) {
    for (const cell of row) {
      if (!cell.active || cell.blocker || !isAnimal(cell.piece)) continue;
      if (choice === 'transform' && cell.overlay) continue;
      const color = cell.piece.color;
      if (!groups.has(color)) groups.set(color, []);
      groups.get(color)!.push({ r: cell.r, c: cell.c });
    }
  }
  const goalColors = new Set(
    state.goals.filter(g => g.type === 'animal' && g.current < g.target).map(g => g.color),
  );
  if (typeof choice === 'number') return { targetColor: choice, targets: groups.get(choice) ?? [] };
  let targetColor = state.level.colors[0];
  let best = 0;
  // 组合时只在数量相同时优先目标色，单点保留原有的目标权重。
  const goalBonus = choice === 'transform' ? .5 : 4;
  for (const [color, cells] of groups) {
    const score = cells.length + (goalColors.has(color) ? goalBonus : 0);
    if (cells.length && score > best) {
      best = score;
      targetColor = color;
    }
  }
  return { targetColor, targets: groups.get(targetColor) ?? [] };
}

/** 优先命中关卡目标，同一批飞机只预留目标实际能承受的次数。 */
export function pickCopterTargets(
  state: BoardState,
  count: number,
  excludeKeys: Set<string>,
  reservedHits: Map<string, number>,
): Pos[] {
  const activeGoalTypes = new Set(
    state.goals.filter(g => g.current < g.target).map(g => g.type),
  );
  const activeAnimalColors = new Set<ColorId>(
    state.goals
      .filter(g => g.type === 'animal' && g.current < g.target && g.color !== undefined)
      .map(g => g.color!),
  );

  // 优先打通收集物下方的障碍，再选能让它继续下落的格子。
  const blockingDropKeys = new Set<string>();
  const dropLaneKeys = new Set<string>();
  for (let r = 0; r < state.rows - 1; r++) {
    for (let c = 0; c < state.cols; c++) {
      if (state.grid[r][c].piece?.kind === 'drop') {
        for (let rr = r + 1; rr < state.rows; rr++) {
          const below = state.grid[rr][c];
          if (!below.active || hasWallBetween(state, state.grid[rr - 1][c], below)) break;
          if (below.blocker || below.overlay) {
            blockingDropKeys.add(posKey(rr, c));
            break;
          }
          dropLaneKeys.add(posKey(rr, c));
        }
      }
    }
  }

  const results: Pos[] = [];

  for (let n = 0; n < count; n++) {
    let bestPos: Pos | null = null;
    let bestScore = -1;

    for (let r = 0; r < state.rows; r++) {
      for (let c = 0; c < state.cols; c++) {
        const cell = state.grid[r][c];
        if (!cell.active) continue;
        const k = posKey(r, c);
        if (excludeKeys.has(k)) continue;
        // 掉落物本身不能当目标打（会空打）
        if (cell.piece?.kind === 'drop' && !cell.overlay) continue;

        const reserved = reservedHits.get(k) ?? 0;
        const currentHp =
          (cell.overlay?.hp ?? 0) +
          (cell.blocker?.hp ?? 0) +
          (cell.piece?.kind === 'animal' || cell.piece?.kind === 'power' ? 1 : 0);

        // 彩虹球转化的飞机已从棋盘移除，不要把空格选为落点。
        if (reserved >= currentHp) continue;
        const needCarpet = activeGoalTypes.has('carpet') && cell.underlay?.type !== 'carpet';

        let priority = 0;
        if (blockingDropKeys.has(k)) {
          priority = 1000;
        } else if (cell.overlay && activeGoalTypes.has('ice')) {
          priority = 860 + (cell.overlay.hp === 1 ? 45 : 0);
        } else if (cell.blocker && activeGoalTypes.has(cell.blocker.type)) {
          priority = 830 + (cell.blocker.hp === 1 ? 45 : 0);
        } else if (dropLaneKeys.has(k)) {
          priority = 790;
        } else if (needCarpet) {
          priority = 740;
        } else if (cell.blocker || cell.overlay) {
          // 即使非直接目标，清除阻挡障碍也很有价值
          priority = 620;
        } else if (isAnimal(cell.piece) && activeAnimalColors.has(cell.piece.color)) {
          priority = 540;
        } else if (isPower(cell.piece)) {
          priority = 320;
        } else if (isAnimal(cell.piece)) {
          priority = 120;
        } else {
          continue;
        }

        // 优先偏僻角落 & 微小随机扰动
        priority += nextRandom(state) * 28;
        if (priority > bestScore) {
          bestScore = priority;
          bestPos = { r, c };
        }
      }
    }

    if (bestPos) {
      const k = posKey(bestPos.r, bestPos.c);
      reservedHits.set(k, (reservedHits.get(k) ?? 0) + 1);
      results.push(bestPos);
    }
  }

  return results;
}

function collectLinePositions(
  state: BoardState,
  origin: Pos,
  axes: ('h' | 'v')[],
  bandWidth: number,
): Pos[] {
  const half = Math.floor(bandWidth / 2);
  const seen = new Set<string>();
  const out: Pos[] = [];

  const push = (r: number, c: number) => {
    const cell = getCell(state, r, c);
    if (!cell || !cell.active) return;
    const k = posKey(r, c);
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ r, c });
  };

  if (axes.includes('h')) {
    for (let dr = -half; dr <= half; dr++) {
      const r = origin.r + dr;
      if (r < 0 || r >= state.rows) continue;
      for (let c = 0; c < state.cols; c++) push(r, c);
    }
  }
  if (axes.includes('v')) {
    for (let dc = -half; dc <= half; dc++) {
      const c = origin.c + dc;
      if (c < 0 || c >= state.cols) continue;
      for (let r = 0; r < state.rows; r++) push(r, c);
    }
  }
  return out;
}

function collectRadiusPositions(state: BoardState, origin: Pos, radius: number): Pos[] {
  const out: Pos[] = [];
  for (let dr = -radius; dr <= radius; dr++) {
    for (let dc = -radius; dc <= radius; dc++) {
      const r = origin.r + dr;
      const c = origin.c + dc;
      const cell = getCell(state, r, c);
      if (cell && cell.active) out.push({ r, c });
    }
  }
  return out;
}

/** 对一组格子结算统一伤害，并把命中的其他道具加入待引爆队列 */
function applyAreaDamage(
  state: BoardState,
  positions: Pos[],
  comboMultiplier: number,
  comboCount: number,
  queue: PendingPower[],
  events: GameEvent[],
  options?: { strength?: number; carpetSeedPositions?: Pos[] },
): void {
  const allHits = [];
  const allGoals: GameEvent[] = [];
  let waveScore = 0;

  // 木地板铺设范围包括道具起点和命中区域。
  const carpetScope = options?.carpetSeedPositions
    ? [...options.carpetSeedPositions, ...positions]
    : positions;
  const { spreadEvent, goalEvents: carpetGoals } = trySpreadCarpet(state, carpetScope);

  for (const p of positions) {
    const out = damageCellDirect(state, p, comboMultiplier, {
      strength: options?.strength ?? 1,
    });
    allHits.push(...out.hits);
    allGoals.push(...out.goalEvents);
    waveScore += out.score;

    for (const tp of out.triggeredPowers) {
      const cell = getCell(state, tp.pos.r, tp.pos.c);
      if (cell && cell.piece?.id === tp.piece.id) {
        cell.piece = null;
        queue.push({
          pos: tp.pos,
          power: tp.piece.power,
          alreadyRemoved: true,
        });
      }
    }
  }

  if (allHits.length > 0) {
    events.push({
      type: 'damage',
      hits: allHits,
      waveScore,
      combo: comboCount,
    });
  }
  if (spreadEvent) events.push(spreadEvent);
  events.push(...carpetGoals, ...allGoals);
}

/** 执行单个道具或双道具组合及其引发的全部连锁引爆 */
export function executePowerChain(
  state: BoardState,
  initialQueue: PendingPower[],
  comboCount: number,
  events: GameEvent[],
  comboPair?: {
    from: Pos;
    to: Pos;
    powerA: PowerType;
    powerB: PowerType;
  },
): void {
  const queue: PendingPower[] = [...initialQueue];
  const comboMultiplier = 1 + Math.min(6, comboCount - 1) * 0.25;
  let volleySize = 0;
  let conversionScore = 0;
  const conversionGoals: GameEvent[] = [];
  const conversionFloor: Pos[] = [];

  function launchPlanes(origin: Pos, seeds: Pos[], count: number, payloadPower?: CopterFlight['payloadPower']) {
    const exclude = new Set(seeds.map(p => posKey(p.r, p.c)));
    const targets = pickCopterTargets(state, count, exclude, new Map());
    const flights = targets.map(to => ({ id: allocId(state), from: origin, to, payloadPower }));
    events.push({ type: 'copter_launch', origin, flights });
    if (!targets.length) return;

    // 普通飞机只命中落点。携带道具时由载荷结算，避免落点重复受击。
    let affected = targets;
    const landing = targets[0];
    if (payloadPower === 'bomb') {
      affected = collectRadiusPositions(state, landing, 2);
      events.push({ type: 'bomb_explode', origin: landing, radius: 2, affected });
    } else if (payloadPower) {
      const axes: ('h' | 'v')[] = [payloadPower === 'rocket_h' ? 'h' : 'v'];
      affected = collectLinePositions(state, landing, axes, 1);
      events.push({ type: 'rocket_fire', origin: landing, axes, bandWidth: 1, affected });
    }
    applyAreaDamage(state, affected, comboMultiplier, comboCount, queue, events, {
      carpetSeedPositions: seeds,
    });
  }

  // 若是双道具超级组合，先执行超级组合逻辑
  if (comboPair) {
    const { from, to, powerA, powerB } = comboPair;
    const comboKind = classifyCombo(powerA, powerB);
    const hasSuper = powerA === 'super_rainbow' || powerB === 'super_rainbow';

    // 先将参与组合的两个道具从棋盘移除
    const cellFrom = getCell(state, from.r, from.c);
    const cellTo = getCell(state, to.r, to.c);
    if (cellFrom && isPower(cellFrom.piece)) cellFrom.piece = null;
    if (cellTo && isPower(cellTo.piece)) cellTo.piece = null;

    events.push({
      type: 'combo_merge',
      from,
      to,
      powerA,
      powerB,
      comboKind,
    });

    const seeds = [from, to];

    switch (comboKind) {
      case 'rocket_rocket': {
        const affected = collectLinePositions(state, to, ['h', 'v'], 1);
        events.push({
          type: 'rocket_fire',
          origin: to,
          axes: ['h', 'v'],
          bandWidth: 1,
          affected,
        });
        applyAreaDamage(state, affected, comboMultiplier, comboCount, queue, events, {
          carpetSeedPositions: seeds,
        });
        break;
      }

      case 'bomb_bomb': {
        const affected = collectRadiusPositions(state, to, 3); // 7×7 核爆
        events.push({
          type: 'bomb_explode',
          origin: to,
          radius: 3,
          affected,
        });
        applyAreaDamage(state, affected, comboMultiplier, comboCount, queue, events, {
          carpetSeedPositions: seeds,
        });
        break;
      }

      case 'rocket_bomb': {
        const affected = collectLinePositions(state, to, ['h', 'v'], 3); // 3行+3列超大十字
        events.push({
          type: 'rocket_fire',
          origin: to,
          axes: ['h', 'v'],
          bandWidth: 3,
          affected,
        });
        applyAreaDamage(state, affected, comboMultiplier, comboCount, queue, events, {
          carpetSeedPositions: seeds,
        });
        break;
      }

      case 'copter_copter':
        launchPlanes(to, seeds, 3);
        break;
      case 'copter_rocket':
        launchPlanes(to, seeds, 1, powerA === 'rocket_h' || powerB === 'rocket_h' ? 'rocket_h' : 'rocket_v');
        break;
      case 'copter_bomb':
        launchPlanes(to, seeds, 1, 'bomb');
        break;

      case 'rainbow_rocket':
      case 'rainbow_bomb':
      case 'rainbow_copter': {
        const transformTo =
          comboKind === 'rainbow_rocket'
            ? 'rocket'
            : comboKind === 'rainbow_bomb'
              ? 'bomb'
              : 'copter';
        const { targetColor, targets } = pickRainbowTargets(state, 'transform');
        // 选色和转化同样会命中地板。先铺好起点，再让每件载荷继续向落点传递。
        const floor = trySpreadCarpet(state, [...seeds, ...targets]);
        if (!targets.length) {
          if (floor.spreadEvent) events.push(floor.spreadEvent, ...floor.goalEvents);
          break;
        }
        if (floor.spreadEvent?.type === 'carpet_spread') conversionFloor.push(...floor.spreadEvent.cells);
        conversionGoals.push(...floor.goalEvents);

        // 激光已表现木片转化，分数与收集进度并入齐发结算，不再重复播放碎裂。
        const createdPowers = targets.map(pos => {
          const removed = damageCellDirect(state, pos, comboMultiplier);
          conversionScore += removed.score;
          conversionGoals.push(...removed.goalEvents);
          const power = transformTo === 'rocket'
            ? nextRandom(state) < 0.5 ? 'rocket_h' : 'rocket_v'
            : transformTo;
          const piece: PowerPiece = { id: allocId(state), kind: 'power', power };
          queue.push({ pos, power, alreadyRemoved: true });
          return { pos, piece };
        });
        volleySize = createdPowers.length;
        events.push({
          type: 'rainbow_zap',
          origin: to,
          targetColor,
          targets,
          transformTo,
          createdPowers,
          superMode: hasSuper,
        });
        break;
      }

      case 'rainbow_rainbow': {
        const affected: Pos[] = [];
        for (let r = 0; r < state.rows; r++) {
          for (let c = 0; c < state.cols; c++) {
            if (state.grid[r][c].active) affected.push({ r, c });
          }
        }
        events.push({
          type: 'rainbow_rainbow',
          originA: from,
          originB: to,
          superMode: hasSuper,
          affected,
        });
        applyAreaDamage(state, affected, comboMultiplier, comboCount, queue, events, {
          strength: hasSuper ? 2 : 1,
          carpetSeedPositions: seeds,
        });
        break;
      }
    }
  }

  // 持续消化连锁队列，直到不再产生新道具触发
  const volleyStart = events.length;
  let guard = 0;
  while (queue.length > 0 && guard++ < 120) {
    const item = queue.shift()!;
    const cell = getCell(state, item.pos.r, item.pos.c);
    if (!item.alreadyRemoved && cell && isPower(cell.piece)) {
      cell.piece = null;
    }

    const origin = item.pos;
    if (item.power === 'rocket_h' || item.power === 'rocket_v') {
      const axes: ('h' | 'v')[] = [item.power === 'rocket_h' ? 'h' : 'v'];
      const affected = collectLinePositions(state, origin, axes, 1);
      events.push({
        type: 'rocket_fire',
        origin,
        axes,
        bandWidth: 1,
        affected,
      });
      applyAreaDamage(state, affected, comboMultiplier, comboCount, queue, events, {
        carpetSeedPositions: [origin],
      });
    } else if (item.power === 'bomb') {
      const affected = collectRadiusPositions(state, origin, 2); // 5×5 大爆破
      events.push({
        type: 'bomb_explode',
        origin,
        radius: 2,
        affected,
      });
      applyAreaDamage(state, affected, comboMultiplier, comboCount, queue, events, {
        carpetSeedPositions: [origin],
      });
    } else if (item.power === 'copter') {
      launchPlanes(origin, [origin], 1);
    } else if (isRainbow(item.power)) {
      const { targetColor, targets } = pickRainbowTargets(state, item.targetColor);
      events.push({
        type: 'rainbow_zap',
        origin,
        targetColor,
        targets,
        superMode: item.power === 'super_rainbow',
      });
      applyAreaDamage(state, targets, comboMultiplier, comboCount, queue, events, {
        carpetSeedPositions: [origin],
      });
    }
    // 选目标时仍逐个扣除耐久，表现时先齐发、再统一播放命中。原有道具的连锁留到下一波。
    if (guard === volleySize) {
      const batch = events.splice(volleyStart);
      const damage: Extract<GameEvent, { type: 'damage' }> = { type: 'damage', hits: [], waveScore: conversionScore, combo: comboCount };
      const carpet = conversionFloor;
      const goals: GameEvent[] = [];
      for (const ev of batch) {
        if (ev.type === 'damage') {
          damage.hits.push(...ev.hits);
          damage.waveScore += ev.waveScore;
        } else if (ev.type === 'carpet_spread') carpet.push(...ev.cells);
        else if (ev.type === 'goal_collect') goals.push(ev);
        else events.push(ev);
      }
      if (damage.hits.length || damage.waveScore) events.push(damage);
      if (carpet.length) events.push({ type: 'carpet_spread', cells: carpet });
      events.push(...conversionGoals, ...goals);
    }
  }
}
