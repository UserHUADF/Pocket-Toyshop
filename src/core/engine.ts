import {
  BoardState,
  GameEvent,
  LevelConfig,
  Pos,
  PowerPiece,
  PreBoosterType,
  StepResult,
  posKey,
} from './types';
import {
  allocId,
  areGoalsComplete,
  canPieceMove,
  createBoardState,
  getCell,
  hasWallBetween,
  isAnimal,
  isPower,
  nextRandom,
} from './board';
import { findBestHint, findMatches } from './matcher';
import { PendingPower, executePowerChain } from './combos';
import { collectDropsAtExits, resolveGravity, shuffleAnimals } from './gravity';
import {
  damageAdjacentBlockers,
  damageCellDirect,
  trySpreadCarpet,
  trySpreadHoney,
} from './obstacles';

export const MOVE_GIFT_CHANCE = 0.05;

export function collectMoveGift(state: BoardState): boolean {
  if (state.status !== 'playing' || !state.moveGiftReady) return false;
  state.moveGiftReady = false;
  state.movesLeft += 2;
  return true;
}

export function initLevel(
  level: LevelConfig,
  options?: {
    seed?: number;
    preBoosters?: PreBoosterType[];
    superRainbow?: boolean;
  },
): BoardState {
  const state = createBoardState(level, options);
  if (findBestHint(state) === null) {
    shuffleAnimals(state);
  }
  return state;
}

/** 将一波自动匹配与道具连锁全部结算至棋盘静止 */
function settleCascades(
  state: BoardState,
  initialMoved: Pos[],
  initialComboCount: number,
  events: GameEvent[],
): void {
  let combo = initialComboCount;
  let moved = initialMoved;
  let safety = 0;

  while (safety++ < 40) {
    const groups = findMatches(state, moved);
    moved = [];
    if (groups.length === 0) break;

    combo++;
    const comboMultiplier = 1 + Math.min(6, combo - 1) * 0.25;
    const allMatched: Pos[] = [];
    const createdByKey = new Map<string, PowerPiece>();

    // 1. 发出道具合成吸聚事件并记录合成落点
    for (const g of groups) {
      allMatched.push(...g.cells);
      if (g.power) {
        const piece: PowerPiece = {
          id: allocId(state),
          kind: 'power',
          power: g.power,
        };
        createdByKey.set(posKey(g.spawnPos.r, g.spawnPos.c), piece);
        events.push({
          type: 'match_merge',
          cells: g.cells,
          target: g.spawnPos,
          created: piece,
          color: g.color,
        });
      }
    }

    // 2. 逐组检查是否接触木地板，避免同时消除的其他组误铺地板。
    const spreadCells: Pos[] = [];
    const carpetGoalEvents: GameEvent[] = [];
    for (const g of groups) {
      const { spreadEvent, goalEvents } = trySpreadCarpet(state, g.cells);
      if (spreadEvent && spreadEvent.type === 'carpet_spread') {
        spreadCells.push(...spreadEvent.cells);
      }
      carpetGoalEvents.push(...goalEvents);
    }

    // 3. 对所有匹配格造成直接伤害 + 旁消障碍溅射
    const waveHits = [];
    const waveGoals: GameEvent[] = [];
    const triggeredPowers: PendingPower[] = [];
    let waveScore = 0;
    const seenMatched = new Set<string>();

    for (const p of allMatched) {
      const k = posKey(p.r, p.c);
      if (seenMatched.has(k)) continue;
      seenMatched.add(k);
      const out = damageCellDirect(state, p, comboMultiplier);
      waveHits.push(...out.hits);
      waveGoals.push(...out.goalEvents);
      waveScore += out.score;
      for (const tp of out.triggeredPowers) {
        const c = state.grid[tp.pos.r][tp.pos.c];
        if (c.piece?.id === tp.piece.id) {
          c.piece = null;
          triggeredPowers.push({
            pos: tp.pos,
            power: tp.piece.power,
            alreadyRemoved: true,
          });
        }
      }
    }

    // 旁消溅射伤害相邻木箱/云团/蜂蜜
    const adj = damageAdjacentBlockers(state, allMatched, comboMultiplier);
    waveHits.push(...adj.hits);
    waveGoals.push(...adj.goalEvents);
    waveScore += adj.score;

    // 放置新合成的道具
    for (const [k, piece] of createdByKey) {
      const [r, c] = k.split(',').map(Number);
      const cell = state.grid[r][c];
      if (cell.active && !cell.blocker) {
        cell.piece = piece;
      }
    }

    if (waveHits.length > 0) {
      events.push({
        type: 'damage',
        hits: waveHits,
        waveScore,
        combo,
      });
    }
    if (spreadCells.length > 0) {
      events.push({ type: 'carpet_spread', cells: spreadCells });
    }
    events.push(...carpetGoalEvents, ...waveGoals);

    if (combo >= 3) {
      events.push({
        type: 'combo_banner',
        combo,
        pos: allMatched[Math.floor(allMatched.length / 2)],
      });
    }

    // 若匹配意外波及/带出待触发道具，执行连锁
    if (triggeredPowers.length > 0) {
      executePowerChain(state, triggeredPowers, combo, events);
    }

    // 4. 重力下落与斜向滑落
    const { fallMoves, dropEvents } = resolveGravity(state, combo);
    if (fallMoves.length > 0) events.push({ type: 'fall', moves: fallMoves });
    events.push(...dropEvents);
  }
}

