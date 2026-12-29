export type ChordCategory = 'major' | 'minor';

export type FutureChordCategory = 'maj7' | 'min7' | 'dim' | 'sus';

export type ChordDifficulty = 'open' | 'easy-barre' | 'barre';

export interface ChordBarre {
  /** Absolute fret number of the barre */
  fret: number;
  /** Starting string index (0 = Low E / 6th string, 5 = High e / 1st string) */
  fromIndex: number;
  /** Ending string index (0 = Low E / 6th string, 5 = High e / 1st string) */
  toIndex: number;
  /** Finger number (usually 1) */
  finger: number;
}

export interface ChordDefinition {
  id: string;
  symbol: string;
  badge?: string;
  name: string;
  category: ChordCategory;
  difficulty: ChordDifficulty;
  /**
   * 6 strings ordered Low E (6th) to High e (1st).
   * -1 = muted (X), 0 = open (O), >0 = exact fret number
   */
  frets: [number, number, number, number, number, number];
  /**
   * Finger numbers per string (0 = open/muted, 1 = index, 2 = middle, 3 = ring, 4 = pinky)
   */
  fingers: [number, number, number, number, number, number];
  /** First fret shown at the top of the diagram (1 means nut is visible) */
  baseFret: number;
  barre?: ChordBarre;
  tip: string;
}

export interface PatternPreset {
  id: string;
  name: string;
  subtitle: string;
  chords: string[];
  recommendedBpm: number;
}

export type MetronomeSound = 'woodblock' | 'click' | 'soft';

export type GoalMode = 'time' | 'reps';

export interface GoalConfig {
  mode: GoalMode;
  /** Target practice duration in seconds (for 'time' mode) */
  targetSeconds: number;
  /** Target full pattern cycles (for 'reps' mode) */
  targetCycles: number;
}

export interface PracticeStats {
  totalSessions: number;
  totalSwitches: number;
  totalSecondsPracticed: number;
  todaySessions: number;
  lastPracticeDate: string;
}

export interface SessionResult {
  goalMode: GoalMode;
  elapsedSeconds: number;
  completedCycles: number;
  completedSwitches: number;
  bpm: number;
  chordSymbols: string[];
  strumsPerBar: number;
}

export interface BeatTickEvent {
  phase: 'count-in' | 'play';
  /** 1..4 */
  beatInBar: number;
  /** 0..patternLength-1 (for count-in, 0) */
  chordIndex: number;
  /** True when beatInBar > strumsPerBar (user lifts fingers & switches to next chord) */
  isSwitchBeat: boolean;
  /** Total completed bars so far in the current session (incremented when starting each new bar after first) */
  completedBars: number;
  /** Total completed full pattern cycles so far */
  completedCycles: number;
}
