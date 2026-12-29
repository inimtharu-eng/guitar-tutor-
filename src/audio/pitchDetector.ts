import { GUITAR_STRINGS } from '../data/curriculum';
import type { GuitarStringInfo } from '../types';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export interface PitchDetection {
  frequency: number;
  clarity: number;
  rms: number;
}

export interface GuitarTunerReading {
  frequency: number;
  detectedNote: string;
  targetString: GuitarStringInfo;
  centsOffset: number;
  isInTune: boolean;
  direction: 'flat' | 'in-tune' | 'sharp';
  rms: number;
  clarity: number;
}

/**
 * Pure YIN fundamental pitch detector optimized for guitar range (65 Hz – 420 Hz).
 */
export function detectPitchYIN(
  samples: Float32Array,
  sampleRate: number,
  minFreq = 65,
  maxFreq = 420
): PitchDetection | null {
  const n = samples.length;
  let sumSq = 0;
  for (let i = 0; i < n; i += 1) {
    sumSq += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sumSq / n);
  if (rms < 0.008) {
    return null;
  }

  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxTau = Math.min(Math.floor(n / 2) - 1, Math.ceil(sampleRate / minFreq));
  if (maxTau <= minTau) return null;

  const diff = new Float32Array(maxTau + 1);
  const cmndf = new Float32Array(maxTau + 1);
  cmndf[0] = 1;

  let runningSum = 0;
  const halfLen = Math.floor(n / 2);

  for (let tau = 1; tau <= maxTau; tau += 1) {
    let sum = 0;
    for (let i = 0; i < halfLen; i += 1) {
      const delta = samples[i] - samples[i + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
    runningSum += sum;
    cmndf[tau] = runningSum > 0 ? (sum * tau) / runningSum : 1;
  }

  // Find first local minimum below strict threshold, or fallback to best minimum < 0.25
  const threshold = 0.16;
  let bestTau = -1;
  for (let tau = minTau; tau < maxTau; tau += 1) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 < maxTau && cmndf[tau + 1] < cmndf[tau]) {
        tau += 1;
      }
      bestTau = tau;
      break;
    }
  }

  if (bestTau === -1) {
    let minVal = 0.25;
    for (let tau = minTau; tau <= maxTau; tau += 1) {
      if (cmndf[tau] < minVal) {
        minVal = cmndf[tau];
        bestTau = tau;
      }
    }
  }

  if (bestTau === -1) return null;

  // Parabolic interpolation for sub-sample accuracy
  let betterTau = bestTau;
  if (bestTau > minTau && bestTau < maxTau) {
    const s0 = cmndf[bestTau - 1];
    const s1 = cmndf[bestTau];
    const s2 = cmndf[bestTau + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-6) {
      betterTau = bestTau + (s2 - s0) / denom;
    }
  }

  const frequency = sampleRate / betterTau;
  if (frequency < minFreq || frequency > maxFreq) return null;

  const clarity = Math.max(0, Math.min(1, 1 - cmndf[bestTau]));
  return { frequency, clarity, rms };
}

export function frequencyToNoteName(frequency: number): string {
  const midi = Math.round(69 + 12 * Math.log2(frequency / 440));
  const note = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${note}${octave}`;
}

export function analyzeGuitarPitch(
  frequency: number,
  rms: number,
  clarity: number,
  lockedStringIndex?: number | null
): GuitarTunerReading {
  let targetString = GUITAR_STRINGS[0];

  if (
    typeof lockedStringIndex === 'number' &&
    lockedStringIndex >= 0 &&
    lockedStringIndex < GUITAR_STRINGS.length
  ) {
    targetString = GUITAR_STRINGS[lockedStringIndex];
  } else {
    let smallestCents = Infinity;
    for (const s of GUITAR_STRINGS) {
      const cents = Math.abs(1200 * Math.log2(frequency / s.frequency));
      if (cents < smallestCents) {
        smallestCents = cents;
        targetString = s;
      }
    }
  }

  const rawCents = 1200 * Math.log2(frequency / targetString.frequency);
  const centsOffset = Math.max(-50, Math.min(50, Math.round(rawCents)));
  const isInTune = Math.abs(rawCents) <= 6;
  const direction: GuitarTunerReading['direction'] = isInTune
    ? 'in-tune'
    : rawCents < 0
      ? 'flat'
      : 'sharp';

  return {
    frequency,
    detectedNote: frequencyToNoteName(frequency),
    targetString,
    centsOffset,
    isInTune,
    direction,
    rms,
    clarity,
  };
}

export class MicrophoneTuner {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private buffer: Float32Array<ArrayBuffer> | null = null;
  private rafId: number | null = null;
  private recentFreqs: number[] = [];
  private lockedStringIndex: number | null = null;
  private lastEmitTime = 0;

  public setLockedString(index: number | null): void {
    this.lockedStringIndex = index;
    this.recentFreqs = [];
  }

  public async start(
    onReading: (reading: GuitarTunerReading | null) => void,
    onError: (message: string) => void
  ): Promise<boolean> {
    this.stop();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onError('Your browser does not support microphone access. Try Chrome or Edge.');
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
      analyser.smoothingTimeConstant = 0;
      source.connect(analyser);

      this.stream = stream;
      this.ctx = ctx;
      this.analyser = analyser;
      this.buffer = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      this.recentFreqs = [];

      const loop = (now: number) => {
        if (!this.analyser || !this.buffer || !this.ctx) return;

        if (now - this.lastEmitTime >= 60) {
          this.lastEmitTime = now;
          this.analyser.getFloatTimeDomainData(this.buffer);
          const detection = detectPitchYIN(this.buffer, this.ctx.sampleRate);

          if (!detection) {
            if (this.recentFreqs.length > 0) {
              this.recentFreqs.shift();
            }
            if (this.recentFreqs.length === 0) {
              onReading(null);
            }
          } else {
            this.recentFreqs.push(detection.frequency);
            if (this.recentFreqs.length > 5) {
              this.recentFreqs.shift();
            }
            const sorted = [...this.recentFreqs].sort((a, b) => a - b);
            const medianFreq = sorted[Math.floor(sorted.length / 2)];
            const reading = analyzeGuitarPitch(
              medianFreq,
              detection.rms,
              detection.clarity,
              this.lockedStringIndex
            );
            onReading(reading);
          }
        }

        this.rafId = window.requestAnimationFrame(loop);
      };

      this.rafId = window.requestAnimationFrame(loop);
      return true;
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone permission was blocked. Click the lock/mic icon in your browser address bar to allow access.'
          : 'Could not open your microphone. Make sure a mic is connected and not used by another app.';
      onError(msg);
      return false;
    }
  }

  public stop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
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
    this.buffer = null;
    this.recentFreqs = [];
  }
}
