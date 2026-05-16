export class SoundEngine {
  constructor() {
    this.enabled = true;
    this.context = null;
    this.master = null;
  }

  resume() {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0.2;
      this.master.connect(this.context.destination);
    }
    if (this.context.state === "suspended") this.context.resume();
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (enabled) this.resume();
  }

  play(type) {
    if (!this.enabled) return;
    this.resume();
    const now = this.context.currentTime;
    const gain = this.context.createGain();
    const osc = this.context.createOscillator();
    const filter = this.context.createBiquadFilter();

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(type === "heart" ? 900 : 1600, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(type === "torii" ? 0.42 : 0.25, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (type === "torii" ? 1.4 : 0.55));

    osc.type = type === "circle" ? "sawtooth" : "sine";
    osc.frequency.setValueAtTime(type === "heart" ? 220 : type === "circle" ? 520 : 88, now);
    osc.frequency.exponentialRampToValueAtTime(type === "heart" ? 440 : type === "circle" ? 880 : 176, now + 0.3);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + (type === "torii" ? 1.45 : 0.6));
  }
}