/** 回合末收尾：蜂蜜蔓延、胜负判定与死锁重排 */
function finalizeTurn(
  state: BoardState,
  events: GameEvent[],
  consumedMove: boolean,
): boolean {
  // 检查底部掉落出口
  const drops = collectDropsAtExits(state);
  if (drops.length > 0) {
    events.push(...drops);
    const { fallMoves, dropEvents } = resolveGravity(state);
    if (fallMoves.length > 0) events.push({ type: 'fall', moves: fallMoves });
    events.push(...dropEvents);
  }

  // 若目标已全部达成，直接胜利（不再蔓延蜂蜜）
  if (areGoalsComplete(state)) {
    state.moveGiftReady = false;
    state.status = 'won';
    return false;
  }

  // 蜂蜜回合末蔓延（仅在真实消耗步数时触发）
  if (consumedMove) {
    const honeyEv = trySpreadHoney(state);
    if (honeyEv) events.push(honeyEv);
  }

  if (state.movesLeft <= 0) {
    state.moveGiftReady = false;
    state.status = 'lost';
    return false;
  }

  // 死锁自动重排
  let shuffled = false;
  if (findBestHint(state) === null) {
    const moves = shuffleAnimals(state);
    if (moves.length > 0) {
      events.push({ type: 'shuffle', moves });
      shuffled = true;
    }
  }
  // 依照开局种子与实际步序独立抽取，不消耗棋盘的随机序列。
  if (consumedMove && !state.moveGiftReady && state.moveGiftsOffered < 3) {
    const rngState = state.moveGiftSeed + Math.imul(state.movesUsed, 0x9e3779b9);
    if (nextRandom({ rngState }) < MOVE_GIFT_CHANCE) {
      state.moveGiftReady = true;
      state.moveGiftsOffered++;
    }
  }
  return shuffled;
}

