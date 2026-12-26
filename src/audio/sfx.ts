import type { ToolType } from '../core/types';
import bankUrl from './pocket.wav';

// 同一份立体声音库，按秒定位。片段间留有 50ms 静音，只有 spin 在片段内循环。
const cues = {
  select: [0.0, 0.125],
  swap: [0.175, 0.175],
  invalid: [0.4, 0.26],
  windup: [0.71, 0.444],
  match: [1.204, 0.345],
  matchB: [1.599, 0.345],
  matchC: [1.994, 0.345],
  double: [2.389, 0.39],
  triple: [2.829, 0.44],
  chain: [3.319, 0.5],
  create: [3.869, 0.536],
  crate: [4.455, 0.294],
  ice: [4.799, 0.409],
  honey: [5.258, 0.327],
  cloud: [5.635, 0.3],
  floor: [5.985, 0.355],
  rocket: [6.39, 0.581],
  bomb: [7.021, 0.78],
  boomerang: [7.851, 0.82],
  hammer: [8.721, 0.27],
  row: [9.041, 0.47],
  column: [9.561, 0.57],
  shuffle: [10.181, 0.61],
  combo: [10.841, 0.535],
  pickup: [11.426, 0.679],
  rise: [12.155, 0.841],
  spin: [13.046, 1.2],
  laser: [14.296, 0.225],
  release: [14.571, 0.804],
  nova: [15.425, 1.15],
  resolve: [16.625, 0.54],
  ticket: [17.215, 0.483],
  coin: [17.748, 0.295],
  win: [18.093, 1.99],
  fail: [20.133, 1.225],
} as const;

type Cue = keyof typeof cues;
const pops = ['match', 'matchB', 'matchC'] as const;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private output: GainNode | null = null;
  private bank: AudioBuffer | null = null;
  private enabled = true;
  private pop = 0;
  private readonly last = new Map<string, number>();
  private readonly voices = new Set<AudioBufferSourceNode>();

  constructor() {
    if (typeof window === 'undefined') return;
    // iOS 需要在真实操作中启动音频，切回前台后也允许再次唤醒。
    const unlock = () => {
      if (!this.enabled || this.ctx?.state === 'running') return;
      const ctx = this.ensure();
      if (!ctx) return;
      const silent = ctx.createBufferSource();
      silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      silent.connect(ctx.destination);
      silent.start();
    };
    for (const event of ['pointerdown', 'touchend', 'keydown']) {
      window.addEventListener(event, unlock, { capture: true, passive: true });
    }
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend().catch(() => {});
      else if (this.enabled) this.ctx.resume().catch(() => {});
    });
  }

  public async loadBank(): Promise<void> {
    try {
      const bytes = await (await fetch(bankUrl)).arrayBuffer();
      this.bank = await new OfflineAudioContext(2, 1, 24000).decodeAudioData(bytes);
    } catch (error) {
      console.warn('音效加载失败', error);
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(val: boolean): void {
    this.enabled = val;
    if (!this.ctx || !this.output) return;
    const now = this.ctx.currentTime;
    const gain = this.output.gain;
    gain.cancelScheduledValues(now);
    if (val) {
      gain.setValueAtTime(1, now);
    } else {
      gain.setValueAtTime(gain.value, now);
      gain.linearRampToValueAtTime(0, now + .006);
      for (const voice of this.voices) voice.stop(now + .007);
      this.voices.clear();
      this.last.clear();
    }
  }

  private ensure(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined' || document.hidden) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.output = this.ctx.createGain();
      // 多枚道具同时击中时只压低瞬时峰值。
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -5;
      limiter.knee.value = 5;
      limiter.ratio.value = 10;
      limiter.attack.value = .002;
      limiter.release.value = .12;
      const master = this.ctx.createGain();
      master.gain.value = .78;
      this.output.connect(limiter).connect(master).connect(this.ctx.destination);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  private voice(ctx: AudioContext, buffer: AudioBuffer, output: AudioNode): AudioBufferSourceNode {
    const voice = ctx.createBufferSource();
    voice.buffer = buffer;
    voice.connect(output);
    this.voices.add(voice);
    voice.onended = () => this.voices.delete(voice);
    return voice;
  }

  private play(cue: Exclude<Cue, 'spin'>, rate = 1, group: string = cue): void {
    const ctx = this.ensure();
    if (!ctx || !this.output || !this.bank) return;
    const now = ctx.currentTime;
    // 同一波只发一次重音。保留彩球、组合齐射和结算的声音。
    const gap = group === 'pop' ? .095 : group === 'laser' ? .07 : .06;
    if (now - (this.last.get(group) ?? -Infinity) < gap) return;
    if (this.voices.size >= 8 && !['win', 'fail', 'rise', 'release', 'resolve', 'nova', 'volley'].includes(group)) return;
    this.last.set(group, now);
    const voice = this.voice(ctx, this.bank, this.output);
    voice.playbackRate.value = rate;
    const [from, length] = cues[cue];
    voice.start(now, from, length);
  }

  public select(): void { this.play('select'); }
  public swap(): void { this.play('swap'); }
  public invalid(): void { this.play('invalid'); }
  public windup(): void { this.play('windup'); }

  public match(combo: number): void {
    if (combo < 2) {
      this.play(pops[this.pop++ % pops.length], 1, 'pop');
    } else {
      this.play(combo === 2 ? 'double' : combo === 3 ? 'triple' : 'chain', 1 + .035 * Math.min(4, Math.max(0, combo - 4)), 'pop');
    }
  }

  public powerCreate(): void { this.play('create'); }
  public breakBlocker(type: string): void {
    this.play(type === 'cloud' || type === 'honey' ? type : 'crate');
  }
  public iceBreak(): void { this.play('ice'); }
  public floor(): void { this.play('floor'); }
  public rocket(): void { this.play('rocket'); }
  public bomb(): void { this.play('bomb'); }
  public boomerang(): void { this.play('boomerang'); }
  public rainbowPickup(): void { this.play('pickup'); }

  // 底音跟随实际演出时长。中断或静音时取消本次收束音。
  public rainbowStart(): (cancelled: boolean) => void {
    const ctx = this.ensure();
    if (!ctx || !this.output || !this.bank) return () => {};
    this.play('rise');
    const gain = ctx.createGain();
    gain.connect(this.output);
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + .22);
    const spin = this.voice(ctx, this.bank, gain);
    const [from, length] = cues.spin;
    spin.loop = true;
    spin.loopStart = from;
    spin.loopEnd = from + length;
    spin.start(ctx.currentTime, from);
    return cancelled => {
      if (!this.voices.has(spin)) return;
      const now = ctx.currentTime;
      const volume = gain.gain.value;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.linearRampToValueAtTime(0, now + .18);
      spin.stop(now + .19);
      if (!cancelled) this.play('resolve');
    };
  }

  public rainbowChime(progress: number): void {
    this.play('laser', .84 + .4 * progress);
  }

  public rainbowRelease(partner?: 'rocket' | 'bomb' | 'copter' | 'double'): void {
    if (partner === 'double') return this.play('nova');
    this.play('release');
    if (partner) this.play(partner === 'copter' ? 'boomerang' : partner, 1, 'volley');
  }

  public tool(tool: ToolType): void { this.play(tool); }
  public ticket(): void { this.play('ticket'); }
  public comboSuper(): void { this.play('combo'); }
  public coin(): void { this.play('coin'); }
  public win(): void { this.play('win'); }
  public fail(): void { this.play('fail'); }
}

export const sfx = new SoundEngine();
