import type { ToolType } from '../core/types';
import scoreUrl from './pocket.wav';

// 音库中的起点和时长（秒）。消除和激光的静音尾段不占用并发声道。
const cues = {
  swap: [0, .18], match: [.7, .31], second: [1.4, .31], third: [1.85, .31],
  pickup: [2.5, .55], rise: [3.1, 1.09], release: [4.2, 1.2], win: [5.4, 2.698],
  laser: [8.1, .32], resolve: [8.55, .57], spin: [9.15, 1.6],
} as const;

/** 短音在首次使用时合成到同一个单声道缓冲区，各层共用一条回放声道。 */
class Clip {
  readonly buffer: AudioBuffer;
  private readonly samples: Float32Array;
  private readonly rate: number;

  constructor(ctx: AudioContext, seconds: number) {
    this.rate = ctx.sampleRate;
    this.buffer = ctx.createBuffer(1, Math.ceil(seconds * this.rate), this.rate);
    this.samples = this.buffer.getChannelData(0);
  }

  // 音高先快速滑向落点，振幅短起长收，避免硬切产生爆点。
  tone(hz: number, duration: number, gain: number, delay = 0, end = hz): void {
    const start = Math.round(delay * this.rate);
    const length = Math.round(duration * this.rate);
    const attack = this.rate * 0.0025;
    const decay = Math.exp(-4.5 / length);
    let phase = 0, envelope = 1;
    for (let i = 0; i < length; i++) {
      phase += 2 * Math.PI * (end + (hz - end) * envelope) / this.rate;
      const volume = envelope * Math.min(1, i / attack, (length - i) / attack);
      this.samples[start + i] += gain * volume * Math.sin(phase);
      envelope *= decay;
    }
  }

  // 两个不同截止频率的低通相减，留下木屑、气流等柔和的摩擦声。
  air(hz: number, duration: number, gain: number, delay = 0, attack = 0.004): void {
    const start = Math.round(delay * this.rate);
    const length = Math.round(duration * this.rate);
    const fast = 1 - Math.exp(-2 * Math.PI * hz / this.rate);
    const slow = 1 - Math.exp(-2 * Math.PI * hz * 0.28 / this.rate);
    let upper = 0, lower = 0, smooth = 0;
    for (let i = 0; i < length; i++) {
      const noise = 2 * Math.random() - 1;
      upper += fast * (noise - upper);
      lower += slow * (noise - lower);
      smooth += fast * (upper - lower - smooth);
      const volume = Math.min(1, i / (attack * this.rate)) * (1 - i / length) ** 2;
      this.samples[start + i] += gain * volume * smooth;
    }
  }

  wood(hz: number, gain: number, delay = 0): void {
    this.tone(hz * 1.06, 0.13, gain, delay, hz);
    this.tone(hz * 2.78, 0.045, gain * 0.32, delay);
    this.air(1550, 0.032, gain * 0.8, delay);
  }

  bubble(hz: number, gain: number, delay = 0): void {
    this.tone(hz * 0.48, 0.094, gain, delay, hz);
    this.tone(hz, 0.05, gain * 0.28, delay, hz * 1.85);
  }

  // 只压低超过上限的音量。六个声道同时达到峰值也留有余量。
  limit(): void {
    let peak = 0.15;
    for (const sample of this.samples) peak = Math.max(peak, Math.abs(sample));
    if (peak > 0.15) {
      for (let i = 0; i < this.samples.length; i++) this.samples[i] *= 0.15 / peak;
    }
  }
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private output: GainNode | null = null;
  private score: AudioBuffer | null = null;
  private enabled = true;
  private readonly buffers = new Map<string, AudioBuffer>();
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

  public async loadMusic(): Promise<void> {
    try {
      const bytes = await (await fetch(scoreUrl)).arrayBuffer();
      this.score = await new OfflineAudioContext(2, 1, 24000).decodeAudioData(bytes);
    } catch (error) {
      console.warn('音乐片段加载失败', error);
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
      gain.linearRampToValueAtTime(0, now + 0.006);
      for (const voice of this.voices) voice.stop(now + 0.007);
      this.voices.clear();
      this.last.clear();
    }
  }

