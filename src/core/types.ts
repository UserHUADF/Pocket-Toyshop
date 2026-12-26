export type ColorId = 0 | 1 | 2 | 3 | 4;

export const COLOR_NAMES: Record<ColorId, string> = {
  0: '红方块',
  1: '黄六边形',
  2: '绿菱形',
  3: '蓝三角',
  4: '紫圆片',
};

export const COLOR_KEYS: Record<ColorId, string> = {
  0: 'berry',
  1: 'sunflower',
  2: 'clover',
  3: 'droplet',
  4: 'grape',
};

export type PowerType =
  | 'rocket_h'
  | 'rocket_v'
  | 'copter'
  | 'bomb'
  | 'rainbow'
  | 'super_rainbow';

export const POWER_NAMES: Record<PowerType, string> = {
  rocket_h: '横向火箭',
  rocket_v: '纵向火箭',
  copter: '回旋镖',
  bomb: '炸弹',
  rainbow: '迪斯科球',
  super_rainbow: '超级迪斯科球',
};

export type DropType = 'milk' | 'acorn';
export type BlockerType = 'crate' | 'cloud' | 'honey';
export type OverlayType = 'ice';
export type UnderlayType = 'carpet';

export interface Pos {
  r: number;
  c: number;
}

export interface AnimalPiece {
  id: number;
  kind: 'animal';
  color: ColorId;
}

export interface PowerPiece {
  id: number;
  kind: 'power';
  power: PowerType;
}

export interface DropPiece {
  id: number;
  kind: 'drop';
  dropType: DropType;
}

export type Piece = AnimalPiece | PowerPiece | DropPiece;

export interface Blocker {
  type: BlockerType;
  hp: number;
  maxHp: number;
}

export interface Overlay {
  type: OverlayType;
  hp: number;
  maxHp: number;
}

export interface Underlay {
  type: UnderlayType;
}

export interface Walls {
  top?: boolean;
  right?: boolean;
  bottom?: boolean;
  left?: boolean;
}

export interface Cell {
  r: number;
  c: number;
  active: boolean;
  spawner: boolean;
  exit: boolean;
  underlay: Underlay | null;
  piece: Piece | null;
  blocker: Blocker | null;
  overlay: Overlay | null;
  walls: Walls;
}

export type GoalType =
  | 'animal'
  | 'crate'
  | 'ice'
  | 'cloud'
  | 'honey'
  | 'carpet'
  | 'drop';

export interface GoalConfig {
  type: GoalType;
  color?: ColorId;      // when type === 'animal'
  dropType?: DropType;  // when type === 'drop'
  target: number;       // 0 means auto-count from board (for obstacles/carpet)
}

export interface GoalState extends GoalConfig {
  key: string;
  current: number;
}

export interface TutorialStep {
  text: string;
  highlight?: Pos[];
  arrow?: [Pos, Pos];
}

export type DifficultyTag = 'normal' | 'hard' | 'super_hard';

export interface LevelConfig {
  id: number;
  name: string;
  subtitle?: string;
  difficulty?: DifficultyTag;
  rows: number;
  cols: number;
  moves: number;
  colors: ColorId[];
  /**
   * 字符画地形掩码，每行长度 = cols：
   * '.' 普通有效格
   * '#' 镂空/非棋盘格
   * 'S' 生成口有效格（若整图未显式标 S，则每列顶部有效格自动为生成口）
   * 'E' 掉落出口有效格（若整图未显式标 E，则每列底部有效格自动为出口）
   */
  layout: string[];
  /** 障碍物与预置元素配置 */
  crates?: Array<{ r: number; c: number; hp: 1 | 2 | 3 }>;
  clouds?: Array<{ r: number; c: number; hp: 1 | 2 }>;
  honey?: Pos[];
  ice?: Array<{ r: number; c: number; hp: 1 | 2 }>;
  carpet?: Pos[];
  drops?: Array<{ r: number; c: number; dropType: DropType }>;
  /** 可选预置固定颜色/道具（用于教学关或精品开局布局） */
  presetPieces?: Array<
    | { r: number; c: number; kind: 'animal'; color: ColorId }
    | { r: number; c: number; kind: 'power'; power: PowerType }
  >;
  walls?: Array<{ r: number; c: number; side: keyof Walls }>;
  /** 固定转盘的左上角坐标，谜局编号从 1 开始。 */
  dials?: Pos[];
  puzzle?: number;
  goals: GoalConfig[];
  tutorial?: TutorialStep;
  rewardCoins?: number;
}

