type SfxName = "buzzer" | "glitch" | "beep" | "alarm";

function tone(ctx: AudioContext, type: OscillatorType, freq: number, start: number, duration: number, volume: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + duration + 0.03);
}

function noise(ctx: AudioContext, start: number, duration: number, volume: number) {
  const frames = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.buffer = buffer;
  source.connect(gain);
  gain.connect(ctx.destination);
  source.start(ctx.currentTime + start);
}

export function playVoiceSfx(kind: string): void {
  if (!["buzzer", "glitch", "beep", "alarm"].includes(kind)) return;
  try {
    const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    const name = kind as SfxName;
    if (name === "buzzer") {
      tone(ctx, "sawtooth", 118, 0, 0.32, 0.07);
      tone(ctx, "square", 155, 0.02, 0.24, 0.035);
    } else if (name === "glitch") {
      for (let i = 0; i < 6; i += 1) {
        tone(ctx, "square", 220 + Math.random() * 1400, i * 0.035, 0.03, 0.045);
      }
      noise(ctx, 0, 0.2, 0.035);
    } else if (name === "beep") {
      tone(ctx, "sine", 880, 0, 0.14, 0.06);
    } else {
      tone(ctx, "square", 884, 0, 0.12, 0.055);
      tone(ctx, "square", 660, 0.16, 0.12, 0.055);
      tone(ctx, "square", 884, 0.32, 0.16, 0.06);
    }
    window.setTimeout(() => void ctx.close().catch(() => undefined), 1600);
  } catch {
    // Sound effects are optional; the visual state still changes.
  }
}
