// Original “After Hours Ascent”, A minor, 100 BPM. Eight compatible synth stems.
export class FloorAudio {
  context = new AudioContext();
  master = this.context.createGain();
  layers = 0;
  muted = false;
  private timer = 0;
  private beat = 0;
  private next = 0;
  private stopped = false;
  constructor() {
    this.master.gain.value = 0.55;
    this.master.connect(this.context.destination);
  }
  note(
    at: number,
    hz: number,
    length = 0.16,
    type: OscillatorType = "sine",
    volume = 0.12,
  ) {
    if (this.stopped) return;
    const o = this.context.createOscillator(),
      g = this.context.createGain();
    o.type = type;
    o.frequency.value = hz;
    o.connect(g);
    g.connect(this.master);
    g.gain.setValueAtTime(0.001, at);
    g.gain.linearRampToValueAtTime(volume, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, at + length);
    o.start(at);
    o.stop(at + length + 0.02);
  }
  cue(pad: number, at: number) {
    this.note(at, pad ? 659.25 : 440, 0.21, pad ? "sine" : "triangle", 0.24);
  }
  count(at: number) {
    this.note(at, 880, 0.07, "sine", 0.1);
  }
  async start() {
    await this.context.resume();
    if (this.timer) return;
    this.next = this.context.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 60);
  }
  private schedule() {
    if (this.context.state !== "running") return;
    while (this.next < this.context.currentTime + 0.18) {
      const b = this.beat % 8,
        t = this.next,
        scale = [220, 261.63, 329.63, 392];
      for (let l = 0; l < this.layers; l++) {
        if (l === 0) this.note(t, 110, 0.12, "sine", 0.06);
        if (l === 1 && b % 2 === 0)
          this.note(t, scale[(b / 2) % 4] * 2, 0.3, "sawtooth", 0.025);
        if (l === 2 && b % 4 === 0)
          this.note(t, 110 + (b ? 20.81 : 0), 1.7, "triangle", 0.06);
        if (l === 3 && b % 2 === 0)
          for (const f of [220, 261.63, 329.63])
            this.note(t, f, 0.55, "triangle", 0.022);
        if (l === 4) this.note(t + 0.3, scale[b % 4] * 2, 0.24, "sine", 0.045);
        if (l === 5 && b % 2)
          this.note(t, scale[b % 4], 0.09, "sawtooth", 0.035);
        if (l === 6) {
          this.note(t, b % 2 ? 150 : 55, 0.1, "triangle", 0.12);
          this.note(t + 0.3, 4000, 0.035, "square", 0.012);
        }
        if (l === 7)
          this.note(
            t,
            scale[[0, 2, 3, 2, 1, 2, 1, 0][b]] * 2,
            0.42,
            "sine",
            0.09,
          );
      }
      this.next += 0.6;
      this.beat++;
    }
  }
  setLayers(n: number) {
    this.layers = n;
  }
  mute(value: boolean) {
    this.muted = value;
    this.master.gain.setTargetAtTime(
      value ? 0 : 0.55,
      this.context.currentTime,
      0.02,
    );
  }
  lift() {
    this.note(this.context.currentTime + 0.01, 220, 0.2, "triangle", 0.1);
    this.note(this.context.currentTime + 0.18, 440, 0.3, "sine", 0.1);
  }
  resolve() {
    for (const f of [220, 261.63, 329.63, 440])
      this.note(this.context.currentTime + 0.02, f, 1.5, "sine", 0.1);
  }
  async suspend() {
    await this.context.suspend();
  }
  async resume() {
    await this.context.resume();
    this.next = this.context.currentTime + 0.1;
  }
  stop() {
    this.stopped = true;
    clearInterval(this.timer);
    void this.context.close();
  }
}
