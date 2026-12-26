import './styles/main.css';
import './styles/theatre.css';
import { puzzleHint, startPuzzle } from './levels/clockwork';
import { CHAPTERS, celebrate, stageMap } from './ui/stageMap';
import { markPuzzle, nextUnsolved, puzzleMenu, puzzleProgress, puzzleResult, showRecap, type PuzzleMove } from './ui/puzzles';
import { prepareStage, stageHint } from './levels/playable';

import {
  BoardState,
  COLOR_NAMES,
  GoalState,
  LevelConfig,
  Pos,
  PowerType,
  PreBoosterType,
  TargetTool,
  ToolType,
} from './core/types';
import { hasWallBetween, isPower } from './core/board';
import {
  addExtraMoves,
  initLevel,
  performSwap,
  performTapPower,
  performTurn,
  runBonusFinale,
  useLineTool,
  collectMoveGift,
  useHammerTool,
  useShuffleTool,
} from './core/engine';
import { GameBoard } from './render/playScene';
import { SpriteKey, getSpriteDataUrl, loadToys } from './render/sprites';
import { sfx } from './audio/sfx';
import { LEVELS, getLevelById } from './levels/levels';
import {
  EXTRA_MOVES_PRICE,
  PRE_BOOSTER_PRICES,
  PlayerProfile,
  TOOL_PRICES,
  getStreakBonus,
  loadProfile,
  recordLevelLoss,
  recordLevelWin,
  saveProfile,
} from './meta/store';
import { LevelEditorModal } from './editor/editor';
import { openPowerLab } from './editor/powerLab';

function goalSpriteKey(g: GoalState | { type: string; color?: number; dropType?: string }): SpriteKey {
  if (g.type === 'animal') return `animal:${(g.color ?? 0) as 0 | 1 | 2 | 3 | 4}`;
  if (g.type === 'drop') return `drop:${(g.dropType ?? 'milk') as 'milk' | 'acorn'}`;
  if (g.type === 'crate') return 'crate:3';
  if (g.type === 'ice') return 'ice:2';
  if (g.type === 'cloud') return 'cloud:2';
  if (g.type === 'honey') return 'honey';
  return 'carpet';
}

function goalLabel(g: { type: string; color?: number; dropType?: string }): string {
  if (g.type === 'animal') return COLOR_NAMES[(g.color ?? 0) as 0 | 1 | 2 | 3 | 4];
  if (g.type === 'drop') return g.dropType === 'acorn' ? '金橡果' : '星光瓶';
  if (g.type === 'crate') return '木箱';
  if (g.type === 'ice') return '冰晶罩';
  if (g.type === 'cloud') return '白云团';
  if (g.type === 'honey') return '蜂蜜块';
  return '木地板';
}

const LEVELS_PER_PAGE = 20;

class CloudPopApp {
  private root: HTMLElement;
  private profile: PlayerProfile;
  private view: 'isles' | 'stage' = 'isles';

  private currentLevel: LevelConfig = LEVELS[0];
  private state: BoardState | null = null;
  private boardCanvas: GameBoard | null = null;
  private selectedCell: Pos | null = null;
  private activeTool: TargetTool | null = null;
  private busy = false;
  private custom = false;
  private unlocked = false;
  private puzzleMoves: PuzzleMove[] = [];
  private statusTip = '';
  private selectedPreBoosters = new Set<PreBoosterType>();
  private modalEl!: HTMLElement;
  private editor!: LevelEditorModal;

  constructor(root: HTMLElement) {
    this.root = root;
    this.profile = loadProfile();
    sfx.setEnabled(this.profile.soundEnabled);
    this.currentLevel = getLevelById(this.profile.unlockedLevel);

    this.mountBase();
    const run = this.profile.run;
    if (run) {
      this.view = 'stage';
      this.currentLevel = getLevelById(run.level.id);
      this.state = structuredClone(run);
      this.statusTip = run.movesUsed || run.score ? '' : this.currentLevel.tutorial?.text ?? '';
    }
    this.render();
    if (this.state?.status === 'won') this.finishWin(this.state);
    if (this.state?.status === 'lost') this.openOutOfMovesModal();
    if (!this.state && new URLSearchParams(location.search).get('editor') === '1') {
      this.setSceneInert(true);
      this.editor.open();
    }
  }

  private saveRun(): void {
    if (!this.state || this.custom) return;
    this.profile.run = structuredClone(this.state);
    saveProfile(this.profile);
  }

  private mountBase(): void {
    this.root.innerHTML = `
      <div class="shell" id="shell">
        <div class="scenery" aria-hidden="true"></div>
        <div class="dust" aria-hidden="true">${Array.from({ length: 20 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>
        <div class="wings" aria-hidden="true"><i></i><i></i></div>
        <header class="topbar" id="topbar"></header>
        <div id="scene-host" style="width:100%;height:100%;"></div>
        <div class="modal-backdrop" id="modal"></div>
        <div class="editor-overlay" id="editor"></div>
      </div>
    `;

    this.modalEl = this.root.querySelector('#modal') as HTMLElement;
    const editorEl = this.root.querySelector('#editor') as HTMLElement;
    this.editor = new LevelEditorModal(editorEl, {
      onPlayCustom: level => {
        this.startStage(initLevel(level), true);
      },
      onClose: () => this.setSceneInert(false),
    });
  }

