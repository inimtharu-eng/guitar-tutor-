import type { ChordDefinition, MicEvaluationSummary } from '../types';

const OPEN_STRING_MIDI = [40, 45, 50, 55, 59, 64]; // E2, A2, D3, G3, B3, E4

export interface LiveChordFeedback {
  status: 'silent' | 'clean' | 'almost' | 'check';
  clarity: number;
  rms: number;
  chordSymbol: string;
  hint: string;
}

/**
 * Converts a chord's 6-string fret array into unique pitch classes (0=C .. 11=B).
 */
export function chordFretsToPitchClasses(frets: number[]): number[] {
  const classes = new Set<number>();
  frets.forEach((fret, stringIdx) => {
    if (fret >= 0 && stringIdx < OPEN_STRING_MIDI.length) {
      const midi = OPEN_STRING_MIDI[stringIdx] + fret;
      classes.add(((midi % 12) + 12) % 12);
    }
  });
  return Array.from(classes);
}

/**
 * Builds a normalized 12-bin Pitch-Class Profile (Chromagram) from linear FFT magnitudes.
 */
export function computeChromagram(
  magnitudes: Float32Array,
  sampleRate: number,
  fftSize: number
): Float32Array {
  const chroma = new Float32Array(12);
  const binHz = sampleRate / fftSize;
  const minBin = Math.max(1, Math.floor(72 / binHz));
  const maxBin = Math.min(magnitudes.length - 1, Math.ceil(1450 / binHz));

  for (let i = minBin; i <= maxBin; i += 1) {
    const mag = magnitudes[i];
    if (mag <= 0.0005) continue;
    const freq = i * binHz;
    const midiFloat = 69 + 12 * Math.log2(freq / 440);
    const nearestMidi = Math.round(midiFloat);
    const pitchClass = ((nearestMidi % 12) + 12) % 12;
    // Slight weighting toward guitar fundamental & 2nd harmonic region (80-650 Hz)
    const rangeWeight = freq <= 650 ? 1.15 : 0.75;
    chroma[pitchClass] += mag * mag * rangeWeight;
  }

  let total = 0;
  for (let i = 0; i < 12; i += 1) total += chroma[i];
  if (total > 0) {
    for (let i = 0; i < 12; i += 1) chroma[i] /= total;
  }

  return chroma;
}

/**
 * Evaluates how well a live 12-bin chromagram matches an expected guitar chord's notes.
 * Returns a 0..100 clarity score.
 */