/** 核心操作 1：玩家滑动或点选交换相邻两格 */
export function performSwap(state: BoardState, a: Pos, b: Pos): StepResult {
  if (state.status !== 'playing') {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }
  const ca = getCell(state, a.r, a.c);
  const cb = getCell(state, b.r, b.c);
  if (!ca || !cb || !canPieceMove(ca) || !canPieceMove(cb)) {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }
  if (hasWallBetween(state, a, b)) {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }

  const startScore = state.score;
  const events: GameEvent[] = [];
  const pa = ca.piece!;
  const pb = cb.piece!;

  // 情况 A：双道具超级组合（任意相邻双道具可直接融合！）
  if (isPower(pa) && isPower(pb)) {
    state.honeyHitThisTurn = false;
    state.movesLeft--;
    state.movesUsed++;
    events.push({ type: 'swap', a, b, pieceA: pa, pieceB: pb, valid: true });

    executePowerChain(state, [], 1, events, {
      from: a,
      to: b,
      powerA: pa.power,
      powerB: pb.power,
    });

    const { fallMoves, dropEvents } = resolveGravity(state);
    if (fallMoves.length > 0) events.push({ type: 'fall', moves: fallMoves });
    events.push(...dropEvents);

    settleCascades(state, [], 1, events);
    const shuffled = finalizeTurn(state, events, true);
    return {
      valid: true,
      events,
      scoreGained: state.score - startScore,
      status: state.status,
      shuffled,
    };
  }

  // 情况 B：彩虹球与普通动物交换
  const rainbowWithAnimal =
    (isPower(pa) && (pa.power === 'rainbow' || pa.power === 'super_rainbow') && isAnimal(pb)) ||
    (isPower(pb) && (pb.power === 'rainbow' || pb.power === 'super_rainbow') && isAnimal(pa));

  if (rainbowWithAnimal) {
    state.honeyHitThisTurn = false;
    state.movesLeft--;
    state.movesUsed++;
    events.push({ type: 'swap', a, b, pieceA: pa, pieceB: pb, valid: true });

    // 交换位置后激活彩虹球
    ca.piece = pb;
    cb.piece = pa;
    const rainbowPos = isPower(pa) ? b : a;
    const rainbowPower = isPower(pa) ? pa.power : (pb as PowerPiece).power;
    const targetColor = isAnimal(pa) ? pa.color : (pb as { color: 0 | 1 | 2 | 3 | 4 }).color;

    executePowerChain(
      state,
      [{ pos: rainbowPos, power: rainbowPower, targetColor }],
      1,
      events,
    );

    const { fallMoves, dropEvents } = resolveGravity(state);
    if (fallMoves.length > 0) events.push({ type: 'fall', moves: fallMoves });
    events.push(...dropEvents);

    settleCascades(state, [], 1, events);
    const shuffled = finalizeTurn(state, events, true);
    return {
      valid: true,
      events,
      scoreGained: state.score - startScore,
      status: state.status,
      shuffled,
    };
  }

  // 情况 C：单道具与普通块交换（Township 中合法，交换后立刻在落点激活该道具！）
  if (isPower(pa) || isPower(pb)) {
    state.honeyHitThisTurn = false;
    state.movesLeft--;
    state.movesUsed++;
    events.push({ type: 'swap', a, b, pieceA: pa, pieceB: pb, valid: true });

    ca.piece = pb;
    cb.piece = pa;

    const powerPos = isPower(pa) ? b : a;
    const powerType = isPower(pa) ? pa.power : (pb as PowerPiece).power;

    executePowerChain(state, [{ pos: powerPos, power: powerType }], 1, events);

    // 道具可能已清除交换形成的匹配，此时须先下落补齐。
    if (findMatches(state, [a, b]).length > 0) {
      settleCascades(state, [a, b], 1, events);
    } else {
      const { fallMoves, dropEvents } = resolveGravity(state);
      if (fallMoves.length > 0) events.push({ type: 'fall', moves: fallMoves });
      events.push(...dropEvents);
      settleCascades(state, [], 1, events);
    }

    const shuffled = finalizeTurn(state, events, true);
    return {
      valid: true,
      events,
      scoreGained: state.score - startScore,
      status: state.status,
      shuffled,
    };
  }

  // 情况 D：普通交换（检查是否产生三消/2×2）
  ca.piece = pb;
  cb.piece = pa;
  const groups = findMatches(state, [b, a]);

  if (groups.length === 0) {
    // 无效交换回弹，不扣步数
    ca.piece = pa;
    cb.piece = pb;
    events.push({ type: 'swap', a, b, pieceA: pa, pieceB: pb, valid: false });
    return { valid: false, events, scoreGained: 0, status: state.status, shuffled: false };
  }

  state.honeyHitThisTurn = false;
  state.movesLeft--;
  state.movesUsed++;
  events.push({ type: 'swap', a, b, pieceA: pa, pieceB: pb, valid: true });

  settleCascades(state, [b, a], 0, events);
  const shuffled = finalizeTurn(state, events, true);

  return {
    valid: true,
    events,
    scoreGained: state.score - startScore,
    status: state.status,
    shuffled,
  };
}

/** 核心操作 2：单击/双击棋盘上的单个道具直接触发 */
export function performTapPower(state: BoardState, pos: Pos): StepResult {
  if (state.status !== 'playing') {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }
  const cell = getCell(state, pos.r, pos.c);
  if (!cell || !canPieceMove(cell) || !isPower(cell.piece)) {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }

  const startScore = state.score;
  const events: GameEvent[] = [];
  state.honeyHitThisTurn = false;
  state.movesLeft--;
  state.movesUsed++;

  executePowerChain(state, [{ pos, power: cell.piece.power }], 1, events);

  const { fallMoves, dropEvents } = resolveGravity(state);
  if (fallMoves.length > 0) events.push({ type: 'fall', moves: fallMoves });
  events.push(...dropEvents);

  settleCascades(state, [], 1, events);
  const shuffled = finalizeTurn(state, events, true);

  return {
    valid: true,
    events,
    scoreGained: state.score - startScore,
    status: state.status,
    shuffled,
  };
}

