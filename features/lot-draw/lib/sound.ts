let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }

  const AudioContextCtor =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioContextCtor) {
    return null;
  }

  if (!sharedAudioContext) {
    sharedAudioContext = new AudioContextCtor();
  }

  if (sharedAudioContext.state === "suspended") {
    void sharedAudioContext.resume();
  }

  return sharedAudioContext;
}

function playTone(
  frequency: number,
  durationSeconds: number,
  delaySeconds = 0,
  volume = 0.08,
  type: OscillatorType = "sine",
) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySeconds;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSeconds);

    oscillator.connect(gain);
    gain.connect(ctx.destination);

    oscillator.start(now);
    oscillator.stop(now + durationSeconds + 0.02);
  } catch {
    // Ignore Web Audio errors when autoplay policies restrict playback.
  }
}

export function playFlipSound() {
  playTone(520, 0.09, 0, 0.06, "triangle");
}

export function playWinSound() {
  playTone(587.33, 0.14, 0, 0.075, "sine");
  playTone(880, 0.24, 0.09, 0.08, "sine");
}

export function playFanfareSound() {
  // Bright ascending celebratory triad + octave shimmer (C5 - E5 - G5 - C6)
  playTone(523.25, 0.16, 0, 0.075, "triangle");
  playTone(659.25, 0.18, 0.07, 0.075, "triangle");
  playTone(783.99, 0.2, 0.14, 0.08, "triangle");
  playTone(1046.5, 0.42, 0.21, 0.095, "sine");
  playTone(1318.51, 0.36, 0.26, 0.05, "sine");
}

export function playNeutralRevealSound() {
  playTone(523.25, 0.14, 0, 0.065, "sine");
  playTone(783.99, 0.24, 0.08, 0.07, "sine");
}

export function playMissSound() {
  playTone(392, 0.14, 0, 0.065, "triangle");
  playTone(311.13, 0.28, 0.11, 0.06, "triangle");
}

export function playShuffleSound() {
  playTone(340, 0.06, 0, 0.045, "triangle");
  playTone(430, 0.06, 0.055, 0.045, "triangle");
  playTone(520, 0.08, 0.11, 0.045, "triangle");
}

/**
 * Plays a rising suspense drumroll for `durationMs` and returns a stop handle.
 */
export function playDrumrollSound(durationMs: number): () => void {
  if (typeof window === "undefined" || durationMs <= 0) {
    return () => {};
  }

  let stopped = false;
  const startedAt = performance.now();
  let timerId: number | null = null;
  let step = 0;

  const tick = () => {
    if (stopped) return;
    const elapsed = performance.now() - startedAt;
    const progress = Math.min(1, elapsed / durationMs);
    if (progress >= 1) return;

    // Rising pitch and accelerating cadence for classic "두구두구..." tension
    const baseFreq = 165 + progress * 155 + (step % 2 === 0 ? 0 : 18);
    const volume = 0.028 + progress * 0.042;
    playTone(baseFreq, 0.045, 0, volume, "triangle");
    step += 1;

    const nextInterval = Math.max(48, 120 - progress * 68);
    timerId = window.setTimeout(tick, nextInterval);
  };

  tick();

  return () => {
    stopped = true;
    if (timerId !== null) {
      window.clearTimeout(timerId);
    }
  };
}