export function scoreChordMatch(
  chroma: Float32Array,
  targetFrets: number[]
): { clarity: number; matchedNotes: number; totalTargetNotes: number } {
  const targetClasses = chordFretsToPitchClasses(targetFrets);
  if (targetClasses.length === 0) {
    return { clarity: 0, matchedNotes: 0, totalTargetNotes: 0 };
  }

  const targetVec = new Float32Array(12);
  for (const pc of targetClasses) {
    targetVec[pc] = 1;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;
  let inChordEnergy = 0;
  let totalEnergy = 0;
  let matchedNotes = 0;

  for (let i = 0; i < 12; i += 1) {
    const v = chroma[i];
    totalEnergy += v;
    dot += v * targetVec[i];
    normA += v * v;
    normB += targetVec[i] * targetVec[i];
    if (targetVec[i] > 0) {
      inChordEnergy += v;
      if (v >= 0.08) matchedNotes += 1;
    }
  }

  if (totalEnergy <= 0 || normA <= 0 || normB <= 0) {
    return { clarity: 0, matchedNotes: 0, totalTargetNotes: targetClasses.length };
  }

  const cosine = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  const energyRatio = inChordEnergy / totalEnergy;
  const coverage = matchedNotes / targetClasses.length;

  // Blend in-chord energy, cosine alignment, and note coverage for forgiving yet accurate beginner feedback
  const rawScore = energyRatio * 0.5 + cosine * 0.32 + coverage * 0.18;
  const clarity = Math.max(0, Math.min(100, Math.round(rawScore * 112)));

  return { clarity, matchedNotes, totalTargetNotes: targetClasses.length };
}

export class LiveChordListener {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private timeBuf: Float32Array<ArrayBuffer> | null = null;
  private freqByteBuf: Uint8Array<ArrayBuffer> | null = null;
  private freqLinearBuf: Float32Array | null = null;
  private timerId: number | null = null;

  private activeChord: ChordDefinition | null = null;
  private activeBarKey = '';
  private isSessionActive = false;

  private barPeakScores: Map<string, { chordId: string; peak: number }> = new Map();

  public setTargetChord(chord: ChordDefinition, barKey: string, isSessionActive: boolean): void {
    this.activeChord = chord;
    this.activeBarKey = barKey;
    this.isSessionActive = isSessionActive;
    if (isSessionActive && !this.barPeakScores.has(barKey)) {
      this.barPeakScores.set(barKey, { chordId: chord.id, peak: 0 });
    }
  }

  public resetSessionStats(): void {
    this.barPeakScores.clear();
  }

  public getSessionSummary(): MicEvaluationSummary {
    const entries = Array.from(this.barPeakScores.values()).filter((e) => e.peak > 0);
    if (entries.length === 0) {
      return {
        enabled: this.stream !== null,
        averageClarity: 0,
        cleanBars: 0,
        totalBars: 0,
        perChordClarity: {},
      };
    }

    const perChordBuckets: Record<string, number[]> = {};
    let totalScore = 0;
    let cleanBars = 0;

    for (const item of entries) {
      totalScore += item.peak;
      if (item.peak >= 72) cleanBars += 1;
      if (!perChordBuckets[item.chordId]) {
        perChordBuckets[item.chordId] = [];
      }
      perChordBuckets[item.chordId].push(item.peak);
    }

    const perChordClarity: Record<string, number> = {};
    for (const [chordId, scores] of Object.entries(perChordBuckets)) {
      const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
      perChordClarity[chordId] = Math.round(avg);
    }

    return {
      enabled: true,
      averageClarity: Math.round(totalScore / entries.length),
      cleanBars,
      totalBars: entries.length,
      perChordClarity,
    };
  }

  public async start(
    onFeedback: (feedback: LiveChordFeedback) => void,
    onError: (message: string) => void
  ): Promise<boolean> {
    this.stop();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onError('Microphone listening is not supported in this browser.');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0.55;
      source.connect(analyser);

      this.stream = stream;
      this.ctx = ctx;
      this.analyser = analyser;
      this.timeBuf = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      this.freqByteBuf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.freqLinearBuf = new Float32Array(analyser.frequencyBinCount);

      this.timerId = window.setInterval(() => {
        if (
          !this.analyser ||
          !this.timeBuf ||
          !this.freqByteBuf ||
          !this.freqLinearBuf ||
          !this.ctx ||
          !this.activeChord
        ) {
          return;
        }

        this.analyser.getFloatTimeDomainData(this.timeBuf);
        let sumSq = 0;
        for (let i = 0; i < this.timeBuf.length; i += 1) {
          sumSq += this.timeBuf[i] * this.timeBuf[i];
        }
        const rms = Math.sqrt(sumSq / this.timeBuf.length);

        if (rms < 0.012) {
          onFeedback({
            status: 'silent',
            clarity: 0,
            rms,
            chordSymbol: this.activeChord.symbol,
            hint: `Listening for ${this.activeChord.symbol}…`,
          });
          return;
        }

        this.analyser.getByteFrequencyData(this.freqByteBuf);
        for (let i = 0; i < this.freqByteBuf.length; i += 1) {
          const norm = this.freqByteBuf[i] / 255;
          this.freqLinearBuf[i] = norm * norm;
        }

        const chroma = computeChromagram(
          this.freqLinearBuf,
          this.ctx.sampleRate,
          this.analyser.fftSize
        );
        const match = scoreChordMatch(chroma, this.activeChord.frets);

        if (this.isSessionActive && this.activeBarKey) {
          const prev = this.barPeakScores.get(this.activeBarKey);
          if (!prev || match.clarity > prev.peak) {
            this.barPeakScores.set(this.activeBarKey, {
              chordId: this.activeChord.id,
              peak: match.clarity,
            });
          }
        }

        if (match.clarity >= 72) {
          onFeedback({
            status: 'clean',
            clarity: match.clarity,
            rms,
            chordSymbol: this.activeChord.symbol,
            hint: `Clean ${this.activeChord.symbol}!`,
          });
        } else if (match.clarity >= 50) {
          onFeedback({
            status: 'almost',
            clarity: match.clarity,
            rms,
            chordSymbol: this.activeChord.symbol,
            hint: `Almost ${this.activeChord.symbol} — arch fingertips`,
          });
        } else {
          onFeedback({
            status: 'check',
            clarity: match.clarity,
            rms,
            chordSymbol: this.activeChord.symbol,
            hint: `Check ${this.activeChord.symbol} finger shape`,
          });
        }
      }, 95);

      return true;
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone permission denied. Allow microphone access in your browser bar to enable Live Listen.'
          : 'Could not start microphone listener.';
      onError(msg);
      return false;
    }
  }

  public stop(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.analyser = null;
    this.timeBuf = null;
    this.freqByteBuf = null;
    this.freqLinearBuf = null;
  }
}