/** 局内工具 1：小锤子敲击任意单格（不耗步数！） */
export function useHammerTool(state: BoardState, pos: Pos): StepResult {
  if (state.status !== 'playing') {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }
  const cell = getCell(state, pos.r, pos.c);
  if (!cell || !cell.active) {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }
  if (!cell.overlay && !cell.blocker && (!cell.piece || cell.piece.kind === 'drop')) {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }

  const startScore = state.score;
  const events: GameEvent[] = [{ type: 'hammer_hit', pos }];

  const out = damageCellDirect(state, pos, 1);
  if (out.hits.length > 0) {
    events.push({ type: 'damage', hits: out.hits, waveScore: out.score, combo: 1 });
  }
  events.push(...out.goalEvents);

  if (out.triggeredPowers.length > 0) {
    const tp = out.triggeredPowers[0];
    if (cell.piece?.id === tp.piece.id) cell.piece = null;
    executePowerChain(
      state,
      [{ pos: tp.pos, power: tp.piece.power, alreadyRemoved: true }],
      1,
      events,
    );
  }

  const { fallMoves, dropEvents } = resolveGravity(state);
  if (fallMoves.length > 0) events.push({ type: 'fall', moves: fallMoves });
  events.push(...dropEvents);

  settleCascades(state, [], 1, events);
  const shuffled = finalizeTurn(state, events, false);

  return {
    valid: true,
    events,
    scoreGained: state.score - startScore,
    status: state.status,
    shuffled,
  };
}

/** 横扫整行或纵扫整列，清除和连锁与单发火箭相同，不消耗步数。 */
export function useLineTool(state: BoardState, pos: Pos, axis: 'h' | 'v'): StepResult {
  if (state.status !== 'playing' || !getCell(state, pos.r, pos.c)?.active) {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }
  const line = axis === 'h' ? state.grid[pos.r] : state.grid.map(row => row[pos.c]);
  const hasTarget = line.some(cell =>
    cell.active && (cell.overlay || cell.blocker || isAnimal(cell.piece) || isPower(cell.piece)),
  );
  if (!hasTarget) {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }

  const startScore = state.score;
  const events: GameEvent[] = [];
  // 工具来自棋盘外，落点原有的道具仍须承受这次打击并触发。
  executePowerChain(state, [{ pos, power: axis === 'h' ? 'rocket_h' : 'rocket_v', alreadyRemoved: true }], 1, events);

  const { fallMoves, dropEvents } = resolveGravity(state);
  if (fallMoves.length > 0) events.push({ type: 'fall', moves: fallMoves });
  events.push(...dropEvents);
  settleCascades(state, [], 1, events);
  const shuffled = finalizeTurn(state, events, false);
  return { valid: true, events, scoreGained: state.score - startScore, status: state.status, shuffled };
}

/** 局内工具 2：园艺手套强制交换相邻两格（不耗步数，即使不成三连也保留换位！） */
export function useGloveTool(state: BoardState, a: Pos, b: Pos): StepResult {
  if (state.status !== 'playing') {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }
  const ca = getCell(state, a.r, a.c);
  const cb = getCell(state, b.r, b.c);
  if (!ca || !cb || !canPieceMove(ca) || !canPieceMove(cb)) {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }
  if (Math.abs(a.r - b.r) + Math.abs(a.c - b.c) !== 1) {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }

  const startScore = state.score;
  const events: GameEvent[] = [];
  const pa = ca.piece!;
  const pb = cb.piece!;

  events.push({ type: 'swap', a, b, pieceA: pa, pieceB: pb, valid: true, freeTool: true });

  if (isPower(pa) && isPower(pb)) {
    executePowerChain(state, [], 1, events, {
      from: a,
      to: b,
      powerA: pa.power,
      powerB: pb.power,
    });
    const { fallMoves, dropEvents } = resolveGravity(state);
    if (fallMoves.length > 0) events.push({ type: 'fall', moves: fallMoves });
    events.push(...dropEvents);
    settleCascades(state, [], 1, events);
  } else {
    ca.piece = pb;
    cb.piece = pa;
    settleCascades(state, [b, a], 0, events);
  }

  const shuffled = finalizeTurn(state, events, false);
  return {
    valid: true,
    events,
    scoreGained: state.score - startScore,
    status: state.status,
    shuffled,
  };
}

/** 局内工具 3：旋风重排（不耗步数） */
export function useShuffleTool(state: BoardState): StepResult {
  if (state.status !== 'playing') {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }
  const moves = shuffleAnimals(state);
  if (moves.length === 0) {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }
  return {
    valid: true,
    events: [{ type: 'shuffle', moves }],
    scoreGained: 0,
    status: state.status,
    shuffled: true,
  };
}

/** 续命：增加 5 步继续挑战 */
export function addExtraMoves(state: BoardState, extra = 5): void {
  if (state.status !== 'lost') return;
  state.movesLeft += extra;
  state.status = 'playing';
}

/** 过关后每剩一步奖励 150 分，保留最后的棋盘。 */
export function runBonusFinale(state: BoardState): StepResult {
  if (state.status !== 'won') {
    return { valid: false, events: [], scoreGained: 0, status: state.status, shuffled: false };
  }
  const scoreGained = state.movesLeft * 150;
  state.score += scoreGained;
  state.movesLeft = 0;
  return { valid: true, events: [], scoreGained, status: 'won', shuffled: false };
}
