/** Original 32-bar composition “Studio Socket Groove”, A minor, 120 BPM. */
export class WhackAudio {
  private closed = false;
  readonly context = new AudioContext();
  private music = this.context.createGain();
  private effects = this.context.createGain();
  private master = this.context.createGain();
  private voices = new Set<AudioScheduledSourceNode>();
  private timer = 0;
  private anchor = 0;
  private nextBeat = 0;
  private frozen = -2000;
  private resumeUntil = 0;
  private started = false;
  paused = false;
  private noiseBuffer: AudioBuffer;
  constructor() {
    this.music.connect(this.master);
    this.effects.connect(this.master);
    this.master.connect(this.context.destination);
    this.master.gain.value = 0.65;
    this.noiseBuffer = this.context.createBuffer(
      1,
      Math.floor(this.context.sampleRate * 0.3),
      this.context.sampleRate,
    );
    const data = this.noiseBuffer.getChannelData(0);
    let v = 19;
    for (let i = 0; i < data.length; i++) {
      v = (Math.imul(v, 1664525) + 1013904223) >>> 0;
      data[i] = (v / 4294967296) * 2 - 1;
    }
  }
  async unlock() {
    await this.context.resume();
    if (this.context.state !== "running")
      throw new Error("Audio is interrupted. Tap Play again to enable sound.");
  }
  volumes(music: number, effects: number, muted: boolean) {
    this.music.gain.value = music;
    this.effects.gain.value = effects;
    this.master.gain.setTargetAtTime(
      muted ? 0 : 0.65,
      this.context.currentTime,
      0.015,
    );
  }
  private track(source: AudioScheduledSourceNode, gain: GainNode) {
    this.voices.add(source);
    source.onended = () => {
      this.voices.delete(source);
      source.disconnect();
      gain.disconnect();
    };
  }
  private tone(
    at: number,
    hz: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    fx = false,
    endHz?: number,
  ) {
    const o = this.context.createOscillator(),
      g = this.context.createGain();
    o.type = type;
    o.frequency.setValueAtTime(hz, at);
    if (endHz) o.frequency.exponentialRampToValueAtTime(endHz, at + duration);
    o.connect(g);
    g.connect(fx ? this.effects : this.music);
    g.gain.setValueAtTime(0.001, at);
    g.gain.linearRampToValueAtTime(volume, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, at + duration);
    this.track(o, g);
    o.start(at);
    o.stop(at + duration + 0.01);
  }
  private noise(
    at: number,
    duration: number,
    volume: number,
    cutoff: number,
    fx = false,
  ) {
    const s = this.context.createBufferSource(),
      g = this.context.createGain(),
      f = this.context.createBiquadFilter();
    s.buffer = this.noiseBuffer;
    f.type = "highpass";
    f.frequency.value = cutoff;
    s.connect(f);
    f.connect(g);
    g.connect(fx ? this.effects : this.music);
    g.gain.setValueAtTime(volume, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + duration);
    this.track(s, g);
    s.start(at);
    s.stop(at + duration + 0.01);
  }
  accent(socket: number, perfect: boolean) {
    const at = this.context.currentTime + 0.003,
      v = perfect ? 1.3 : 1;
    if (socket === 0) this.tone(at, 120, 0.18, "sine", 0.3 * v, true, 40);
    if (socket === 1) this.noise(at, 0.13, 0.16 * v, 1200, true);
    if (socket === 2)
      this.tone(at, 1100, 0.07, "triangle", 0.13 * v, true, 650);
    if (socket === 3) this.noise(at, 0.045, 0.12 * v, 6500, true);
    if (socket === 4) this.tone(at, 110, 0.23, "sawtooth", 0.075 * v, true);
    if (socket === 5)
      for (const f of [440, 523.25, 659.25])
        this.tone(at, f, 0.17, "triangle", 0.055 * v, true);
    if (perfect) this.tone(at + 0.012, 1318.5, 0.07, "sine", 0.055, true);
  }
  begin() {
    this.started = true;
    this.paused = false;
    this.anchor = this.context.currentTime + 2;
    this.nextBeat = 0;
    this.resumeUntil = 0;
    for (let i = 0; i < 4; i++)
      this.tone(this.anchor - 2 + i * 0.5, 880, 0.065, "sine", 0.12, true);
    this.timer = window.setInterval(() => this.schedule(), 40);
  }
  position() {
    if (
      !this.started ||
      this.paused ||
      this.context.currentTime < this.resumeUntil
    )
      return this.frozen;
    return Math.round((this.context.currentTime - this.anchor) * 1000);
  }
  resuming() {
    return !this.paused && this.context.currentTime < this.resumeUntil;
  }
  countRemaining() {
    return Math.max(
      0,
      Math.ceil((this.resumeUntil - this.context.currentTime) / 0.5),
    );
  }
  private schedule() {
    if (this.paused || this.context.state !== "running") return;
    while (
      this.nextBeat < 128 &&
      this.anchor + this.nextBeat * 0.5 < this.context.currentTime + 0.18
    ) {
      const beat = this.nextBeat++,
        at = this.anchor + beat * 0.5;
      if (at < this.context.currentTime - 0.03) continue;
      const bar = Math.floor(beat / 4),
        b = beat % 4;
      this.tone(at, b % 2 ? 68 : 100, 0.14, "sine", 0.13, false, 36);
      this.noise(at + 0.25, 0.035, 0.025, 6000);
      if (b % 2) this.noise(at, 0.075, 0.055, 1700);
      if (bar >= 8) {
        this.tone(
          at,
          [110, 130.81, 164.81, 98][Math.floor(bar / 2) % 4],
          0.3,
          "triangle",
          0.09,
        );
        if (b === 0)
          for (const f of [220, 261.63, 329.63])
            this.tone(at, f, 1.3, "triangle", 0.024);
      }
      if (bar >= 24)
        this.tone(
          at,
          [440, 523.25, 659.25, 783.99][(beat + bar) % 4],
          0.23,
          "sine",
          0.055,
        );
    }
  }
  async pause() {
    if (this.paused) return;
    this.frozen = this.position();
    this.paused = true;
    await this.context.suspend();
  }
  restore(position: number) {
    this.started = true;
    this.frozen = position;
    this.paused = true;
    this.timer = window.setInterval(() => this.schedule(), 40);
  }
  private cancelVoices() {
    for (const v of this.voices) {
      try {
        v.stop();
      } catch {}
    }
    this.voices.clear();
  }
  async resume() {
    this.cancelVoices();
    await this.context.resume();
    if (this.context.state !== "running")
      throw new Error("Audio is still interrupted");
    const now = this.context.currentTime;
    this.anchor = now + 2 - this.frozen / 1000;
    this.resumeUntil = now + 2;
    this.nextBeat = Math.max(0, Math.ceil(this.frozen / 500));
    for (let i = 0; i < 4; i++)
      this.tone(now + i * 0.5, 880, 0.065, "sine", 0.12, true);
    this.paused = false;
  }
  stop() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    this.context.onstatechange = null;
    this.cancelVoices();
    if (this.context.state !== "closed")
      void this.context.close().catch(() => {});
  }
}
