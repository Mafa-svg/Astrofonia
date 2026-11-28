class Sonifier {
  constructor() {
    this.ctx = null; this.master = null; this.analyser = null; this.buf = null;
    this.volume = 0.8;
    // Escala pentatónica MIDI (2 octavas desde C3 = 48 hasta C5 = 72)
    this.scaleMidi = [48, 50, 52, 55, 57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];
    this.noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume * 0.45;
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
  midiToName(midi) {
    const note = this.noteNames[midi % 12];
    const oct = Math.floor(midi / 12) - 1;
    return `${note}${oct}`;
  }
  map({ component, altitudeNorm, energyNorm, lifeNorm, pan }) {
    // 1. Instrumento por componente (μ, EM, hd)
    const cfg = component === 'mu'
      ? { wave: 'sine', cutoff: 1400, octShift: -12 }
      : component === 'em'
      ? { wave: 'triangle', cutoff: 3200, octShift: 0 }
      : { wave: 'sawtooth', cutoff: 1900, octShift: -5 };

    // 2. Altura (Altitud Z -> Nota MIDI cuantizada a escala)
    const idx = Math.max(0, Math.min(this.scaleMidi.length - 1, Math.round(altitudeNorm * (this.scaleMidi.length - 1))));
    const midi = Math.max(36, Math.min(96, this.scaleMidi[idx] + cfg.octShift));
    const freq = 440 * Math.pow(2, (midi - 69) / 12);

    // 3. Intensidad (escala log 10% a 100%, -20 dB a 0 dB, curva exponencial 1.3)
    const curved = Math.pow(Math.max(0, Math.min(1, energyNorm)), 1.3);
    const gain = 0.1 + 0.9 * curved; // 0.1 (-20 dB) a 1.0 (0 dB)
    const db = 20 * Math.log10(gain);

    // 4. Duración (escala log de 0.06 s a 2.5 s a velocidad 1x)
    const dur = 0.06 * Math.pow(2.5 / 0.06, Math.max(0, Math.min(1, lifeNorm)));

    return {
      midi,
      noteName: this.midiToName(midi),
      freq,
      gain,
      volPct: Math.round(gain * 100),
      db,
      dur,
      pan: Math.max(-1, Math.min(1, pan)),
      wave: cfg.wave,
      cutoff: cfg.cutoff
    };
  }
  playLab(state) {
    this.ensure();
    const now = this.ctx.currentTime;
    const m = this.map(state);
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;

    osc.type = m.wave;
    osc.frequency.setValueAtTime(m.freq, now);
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(m.cutoff, now);

    const attack = Math.min(0.025, m.dur * 0.2);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(m.gain * 0.65, now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, now + m.dur);

    osc.connect(flt);
    flt.connect(env);
    if (panner) {
      panner.pan.setValueAtTime(m.pan, now);
      env.connect(panner);
      panner.connect(this.master);
    } else {
      env.connect(this.master);
    }

    osc.start(now);
    osc.stop(now + m.dur + 0.04);
  }
}
window.Sonifier = Sonifier;