  private renderTopbar(): void {
    const icon = (path: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    const bar = this.root.querySelector('#topbar')!;
    const streakInfo = getStreakBonus(this.profile.winStreak);
    const superClass = streakInfo.superRainbow ? 'super-active' : '';

    bar.innerHTML = `
      <div class="res-bar">
        <div class="res-pill" title="关卡最高星级总和">
          <img src="${getSpriteDataUrl('icon:star')}" alt="星" />
          <span>${this.profile.stars}</span>
        </div>
        <div class="res-pill" title="金币（购买工具或续命）">
          <img src="${getSpriteDataUrl('icon:coin')}" alt="币" />
          <span>${this.profile.coins}</span>
        </div>
        <div class="res-pill ${superClass}" title="${streakInfo.label}">
          <img src="${getSpriteDataUrl(streakInfo.superRainbow ? 'power:super_rainbow' : 'icon:streak')}" alt="连胜" />
          <span>${streakInfo.superRainbow ? '超级球' : `${this.profile.winStreak} 连胜`}</span>
        </div>
      </div>
      <div class="top-actions">
        ${this.view === 'stage' ? `<button class="icon-circle" id="btn-back-isles" title="返回地图">${icon('M20 12H4M12 4L4 12 12 20')}</button>` : `
        <button class="icon-circle" id="btn-map" title="全部关卡">${icon('M3 5L9 2 15 5 21 2V19L15 22 9 19 3 22Z M9 2V19 M15 5V22')}</button>`}
        <button class="icon-circle" id="btn-guide" title="道具组合与玩法图鉴">${icon('M7 8a5 5 0 1 1 8 4q-3 1-3 3 M12 19v1')}</button>
        <button class="icon-circle" id="btn-sound" title="${this.profile.soundEnabled ? '关闭音效' : '开启音效'}">
          ${icon('M3 9H7L13 4V20L7 15H3Z ' + (this.profile.soundEnabled ? 'M16 8Q20 12 16 16M19 5Q25 12 19 19' : 'M17 9L22 15M22 9L17 15'))}
        </button>
      </div>
    `;

    bar.querySelector('#btn-back-isles')?.addEventListener('click', () => {
      if (this.busy) return;
      this.openLeaveConfirmModal();
    });
    bar.querySelector('#btn-map')?.addEventListener('click', () => {
      if (!this.busy) this.openLevelMapModal();
    });
    bar.querySelector('#btn-guide')?.addEventListener('click', () => {
      if (!this.busy) this.openGuideModal();
    });
    bar.querySelector('#btn-sound')?.addEventListener('click', () => {
      this.profile.soundEnabled = !this.profile.soundEnabled;
      sfx.setEnabled(this.profile.soundEnabled);
      saveProfile(this.profile);
      if (this.profile.soundEnabled) sfx.select();
      this.renderTopbar();
    });
  }

  private render(): void {
    const shell = this.root.querySelector('#shell') as HTMLElement;
    shell.classList.toggle('in-stage', this.view === 'stage');
    shell.classList.toggle('in-puzzle', this.view === 'stage' && !!this.state?.level.puzzle);
    shell.dataset.scene = String(Math.floor((this.currentLevel.id - 1) / 5) % 4);
    this.renderTopbar();

    if (this.view === 'isles') {
      this.destroyBoard();
      this.renderIsles();
    } else {
      this.renderStageScene();
    }
  }

  private destroyBoard(): void {
    if (this.boardCanvas) {
      this.boardCanvas.destroy();
      this.boardCanvas = null;
    }
  }

  private renderIsles(chapter = Math.floor((this.profile.unlockedLevel - 1) / 5)): void {
    const host = this.root.querySelector('#scene-host')!;
    const scene = chapter % CHAPTERS.length;
    this.root.querySelector<HTMLElement>('#shell')!.dataset.scene = String(scene);
    const next = getLevelById(this.profile.unlockedLevel);
    const { seen, solved } = puzzleProgress();
    host.innerHTML = stageMap(this.profile, chapter, solved, seen);
    if (this.unlocked) {
      host.querySelector('.stations')!.classList.add('unlocked');
      this.unlocked = false;
    }
    const start = (level: LevelConfig) => {
      sfx.select();
      this.openPreLevelModal(level);
    };
    host.querySelector('#btn-lab')!.addEventListener('click', () => this.openLab('rainbow'));
    host.querySelector('#btn-puzzles')!.addEventListener('click', () => this.openPuzzles());
    host.querySelector('#btn-play-next')!.addEventListener('click', () => start(next));
    host.querySelectorAll<HTMLButtonElement>('[data-id]').forEach(btn => {
      btn.onclick = () => start(getLevelById(Number(btn.dataset.id)));
    });
    const flip = (dir: number) => {
      sfx.windup();
      this.renderIsles(chapter + dir);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      for (const el of this.root.querySelectorAll('.scenery, .stations')) {
        el.animate([{ transform: `perspective(800px) rotateY(${dir * 22}deg) translateX(${dir * 13}%)`, opacity: .3 },
          { transform: 'none', opacity: 1 }], { duration: 490, easing: 'cubic-bezier(.2,.72,.2,1)' });
      }
    };
    host.querySelector('#chapter-prev')!.addEventListener('click', () => flip(-1));
    host.querySelector('#chapter-next')!.addEventListener('click', () => flip(1));
  }

  private openPuzzles(): void {
    markPuzzle();
    this.showModal(puzzleMenu(), true);
    this.modalEl.querySelector('#m-close')!.addEventListener('click', () => this.closeModal());
    for (const entry of this.modalEl.querySelectorAll<HTMLButtonElement>('[data-puzzle]')) {
      entry.onclick = () => {
        sfx.windup();
        this.startStage(startPuzzle(Number(entry.dataset.puzzle)), true);
      };
    }
  }

  private hintPuzzle(): void {
    if (!this.state || !this.boardCanvas) return;
    const hint = puzzleHint(this.state);
    if (!hint) this.statusTip = '剩余步数不够，点回转箭头重新摆盘。';
    else if (hint.b) {
      this.boardCanvas.setHint([hint.a, hint.b]);
      this.statusTip = '沿箭头交换两个道具。';
    } else {
      this.boardCanvas.setDialHint(hint.a);
      this.statusTip = '点亮起的钥匙转一次。';
    }
    this.updateStageHud();
  }

  private finishPuzzle(number: number, won: boolean): void {
    if (won) {
      markPuzzle(number);
      sfx.win();
    } else sfx.fail();
    this.showModal(puzzleResult(number, won));
    if (won) showRecap(this.modalEl, number, this.puzzleMoves);
    this.modalEl.querySelector('#p-back')!.addEventListener('click', () => {
      this.closeModal();
      this.view = 'isles';
      this.render();
      this.openPuzzles();
    });
    this.modalEl.querySelector('#p-next')!.addEventListener('click', () => {
      const next = won ? nextUnsolved(number) : number;
      if (next) this.startStage(startPuzzle(next), true);
      else {
        this.closeModal();
        this.view = 'isles';
        this.render();
      }
    });
  }

  private startStage(state: BoardState, custom = false): void {
    this.custom = custom;
    this.puzzleMoves = [];
    const level = state.level;
    this.currentLevel = custom ? level : getLevelById(level.id);
    this.state = state;
    this.activeTool = null;
    this.selectedCell = null;
    this.busy = false;
    this.statusTip = level.tutorial?.text ?? '';
    if (level.puzzle) this.statusTip = level.subtitle ?? '';
    else if (level.dials?.length && !this.statusTip) this.statusTip = '点金钥匙花一步转动四格，按住可预览。';

    this.saveRun();
    this.closeModal();
    this.view = 'stage';
    this.render();
  }

  private renderStageScene(): void {
    if (!this.state) return;
    const host = this.root.querySelector('#scene-host')!;
    const lvl = this.state.level;
    const ribCls = lvl.difficulty === 'hard' || lvl.difficulty === 'super_hard' ? 'hard' : '';

    host.innerHTML = `
      <div class="stage-view">
        <aside class="hud-sidebar">
          <section class="level-panel">
            <div class="level-ribbon ${ribCls}">${lvl.puzzle ? `谜局第 ${lvl.puzzle} 关` : this.custom ? '工坊试玩' : `第 ${lvl.id} 关`}</div>
            <div class="moves-box ${this.state.movesLeft <= 5 ? 'low' : ''}" id="moves-box">
              <div>
                <div class="moves-label"><span>剩余</span>步数</div>
                <div class="score-label">得分 <b id="hud-score">${this.state.score}</b></div>
              </div>
              <button type="button" id="move-gift" hidden aria-label="领取额外两步">
                <img src="${getSpriteDataUrl('ticket')}" alt="+2" />
              </button>
              <div class="moves-num" id="hud-moves">${this.state.movesLeft}</div>
            </div>
            <div class="goals-title">
              <span>本关目标</span>
              <span id="hud-streak-tag">${this.state.superRainbowActive ? '⚡超级球生效中' : ''}</span>
            </div>
            <div class="goals-grid" id="hud-goals"></div>
          </section>

          <div class="stage-banner" id="hud-banner"></div>

          <div class="stage-quick-btns">
            <button class="ts-btn amber" id="btn-hint" aria-label="提示">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17c0-3-4-4-4-9a7 7 0 0 1 14 0c0 5-4 6-4 9ZM10 21h4M12 17v-6L9 8m3 3 3-3"/></svg>
              <span>提示</span>
            </button>
            <button class="ts-btn sky" id="btn-retry" aria-label="重开">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9a8.5 8.5 0 1 1 .6 7.5M4 3v6h6"/></svg>
              <span>重开</span>
            </button>
          </div>
        </aside>

        <section class="board-column">
          <div class="canvas-frame"></div>
          <div class="tools-dock" id="tools-dock"></div>
        </section>
      </div>
    `;

    this.destroyBoard();
    this.boardCanvas = new GameBoard(host.querySelector<HTMLElement>('.canvas-frame')!, {
      onTurn: pos => {
        if (!this.state || this.activeTool) return;
        const step = performTurn(this.state, pos);
        if (!step.valid) return;
        this.selectedCell = null;
        void this.playAndFinalize(step);
      },
      onSwapAttempt: (a, b) => this.handleSwap(a, b),
      onTapCell: pos => this.handleTap(pos),
      onGoalVisualProgress: (goalKey, amount, clientX, clientY) => {
        return this.animateFlyToGoal(goalKey, clientX, clientY, amount);
      },
      onScoreVisual: delta => {
        const el = this.root.querySelector('#hud-score');
        if (el) el.textContent = String((Number(el.textContent) || 0) + delta);
      },
    });
    this.boardCanvas.syncFromState(this.state);
    if (lvl.puzzle === 1 && lvl.dials) this.boardCanvas.setDialHint(lvl.dials[0]);

    // 若关卡有教学指引箭头，自动高亮提示第一步
    if (lvl.tutorial?.arrow && !this.state.movesUsed && !this.state.score) {
      const hint = stageHint(this.state);
      if (hint?.reason === 'tutorial') this.boardCanvas.setHint(lvl.tutorial.arrow);
      else this.statusTip = '';
    }

    this.updateStageHud();

    host.querySelector('#move-gift')!.addEventListener('click', () => {
      if (this.busy || !this.state || !collectMoveGift(this.state)) return;
      this.saveRun();
      sfx.ticket();
      const ticket = host.querySelector<HTMLImageElement>('#move-gift img')!;
      const start = ticket.getBoundingClientRect();
      this.statusTip = '';
      this.updateStageHud();
      const moves = host.querySelector('#hud-moves')!;
      const end = moves.getBoundingClientRect();
      const copy = ticket.cloneNode() as HTMLImageElement;
      copy.className = 'fly-token';
      copy.style.left = `${start.left + start.width / 2}px`;
      copy.style.top = `${start.top + start.height / 2}px`;
      document.body.append(copy);
      const dx = end.left + end.width / 2 - start.left - start.width / 2;
      const dy = end.top + end.height / 2 - start.top - start.height / 2;
      copy.animate([
        { transform: 'translate(-50%, -50%)' },
        { transform: `translate(-50%, -50%) translate(${dx / 2}px, -18px) rotate(-12deg) scale(1.15)` },
        { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(.4)`, opacity: 0 },
      ], { duration: 310, easing: 'ease-in' }).onfinish = () => copy.remove();
      moves.animate(
        [{ transform: 'scale(.84)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }],
        { delay: 200, duration: 300, easing: 'ease-out' },
      );
    });

    host.querySelector('#btn-hint')?.addEventListener('click', () => {
      if (this.busy || !this.state || !this.boardCanvas) return;
      this.activeTool = null;
      this.selectedCell = null;
      this.boardCanvas.setToolMode(null);
      if (this.state.level.puzzle) {
        this.hintPuzzle();
        return;
      }
      const hint = stageHint(this.state);
      if (hint) {
        sfx.select();
        this.boardCanvas.setHint([hint.a, hint.b]);
        const tap = hint.a.r === hint.b.r && hint.a.c === hint.b.c;
        this.statusTip = {
          tutorial: this.currentLevel.tutorial?.text ?? '',
          combo: '沿箭头滑动，触发组合效果。',
          power_create: '沿箭头滑动，合成新道具。',
          power_tap: tap ? '轻点发光的道具。' : '沿箭头滑动，在换位后触发道具。',
          match: '沿箭头交换两块木片。',
        }[hint.reason];
        this.updateStageHud();
      }
    });

    host.querySelector('#btn-retry')?.addEventListener('click', () => {
      if (this.busy) return;
      if (lvl.puzzle) this.startStage(startPuzzle(lvl.puzzle), true);
      else if (this.custom) this.startStage(initLevel(this.currentLevel), true);
      else this.openPreLevelModal(this.currentLevel);
    });
  }

  private updateStageHud(): void {
    if (!this.state) return;

    const gift = this.root.querySelector<HTMLButtonElement>('#move-gift');
    if (gift) gift.hidden = !this.state.moveGiftReady || this.state.status !== 'playing';
    const movesEl = this.root.querySelector('#hud-moves');
    const movesBox = this.root.querySelector('#moves-box');
    const scoreEl = this.root.querySelector('#hud-score');
    if (movesEl) movesEl.textContent = String(this.state.movesLeft);
    if (movesBox) movesBox.classList.toggle('low', this.state.movesLeft <= 5);
    if (scoreEl) scoreEl.textContent = String(this.state.score);

    const goalsEl = this.root.querySelector('#hud-goals');
    if (goalsEl) {
      goalsEl.innerHTML = this.state.goals
        .map(g => {
          const remain = Math.max(0, g.target - g.current);
          const done = remain === 0;
          return `
            <div class="goal-chip ${done ? 'done' : ''}" data-goal-key="${g.key}">
              <img src="${getSpriteDataUrl(goalSpriteKey(g))}" alt="${goalLabel(g)}" />
              <span class="goal-remain">${done ? '✓' : remain}</span>
            </div>
          `;
        })
        .join('');
    }

    const banner = this.root.querySelector('#hud-banner');
    if (banner) {
      const tip =
        this.activeTool === 'hammer'
          ? '点选要敲碎的方块或障碍，不消耗步数。'
          : this.activeTool
            ? `点选一格清除整${this.activeTool === 'row' ? '行' : '列'}，不消耗步数。`
            : this.statusTip;
      banner.classList.toggle('idle', !tip);
      banner.textContent = tip || this.currentLevel.subtitle || '同色木片连满六格，就能合成迪斯科球。';
    }

    // 渲染底部局内工具栏
    const dock = this.root.querySelector('#tools-dock');
    if (dock && this.state.level.puzzle) {
      const number = this.state.level.puzzle;
      dock.innerHTML = `<div class="puzzle-note">
        <img src="${getSpriteDataUrl('icon:key')}" alt="">
        <b>${this.state.level.name}</b>
        <small>${number <= 3 ? '只转钥匙' : '转动 · 组合'}</small>
      </div><button class="ts-btn" id="choose-puzzle">选谜局</button>`;
      dock.querySelector<HTMLButtonElement>('#choose-puzzle')!.onclick = () => {
        if (!this.busy) this.openPuzzles();
      };
      return;
    }
    if (dock) {
      const tools: Array<{ id: ToolType; name: string; sprite: SpriteKey; desc: string }> = [
        { id: 'hammer', name: '单格', sprite: 'tool:hammer', desc: '木槌 · 单格（不耗步）' },
        { id: 'row', name: '整行', sprite: 'tool:row', desc: '滚筒 · 整行（不耗步）' },
        { id: 'column', name: '整列', sprite: 'tool:column', desc: '砝码 · 整列（不耗步）' },
        { id: 'shuffle', name: '重排', sprite: 'tool:shuffle', desc: '陀螺 · 重排（不耗步）' },
      ];
      dock.innerHTML = tools
        .map(t => {
          const cnt = this.profile.tools[t.id];
          const isSel = this.activeTool === t.id;
          return `
            <button class="tool-slot ${isSel ? 'selected' : ''}" data-tool="${t.id}" title="${t.desc}"
              aria-label="${t.desc}${this.custom ? '' : cnt ? `，剩余 ${cnt} 个` : `，花费 ${TOOL_PRICES[t.id]} 金币`}">
              <img src="${getSpriteDataUrl(t.sprite)}" alt="${t.name}" />
              <span class="tool-name">${t.name}</span>
              <span class="tool-count ${!this.custom && cnt === 0 ? 'buy' : ''}">
                ${this.custom ? '∞' : cnt > 0 ? cnt : `<img src="${getSpriteDataUrl('icon:coin')}" alt="金币"/>${TOOL_PRICES[t.id]}`}
              </span>
            </button>
          `;
        })
        .join('');

      dock.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(btn => {
        btn.onclick = () => this.onToolClick(btn.dataset.tool as ToolType);
      });
    }
  }

  private async animateFlyToGoal(
    goalKey: string,
    startX: number,
    startY: number,
    amount: number,
  ): Promise<void> {
    const chip = this.root.querySelector(`[data-goal-key="${goalKey}"]`) as HTMLElement | null;
    if (!chip) return;
    const rect = chip.getBoundingClientRect();
    const goal = this.state?.goals.find(g => g.key === goalKey);
    if (!goal) return;

    const token = document.createElement('img');
    token.className = 'fly-token';
    token.src = getSpriteDataUrl(goalSpriteKey(goal));
    token.style.left = `${startX}px`;
    token.style.top = `${startY}px`;
    document.body.append(token);

    const dx = rect.left + rect.width / 2 - startX;
    const dy = rect.top + rect.height / 2 - startY;
    const arc = Math.min(68, Math.hypot(dx, dy) * .22);
    await token.animate([
      { transform: 'translate(-50%, -50%) scale(.8)', opacity: .65 },
      { transform: `translate(-50%, -50%) translate(${dx * .34 + arc * .45}px, ${dy * .34 - arc}px) scale(1.06)`, opacity: 1, offset: .42 },
      { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(.56)`, opacity: .85 },
    ], { duration: 480, easing: 'cubic-bezier(.3, .03, .45, 1)' }).finished;
    token.remove();
    if (!chip.isConnected) return;
    const numEl = chip.querySelector('.goal-remain');
    if (!numEl || numEl.textContent === '✓') return;
    const remain = Math.max(0, Number(numEl.textContent) - amount);
    numEl.textContent = remain === 0 ? '✓' : String(remain);
    chip.classList.toggle('done', remain === 0);
    await chip.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.14)' }, { transform: 'scale(1)' }],
      { duration: 175, easing: 'ease-out' },
    ).finished;
  }

  private consumeOrBuyTool(tool: ToolType): boolean {
    if (this.custom) return true;
    if (this.profile.tools[tool] > 0) {
      this.profile.tools[tool] -= 1;
      this.renderTopbar();
      return true;
    }
    const price = TOOL_PRICES[tool];
    if (this.profile.coins >= price) {
      this.profile.coins -= price;
      this.renderTopbar();
      return true;
    }
    sfx.invalid();
    this.statusTip = `金币不足（需要 ${price} 金币），过关可赚取丰厚金币！`;
    this.updateStageHud();
    return false;
  }

  private async onToolClick(tool: ToolType): Promise<void> {
    if (this.busy || !this.state || !this.boardCanvas) return;

    if (tool === 'shuffle') {
      if (!this.custom && !this.profile.tools.shuffle && this.profile.coins < TOOL_PRICES.shuffle) {
        this.statusTip = '金币不足，暂时无法重排。';
        this.updateStageHud();
        return;
      }
      this.selectedCell = null;
      this.activeTool = null;
      this.boardCanvas.setToolMode(null);
      const res = useShuffleTool(this.state);
      if (res.valid) {
        this.consumeOrBuyTool('shuffle');
        this.saveRun();
        this.busy = true;
        this.boardCanvas.setBusy(true);
        await this.boardCanvas.playTimeline(res.events, this.state, undefined, tool);
        this.busy = false;
        this.boardCanvas.setBusy(false);
        this.statusTip = '重排完成，试试新的组合吧！';
      } else {
        this.statusTip = '暂时无法重排，未消耗道具或金币。';
      }
      this.updateStageHud();
      return;
    }

    if (this.activeTool === tool) {
      this.activeTool = null;
    } else {
      if (!this.custom && this.profile.tools[tool] <= 0 && this.profile.coins < TOOL_PRICES[tool]) {
        sfx.invalid();
        this.statusTip = '金币不足，暂时无法使用这个工具。';
        this.updateStageHud();
        return;
      }
      sfx.select();
      this.activeTool = tool;
    }
    this.selectedCell = null;
    this.boardCanvas.setSelected(null);
    this.boardCanvas.setToolMode(this.activeTool);
    this.updateStageHud();
  }

  private async handleTap(pos: Pos): Promise<void> {
    if (!this.state || !this.boardCanvas || this.state.status !== 'playing') return;
    if (this.busy && (this.activeTool || !this.boardCanvas.canSlide(pos))) return;

    if (this.activeTool === 'hammer') {
      const cell = this.state.grid[pos.r]?.[pos.c];
      const valid = cell && cell.active && (
        !!cell.overlay || !!cell.blocker || (cell.piece !== null && cell.piece.kind !== 'drop')
      );
      if (!valid) {
        sfx.invalid();
        return;
      }
      if (!this.consumeOrBuyTool('hammer')) return;
      const hitRes = useHammerTool(this.state, pos);
      this.activeTool = null;
      this.boardCanvas.setToolMode(null);
      await this.playAndFinalize(hitRes, 'hammer');
      return;
    }

    if (this.activeTool) {
      const tool = this.activeTool;
      const result = useLineTool(this.state, pos, tool === 'row' ? 'h' : 'v');
      if (!result.valid) {
        sfx.invalid();
        return;
      }
      this.consumeOrBuyTool(tool);
      this.activeTool = null;
      this.boardCanvas.setToolMode(null);
      await this.playAndFinalize(result, tool);
      return;
    }

    const from = this.selectedCell;
    this.selectedCell = null;
    this.boardCanvas.setSelected(null);
    if (!this.boardCanvas.canSlide(pos) || (from?.r === pos.r && from.c === pos.c)) return;

    if (from && this.boardCanvas.canSlide(from) &&
      Math.abs(from.r - pos.r) + Math.abs(from.c - pos.c) === 1) {
      if (hasWallBetween(this.state, from, pos)) {
        sfx.invalid();
        this.statusTip = '隔着挡板无法交换。';
        if (!this.busy) this.updateStageHud();
        return;
      }
      const result = performSwap(this.state, from, pos);
      if (result.valid) {
        await this.playAndFinalize(result);
        return;
      }
      // 连点不能交换的相邻木片时，直接改选第二块，不播放回弹。
    }
    if (!this.state.level.puzzle && isPower(this.state.grid[pos.r][pos.c].piece)) {
      const res = performTapPower(this.state, pos);
      if (res.valid) await this.playAndFinalize(res);
      return;
    }
    this.selectedCell = pos;
    this.boardCanvas.setSelected(pos);
    sfx.select();
  }

  private async handleSwap(a: Pos, b: Pos): Promise<void> {
    if (!this.state || !this.boardCanvas || !this.boardCanvas.canSlide(a) || !this.boardCanvas.canSlide(b)) return;

    this.selectedCell = null;
    this.boardCanvas.setSelected(null);

    const res = performSwap(this.state, a, b);
    if (this.state.level.puzzle && !res.valid) return;
    await this.playAndFinalize(res);
  }

  private async playAndFinalize(res: ReturnType<typeof performSwap>, tool?: ToolType): Promise<void> {
    if (!this.state || !this.boardCanvas) return;
    this.busy = true;
    this.boardCanvas.setBusy(true);
    const gift = this.root.querySelector<HTMLButtonElement>('#move-gift');
    if (gift) gift.disabled = true;

    if (res.valid) {
      if (this.state.level.puzzle) {
        const first = res.events[0];
        if (first.type === 'turn') this.puzzleMoves.push({ a: first.cells[0] });
        else if (first.type === 'swap') this.puzzleMoves.push({ a: first.a, b: first.b });
      }
      this.saveRun();
      // 步数先刷新，得分与目标跟随动画逐波递增。
      const movesEl = this.root.querySelector('#hud-moves');
      const movesBox = this.root.querySelector('#moves-box');
      if (movesEl && movesEl.textContent !== String(this.state.movesLeft)) {
        movesEl.textContent = String(this.state.movesLeft);
        movesEl.animate([{ transform: 'perspective(100px) rotateX(-80deg)' }, { transform: 'rotateX(0)' }],
          { duration: 220, easing: 'ease-out' });
      }
      if (movesBox) movesBox.classList.toggle('low', this.state.movesLeft <= 5);
    }

    if (this.state.level.puzzle) {
      this.statusTip = this.state.level.subtitle ?? '';
    } else if (!res.valid) {
      this.statusTip = '这一步没有连成三消哦，换一对试试吧！';
    } else if (res.shuffled) {
      this.statusTip = '没有可消除的组合，已自动重排。';
    } else if (this.state.status === 'playing' && this.state.movesLeft <= 5) {
      const pending = this.state.goals.filter(g => g.current < g.target);
      this.statusTip = pending.length === 1
        ? `${goalLabel(pending[0])}还差 ${pending[0].target - pending[0].current} ${pending[0].type === 'carpet' ? '格' : '个'}。`
        : `还剩 ${this.state.movesLeft} 步，优先完成目标。`;
    } else {
      this.statusTip = '';
    }

    const settled = await this.boardCanvas.playTimeline(res.events, this.state, undefined, tool);
    if (!settled) return;
    if (gift) gift.disabled = false;
    if (this.custom && this.state.status !== 'playing') {
      this.busy = false;
      this.boardCanvas.setBusy(false);
      this.updateStageHud();
      if (this.state.level.puzzle) this.finishPuzzle(this.state.level.puzzle, this.state.status === 'won');
      else this.openPracticeResult(this.state.status === 'won');
      return;
    }

    if (this.state.status === 'won') {
      this.busy = false;
      this.boardCanvas.setBusy(false);
      this.finishWin(this.state);
      return;
    }

    this.updateStageHud();
    // 步数耗尽：弹出 +5 步续命弹窗
    if (this.state.status === 'lost') {
      sfx.fail();
      this.busy = false;
      this.boardCanvas.setBusy(false);
      this.openOutOfMovesModal();
      return;
    }

    this.busy = false;
    this.boardCanvas.setBusy(false);
  }

  /* ===========================================================
   * 全套弹窗：备战、过关、续命、关卡地图、组合图鉴
   * =========================================================== */
  private setSceneInert(blocked: boolean): void {
    if (blocked) this.boardCanvas?.cancelDrag();
    this.root.querySelector<HTMLElement>('#scene-host')!.inert = blocked;
    this.root.querySelector<HTMLElement>('#topbar')!.inert = blocked;
  }

  private showModal(html: string, wide = false): void {
    this.setSceneInert(true);
    this.modalEl.innerHTML = `<div class="modal-card ${wide ? 'wide' : ''}">${html}</div>`;
    this.modalEl.classList.add('open');
    if (this.modalEl.querySelector('.win')) celebrate(this.modalEl, this.state?.score ?? 0);
  }

  private closeModal(): void {
    this.setSceneInert(false);
    this.modalEl.classList.remove('open');
    this.modalEl.innerHTML = '';
  }

  private openPreLevelModal(level: LevelConfig, prepared?: Promise<BoardState | null>): void {
    this.selectedPreBoosters.clear();
    const restarting = this.view === 'stage' && this.state?.status === 'playing' && this.state.movesUsed > 0;
    const streakCount = restarting ? 0 : this.profile.winStreak;
    const renderModal = () => {
      const streak = getStreakBonus(streakCount);
      const boosters = [...this.selectedPreBoosters];
      const cost = boosters.reduce((sum, id) =>
        sum + (this.profile.preBoosters[id] ? 0 : PRE_BOOSTER_PRICES[id]), 0);
      const preOpts: Array<{ id: PreBoosterType; name: string; sprite: SpriteKey }> = [
        { id: 'rocket', name: '开局火箭', sprite: 'power:rocket_h' },
        { id: 'bomb', name: '炸弹', sprite: 'power:bomb' },
        {
          id: 'rainbow',
          name: streak.superRainbow ? '超级球' : '迪斯科球',
          sprite: streak.superRainbow ? 'power:super_rainbow' : 'power:rainbow',
        },
      ];

      this.showModal(`
        <button class="btn-close-sm" id="m-close" aria-label="关闭">✕</button>
        <div class="brief">
          <div class="result-level">${CHAPTERS[Math.floor((level.id - 1) / 5) % CHAPTERS.length]} · 第 ${level.id} 关</div>
          <h2 class="modal-title">${level.name}</h2>
          <p class="modal-sub">${level.subtitle ?? '完成所有过关目标赢取星光与金币！'}</p>

          <div class="goals-grid">
            ${level.goals
              .map(
                g => `
              <div class="goal-chip">
                <img src="${getSpriteDataUrl(goalSpriteKey(g))}" alt="" />
                <span class="goal-remain">${g.type === 'carpet' ? '铺满木地板' :
                  g.target > 0 ? `${goalLabel(g)} ×${g.target}` : `清除${goalLabel(g)}`}</span>
              </div>`,
              )
              .join('')}
          </div>

          <div class="streak-box">
            ${restarting && this.profile.winStreak ? `重开将结束 ${this.profile.winStreak} 连胜` : streak.label}
            <div class="streak-steps"><strong>${streakCount >= 5 ? `连胜 ${streakCount} · 已满级` : `连胜 ${streakCount} / 5`}</strong>
              ${[1, 2, 3, 4, 5].map(n =>
                `<div class="streak-node ${streakCount >= n ? 'lit' : ''}"></div>`,
              ).join('')}
            </div>
          </div>
        </div>

        <div class="loadout">
          <b>${streakCount ? '额外道具' : '开局道具'}  · 可选</b>
          <small>每局有 60% 概率免费送 1 件道具</small>
          <div class="pre-boosters-row">
            ${preOpts
              .map(o => {
                const cnt = this.profile.preBoosters[o.id];
                const picked = this.selectedPreBoosters.has(o.id);
                return `
                  <button class="pre-booster-card ${picked ? 'picked' : ''}" data-pre="${o.id}" aria-pressed="${picked}"
                    ${!picked && !cnt && cost + PRE_BOOSTER_PRICES[o.id] > this.profile.coins ? 'disabled' : ''}>
                    <img src="${getSpriteDataUrl(o.sprite)}" alt="" />
                    <span>${o.name}</span>
                    <span class="tool-count ${cnt === 0 ? 'buy' : ''}">
                      ${picked ? '✓' : cnt > 0 ? `×${cnt}` :
                        `<img src="${getSpriteDataUrl('icon:coin')}" alt="金币"/>${PRE_BOOSTER_PRICES[o.id]}`}
                    </span>
                  </button>
                `;
              })
              .join('')}
          </div>

          <div class="result-actions">
            <button class="result-primary" id="m-start">开始挑战 · ${level.moves} 步${cost ?
              `<span><img src="${getSpriteDataUrl('icon:coin')}" alt="金币"/>${cost}</span>` : ''}</button>
          </div>
        </div>
      `);

      this.modalEl.querySelector('#m-close')?.addEventListener('click', () => {
        this.closeModal();
        // 若是在刚过关/失败的旧棋盘上取消开局备战，自动平滑返回地图首页避免停在已结束棋盘
        if (this.view === 'stage' && this.state && this.state.status !== 'playing') {
          this.view = 'isles';
          this.render();
        }
      });
      this.modalEl.querySelectorAll<HTMLButtonElement>('[data-pre]').forEach(btn => {
        btn.onclick = () => {
          const id = btn.dataset.pre as PreBoosterType;
          if (this.selectedPreBoosters.has(id)) {
            this.selectedPreBoosters.delete(id);
          } else {
            this.selectedPreBoosters.add(id);
          }
          sfx.select();
          renderModal();
        };
      });

      const start = this.modalEl.querySelector<HTMLButtonElement>('#m-start')!;
      start.onclick = async () => {
        const card = start.closest<HTMLElement>('.modal-card')!;
        card.inert = true;
        start.textContent = '正在摆放木片…';
        const state = await (!boosters.length && prepared
          ? prepared
          : prepareStage(level, [...boosters, ...streak.freeBoosters], streak.superRainbow));
        prepared = undefined;
        card.inert = false;
        if (!state) {
          start.textContent = '换个棋盘重试';
          return;
        }
        if (restarting) this.profile.winStreak = 0;
        this.profile.coins -= cost;
        for (const id of boosters) {
          if (this.profile.preBoosters[id] > 0) this.profile.preBoosters[id] -= 1;
        }
        if (cost) sfx.coin();
        else sfx.select();
        this.startStage(state);
      };
    };

    renderModal();
  }

  private finishWin(state: BoardState): void {
    const remaining = state.movesLeft;
    const bonus = runBonusFinale(state);
    this.unlocked = state.level.id === this.profile.unlockedLevel;
    const rewards = recordLevelWin(this.profile, state.level, state.score, remaining);
    this.statusTip = '目标已完成';
    sfx.win();
    this.updateStageHud();
    this.renderTopbar();
    this.openWinModal(rewards, remaining, bonus.scoreGained);
  }

  private openWinModal(
    rewards: ReturnType<typeof recordLevelWin>,
    moves: number,
    bonusScore: number,
  ): void {
    const levelId = this.currentLevel.id;
    const title = levelId % 5 === 0 ? `飞往${CHAPTERS[(levelId / 5) % CHAPTERS.length]}！` : '顺利过关！';

    this.showModal(`
      <section class="result win" role="dialog" aria-labelledby="result-title">
        <div class="result-scene">
          <div class="stars-row" role="img" aria-label="获得 ${rewards.starsEarned} 星">
            ${[1, 2, 3].map(n => `
              <img src="${getSpriteDataUrl('icon:star')}" class="${n <= rewards.starsEarned ? 'lit' : 'dim'}" alt="" />
            `).join('')}
          </div>
        </div>
        <div class="result-body">
          <div class="result-level">第 ${levelId} 关 · ${this.currentLevel.name}</div>
          <h2 id="result-title">${title}</h2>
          <div class="result-score"><span>${(this.state?.score ?? 0).toLocaleString('zh-CN')}</span> <small>分</small></div>
          <p>${moves ? `剩余 ${moves} 步 · 已加 ${bonusScore.toLocaleString('zh-CN')} 分` : '最后一步，刚好完成！'}</p>
          <div class="result-rewards">
            <span><img src="${getSpriteDataUrl('icon:coin')}" alt="金币" />+${rewards.coinsEarned}</span>
            ${rewards.gainedStars ? `<span><img src="${getSpriteDataUrl('icon:star')}" alt="新增星光" />+${rewards.gainedStars}</span>` : ''}
            <span><img src="${getSpriteDataUrl('icon:streak')}" alt="" />${this.profile.winStreak} 连胜</span>
          </div>
          ${this.profile.winStreak >= 5 ? `<p class="next-bonus"><img src="${getSpriteDataUrl('power:super_rainbow')}" alt="" />下一关赠送超级迪斯科球</p>` : ''}
          <div class="result-actions">
            <button id="m-home">返回地图</button>
            <button class="result-primary" id="m-next">下一关</button>
          </div>
        </div>
      </section>
    `);

    // 结算页先绘制，再用已结算的连胜奖励预演下一关。只给这次直接前进复用。
    const next = getLevelById(levelId + 1);
    const streak = getStreakBonus(this.profile.winStreak);
    const prepared = new Promise<BoardState | null>(resolve => {
      const run = () => resolve(prepareStage(next, streak.freeBoosters, streak.superRainbow));
      if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 100 });
      else window.setTimeout(run, 32);
    });
    this.modalEl.querySelector('#m-home')?.addEventListener('click', () => {
      this.closeModal();
      this.view = 'isles';
      this.render();
    });
    this.modalEl.querySelector('#m-next')?.addEventListener('click', () => {
      this.openPreLevelModal(next, prepared);
    });
  }

  private openOutOfMovesModal(): void {
    const canBuy = this.profile.coins >= EXTRA_MOVES_PRICE;
    const remaining = this.state!.goals.filter(g => g.current < g.target);
    this.showModal(`
      <section class="result out" role="dialog" aria-labelledby="result-title">
        <div class="result-scene">
          <svg viewBox="0 0 350 130" aria-hidden="true">
            <path d="M-8 101 C50 88 101 32 71 38 C35 44 56 104 144 70" />
          </svg>
          <img class="return-plane" src="${getSpriteDataUrl('power:copter')}" alt="" />
        </div>
        <div class="result-body">
          <div class="result-level">第 ${this.currentLevel.id} 关 · ${this.currentLevel.name}</div>
          <h2 id="result-title">步数用完了</h2>
          <div class="result-rewards">
            ${remaining.map(g => `<span><img src="${getSpriteDataUrl(goalSpriteKey(g))}" alt="${goalLabel(g)}" />还差 ${g.target - g.current}</span>`).join('')}
          </div>
          ${this.profile.winStreak ? `<p>重玩或返回地图将结束 ${this.profile.winStreak} 连胜</p>` : ''}
          <div class="result-actions">
            <button id="m-giveup-home">返回地图</button>
            <button class="result-primary" id="m-giveup-retry">重新挑战</button>
          </div>
          <button id="m-buy-5" ${canBuy ? '' : 'disabled'}>
            <img src="${getSpriteDataUrl('icon:coin')}" alt="金币" />
            ${EXTRA_MOVES_PRICE} 金币换 5 步${canBuy ? '' : '（余额不足）'}
          </button>
        </div>
      </section>
    `);

    this.modalEl.querySelector<HTMLButtonElement>('#m-buy-5')?.addEventListener('click', e => {
      if (!this.state || this.profile.coins < EXTRA_MOVES_PRICE) return;
      if (!addExtraMoves(this.state, 5)) {
        const button = e.currentTarget as HTMLButtonElement;
        button.textContent = '暂时无可行走法，未扣金币';
        button.disabled = true;
        return;
      }
      this.profile.coins -= EXTRA_MOVES_PRICE;
      this.boardCanvas?.syncFromState(this.state);
      this.saveRun();
      sfx.coin();
      this.closeModal();
      this.renderTopbar();
      this.updateStageHud();
    });
    this.modalEl.querySelector('#m-giveup-retry')?.addEventListener('click', () => {
      recordLevelLoss(this.profile);
      this.renderTopbar();
      this.openPreLevelModal(this.currentLevel);
    });
    this.modalEl.querySelector('#m-giveup-home')?.addEventListener('click', () => {
      recordLevelLoss(this.profile);
      this.closeModal();
      this.view = 'isles';
      this.render();
    });
  }

  private openPracticeResult(won: boolean): void {
    if (won) sfx.win();
    else sfx.fail();
    this.showModal(`
      <h2 class="modal-title">${won ? '试玩过关！' : '步数用完了'}</h2>
      <p class="modal-sub">工坊试玩 · 得分 ${this.state!.score} · 不计入正式进度</p>
      <div class="result-actions">
        <button id="m-edit">继续编辑</button>
        <button class="result-primary" id="m-practice">再试一次</button>
      </div>
    `);
    this.modalEl.querySelector('#m-practice')!.addEventListener('click', () => this.startStage(initLevel(this.currentLevel), true));
    this.modalEl.querySelector('#m-edit')!.addEventListener('click', () => {
      this.closeModal();
      this.view = 'isles';
      this.render();
      this.setSceneInert(true);
      this.editor.open();
    });
  }

  private openLeaveConfirmModal(): void {
    const breakStreak = !this.custom && !!this.state?.movesUsed && this.profile.winStreak > 0;
    this.showModal(`
      <h2 class="modal-title">返回地图？</h2>
      <p class="modal-sub">${breakStreak ? `提前退出将中断当前的 ${this.profile.winStreak} 连胜。` : '本局进度将不会保留。'}</p>
      <div class="result-actions">
        <button id="m-leave">返回地图</button>
        <button class="result-primary" id="m-stay">继续闯关</button>
      </div>
    `);
    this.modalEl.querySelector('#m-stay')?.addEventListener('click', () => this.closeModal());
    this.modalEl.querySelector('#m-leave')?.addEventListener('click', () => {
      if (!this.custom) {
        delete this.profile.run;
        if (breakStreak) recordLevelLoss(this.profile);
        else saveProfile(this.profile);
      }
      this.closeModal();
      this.view = 'isles';
      this.render();
    });
  }

  private openLevelMapModal(page = Math.floor((this.profile.unlockedLevel - 1) / LEVELS_PER_PAGE)): void {
    const first = page * LEVELS_PER_PAGE + 1;
    const last = first + LEVELS_PER_PAGE - 1;
    const progress = this.profile.unlockedLevel;
    const onCurrentPage = first <= progress && progress <= last;
    const levels = Array.from({ length: LEVELS_PER_PAGE }, (_, i) => getLevelById(first + i));
    this.showModal(
      `
      <button class="btn-close-sm" id="m-close" aria-label="关闭">✕</button>
      <h2 class="modal-title">全部关卡</h2>
      <div class="map-pages">
        <button class="ts-btn" id="map-prev" aria-label="上一页" ${page === 0 ? 'disabled' : ''}>‹</button>
        <button id="map-current" ${onCurrentPage ? 'disabled' : ''}>
          <b>第 ${first}–${last} 关</b>
          <span>${onCurrentPage ? '已解锁至' : '回到'}第 ${progress} 关</span>
        </button>
        <button class="ts-btn" id="map-next" aria-label="下一页">›</button>
      </div>
      <div class="level-map-grid">
        ${levels.map(l => {
          const unlocked = l.id <= progress;
          const stars = this.profile.levelStars[l.id] ?? 0;
          const isCurr = l.id === progress;
          const tag =
            l.difficulty === 'hard'
              ? '<span class="map-tag hard">困难</span>'
              : l.difficulty === 'super_hard'
                ? '<span class="map-tag super_hard">挑战</span>'
                : '';
          return `
            <button class="map-tile ${isCurr ? 'current' : ''} ${unlocked ? '' : 'locked'}" aria-label="第 ${l.id} 关 ${l.name}" data-lvl="${l.id}" ${unlocked ? '' : 'disabled'}>
              <span class="map-num" style="--digits:${String(l.id).length}">${l.id}</span>
              <span class="map-name">${l.name}</span>
              ${tag}
              ${unlocked ? `<span class="map-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>` : '<i class="lock"></i>'}
            </button>
          `;
        }).join('')}
      </div>
    `,
      true,
    );

    this.modalEl.querySelector('#m-close')?.addEventListener('click', () => this.closeModal());
    this.modalEl.querySelector('#map-prev')!.addEventListener('click', () => this.openLevelMapModal(page - 1));
    this.modalEl.querySelector('#map-next')!.addEventListener('click', () => this.openLevelMapModal(page + 1));
    this.modalEl.querySelector('#map-current')!.addEventListener('click', () => this.openLevelMapModal());
    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-lvl]').forEach(btn => {
      btn.onclick = () => {
        const lvl = getLevelById(Number(btn.dataset.lvl));
        sfx.select();
        this.openPreLevelModal(lvl);
      };
    });
  }

  private openLab(power: PowerType): void {
    const shell = this.root.querySelector<HTMLElement>('#shell')!;
    // 试验场借用同一块 Phaser 画布，正式棋盘、图鉴和地图均保留。
    this.destroyBoard();
    this.setSceneInert(true);
    this.modalEl.inert = true;
    openPowerLab(shell, power, () => {
      this.modalEl.inert = false;
      this.setSceneInert(this.modalEl.classList.contains('open'));
      if (this.view !== 'stage') return;
      this.renderStageScene();
      if (this.activeTool) this.boardCanvas?.setToolMode(this.activeTool);
      if (this.selectedCell) this.boardCanvas?.setSelected(this.selectedCell);
    });
  }

  private openGuideModal(): void {
    const tryPower = (power: PowerType) => `<button data-try="${power}">去试验场试试 ›</button>`;
    this.showModal(
      `
      <button class="btn-close-sm" id="m-close" aria-label="关闭">✕</button>
      <h2 class="modal-title">道具与组合图鉴</h2>
      <p class="modal-sub">同色木片上下左右相连，三连或 2×2 起消，按整组计数。满六格不限形状。</p>
      <div class="guide-grid">
        <div class="guide-item">
          <img src="${getSpriteDataUrl('icon:key')}" alt="" />
          <div><b>发条转盘</b><br/>点中心钥匙，花一步让四格顺时针转 90°。道具随盘移动，转出同色组合会消除。按住预览，移开取消。</div>
        </div>
        <div class="guide-item">
          <img src="${getSpriteDataUrl('power:copter')}" alt="" />
          <div><b>4 消 · 50% 回旋镖</b><br/>自动寻找目标，只命中落点。两枚交换可投出三枚。${tryPower('copter')}</div>
        </div>
        <div class="guide-item">
          <img src="${getSpriteDataUrl('power:rocket_h')}" alt="" />
          <div><b>4 消 · 50% 双向火箭</b><br/>沿标记方向清除一行或一列，两枚交换可清除十字。${tryPower('rocket_h')}</div>
        </div>
        <div class="guide-item">
          <img src="${getSpriteDataUrl('power:bomb')}" alt="" />
          <div><b>5 消 · 80% 炸弹</b><br/>引爆后清除周围 5×5 的区域。与火箭交换可清除三行三列。${tryPower('bomb')}</div>
        </div>
        <div class="guide-item">
          <img src="${getSpriteDataUrl('power:rainbow')}" alt="" />
          <div><b>迪斯科球 · 彩球</b><br/>5 消有 20% 机会，6 消及以上必出。单点扫一种颜色，两球互换清全盘。${tryPower('rainbow')}</div>
        </div>
        <div class="guide-item">
          <img src="${getSpriteDataUrl('power:super_rainbow')}" alt="" />
          <div><b>迪斯科球与道具组合</b><br/>选可转化木片最多的一种颜色，每块变成一枚对应道具，同时发动。冰封木片不转化。5 连胜解锁超级球。${tryPower('super_rainbow')}</div>
        </div>
        <div class="guide-item">
          <img src="${getSpriteDataUrl('carpet')}" alt="" />
          <div><b>铺满浅色木地板</b><br/>从木地板上消除，地板就会沿着这次消除的范围向外铺开。</div>
        </div>
        <div class="guide-item">
          <img src="${getSpriteDataUrl('icon:streak')}" alt="" />
          <div><b>开局随机赠品</b><br/>回旋镖 25%，火箭 15%，迪斯科球 12%，炸弹 8%。每局最多送一件，不扣库存。</div>
        </div>
        <div class="guide-item">
          <img src="${getSpriteDataUrl('ticket')}" alt="" />
          <div><b>赠步券</b><br/>正式关卡中，花一步后有 5% 的机会出现「+2」，点按领取，每局最多三次。</div>
        </div>
      </div>
      <div class="modal-actions">
        <button class="ts-btn green" id="m-ok">知道了</button>
      </div>
    `,
      true,
    );
    this.modalEl.querySelector('#m-close')?.addEventListener('click', () => this.closeModal());
    this.modalEl.querySelector('#m-ok')?.addEventListener('click', () => this.closeModal());
    this.modalEl.querySelectorAll<HTMLButtonElement>('[data-try]').forEach(button => {
      button.onclick = () => this.openLab(button.dataset.try as PowerType);
    });
  }
}

const app = document.getElementById('app')!;
const opening = document.getElementById('opening')!;
Promise.all([loadToys(), sfx.loadBank()]).then(() => {
  new CloudPopApp(app);
  if (app.querySelector('.in-stage') || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    opening.remove();
    return;
  }
  const key = new Image();
  key.src = getSpriteDataUrl('icon:key');
  opening.append(key);
  const dismiss = () => opening.remove();
  opening.addEventListener('pointerdown', dismiss);
  opening.addEventListener('animationend', e => {
    if (e.animationName === 'rise-curtain') dismiss();
  });
  opening.classList.add('ready');
}, () => {
  opening.remove();
  app.innerHTML = '<button class="ts-btn">道具图片加载失败，点击重试</button>';
  app.querySelector('button')!.onclick = () => location.reload();
});
