import { ColorId, GoalConfig, LevelConfig, PowerType } from '../core/types';
import { getSpriteDataUrl } from '../render/sprites';

type BrushType =
  | 'floor'
  | 'hole'
  | 'crate1'
  | 'crate2'
  | 'crate3'
  | 'ice1'
  | 'ice2'
  | 'cloud1'
  | 'cloud2'
  | 'honey'
  | 'carpet'
  | 'drop_milk'
  | 'drop_acorn'
  | 'power_rocket'
  | 'power_bomb'
  | 'power_copter'
  | 'power_rainbow'
  | 'erase';

interface EditorCell {
  active: boolean;
  crateHp: 0 | 1 | 2 | 3;
  iceHp: 0 | 1 | 2;
  cloudHp: 0 | 1 | 2;
  honey: boolean;
  carpet: boolean;
  drop: 'milk' | 'acorn' | null;
  power: PowerType | null;
}

const BRUSHES: Array<{ id: BrushType; label: string; icon?: string; color?: string }> = [
  { id: 'floor', label: '有效格', color: '#3b82b8' },
  { id: 'hole', label: '镂空洞', color: '#1b3048' },
  { id: 'crate1', label: '1血木箱', icon: 'crate:1' },
  { id: 'crate2', label: '2血木箱', icon: 'crate:2' },
  { id: 'crate3', label: '3血木箱', icon: 'crate:3' },
  { id: 'ice1', label: '1层冰罩', icon: 'ice:1' },
  { id: 'ice2', label: '2层冰罩', icon: 'ice:2' },
  { id: 'cloud1', label: '1血云团', icon: 'cloud:1' },
  { id: 'cloud2', label: '2血云团', icon: 'cloud:2' },
  { id: 'honey', label: '蔓延蜂蜜', icon: 'honey' },
  { id: 'carpet', label: '木地板', icon: 'carpet' },
  { id: 'drop_milk', label: '星光瓶', icon: 'drop:milk' },
  { id: 'drop_acorn', label: '金橡果', icon: 'drop:acorn' },
  { id: 'power_rocket', label: '预置火箭', icon: 'power:rocket_h' },
  { id: 'power_bomb', label: '预置炸弹', icon: 'power:bomb' },
  { id: 'power_copter', label: '预置回旋镖', icon: 'power:copter' },
  { id: 'power_rainbow', label: '预置迪斯科球', icon: 'power:rainbow' },
  { id: 'erase', label: '清空物体', color: '#e5534b' },
];

export class LevelEditorModal {
  private root: HTMLElement;
  private onPlayCustom: (level: LevelConfig) => void;
  private onClose: () => void;

  private rows = 8;
  private cols = 8;
  private moves = 22;
  private colorCount: 4 | 5 = 4;
  private levelName = '我的关卡';
  private brush: BrushType = 'crate2';
  private cells: EditorCell[][] = [];
  private painting = false;

  constructor(
    container: HTMLElement,
    options: {
      onPlayCustom: (level: LevelConfig) => void;
      onClose: () => void;
    },
  ) {
    this.root = container;
    this.onPlayCustom = options.onPlayCustom;
    this.onClose = options.onClose;
    this.resetGrid();
  }

  private makeEmptyCell(): EditorCell {
    return {
      active: true,
      crateHp: 0,
      iceHp: 0,
      cloudHp: 0,
      honey: false,
      carpet: false,
      drop: null,
      power: null,
    };
  }

  private resetGrid(): void {
    this.cells = Array.from({ length: this.rows }, () =>
      Array.from({ length: this.cols }, () => this.makeEmptyCell()),
    );
  }

  public open(): void {
    this.root.classList.add('open');
    this.render();
  }

  public close(): void {
    this.root.classList.remove('open');
    this.onClose();
  }

  private applyBrush(r: number, c: number): void {
    const cell = this.cells[r][c];
    switch (this.brush) {
      case 'floor':
        cell.active = true;
        break;
      case 'hole':
        Object.assign(cell, this.makeEmptyCell(), { active: false });
        break;
      case 'erase':
        Object.assign(cell, this.makeEmptyCell(), { active: cell.active });
        break;
      case 'crate1':
      case 'crate2':
      case 'crate3':
        cell.active = true;
        cell.crateHp = Number(this.brush.slice(-1)) as 1 | 2 | 3;
        cell.cloudHp = 0;
        cell.honey = false;
        cell.iceHp = 0;
        cell.drop = null;
        cell.power = null;
        break;
      case 'cloud1':
      case 'cloud2':
        cell.active = true;
        cell.cloudHp = Number(this.brush.slice(-1)) as 1 | 2;
        cell.crateHp = 0;
        cell.honey = false;
        cell.iceHp = 0;
        cell.drop = null;
        cell.power = null;
        break;
      case 'honey':
        cell.active = true;
        cell.honey = true;
        cell.crateHp = 0;
        cell.cloudHp = 0;
        cell.iceHp = 0;
        cell.drop = null;
        cell.power = null;
        break;
      case 'ice1':
      case 'ice2':
        cell.active = true;
        cell.crateHp = 0;
        cell.cloudHp = 0;
        cell.honey = false;
        cell.iceHp = Number(this.brush.slice(-1)) as 1 | 2;
        break;
      case 'carpet':
        cell.active = true;
        cell.carpet = !cell.carpet;
        break;
      case 'drop_milk':
      case 'drop_acorn':
        cell.active = true;
        cell.crateHp = 0;
        cell.cloudHp = 0;
        cell.honey = false;
        cell.power = null;
        cell.drop = this.brush === 'drop_milk' ? 'milk' : 'acorn';
        break;
      case 'power_rocket':
      case 'power_bomb':
      case 'power_copter':
      case 'power_rainbow':
        cell.active = true;
        cell.crateHp = 0;
        cell.cloudHp = 0;
        cell.honey = false;
        cell.drop = null;
        cell.power =
          this.brush === 'power_rocket'
            ? 'rocket_h'
            : this.brush === 'power_bomb'
              ? 'bomb'
              : this.brush === 'power_copter'
                ? 'copter'
                : 'rainbow';
        break;
    }
  }

