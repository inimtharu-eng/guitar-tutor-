import { Soundfont } from 'smplr';
import type { BeatTickEvent, GuitarTone, MetronomeSound } from '../types';

export interface EngineSettings {
  bpm: number;
  patternFrets: number[][];
  strumsPerBar: number;
  sound: MetronomeSound;
  guitarTone: GuitarTone;
  metronomeEnabled: boolean;
  strumEnabled: boolean;
  accentBeatOne: boolean;
  countInEnabled: boolean;
  targetCycles: number | null;
}

const GUITAR_SOUNDFONT_MAP: Record<GuitarTone, string> = {
  steel: 'acoustic_guitar_steel',
  nylon: 'acoustic_guitar_nylon',
  electric: 'electric_guitar_clean',
};

const OPEN_STRING_MIDI = [40, 45, 50, 55, 59, 64]; // E2, A2, D3, G3, B3, E4

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Synthesizes a realistic acoustic steel-string guitar pluck for a given MIDI note
 * using the Karplus-Strong physical waveguide algorithm with fractional-delay
 * interpolation and pluck-position comb shaping.
 */
function createPluckedStringBuffer(ctx: AudioContext, midi: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const durationSec = 1.65;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
  const data = buffer.getChannelData(0);

  const freq = midiToFreq(midi);
  // Compensate 0.5-sample group delay of the 2-point averaging lowpass filter
  const exactDelay = Math.max(2, sampleRate / freq - 0.5);
  const delayInt = Math.floor(exactDelay);
  const delayFrac = exactDelay - delayInt;

  // Deterministic PRNG for warm, consistent pick excitation
  let seed = (midi * 2654435761) >>> 0;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  // Initial noise burst smoothed with a soft pick lowpass + bridge pluck-position comb
  const excLen = delayInt + 2;
  const rawNoise = new Float32Array(excLen);
  let lp = 0;
  for (let i = 0; i < excLen; i += 1) {
    lp = 0.62 * lp + 0.38 * nextRand();
    rawNoise[i] = lp;
  }

  // Pick position ~20% along string length produces warm acoustic hollowness
  const pluckOffset = Math.max(1, Math.round(delayInt * 0.2));
  let mean = 0;
  for (let i = 0; i < excLen; i += 1) {
    const combed = i >= pluckOffset ? rawNoise[i] - 0.65 * rawNoise[i - pluckOffset] : rawNoise[i];
    data[i] = combed;
    mean += combed;
  }
  mean /= excLen;
  for (let i = 0; i < excLen; i += 1) {
    data[i] -= mean;
  }

  // Pitch-compensated damping so low bass strings and high treble strings decay naturally
  const pitchNorm = Math.max(0, Math.min(1, (midi - 40) / 30));
  const decay = 0.9964 - pitchNorm * 0.0024;
  const blend = 0.54; // slightly brighter steel-string averaging weight

  let prevDelayed = data[excLen - 1];
  for (let i = excLen; i < totalSamples; i += 1) {
    const idxA = i - delayInt;
    const idxB = idxA - 1;
    const delayed = data[idxA] * (1 - delayFrac) + data[idxB] * delayFrac;
    const filtered = (blend * delayed + (1 - blend) * prevDelayed) * decay;
    prevDelayed = delayed;
    data[i] = filtered;
  }

  // Normalize cleanly + soft fade-in/out to guarantee zero clicks
  let peak = 0;
  for (let i = 0; i < totalSamples; i += 1) {
    const abs = Math.abs(data[i]);
    if (abs > peak) peak = abs;
  }
  const norm = peak > 0.0001 ? 0.78 / peak : 1;
  const fadeIn = Math.min(Math.floor(sampleRate * 0.0025), totalSamples);
  const fadeOut = Math.min(Math.floor(sampleRate * 0.04), totalSamples);

  for (let i = 0; i < totalSamples; i += 1) {
    let env = 1;
    if (i < fadeIn) env = i / fadeIn;
    else if (i > totalSamples - fadeOut) env = (totalSamples - i) / fadeOut;
    data[i] = data[i] * norm * env;
  }

  return buffer;
}

