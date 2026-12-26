import { sfx } from '../audio/sfx';
import { allocId } from '../core/board';
import { initLevel, performSwap, performTapPower } from '../core/engine';
import { BoardState, GameEvent, Pos, PowerType, POWER_NAMES } from '../core/types';
import { GameBoard } from '../render/playScene';
import { getSpriteDataUrl } from '../render/sprites';

const powers: PowerType[] = ['rainbow', 'super_rainbow', 'rocket_h', 'rocket_v', 'bomb', 'copter'];

function icon(path: string): string {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
}

export function openPowerLab(shell: HTMLElement, initial: PowerType, onExit: () => void): void {
  const lab = document.createElement('section');
  lab.id = 'power-lab';
  lab.innerHTML = `
    <button id="lab-back" class="icon-circle" aria-label="返回">${icon('M20 12H4M12 4L4 12 12 20')}</button>
    <div class="lab-title">练习 · 不计进度</div>
    <div class="lab-actions level-panel">
      <div class="level-ribbon">道具试验场</div>
      <button id="lab-mode" class="ts-btn amber"></button>
      <button id="lab-replay" class="ts-btn" aria-label="重放上一步" disabled>
        ${icon('M4 9a8.5 8.5 0 1 1 .6 7.5M4 3v6h6M10 8l6 4-6 4Z')}<span>重放</span>
      </button>
      <button id="lab-clear" class="ts-btn" aria-label="清空道具">
        ${icon('M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7')}<span>清空</span>
      </button>
    </div>
    <div class="canvas-frame"></div>
    <div class="lab-palette">
      ${powers.map(power => `<button class="tool-slot" data-brush="${power}" aria-label="${POWER_NAMES[power]}" title="${POWER_NAMES[power]}">
        <img src="${getSpriteDataUrl(`power:${power}`)}" alt="" /><span class="tool-count">∞</span>
      </button>`).join('')}
      <button class="tool-slot" data-brush="erase" aria-label="橡皮擦">${icon('M10 20h11M9 20H6l-4-4L15 3l7 7L12 20M8 10l7 7')}<span>擦除</span></button>
    </div>
    <div class="modal-backdrop" role="dialog" aria-label="清空道具">
      <div class="modal-card">
        <h2 class="modal-title">清空摆放的道具？</h2>
        <div class="modal-actions">
          <button id="lab-cancel" class="ts-btn">取消</button>
          <button id="lab-confirm" class="ts-btn amber">清空</button>
        </div>
      </div>
    </div>`;
  shell.append(lab);
  const mode = lab.querySelector<HTMLButtonElement>('#lab-mode')!;
  const replay = lab.querySelector<HTMLButtonElement>('#lab-replay')!;
  const confirm = lab.querySelector<HTMLElement>('.modal-backdrop')!;
  const palette = lab.querySelectorAll<HTMLButtonElement>('[data-brush]');
  // 空白棋盘没有木箱，不会触发胜负或影响任何颜色的选取权重。
  const base = initLevel({
    id: 0, name: '道具试验场', rows: 7, cols: 9, moves: Infinity, colors: [0, 1, 2, 3, 4],
    layout: Array(7).fill('.........'), goals: [{ type: 'crate', target: 1 }],
  });
  let brush: PowerType | 'erase' = initial;
  let layout = structuredClone(base);
  let state = layout;
  let last: { before: BoardState; events: GameEvent[] } | undefined;
  const frame = lab.querySelector<HTMLElement>('.canvas-frame')!;
  const view = new GameBoard(frame, {
    onTapCell: pos => act(pos),
    onSwapAttempt: (a, b) => act(a, b),
  });

  function switchMode(editing: boolean) {
    // 每次试玩都从摆放稿复制，回到摆放时保留原来的道具和木片。
    state = editing ? layout : structuredClone(layout);
    last = undefined;
    replay.disabled = true;
    lab.classList.toggle('placing', editing);
    mode.setAttribute('aria-pressed', String(!editing));
    const label = editing ? '试玩' : '摆放';
    mode.setAttribute('aria-label', label);
    mode.innerHTML = icon(editing ? 'M6 4l13 8-13 8Z' : 'M4 16L17 3l4 4L8 20l-5 1ZM14 6l4 4') + `<span>${label}</span>`;
    for (const button of palette) {
      const selected = editing && brush === button.dataset.brush;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
    view.setToolMode(editing ? 'hammer' : null);
    view.syncFromState(state);
  }

  function act(a: Pos, b?: Pos) {
    if (state === layout) {
      const cell = layout.grid[a.r][a.c];
      cell.piece = brush === 'erase' ? base.grid[a.r][a.c].piece
        : { id: allocId(layout), kind: 'power', power: brush };
      view.syncFromState(layout);
      sfx.select();
      return;
    }
    const before = structuredClone(state);
    const result = b ? performSwap(state, a, b) : performTapPower(state, a);
    if (result.valid) last = { before, events: result.events };
    if (result.events.length) void animate(result.events);
  }

  async function animate(events: GameEvent[]) {
    view.setBusy(true);
    const controls = lab.querySelectorAll('button');
    controls.forEach(button => button.disabled = true);
    if (!await view.playTimeline(events, state)) return;
    view.setBusy(false);
    controls.forEach(button => button.disabled = false);
    replay.disabled = !last;
  }

  for (const button of palette) {
    button.onclick = () => {
      brush = button.dataset.brush as typeof brush;
      switchMode(true);
      sfx.select();
    };
  }
  mode.onclick = () => switchMode(state !== layout);
  replay.onclick = async () => {
    if (!last) return;
    // 回放显示的是上一步的旧盘，此时不能在实际结果上提交新操作。
    frame.inert = true;
    view.setToolMode(null);
    view.syncFromState(last.before);
    await animate(last.events);
    frame.inert = false;
  };
  function showClearConfirm(open: boolean) {
    if (open) view.cancelDrag();
    for (const child of lab.children) {
      if (child instanceof HTMLElement && child !== confirm) child.inert = open;
    }
    confirm.classList.toggle('open', open);
  }
  lab.querySelector('#lab-clear')!.addEventListener('click', () => showClearConfirm(true));
  lab.querySelector('#lab-cancel')!.addEventListener('click', () => showClearConfirm(false));
  lab.querySelector('#lab-confirm')!.addEventListener('click', () => {
    showClearConfirm(false);
    layout = structuredClone(base);
    switchMode(true);
  });
  lab.querySelector('#lab-back')!.addEventListener('click', () => {
    view.destroy();
    lab.remove();
    onExit();
  });
  switchMode(true);
}