  private ensure(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.output = this.ctx.createGain();
      this.output.connect(this.ctx.destination);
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

  private music(cue: Exclude<keyof typeof cues, 'spin'>, semitones = 0): void {
    const ctx = this.ensure();
    if (!ctx || !this.output || !this.score) return;
    const key = cue === 'second' || cue === 'third' ? 'match' : cue;
    // 多枚火箭同时扫过时，同一拍内只播一次消除声。
    const gap = key === 'match' ? .105 : .065;
    if (ctx.currentTime - (this.last.get(key) ?? -Infinity) < gap) return;
    this.last.set(key, ctx.currentTime);
    const voice = this.voice(ctx, this.score, this.output);
    voice.playbackRate.value = 2 ** (semitones / 12);
    const [offset, length] = cues[cue];
    voice.start(0, offset, length);
  }

  private play(name: string, seconds: number, draw: (clip: Clip) => void): void {
    const ctx = this.ensure();
    if (!ctx || !this.output) return;
    const now = ctx.currentTime;
    if (now - (this.last.get(name) ?? -Infinity) < 0.06) return;
    // 预留一个声道给结算提示。
    if (this.voices.size >= (name === 'fail' ? 6 : 5)) return;
    this.last.set(name, now);
    let buffer = this.buffers.get(name);
    if (!buffer) {
      const clip = new Clip(ctx, seconds);
      draw(clip);
      clip.limit();
      buffer = clip.buffer;
      this.buffers.set(name, buffer);
    }
    this.voice(ctx, buffer, this.output).start();
  }

  public select(): void {
    this.play('select', 0.13, s => {
      s.wood(393, 0.095);
      s.tone(230, 0.076, 0.048, 0, 183);
    });
  }

  public swap(): void {
    this.music('swap');
  }

  public invalid(): void {
    this.play('invalid', 0.21, s => {
      s.wood(325, 0.09);
      s.wood(228, 0.085, 0.075);
    });
  }

  public match(combo: number): void {
    if (combo <= 1) this.music('match');
    else this.music(combo % 2 === 0 ? 'second' : 'third');
  }

  public powerCreate(): void {
    this.play('create', 0.37, s => {
      s.bubble(445, 0.115);
      s.air(910, 0.31, 0.32, 0, 0.06);
      s.bubble(534, 0.076, 0.07);
    });
  }

  public crateBreak(): void {
    this.play('crate', 0.19, s => {
      s.wood(182, 0.15);
      s.air(1020, 0.145, 0.46);
      s.wood(315, 0.065, 0.045);
    });
  }

  public iceBreak(): void {
    this.play('ice', 0.34, s => {
      s.air(1950, 0.12, 0.23);
      s.air(1240, 0.22, 0.22, 0.046);
      s.tone(625, 0.125, 0.057, 0.025, 265);
    });
  }

  public rocket(): void {
    this.play('rocket', 0.3, s => {
      s.wood(426, 0.1);
      s.air(920, 0.24, 0.6, 0.01, 0.04);
      s.air(2250, 0.21, 0.33, 0.06, 0.05);
      s.tone(270, 0.2, 0.071, 0.016, 880);
      s.tone(640, 0.23, 0.056, 0.052, 208);
    });
  }

  public bomb(): void {
    this.play('bomb', 0.41, s => {
      s.tone(272, .28, .14, 0, 74);
      s.air(1340, .19, .57, .006, .012);
      s.air(680, .34, .55, .045, .042);
      s.tone(143, .31, .09, .07, 67);
    });
  }

  public boomerang(): void {
    this.play('boomerang', .68, s => {
      // 翼尖掠过的风声，随回旋逐渐变密、变轻。
      s.air(780, .57, .33, .01, .095);
      [.028, .216, .366, .487].forEach((t, i) => {
        s.air(1280 - i * 115, .19, .46 - i * .046, t, .05);
      });
    });
  }

  public rainbowPickup(): void {
    this.music('pickup');
  }

  // 每颗镜球独立维持旋转底音，最后一束激光命中后再淡出。
  public rainbowStart(): (cancelled: boolean) => void {
    const ctx = this.ensure();
    if (!ctx || !this.output || !this.score) return () => {};
    this.music('rise');
    const gain = ctx.createGain();
    gain.connect(this.output);
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + .22);
    const spin = this.voice(ctx, this.score, gain);
    const [from, length] = cues.spin;
    spin.loop = true;
    spin.loopStart = from;
    spin.loopEnd = from + length;
    spin.start(0, from);
    return cancelled => {
      if (!this.voices.has(spin)) return;
      const now = ctx.currentTime;
      const volume = gain.gain.value;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.linearRampToValueAtTime(0, now + .18);
      spin.stop(now + .19);
      if (!cancelled) this.music('resolve');
    };
  }

  public rainbowChime(progress: number): void {
    this.music('laser', 7 * progress);
  }

  public rainbowRelease(): void {
    this.music('release');
  }

  public tool(tool: ToolType): void {
    this.play(`tool-${tool}`, tool === 'hammer' ? 0.2 : 0.53, s => {
      if (tool === 'hammer') {
        // 木槌在接触棋盘时触发，其余工具在动作起点触发。
        s.wood(224, 0.14);
        s.air(1020, 0.09, 0.31, 0.006);
        s.wood(490, 0.063, 0.057);
      } else if (tool === 'row') {
        s.wood(335, 0.084);
        for (let i = 0; i < 7; i++) s.air(1080 + i * 215, 0.14, 0.31, i * 0.048, 0.02);
        s.wood(474, 0.092, 0.355);
      } else if (tool === 'column') {
        s.tone(630, 0.3, 0.068, 0, 155);
        s.air(790, 0.29, 0.47, 0.09, 0.13);
        s.wood(177, 0.13, 0.28);
        s.tone(136, 0.24, 0.095, 0.285, 75);
      } else {
        s.tone(345, 0.38, 0.08, 0, 820);
        [0, 0.031, 0.066, 0.106, 0.155, 0.22, 0.32].forEach((t, i) => {
          s.wood(650 - i * 65, i === 6 ? 0.11 : 0.067, t);
        });
      }
    });
  }

  public ticket(): void {
    this.play('ticket', 0.37, s => {
      s.wood(370, 0.088);
      s.wood(554, 0.091, 0.055);
      s.bubble(565, 0.078, 0.085);
    });
  }

  public comboSuper(): void {
    this.play('combo', 0.56, s => {
      s.tone(206, 0.31, 0.13, 0, 78);
      s.air(920, 0.43, 0.35, 0, 0.1);
      s.tone(153, 0.39, 0.09, 0.04, 485);
      s.bubble(507, 0.08, 0.23);
    });
  }

  public coin(): void {
    this.play('coin', 0.35, s => {
      s.wood(436, 0.085);
      s.bubble(638, 0.061, 0.062);
    });
  }

  public win(): void {
    this.music('win');
  }

  public fail(): void {
    this.play('fail', 0.56, s => {
      s.wood(392, 0.091);
      s.wood(330, 0.084, 0.14);
      s.tone(260, 0.27, 0.088, 0.275, 247);
    });
  }
}

export const sfx = new SoundEngine();
