import type { PrizeTier } from "../types";

type ToneOptions = {
  type?: OscillatorType;
  gain?: number;
  at?: number;
  slide?: number;
};

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

/** 효과음을 WebAudio로 합성한다. 오디오 파일을 따로 싣지 않으려는 선택이다. */
export class SoundBoard {
  enabled = true;
  /** 브라우저가 오디오를 막았거나 지원하지 않으면 false가 된다. */
  available: boolean;

  private ctx: AudioContext | null = null;
  private disposed = false;
  private lastBell = 0;
  private readonly Ctor: typeof AudioContext | undefined;
  private readonly onAvailabilityChange: () => void;

  constructor(onAvailabilityChange: () => void) {
    this.Ctor =
      window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
    this.available = Boolean(this.Ctor);
    this.onAvailabilityChange = onAvailabilityChange;
  }

  /** 브라우저 자동 재생 정책 때문에 사용자의 클릭·키 입력 안에서 불러야 한다. */
  unlock(): void {
    // 정리한 뒤에 새 오디오 장치를 열면 닫아 줄 곳이 없어 그대로 샌다
    if (this.disposed || !this.Ctor || !this.available || !this.enabled) return;
    this.ctx ??= new this.Ctor();
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch((error: unknown) => {
        console.warn("오디오를 시작하지 못해 효과음 없이 진행해요.", error);
        this.available = false;
        this.onAvailabilityChange();
      });
    }
  }

  private tone(
    frequency: number,
    duration: number,
    { type = "sine", gain = 0.07, at = 0, slide = 0 }: ToneOptions = {},
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== "running") return;
    const start = ctx.currentTime + at;
    const oscillator = ctx.createOscillator();
    const amp = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slide)
      oscillator.frequency.exponentialRampToValueAtTime(
        frequency * slide,
        start + duration,
      );
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(amp).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  /** progress(0~1)가 커질수록 높은 방울 소리. 너무 촘촘하면 뭉개져서 간격을 둔다. */
  bell(progress: number): void {
    const now = performance.now();
    if (now - this.lastBell < 45) return;
    this.lastBell = now;
    this.tone(1700 + progress * 900, 0.09, { gain: 0.05 });
    this.tone(2550 + progress * 1350, 0.07, { gain: 0.03 });
  }

  thud(): void {
    this.tone(130, 0.22, { slide: 0.4, gain: 0.2 });
  }

  rattle(): void {
    this.tone(90 + Math.random() * 40, 0.07, { type: "triangle", gain: 0.12 });
  }

  pop(): void {
    this.tone(300, 0.25, { type: "triangle", slide: 3, gain: 0.12 });
  }

  whoosh(): void {
    this.tone(520, 0.5, { slide: 0.35, gain: 0.05 });
  }

  /** 점점 높아지고 커지다가 끊기는 소리. 1등 상자가 떠오르는 동안 깔아 긴장을 올린다. */
  swell(seconds: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.enabled || ctx.state !== "running") return;
    const start = ctx.currentTime;
    const end = start + seconds;
    const oscillator = ctx.createOscillator();
    const amp = ctx.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(150, start);
    oscillator.frequency.exponentialRampToValueAtTime(900, end);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(0.08, end);
    amp.gain.exponentialRampToValueAtTime(0.0001, end + 0.06);
    oscillator.connect(amp).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(end + 0.1);
  }

  /** 상자가 내려앉을 때의 크고 낮은 울림 */
  boom(): void {
    this.tone(90, 0.6, { slide: 0.35, gain: 0.3 });
    this.tone(55, 0.9, { type: "triangle", slide: 0.5, gain: 0.22 });
  }

  chime(tier: PrizeTier): void {
    const notes =
      tier === 1
        ? [523, 659, 784, 1047, 1319, 1568, 2093]
        : tier === 2
          ? [523, 659, 784, 1047, 1319]
          : [659, 784, 1047];
    notes.forEach((frequency, i) => {
      this.tone(frequency, 0.9, { at: i * 0.11, gain: 0.08 });
      this.tone(frequency * 2, 0.5, { at: i * 0.11, gain: 0.025 });
    });
  }

  dispose(): void {
    this.disposed = true;
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx && ctx.state !== "closed") {
      ctx
        .close()
        .catch((error: unknown) =>
          console.warn("오디오 장치를 닫지 못했어요.", error),
        );
    }
  }
}
