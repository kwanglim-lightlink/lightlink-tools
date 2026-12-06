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

export function playShuffleSound() {
  playTone(340, 0.06, 0, 0.045, "triangle");
  playTone(430, 0.06, 0.055, 0.045, "triangle");
  playTone(520, 0.08, 0.11, 0.045, "triangle");
}