/**
 * High-precision Web Audio lookahead metronome + Karplus-Strong acoustic guitar strummer.
 */
export class MetronomeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private guitarBus: BiquadFilterNode | null = null;
  private stringBufferCache: Map<number, AudioBuffer> = new Map();
  private soundfonts: Map<GuitarTone, Soundfont> = new Map();
  private readyTones: Set<GuitarTone> = new Set();
  private activeSoundfontTone: GuitarTone | null = null;
  private activeStrum: { gain: GainNode; level: number } | null = null;
  private activeStrumSources: Set<AudioBufferSourceNode> = new Set();

  private schedulerTimer: number | null = null;
  private uiTimers: Set<number> = new Set();

  private isRunning = false;
  private startToken = 0;
  private nextNoteTime = 0;

  private phase: 'count-in' | 'play' = 'play';
  private beatInBar = 1;
  private chordIndex = 0;
  private completedBars = 0;
  private completedCycles = 0;

  private settings: EngineSettings;
  private onTick: (event: BeatTickEvent) => void;
  private onTargetCyclesReached?: () => void;
  private reachedTarget = false;

  private readonly lookaheadMs = 25;
  private readonly scheduleAheadSec = 0.12;

  constructor(
    initialSettings: EngineSettings,
    onTick: (event: BeatTickEvent) => void,
    onTargetCyclesReached?: () => void
  ) {
    this.settings = { ...initialSettings };
    this.onTick = onTick;
    this.onTargetCyclesReached = onTargetCyclesReached;
  }

  private ensureGraph(): { ctx: AudioContext; out: GainNode; guitarOut: BiquadFilterNode } {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-10, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(4, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.92, this.ctx.currentTime);

      // Gentle acoustic guitar body warmth & high-end polish
      const bodyEq = this.ctx.createBiquadFilter();
      bodyEq.type = 'peaking';
      bodyEq.frequency.setValueAtTime(210, this.ctx.currentTime);
      bodyEq.Q.setValueAtTime(1.1, this.ctx.currentTime);
      bodyEq.gain.setValueAtTime(3.2, this.ctx.currentTime);

      const trebleSoft = this.ctx.createBiquadFilter();
      trebleSoft.type = 'lowpass';
      trebleSoft.frequency.setValueAtTime(4600, this.ctx.currentTime);

      bodyEq.connect(trebleSoft);
      trebleSoft.connect(this.masterGain);
      this.guitarBus = bodyEq;

      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);
    }

    // Begin loading real recorded guitar samples in the background (with instant Karplus-Strong fallback)
    this.ensureSoundfont(this.ctx, this.settings.guitarTone);

    return { ctx: this.ctx, out: this.masterGain!, guitarOut: this.guitarBus! };
  }

  private ensureSoundfont(ctx: AudioContext, tone: GuitarTone): Soundfont | null {
    const existing = this.soundfonts.get(tone);
    if (existing) return existing;

    try {
      const sf = Soundfont(ctx, {
        instrument: GUITAR_SOUNDFONT_MAP[tone],
        destination: this.masterGain ?? undefined,
        volume: 112,
      });
      this.soundfonts.set(tone, sf);
      void sf.ready
        .then(() => {
          this.readyTones.add(tone);
        })
        .catch(() => {
          // Offline or CDN blocked — keep Karplus-Strong fallback seamlessly
        });
      return sf;
    } catch {
      return null;
    }
  }

  private getStringBuffer(ctx: AudioContext, midi: number): AudioBuffer {
    const cached = this.stringBufferCache.get(midi);
    if (cached) return cached;
    const generated = createPluckedStringBuffer(ctx, midi);
    this.stringBufferCache.set(midi, generated);
    return generated;
  }

  public updateSettings(partial: Partial<EngineSettings>): void {
    const prevLen = this.settings.patternFrets.length;
    this.settings = { ...this.settings, ...partial };
    const nextLen = this.settings.patternFrets.length;
    if (nextLen !== prevLen && this.chordIndex >= nextLen) {
      this.chordIndex = 0;
    }
    if (partial.guitarTone && this.ctx) {
      this.ensureSoundfont(this.ctx, partial.guitarTone);
    }
  }

  public start(options?: {
    resetPosition?: boolean;
    startFromBars?: number;
    startFromCycles?: number;
    skipCountIn?: boolean;
  }): void {
    const { ctx } = this.ensureGraph();
    this.stopSchedulerOnly();
    this.startToken += 1;
    const token = this.startToken;

    // Pre-warm Karplus-Strong string buffers for the active pattern so beat 1 has zero jitter
    this.prewarmPatternBuffers(ctx);

    if (options?.resetPosition) {
      this.beatInBar = 1;
      this.chordIndex = 0;
      this.completedBars = options.startFromBars ?? 0;
      this.completedCycles = options.startFromCycles ?? 0;
    }
    this.reachedTarget = false;

    const useCountIn = this.settings.countInEnabled && !options?.skipCountIn;
    if (useCountIn) {
      this.phase = 'count-in';
      this.beatInBar = 1;
    } else {
      this.phase = 'play';
    }

    this.isRunning = true;

    const beginLoop = () => {
      if (!this.isRunning || token !== this.startToken || !this.ctx) return;
      this.nextNoteTime = this.ctx.currentTime + 0.045;
      this.scheduler();
      this.schedulerTimer = window.setInterval(() => this.scheduler(), this.lookaheadMs);
    };

    if (ctx.state === 'running') {
      beginLoop();
    } else {
      void ctx.resume().then(beginLoop);
    }
  }

  public pause(): void {
    this.startToken += 1;
    this.isRunning = false;
    this.stopSchedulerOnly();
    this.dampActiveStrumNow();
    this.beatInBar = 1;
  }

  public stopAndReset(): void {
    this.startToken += 1;
    this.isRunning = false;
    this.stopSchedulerOnly();
    this.dampActiveStrumNow();
    this.phase = 'play';
    this.beatInBar = 1;
    this.chordIndex = 0;
    this.completedBars = 0;
    this.completedCycles = 0;
  }

  public dispose(): void {
    this.stopAndReset();
    this.stringBufferCache.clear();
    for (const sf of this.soundfonts.values()) {
      try {
        sf.stop();
        sf.disconnect();
      } catch {
        // ignore cleanup errors
      }
    }
    this.soundfonts.clear();
    this.readyTones.clear();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
      this.guitarBus = null;
    }
  }

  private prewarmPatternBuffers(ctx: AudioContext): void {
    for (const frets of this.settings.patternFrets) {
      frets.forEach((fret, sIdx) => {
        if (fret >= 0) {
          this.getStringBuffer(ctx, OPEN_STRING_MIDI[sIdx] + fret);
        }
      });
    }
  }

  private dampActiveStrumNow(): void {
    if (this.activeSoundfontTone) {
      const sf = this.soundfonts.get(this.activeSoundfontTone);
      if (sf) {
        try {
          sf.stop();
        } catch {
          // ignore
        }
      }
      this.activeSoundfontTone = null;
    }

    if (!this.ctx || !this.activeStrum) return;
    const now = this.ctx.currentTime;
    const { gain, level } = this.activeStrum;
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, level), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
    } catch {
      // ignore audio scheduling edge cases
    }
    this.activeStrum = null;
  }

  private stopSchedulerOnly(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    for (const id of this.uiTimers) {
      window.clearTimeout(id);
    }
    this.uiTimers.clear();
  }

  private scheduler(): void {
    if (!this.isRunning || !this.ctx || this.reachedTarget) return;

    while (this.nextNoteTime < this.ctx.currentTime + this.scheduleAheadSec) {
      if (
        this.phase === 'play' &&
        this.settings.targetCycles !== null &&
        this.completedCycles >= this.settings.targetCycles
      ) {
        this.reachedTarget = true;
        const finishTime = this.nextNoteTime;
        this.scheduleStrumDampAt(finishTime);
        const finishDelayMs = Math.max(0, (finishTime - this.ctx.currentTime) * 1000);
        const timerId = window.setTimeout(() => {
          this.uiTimers.delete(timerId);
          if (this.isRunning) {
            this.isRunning = false;
            this.stopSchedulerOnly();
            this.onTargetCyclesReached?.();
          }
        }, finishDelayMs);
        this.uiTimers.add(timerId);
        return;
      }

      this.scheduleCurrentBeat(this.nextNoteTime);
      this.advanceBeat();
    }
  }

  private scheduleCurrentBeat(time: number): void {
    if (!this.ctx) return;

    const event: BeatTickEvent = {
      phase: this.phase,
      beatInBar: this.beatInBar,
      chordIndex: this.phase === 'count-in' ? 0 : this.chordIndex,
      isSwitchBeat: this.phase === 'play' && this.beatInBar > this.settings.strumsPerBar,
      completedBars: this.completedBars,
      completedCycles: this.completedCycles,
    };

    // 1. Metronome click (accent strictly on Beat 1 — steady tone on Beats 2, 3, and 4)
    if (this.settings.metronomeEnabled) {
      this.triggerMetronomeClick(time, event, this.settings.sound);
    }

    // 2. Acoustic guitar strum synced on strum beats; cleanly damp strings on the switch beat
    if (this.settings.strumEnabled && event.phase === 'play') {
      if (!event.isSwitchBeat) {
        const frets = this.settings.patternFrets[event.chordIndex];
        if (frets) {
          const isDownbeat = event.beatInBar === 1;
          this.scheduleGuitarStrum(time, frets, isDownbeat ? 0.68 : 0.52);
        }
      } else if (event.beatInBar === this.settings.strumsPerBar + 1) {
        // Lift fingers off fretboard cleanly on the first switch beat just like the video
        this.scheduleStrumDampAt(time);
      }
    }

    const delayMs = Math.max(0, (time - this.ctx.currentTime) * 1000);
    const timerId = window.setTimeout(() => {
      this.uiTimers.delete(timerId);
      if (this.isRunning) {
        this.onTick(event);
      }
    }, delayMs);
    this.uiTimers.add(timerId);
  }

  private advanceBeat(): void {
    const secondsPerBeat = 60.0 / Math.max(30, Math.min(220, this.settings.bpm));
    this.nextNoteTime += secondsPerBeat;

    if (this.phase === 'count-in') {
      if (this.beatInBar < 4) {
        this.beatInBar += 1;
      } else {
        this.phase = 'play';
        this.beatInBar = 1;
      }
      return;
    }

    const patternLen = Math.max(1, this.settings.patternFrets.length);
    if (this.beatInBar < 4) {
      this.beatInBar += 1;
    } else {
      this.beatInBar = 1;
      this.completedBars += 1;
      const nextChordIndex = (this.chordIndex + 1) % patternLen;
      if (nextChordIndex === 0) {
        this.completedCycles += 1;
      }
      this.chordIndex = nextChordIndex;
    }
  }

  private scheduleStrumDampAt(time: number): void {
    if (this.activeSoundfontTone) {
      const sf = this.soundfonts.get(this.activeSoundfontTone);
      if (sf) {
        try {
          sf.stop({ time });
        } catch {
          // ignore
        }
      }
      this.activeSoundfontTone = null;
    }

    if (!this.activeStrum) return;
    const { gain, level } = this.activeStrum;
    try {
      gain.gain.setValueAtTime(Math.max(0.0001, level), time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
    } catch {
      // ignore if already damped
    }
    this.activeStrum = null;
  }

  private scheduleGuitarStrum(
    time: number,
    frets: number[],
    strumVolume: number,
    staggerOverrideSec?: number,
    durationSec = 1.9
  ): void {
    if (!this.ctx || !this.guitarBus) return;
    const ctx = this.ctx;
    const secondsPerBeat = 60.0 / Math.max(30, Math.min(220, this.settings.bpm));
    const staggerSec =
      staggerOverrideSec ?? Math.min(0.022, Math.max(0.014, secondsPerBeat * 0.03));

    // Prefer real recorded guitar Soundfont samples once loaded
    const tone = this.settings.guitarTone;
    const sf = this.soundfonts.get(tone);
    if (sf && this.readyTones.has(tone)) {
      if (this.activeSoundfontTone) {
        const prevSf = this.soundfonts.get(this.activeSoundfontTone);
        if (prevSf) {
          try {
            prevSf.stop({ time });
          } catch {
            // ignore
          }
        }
      }
      this.activeSoundfontTone = tone;

      let order = 0;
      frets.forEach((fret, stringIdx) => {
        if (fret < 0) return;
        const midi = OPEN_STRING_MIDI[stringIdx] + fret;
        const startTime = time + order * staggerSec;
        order += 1;
        const velocity = Math.round(
          Math.max(40, Math.min(127, (88 + stringIdx * 3) * (strumVolume / 0.72)))
        );
        try {
          sf.start({
            note: midi,
            time: startTime,
            velocity,
            duration: durationSec,
            ampRelease: 0.25,
          });
        } catch {
          // ignore scheduling edge cases
        }
      });
      return;
    }

    // Fallback: Karplus-Strong acoustic waveguide synthesis while samples load or when offline
    if (this.activeStrum) {
      const { gain: oldGain, level: oldLevel } = this.activeStrum;
      try {
        oldGain.gain.setValueAtTime(Math.max(0.0001, oldLevel), time);
        oldGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.032);
      } catch {
        // ignore
      }
    }

    const strumGain = ctx.createGain();
    strumGain.gain.setValueAtTime(strumVolume, time);
    strumGain.connect(this.guitarBus);
    this.activeStrum = { gain: strumGain, level: strumVolume };

    const activeCount = frets.filter((f) => f >= 0).length || 1;
    const perStringGain = 1 / Math.sqrt(activeCount);

    let order = 0;
    frets.forEach((fret, stringIdx) => {
      if (fret < 0) return;
      const midi = OPEN_STRING_MIDI[stringIdx] + fret;
      const buffer = this.getStringBuffer(ctx, midi);
      const startTime = time + order * staggerSec;
      order += 1;

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const sGain = ctx.createGain();
      const stringBalance = stringIdx <= 1 ? 1.05 : 0.96;
      sGain.gain.setValueAtTime(perStringGain * stringBalance, startTime);

      source.connect(sGain);
      sGain.connect(strumGain);

      this.activeStrumSources.add(source);
      source.onended = () => {
        this.activeStrumSources.delete(source);
      };

      source.start(startTime);
    });
  }

  /**
   * Metronome click synthesis:
   * Tone change happens ONLY on Beat 1 (the starting note of each bar),
   * while Beats 2, 3, and 4 all share the exact same steady beat tone.
   */
  private triggerMetronomeClick(
    time: number,
    event: BeatTickEvent,
    sound: MetronomeSound
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const out = this.masterGain;

    const isCountIn = event.phase === 'count-in';
    const isStartingBeat = event.beatInBar === 1 && this.settings.accentBeatOne;
    const countInScale = isCountIn ? 0.8 : 1;

    if (sound === 'woodblock') {
      const baseFreq = isStartingBeat ? 1140 : 760;
      const peak = (isStartingBeat ? 0.85 : 0.62) * countInScale;

      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'sine';
      bodyOsc.frequency.setValueAtTime(baseFreq * 1.06, time);
      bodyOsc.frequency.exponentialRampToValueAtTime(baseFreq, time + 0.015);
      bodyGain.gain.setValueAtTime(0.0001, time);
      bodyGain.gain.linearRampToValueAtTime(peak, time + 0.002);
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.068);
      bodyOsc.connect(bodyGain);
      bodyGain.connect(out);
      bodyOsc.start(time);
      bodyOsc.stop(time + 0.075);

      const knockOsc = ctx.createOscillator();
      const knockGain = ctx.createGain();
      knockOsc.type = 'triangle';
      knockOsc.frequency.setValueAtTime(baseFreq * 2.55, time);
      knockGain.gain.setValueAtTime(0.0001, time);
      knockGain.gain.linearRampToValueAtTime(peak * 0.32, time + 0.0015);
      knockGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.024);
      knockOsc.connect(knockGain);
      knockGain.connect(out);
      knockOsc.start(time);
      knockOsc.stop(time + 0.03);
      return;
    }

    if (sound === 'click') {
      const freq = isStartingBeat ? 1760 : 1100;
      const peak = (isStartingBeat ? 0.8 : 0.58) * countInScale;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.5, time + 0.024);

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(peak, time + 0.001);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.028);

      osc.connect(gain);
      gain.connect(out);
      osc.start(time);
      osc.stop(time + 0.034);
      return;
    }

    // 'soft' sine ping
    const freq = isStartingBeat ? 880 : 587.33;
    const peak = (isStartingBeat ? 0.7 : 0.48) * countInScale;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.09);

    osc.connect(gain);
    gain.connect(out);
    osc.start(time);
    osc.stop(time + 0.1);
  }

  /** Plays a realistic acoustic guitar strum preview for a single chord */
  public playChordPreview(frets: number[]): void {
    const { ctx } = this.ensureGraph();
    const triggerStrum = () => {
      this.scheduleGuitarStrum(ctx.currentTime + 0.015, frets, 0.72, 0.022, 2.1);
    };

    if (ctx.state === 'running') {
      triggerStrum();
    } else {
      void ctx.resume().then(triggerStrum);
    }
  }

  /** Plays each unmuted string of a chord one by one so beginners can hear every note clearly */
  public playChordArpeggio(frets: number[]): void {
    const { ctx } = this.ensureGraph();
    const triggerArp = () => {
      this.scheduleGuitarStrum(ctx.currentTime + 0.015, frets, 0.72, 0.22, 2.4);
    };

    if (ctx.state === 'running') {
      triggerArp();
    } else {
      void ctx.resume().then(triggerArp);
    }
  }

  /** Plays a single acoustic guitar string (0 = Low E .. 5 = High e) for tuning & Day-0 learning */
  public playSingleString(stringIndex: number, fret = 0): void {
    const frets = [-1, -1, -1, -1, -1, -1];
    if (stringIndex >= 0 && stringIndex < 6) {
      frets[stringIndex] = fret;
    }
    this.playChordPreview(frets);
  }

  /** Plays a single accented Beat-1 sample click when switching metronome tone */
  public playSampleClick(soundOverride?: MetronomeSound): void {
    if (!this.settings.metronomeEnabled) return;
    const { ctx } = this.ensureGraph();
    const sound = soundOverride ?? this.settings.sound;

    const triggerSample = () => {
      this.triggerMetronomeClick(
        ctx.currentTime + 0.015,
        {
          phase: 'play',
          beatInBar: 1,
          chordIndex: 0,
          isSwitchBeat: false,
          completedBars: 0,
          completedCycles: 0,
        },
        sound
      );
    };

    if (ctx.state === 'running') {
      triggerSample();
    } else {
      void ctx.resume().then(triggerSample);
    }
  }

  public playGoalCompleteFanfare(): void {
    const { ctx, out } = this.ensureGraph();
    const triggerFanfare = () => {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const now = ctx.currentTime + 0.03;

      notes.forEach((freq, idx) => {
        const start = now + idx * 0.095;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.3, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + (idx === 3 ? 0.55 : 0.24));

        osc.connect(gain);
        gain.connect(out);
        osc.start(start);
        osc.stop(start + 0.6);
      });
    };

    if (ctx.state === 'running') {
      triggerFanfare();
    } else {
      void ctx.resume().then(triggerFanfare);
    }
  }
}
