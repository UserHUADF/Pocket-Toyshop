import * as Phaser from 'phaser';
import { BoardCanvas, BoardCanvasCallbacks } from './boardCanvas';
import { flightAtlas, getSprite, SpriteKey } from './sprites';
import { bakeEffect, EffectKey } from './effects';

type Art = SpriteKey | EffectKey | 'flight' | 'floor' | 'guides' | 'overlay';

// 每块棋盘复用同一组精灵和文字，避免在连消中反复创建对象。
export class PlayScene extends Phaser.Scene {
  private pool: Phaser.GameObjects.Image[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private count = 0;
  private used = 0;
  private ratio = 1;

  board: BoardCanvas | null = null;

  constructor() {
    super('workshop');
  }

  create(): void {
    this.textures.addSpriteSheet('flight', flightAtlas, { frameWidth: 160, frameHeight: 160 });
    this.game.canvas.dataset.engine = this.renderer.type === Phaser.WEBGL ? 'Phaser WebGL' : 'Phaser Canvas';
  }

  update(_time: number, delta: number): void {
    this.used = this.count = 0;
    this.board?.frame(this, Math.min(50, delta) / 1000);
    for (let i = this.count; i < this.labels.length && this.labels[i].visible; i++) this.labels[i].setVisible(false);
    for (let i = this.used; i < this.pool.length && this.pool[i].visible; i++) this.pool[i].setVisible(false);
  }

  layout(width: number, height: number, ratio: number, shakeX: number, shakeY: number): void {
    this.ratio = ratio;
    const w = Math.round(width * ratio), h = Math.round(height * ratio);
    if (w !== this.scale.width || h !== this.scale.height) this.scale.resize(w, h);
    this.cameras.main.setScroll(-shakeX * ratio, -shakeY * ratio);
  }

  sprite(key: Art, x: number, y: number, width: number, height = width, angle = 0, alpha = 1, frame = 0): void {
    if (alpha <= 0 || !width || !height) return;
    if (!this.textures.exists(key)) {
      const source = key.startsWith('fx:') ? bakeEffect(key as EffectKey) : getSprite(key as SpriteKey);
      if (source instanceof HTMLCanvasElement) this.textures.addCanvas(key, source);
      else this.textures.addImage(key, source);
    }
    const img = this.pool[this.used] ??= this.add.image(0, 0, key);
    this.used++;
    const name = key === 'flight' ? frame : '__BASE';
    if (img.texture.key !== key || img.frame.name !== name) img.setTexture(key, name);
    img.setVisible(true).setAlpha(alpha).setPosition(x * this.ratio, y * this.ratio)
      .setRotation(angle).setScale(width * this.ratio / img.width, height * this.ratio / img.height);
  }

  caption(text: string, x: number, y: number, color: string, stroke: string, size: number, scale: number, alpha: number): void {
    const label = this.labels[this.count] ??= this.add.text(0, 0, '').setOrigin(.5).setDepth(1);
    this.count++;
    const pixels = Math.round(size * this.ratio);
    if (label.text !== text || label.style.fontSize !== pixels + 'px') {
      label.setStyle({ fontFamily: '"Arial Rounded MT Bold", "PingFang SC", sans-serif',
        fontStyle: 'bold', fontSize: pixels, color, stroke, strokeThickness: Math.round(pixels * .2) });
      label.setText(text);
    }
    label.setVisible(true).setScale(scale).setAlpha(alpha).setPosition(x * this.ratio, y * this.ratio);
  }

  // 地形按屏幕分辨率缓存，提示和光效只在出现时上传。
  paint(key: 'floor' | 'guides' | 'overlay', dirty: boolean,
    draw: (ctx: CanvasRenderingContext2D) => void): void {
    const scale = key === 'floor' ? this.ratio : Math.min(1.5, this.ratio);
    const w = this.scale.width / this.ratio, h = this.scale.height / this.ratio;
    const width = Math.round(w * scale), height = Math.round(h * scale);
    let texture: Phaser.Textures.CanvasTexture;
    if (this.textures.exists(key)) {
      texture = this.textures.get(key) as Phaser.Textures.CanvasTexture;
      if (texture.width !== width || texture.height !== height) {
        texture.setSize(width, height);
        dirty = true;
      }
    } else {
      texture = this.textures.createCanvas(key, width, height)!;
      dirty = true;
    }
    if (dirty) {
      const ctx = texture.context;
      ctx.save();
      ctx.clearRect(0, 0, width, height);
      ctx.scale(scale, scale);
      draw(ctx);
      ctx.restore();
      if (this.renderer.type === Phaser.WEBGL) texture.refresh();
    }
    this.sprite(key, w / 2, h / 2, w, h);
  }
}

// 同一页面只有一块活动棋盘。切关时保留图集及 WebGL 上下文，解绑上一关的指针。
const canvas = document.createElement('canvas');
canvas.id = 'game-canvas';
const scene = new PlayScene();
let game: Phaser.Game | undefined;

export class GameBoard extends BoardCanvas {
  constructor(host: HTMLElement, callbacks: BoardCanvasCallbacks) {
    host.replaceChildren(canvas);
    super(canvas, callbacks);
    scene.board = this;
    if (game) {
      if (game.isRunning) game.loop.wake();
      return;
    }
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, stencil: true });
    game = new Phaser.Game({
      type: gl ? Phaser.WEBGL : Phaser.CANVAS, canvas, parent: null, transparent: true,
      width: canvas.width, height: canvas.height,
      scene, banner: false, audio: { noAudio: true },
      input: { mouse: false, touch: false, keyboard: false, gamepad: false },
      scale: { mode: Phaser.Scale.NONE, autoCenter: Phaser.Scale.NO_CENTER },
      fps: { smoothStep: false }, render: { antialias: true, roundPixels: false },
    });
  }

  override destroy(): void {
    scene.board = null;
    game?.loop.sleep();
    canvas.remove();
    canvas.style.cursor = '';
    super.destroy();
  }
}
