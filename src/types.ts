export type ChordCategory = 'major' | 'minor';

export type FutureChordCategory = 'maj7' | 'min7' | 'dim' | 'sus';

export type ChordDifficulty = 'open' | 'easy-barre' | 'barre';

export type AppTab = 'learn' | 'tuner' | 'practice' | 'progress';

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

export type GuitarTone = 'steel' | 'nylon' | 'electric';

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

export type SelfCheckRating = 'clean' | 'buzzy' | 'struggled';

export interface MicEvaluationSummary {
  enabled: boolean;
  averageClarity: number;
  cleanBars: number;
  totalBars: number;
  perChordClarity: Record<string, number>;
}

export interface SessionResult {
  id?: string;
  timestamp?: number;
  goalMode: GoalMode;
  elapsedSeconds: number;
  completedCycles: number;
  completedSwitches: number;
  bpm: number;
  chordIds?: string[];
  chordSymbols: string[];
  strumsPerBar: number;
  lessonId?: string;
  micSummary?: MicEvaluationSummary;
  selfRating?: SelfCheckRating;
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

export type MasteryLevel = 'new' | 'learning' | 'comfortable' | 'mastered';

export interface ChordMasteryRecord {
  chordId: string;
  attempts: number;
  bestBpm: number;
  averageClarity: number;
  level: MasteryLevel;
  lastPracticedAt: number;
}

export interface TransitionRecord {
  key: string;
  fromId: string;
  toId: string;
  sessions: number;
  bestBpm: number;
  averageClarity: number;
  lastPracticedAt: number;
}

export interface SessionHistoryEntry {
  id: string;
  timestamp: number;
  chordIds: string[];
  chordSymbols: string[];
  bpm: number;
  strumsPerBar: number;
  elapsedSeconds: number;
  completedSwitches: number;
  completedCycles: number;
  lessonId?: string;
  micClarity?: number;
  selfRating?: SelfCheckRating;
}

export interface ProgressStore {
  dayZeroCompleted: boolean;
  completedLessonIds: string[];
  chordMastery: Record<string, ChordMasteryRecord>;
  transitions: Record<string, TransitionRecord>;
  history: SessionHistoryEntry[];
  streakDays: number;
  lastStreakDate: string;
}

export interface GuitarStringInfo {
  index: number;
  stringNumber: number;
  note: string;
  label: string;
  frequency: number;
  mnemonicWord: string;
  description: string;
}

export interface BeginnerLesson {
  id: string;
  stage: number;
  stageTitle: string;
  title: string;
  subtitle: string;
  goalText: string;
  steps: string[];
  anchorTip: string;
  chordIds: string[];
  recommendedBpm: number;
  strumsPerBar: number;
  targetCycles: number;
  hideDiagrams?: boolean;
}

export interface RecommendedDrill {
  title: string;
  reason: string;
  chordIds: string[];
  bpm: number;
  strumsPerBar: number;
  targetCycles: number;
  lessonId?: string;
}

export interface LearnerEvaluation {
  skillScore: number;
  stageLabel: string;
  masteredChordsCount: number;
  completedLessonsCount: number;
  totalLessonsCount: number;
  strengths: string[];
  weakChords: ChordMasteryRecord[];
  weakTransitions: TransitionRecord[];
  recommendedDrill: RecommendedDrill;
}

export type TutorProvider = 'offline' | 'openrouter' | 'groq';

export interface TutorSettings {
  provider: TutorProvider;
  openRouterKey: string;
  openRouterModel: string;
  groqKey: string;
  groqModel: string;
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  providerLabel?: string;
  drill?: RecommendedDrill;
}

export interface LearnerProfileSnapshot {
  skillScore: number;
  stageLabel: string;
  streakDays: number;
  totalSessions: number;
  totalMinutes: number;
  totalSwitches: number;
  dayZeroCompleted: boolean;
  completedLessonIds: string[];
  currentChords: string[];
  currentBpm: number;
  currentStrumsPerBar: number;
  strongChords: string[];
  weakChords: Array<{ chordId: string; clarity: number; bestBpm: number }>;
  weakTransitions: Array<{ pair: string; clarity: number; bestBpm: number }>;
  recentSessions: Array<{
    chords: string;
    bpm: number;
    switches: number;
    clarity?: number;
    selfRating?: SelfCheckRating;
  }>;
}