  public exportConfig(): LevelConfig {
    const layout: string[] = [];
    const crates: NonNullable<LevelConfig['crates']> = [];
    const clouds: NonNullable<LevelConfig['clouds']> = [];
    const honey: NonNullable<LevelConfig['honey']> = [];
    const ice: NonNullable<LevelConfig['ice']> = [];
    const carpet: NonNullable<LevelConfig['carpet']> = [];
    const drops: NonNullable<LevelConfig['drops']> = [];
    const presetPieces: NonNullable<LevelConfig['presetPieces']> = [];

    for (let r = 0; r < this.rows; r++) {
      let rowStr = '';
      for (let c = 0; c < this.cols; c++) {
        const cell = this.cells[r][c];
        rowStr += cell.active ? '.' : '#';
        if (!cell.active) continue;
        if (cell.crateHp) crates.push({ r, c, hp: cell.crateHp });
        if (cell.cloudHp) clouds.push({ r, c, hp: cell.cloudHp });
        if (cell.honey) honey.push({ r, c });
        if (cell.iceHp) ice.push({ r, c, hp: cell.iceHp });
        if (cell.carpet) carpet.push({ r, c });
        if (cell.drop) drops.push({ r, c, dropType: cell.drop });
        if (cell.power) presetPieces.push({ r, c, kind: 'power', power: cell.power });
      }
      layout.push(rowStr);
    }

    const goals: GoalConfig[] = [];
    if (crates.length > 0) goals.push({ type: 'crate', target: 0 });
    if (ice.length > 0) goals.push({ type: 'ice', target: 0 });
    if (clouds.length > 0) goals.push({ type: 'cloud', target: 0 });
    if (honey.length > 0) goals.push({ type: 'honey', target: 0 });
    if (carpet.length > 0) goals.push({ type: 'carpet', target: 0 });
    const milkCnt = drops.filter(d => d.dropType === 'milk').length;
    const acornCnt = drops.filter(d => d.dropType === 'acorn').length;
    if (milkCnt > 0) goals.push({ type: 'drop', dropType: 'milk', target: milkCnt });
    if (acornCnt > 0) goals.push({ type: 'drop', dropType: 'acorn', target: acornCnt });
    if (goals.length === 0) {
      goals.push({ type: 'animal', color: 0, target: 20 });
      goals.push({ type: 'animal', color: 1, target: 20 });
    }

    const colors: ColorId[] = this.colorCount === 4 ? [0, 1, 2, 3] : [0, 1, 2, 3, 4];

    return {
      id: 900 + Math.floor(Math.random() * 99),
      name: this.levelName || '自定义关卡',
      subtitle: '来自关卡工坊的自制挑战',
      difficulty: 'normal',
      rows: this.rows,
      cols: this.cols,
      moves: this.moves,
      colors,
      layout,
      crates,
      clouds,
      honey,
      ice,
      carpet,
      drops,
      presetPieces,
      goals: goals.slice(0, 3),
      rewardCoins: 100,
    };
  }

