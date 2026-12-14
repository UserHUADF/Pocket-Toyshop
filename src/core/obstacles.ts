import {
  BoardState,
  DamageHit,
  GameEvent,
  Pos,
  PowerPiece,
  goalKeyOf,
  posKey,
} from './types';
import {
  canPieceMove,
  getCell,
  hasWallBetween,
  isPower,
  pickRandom,
} from './board';

export interface HitOutcome {
  hits: DamageHit[];
  triggeredPowers: Array<{ pos: Pos; piece: PowerPiece }>;
  goalEvents: GameEvent[];
  score: number;
}

function advanceGoal(
  state: BoardState,
  goalKey: string,
  from: Pos,
  amount = 1,
): GameEvent | null {
  const goal = state.goals.find(g => g.key === goalKey);
  if (!goal || goal.current >= goal.target) return null;
  goal.current = Math.min(goal.target, goal.current + amount);
  return {
    type: 'goal_collect',
    goalKey,
    from: { ...from },
    amount,
    current: goal.current,
    target: goal.target,
  };
}

/**
 * 对单个格子造成一次直接打击（消除匹配、道具爆炸、纸飞机打击、锤子等）
 * @param skipPieceKeys 不允许销毁内部 piece 的位置（如刚合成的新道具落点）
 */
export function damageCellDirect(
  state: BoardState,
  pos: Pos,
  comboMultiplier: number,
  options?: {
    skipPieceKeys?: Set<string>;
    allowPowerTrigger?: boolean;
    /** 超级彩虹双倍或双道具强力伤害时可设为 2 */
    strength?: number;
  },
): HitOutcome {
  const cell = getCell(state, pos.r, pos.c);
  const hits: DamageHit[] = [];
  const triggeredPowers: Array<{ pos: Pos; piece: PowerPiece }> = [];
  const goalEvents: GameEvent[] = [];
  let score = 0;

  if (!cell || !cell.active) return { hits, triggeredPowers, goalEvents, score };
  const rounds = options?.strength ?? 1;
  const allowPowerTrigger = options?.allowPowerTrigger ?? true;
  const key = posKey(pos.r, pos.c);

  for (let step = 0; step < rounds; step++) {
    // 1. 表层冰罩优先承伤
    if (cell.overlay) {
      cell.overlay.hp -= 1;
      const destroyed = cell.overlay.hp <= 0;
      const pts = Math.round(30 * comboMultiplier);
      score += pts;
      hits.push({
        pos: { ...pos },
        layer: 'overlay',
        detail: cell.overlay.type,
        remainingHp: Math.max(0, cell.overlay.hp),
        destroyed,
        score: pts,
      });
      if (destroyed) {
        const type = cell.overlay.type;
        cell.overlay = null;
        const ge = advanceGoal(state, goalKeyOf({ type }), pos);
        if (ge) goalEvents.push(ge);
      }
      continue;
    }

    // 2. 中层固定障碍物（木箱 / 云团 / 蜂蜜）
    if (cell.blocker) {
      const bType = cell.blocker.type;
      if (bType === 'honey') state.honeyHitThisTurn = true;
      cell.blocker.hp -= 1;
      const destroyed = cell.blocker.hp <= 0;
      const pts = Math.round(35 * comboMultiplier);
      score += pts;
      hits.push({
        pos: { ...pos },
        layer: 'blocker',
        detail: bType,
        remainingHp: Math.max(0, cell.blocker.hp),
        destroyed,
        score: pts,
      });
      if (destroyed) {
        cell.blocker = null;
        const ge = advanceGoal(state, goalKeyOf({ type: bType }), pos);
        if (ge) goalEvents.push(ge);
      }
      continue;
    }

    // 3. 中层棋子
    if (cell.piece) {
      if (options?.skipPieceKeys?.has(key)) break;
      if (cell.piece.kind === 'drop') {
        // 掉落收集物免疫摧毁
        break;
      }
      if (isPower(cell.piece)) {
        if (allowPowerTrigger) {
          triggeredPowers.push({ pos: { ...pos }, piece: cell.piece });
        }
        break;
      }
      if (cell.piece.kind === 'animal') {
        const piece = cell.piece;
        cell.piece = null;
        const pts = Math.round(15 * comboMultiplier);
        score += pts;
        hits.push({
          pos: { ...pos },
          layer: 'piece',
          detail: `animal:${piece.color}`,
          remainingHp: 0,
          destroyed: true,
          piece,
          score: pts,
        });
        const ge = advanceGoal(
          state,
          goalKeyOf({ type: 'animal', color: piece.color }),
          pos,
        );
        if (ge) goalEvents.push(ge);
        break;
      }
    }
  }

  state.score += score;
  return { hits, triggeredPowers, goalEvents, score };
}

