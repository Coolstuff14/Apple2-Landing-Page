class CozyAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled && !this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.enabled && this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    if (this.enabled) {
      this.playChime(523.25, 0.14);
    }
    return this.enabled;
  }

  playTone(freq, duration = 0.16, type = 'triangle', gainVal = 0.08, delay = 0) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playChime(base = 440, dur = 0.22) {
    this.playTone(base, dur, 'sine', 0.07, 0);
    this.playTone(base * 1.25, dur * 1.1, 'sine', 0.05, 0.06);
  }

  playTill() {
    this.playTone(150, 0.09, 'triangle', 0.08);
    this.playTone(115, 0.1, 'sine', 0.06, 0.03);
  }

  playPlant() {
    this.playTone(392, 0.12, 'sine', 0.06);
    this.playTone(493.88, 0.14, 'sine', 0.05, 0.05);
  }

  playWater() {
    this.playTone(587.33, 0.11, 'sine', 0.05);
    this.playTone(659.25, 0.12, 'sine', 0.04, 0.05);
    this.playTone(783.99, 0.14, 'sine', 0.03, 0.1);
  }

  playHarvest() {
    this.playTone(523.25, 0.14, 'triangle', 0.07, 0);
    this.playTone(659.25, 0.16, 'triangle', 0.07, 0.06);
    this.playTone(783.99, 0.2, 'sine', 0.06, 0.12);
  }

  playCoin() {
    this.playTone(880, 0.12, 'sine', 0.06, 0);
    this.playTone(1174.66, 0.22, 'sine', 0.07, 0.06);
  }

  playDawn() {
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((n, idx) => this.playTone(n, 0.35, 'sine', 0.055, idx * 0.09));
  }
}

export const audio = new CozyAudio();