  private render(): void {
    this.root.innerHTML = `
      <div class="editor-shell">
        <div class="editor-head">
          <h2>关卡工坊</h2>
          <button class="btn-close-sm" id="ed-close">✕</button>
        </div>
        <div class="editor-controls">
          <label>名称 <input id="ed-name" /></label>
          <label>行 <input id="ed-rows" type="number" min="6" max="10" value="${this.rows}" /></label>
          <label>列 <input id="ed-cols" type="number" min="6" max="10" value="${this.cols}" /></label>
          <label>步数 <input id="ed-moves" type="number" min="10" max="45" value="${this.moves}" /></label>
          <label>色数
            <select id="ed-colors">
              <option value="4" ${this.colorCount === 4 ? 'selected' : ''}>4 色（爽快）</option>
              <option value="5" ${this.colorCount === 5 ? 'selected' : ''}>5 色（策略）</option>
            </select>
          </label>
        </div>
        <div class="editor-body">
          <div class="editor-palette" id="ed-palette"></div>
          <div class="editor-grid-wrap">
            <div class="editor-grid" id="ed-grid" style="grid-template-columns: repeat(${this.cols}, 1fr)"></div>
            <p class="editor-tip">选择画笔，再点按或拖动绘制。按障碍和收集物自动生成最多三项目标。试玩可免费使用工具。</p>
          </div>
        </div>
        <div class="editor-foot">
          <button class="ts-btn amber" id="ed-clear">清空重置</button>
          <button class="ts-btn sky" id="ed-copy">复制关卡 JSON</button>
          <button class="ts-btn green" id="ed-play">▶ 立即试玩此关</button>
        </div>
      </div>
    `;

    const pal = this.root.querySelector('#ed-palette')!;
    for (const b of BRUSHES) {
      const btn = document.createElement('button');
      btn.className = `ed-brush ${this.brush === b.id ? 'active' : ''}`;
      if (b.icon) {
        const img = document.createElement('img');
        img.src = getSpriteDataUrl(b.icon as Parameters<typeof getSpriteDataUrl>[0]);
        btn.append(img);
      } else {
        const dot = document.createElement('span');
        dot.className = 'ed-swatch';
        dot.style.background = b.color ?? '#888';
        btn.append(dot);
      }
      const txt = document.createElement('span');
      txt.textContent = b.label;
      btn.append(txt);
      btn.onclick = () => {
        this.brush = b.id;
        this.render();
      };
      pal.append(btn);
    }

    const gridEl = this.root.querySelector('#ed-grid')!;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cell = this.cells[r][c];
        const div = document.createElement('div');
        div.className = `ed-cell ${cell.active ? 'active' : 'hole'} ${cell.carpet ? 'carpet' : ''}`;

        const addLayer = (key: Parameters<typeof getSpriteDataUrl>[0]) => {
          const img = document.createElement('img');
          img.src = getSpriteDataUrl(key);
          div.append(img);
        };
        if (cell.active) {
          if (cell.carpet) addLayer('carpet');
          if (cell.crateHp) addLayer(`crate:${cell.crateHp}`);
          if (cell.cloudHp) addLayer(`cloud:${cell.cloudHp}`);
          if (cell.honey) addLayer('honey');
          if (cell.drop) addLayer(`drop:${cell.drop}`);
          if (cell.power) addLayer(`power:${cell.power}`);
          if (cell.iceHp) addLayer(`ice:${cell.iceHp}`);
        }

        div.onpointerdown = e => {
          e.preventDefault();
          this.painting = true;
          this.applyBrush(r, c);
          this.render();
        };
        div.onpointerenter = () => {
          if (this.painting && this.brush !== 'carpet') {
            this.applyBrush(r, c);
            this.render();
          }
        };
        gridEl.append(div);
      }
    }

    window.onpointerup = () => {
      this.painting = false;
    };

    (this.root.querySelector('#ed-close') as HTMLButtonElement).onclick = () => this.close();
    const name = this.root.querySelector<HTMLInputElement>('#ed-name')!;
    name.value = this.levelName;
    name.oninput = () => { this.levelName = name.value; };
    (this.root.querySelector('#ed-rows') as HTMLInputElement).onchange = e => {
      this.rows = Math.max(6, Math.min(10, Number((e.target as HTMLInputElement).value) || 8));
      this.resetGrid();
      this.render();
    };
    (this.root.querySelector('#ed-cols') as HTMLInputElement).onchange = e => {
      this.cols = Math.max(6, Math.min(10, Number((e.target as HTMLInputElement).value) || 8));
      this.resetGrid();
      this.render();
    };
    (this.root.querySelector('#ed-moves') as HTMLInputElement).onchange = e => {
      this.moves = Math.max(10, Math.min(45, Number((e.target as HTMLInputElement).value) || 22));
    };
    (this.root.querySelector('#ed-colors') as HTMLSelectElement).onchange = e => {
      this.colorCount = Number((e.target as HTMLSelectElement).value) === 5 ? 5 : 4;
    };
    (this.root.querySelector('#ed-clear') as HTMLButtonElement).onclick = () => {
      this.resetGrid();
      this.render();
    };
    const copy = this.root.querySelector<HTMLButtonElement>('#ed-copy')!;
    copy.onclick = async () => {
      const json = JSON.stringify(this.exportConfig(), null, 2);
      try {
        await navigator.clipboard.writeText(json);
        copy.textContent = '✓ 已复制 JSON';
      } catch {
        // 局域网 HTTP 下没有剪贴板权限，仍可手动复制。
        window.prompt('请手动复制关卡 JSON', json);
      }
      setTimeout(() => {
        copy.textContent = '复制关卡 JSON';
      }, 1500);
    };
    (this.root.querySelector('#ed-play') as HTMLButtonElement).onclick = () => {
      const cfg = this.exportConfig();
      this.root.classList.remove('open');
      this.onPlayCustom(cfg);
    };
  }
}
