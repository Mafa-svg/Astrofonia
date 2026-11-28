class Sonifier {
  constructor() {
    this.ctx = null; this.master = null; this.analyser = null; this.buf = null;
    this.volume = 0.75;
    this.layers = { muon: true, electron: true, photon: true };
    this.fired = new Set();
  }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume * 0.42;
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.buf = new Uint8Array(this.analyser.fftSize);
      this.master.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  waveData() {
    if (!this.analyser) return null;
    this.analyser.getByteTimeDomainData(this.buf);
    return this.buf;
  }
  setVolume(v) {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v * 0.42, this.ctx.currentTime, 0.03);
  }
  map(p) {
    const logE = Math.log10(Math.max(0.1, Math.min(1000, p.energyGeV)) + 1);
    const cfg = p.species === 'muon'
      ? { base: 105, wave: 'sine', dur: 0.38 }
      : p.species === 'electron'
      ? { base: 270, wave: 'triangle', dur: 0.21 }
      : { base: 610, wave: 'sine', dur: 0.14 };
    return {
      freq: cfg.base * Math.pow(2, logE / 2.2),
      gain: Math.min(0.28, 0.05 + (logE / 3.0) * 0.20),
      pan: Math.max(-1, Math.min(1, p.x / 250)),
      wave: cfg.wave, dur: cfg.dur
    };
  }
  trigger(p, delay = 0) {
    if (!this.layers[p.species]) return;
    this.ensure();
    const now = this.ctx.currentTime + delay;
    const m = this.map(p);
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    const pan = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;

    osc.type = m.wave;
    osc.frequency.setValueAtTime(m.freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(55, m.freq * 0.92), now + m.dur);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(p.species === 'photon' ? 3600 : 1800, now);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(m.gain, now + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, now + m.dur);

    osc.connect(flt); flt.connect(env);
    if (pan) { pan.pan.setValueAtTime(m.pan, now); env.connect(pan); pan.connect(this.master); }
    else { env.connect(this.master); }
    osc.start(now); osc.stop(now + m.dur + 0.03);
  }
  sync(ev, t) {
    for (const p of ev.particles) {
      if (p.playAt <= t && !this.fired.has(p.id)) { this.fired.add(p.id); this.trigger(p, 0); }
    }
  }
  playLab({ species, energyGeV, xMeters, spreadNs }) {
    this.ensure();
    const prev = this.layers[species]; this.layers[species] = true;
    const dt = (spreadNs / 100) * 0.34;
    for (let i = 0; i < 3; i++) this.trigger({ species, energyGeV: energyGeV * (1 - i * 0.1), x: xMeters }, i * dt);
    this.layers[species] = prev;
  }
}
window.Sonifier = Sonifier;