export type PreBoosterType = 'rocket' | 'bomb' | 'rainbow' | 'copter';
export type TargetTool = 'hammer' | 'row' | 'column';
export type ToolType = TargetTool | 'shuffle';

export interface FallMove {
  pieceId: number;
  piece: Piece;
  path: Pos[];
  spawned: boolean;
}

export interface DamageHit {
  pos: Pos;
  layer: 'overlay' | 'blocker' | 'piece';
  detail: string;
  remainingHp: number;
  destroyed: boolean;
  piece?: Piece;
  score: number;
}

export interface CopterFlight {
  id: number;
  from: Pos;
  to: Pos;
  payloadPower?: 'rocket_h' | 'rocket_v' | 'bomb';
}

export type ComboKind =
  | 'rocket_rocket'
  | 'bomb_bomb'
  | 'rocket_bomb'
  | 'copter_copter'
  | 'copter_rocket'
  | 'copter_bomb'
  | 'rainbow_rocket'
  | 'rainbow_bomb'
  | 'rainbow_copter'
  | 'rainbow_rainbow';

export type GameEvent =
  | { type: 'turn'; cells: Pos[] }
  | { type: 'swap'; a: Pos; b: Pos; pieceA?: Piece; pieceB?: Piece; valid: boolean; freeTool?: boolean }
  | { type: 'combo_merge'; from: Pos; to: Pos; powerA: PowerType; powerB: PowerType; comboKind: ComboKind }
  | { type: 'match_merge'; cells: Pos[]; target: Pos; created: PowerPiece; color: ColorId }
  | { type: 'rocket_fire'; origin: Pos; axes: ('h' | 'v')[]; bandWidth: number; affected: Pos[] }
  | { type: 'bomb_explode'; origin: Pos; radius: number; affected: Pos[] }
  | { type: 'copter_launch'; origin: Pos; flights: CopterFlight[] }
  | {
      type: 'rainbow_zap';
      origin: Pos;
      targetColor: ColorId;
      targets: Pos[];
      transformTo?: 'rocket' | 'bomb' | 'copter';
      createdPowers?: Array<{ pos: Pos; piece: PowerPiece }>;
      superMode: boolean;
    }
  | { type: 'rainbow_rainbow'; originA: Pos; originB: Pos; superMode: boolean; affected: Pos[] }
  | { type: 'damage'; hits: DamageHit[]; waveScore: number; combo: number }
  | { type: 'carpet_spread'; cells: Pos[] }
  | { type: 'goal_collect'; goalKey: string; from: Pos; amount: number; current: number; target: number }
  | { type: 'drop_collect'; dropType: DropType; from: Pos; pieceId: number; goalKey: string }
  | { type: 'fall'; moves: FallMove[] }
  | { type: 'honey_spread'; from: Pos; to: Pos }
  | { type: 'shuffle'; moves: Array<{ pieceId: number; from: Pos; to: Pos; piece: Piece }> }
  | { type: 'combo_banner'; combo: number; pos: Pos }
  | { type: 'hammer_hit'; pos: Pos };

export interface BoardState {
  level: LevelConfig;
  rows: number;
  cols: number;
  grid: Cell[][];
  movesLeft: number;
  movesUsed: number;
  moveGiftReady: boolean;
  moveGiftsOffered: number;
  moveGiftSeed: number;
  score: number;
  goals: GoalState[];
  nextPieceId: number;
  superRainbowActive: boolean;
  status: 'playing' | 'won' | 'lost';
  honeyHitThisTurn: boolean;
  rngState: number;
}

export interface StepResult {
  valid: boolean;
  events: GameEvent[];
  scoreGained: number;
  status: BoardState['status'];
  shuffled: boolean;
}

export function posKey(r: number, c: number): string {
  return `${r},${c}`;
}

export function parsePosKey(key: string): Pos {
  const [r, c] = key.split(',').map(Number);
  return { r, c };
}

export function goalKeyOf(g: Pick<GoalConfig, 'type' | 'color' | 'dropType'>): string {
  if (g.type === 'animal') return `animal:${g.color ?? 0}`;
  if (g.type === 'drop') return `drop:${g.dropType ?? 'milk'}`;
  return g.type;
}