/**
 * 普通三消时的旁消溅射（仅伤害正交相邻且无隔墙的占格障碍物，同波次去重避免重复扣血）
 */
export function damageAdjacentBlockers(
  state: BoardState,
  matchedPositions: Pos[],
  comboMultiplier: number,
): HitOutcome {
  const hits: DamageHit[] = [];
  const goalEvents: GameEvent[] = [];
  let score = 0;
  const visited = new Set<string>();

  for (const p of matchedPositions) {
    for (const [dr, dc] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      const nr = p.r + dr;
      const nc = p.c + dc;
      const k = posKey(nr, nc);
      if (visited.has(k)) continue;
      const neighbor = getCell(state, nr, nc);
      if (!neighbor || !neighbor.active || !neighbor.blocker) continue;
      if (hasWallBetween(state, p, { r: nr, c: nc })) continue;

      visited.add(k);
      const out = damageCellDirect(state, { r: nr, c: nc }, comboMultiplier);
      hits.push(...out.hits);
      goalEvents.push(...out.goalEvents);
      score += out.score;
    }
  }

  return { hits, triggeredPowers: [], goalEvents, score };
}

/** 消除或道具效果碰到木地板时，给覆盖的所有有效格铺上木地板。 */
export function trySpreadCarpet(
  state: BoardState,
  affectedPositions: Pos[],
): { spreadEvent: GameEvent | null; goalEvents: GameEvent[] } {
  const hasSeed = affectedPositions.some(p => {
    const cell = getCell(state, p.r, p.c);
    return cell?.active && cell.underlay?.type === 'carpet';
  });
  if (!hasSeed) return { spreadEvent: null, goalEvents: [] };

  const newlySpread: Pos[] = [];
  const goalEvents: GameEvent[] = [];
  const seen = new Set<string>();

  for (const p of affectedPositions) {
    const k = posKey(p.r, p.c);
    if (seen.has(k)) continue;
    seen.add(k);
    const cell = getCell(state, p.r, p.c);
    if (!cell || !cell.active) continue;
    if (cell.underlay?.type === 'carpet') continue;
    cell.underlay = { type: 'carpet' };
    newlySpread.push({ ...p });
    state.score += 20;
    const ge = advanceGoal(state, 'carpet', p, 1);
    if (ge) goalEvents.push(ge);
  }

  return {
    spreadEvent:
      newlySpread.length > 0 ? { type: 'carpet_spread', cells: newlySpread } : null,
    goalEvents,
  };
}

/**
 * 蜂蜜回合末蔓延：若场上仍有蜂蜜且本回合玩家未消除任何蜂蜜，则蔓延 1 格覆盖相邻普通动物
 */
export function trySpreadHoney(state: BoardState): GameEvent | null {
  if (state.honeyHitThisTurn) return null;

  const sources: Pos[] = [];
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      if (state.grid[r][c].blocker?.type === 'honey') {
        sources.push({ r, c });
      }
    }
  }
  if (sources.length === 0) return null;

  const candidates: Array<{ from: Pos; to: Pos }> = [];
  for (const s of sources) {
    for (const [dr, dc] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      const target = getCell(state, s.r + dr, s.c + dc);
      if (!target || !canPieceMove(target)) continue;
      if (target.piece?.kind !== 'animal') continue;
      if (hasWallBetween(state, s, { r: target.r, c: target.c })) continue;
      candidates.push({ from: s, to: { r: target.r, c: target.c } });
    }
  }
  if (candidates.length === 0) return null;

  const chosen = pickRandom(state, candidates);
  const dest = state.grid[chosen.to.r][chosen.to.c];
  dest.piece = null;
  dest.blocker = { type: 'honey', hp: 1, maxHp: 1 };

  // 如果关卡目标是清蜂蜜，蔓延后若未完成则增加动态目标上限以保持“清空场上蜂蜜”体验
  const honeyGoal = state.goals.find(g => g.type === 'honey');
  if (honeyGoal && honeyGoal.current < honeyGoal.target) {
    honeyGoal.target += 1;
  }

  return { type: 'honey_spread', from: chosen.from, to: chosen.to };
}
