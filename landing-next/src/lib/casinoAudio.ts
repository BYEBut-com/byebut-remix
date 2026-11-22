/**
 * casinoAudio — motor de sonido WebAudio 100% sintetizado (sin assets).
 *
 * Todos los efectos se generan con osciladores y buffers de ruido:
 * cero archivos, ~4KB de código. El AudioContext se crea de forma
 * lazy en el primer gesto del usuario (política de autoplay).
 */

class CasinoAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;
  private riserNodes: { osc: OscillatorNode; gain: GainNode }[] = [];

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.15;
    this.master.connect(this.ctx.destination);
    return this.ctx;
  }

  resume() {
    const ctx = this.ensure();
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.15, this.ctx.currentTime, 0.02);
    }
  }

  get isMuted() {
    return this.muted;
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'sine',
    gain = 0.5,
    when = 0,
    sweepTo?: number
  ) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (sweepTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, sweepTo), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  private noise(
    dur: number,
    filterFreq: number,
    gain = 0.4,
    when = 0,
    type: BiquadFilterType = 'lowpass'
  ) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur);
  }

  /** UI click genérico. */
  click() {
    this.tone(1400, 0.05, 'square', 0.15);
  }

  /** Whoosh de inicio de giro / lanzamiento. */
  spin() {
    this.noise(0.35, 1200, 0.25, 0, 'bandpass');
    this.tone(220, 0.3, 'sawtooth', 0.12, 0, 440);
  }

  /** Fichas sobre la mesa: clic metálico + thock grave. */
  chipPlace() {
    this.tone(1900, 0.045, 'square', 0.2);
    this.noise(0.045, 5200, 0.18, 0, 'highpass');
    this.tone(720, 0.07, 'triangle', 0.18, 0.012);
  }

  /** Volteo de carta: whoosh suave con attack corto. */
  cardFlip() {
    this.noise(0.13, 2600, 0.22, 0, 'bandpass');
    this.tone(480, 0.08, 'sine', 0.1, 0.02, 840);
  }

  /** Campana "no more bets": dos toques + cola grave. */
  noMoreBets() {
    this.tone(660, 0.15, 'square', 0.2);
    this.tone(660, 0.15, 'square', 0.2, 0.24);
    this.tone(330, 0.32, 'triangle', 0.14, 0.06);
  }

  /** Tres blips ascendentes: "apuntando" antes de lanzar (dado/ruleta). */
  aim() {
    this.tone(420, 0.07, 'square', 0.14);
    this.tone(640, 0.07, 'square', 0.14, 0.09);
    this.tone(960, 0.11, 'square', 0.14, 0.18);
  }

  /** Tick seco de cuenta regresiva / giro de bolilla. */
  countTick(step = 0) {
    this.tone(1300 - step * 60, 0.04, 'square', 0.12);
  }

  /** Tick rápido de rodillos en movimiento (~cada 120ms durante el spin). */
  reelTick(i = 0) {
    this.tone(1800 - (i % 4) * 120, 0.03, 'square', 0.06);
  }

  /** Tick del count-up de premio — arpegio que "acelera" (efecto Starburst). */
  winTick(step = 0) {
    const f = 700 + (step % 8) * 90;
    this.tone(f, 0.05, 'triangle', 0.16);
    this.tone(f * 1.5, 0.04, 'sine', 0.1);
  }

  /** Tick metálico por rodillo al aterrizar (índice baja el tono). */
  reelStop(i = 0) {
    const f = 900 - i * 90;
    this.tone(f, 0.09, 'triangle', 0.35);
    this.tone(f * 2, 0.06, 'sine', 0.15);
    this.noise(0.05, 4000, 0.15, 0, 'highpass');
  }

  /** Near-miss: tono ascendente tenso (anticipación de bonus). */
  anticipation() {
    this.tone(300, 1.4, 'sawtooth', 0.1, 0, 900);
    this.tone(150, 1.4, 'square', 0.06, 0, 450);
  }

  /** Arpegio de premio chico. */
  winSmall() {
    [523, 659, 784].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.3, i * 0.08));
  }

  /** Arpegio de premio grande. */
  winBig() {
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.32, i * 0.09));
    this.noise(0.5, 6000, 0.1, 0.3, 'highpass');
  }

  /** Fanfarria de jackpot. */
  jackpot() {
    const seq = [523, 659, 784, 1047, 784, 1047, 1319, 1568];
    seq.forEach((f, i) => {
      this.tone(f, 0.25, 'square', 0.18, i * 0.11);
      this.tone(f / 2, 0.25, 'triangle', 0.2, i * 0.11);
    });
    this.noise(0.8, 5000, 0.15, 0.2, 'highpass');
  }

  /** Tensión del crash: loop de tono ascendente mientras vuela. */
  crashRiserStart() {
    this.crashRiserStop();
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(200, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1400, ctx.currentTime + 2.4);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 2.5);
    osc.connect(g).connect(this.master);
    osc.start();
    osc.stop(ctx.currentTime + 2.6);
    this.riserNodes.push({ osc, gain: g });
  }

  crashRiserStop() {
    for (const n of this.riserNodes) {
      try {
        n.osc.stop();
      } catch {
        /* ya detenido */
      }
    }
    this.riserNodes = [];
  }

  /** Explosión del crash. */
  crashBust() {
    this.crashRiserStop();
    this.noise(0.7, 900, 0.5);
    this.tone(160, 0.6, 'sawtooth', 0.25, 0, 40);
  }

  /** Cashout exitoso del crash. */
  cashout() {
    this.tone(880, 0.12, 'square', 0.25);
    this.tone(1320, 0.2, 'square', 0.25, 0.1);
    this.tone(1760, 0.3, 'triangle', 0.2, 0.2);
  }

  /** Tick de ruleta por número nuevo en historial. */
  rouletteTick() {
    this.tone(1100, 0.06, 'square', 0.18);
    this.tone(550, 0.08, 'triangle', 0.15, 0.03);
  }
}

export const casinoAudio = new CasinoAudio();
