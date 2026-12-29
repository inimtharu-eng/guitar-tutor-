import { getChordById } from '../data/chords';
import { BEGINNER_LESSONS } from '../data/curriculum';
import type {
  ChordMasteryRecord,
  LearnerEvaluation,
  LearnerProfileSnapshot,
  MasteryLevel,
  PracticeStats,
  ProgressStore,
  RecommendedDrill,
  SelfCheckRating,
  SessionHistoryEntry,
  SessionResult,
  TransitionRecord,
} from '../types';

const STORAGE_KEY_PROGRESS = 'fretswitch_tutor_progress_v1';
const MAX_HISTORY_ENTRIES = 50;

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getLocalDateKey(d);
}

export function createEmptyProgressStore(): ProgressStore {
  return {
    dayZeroCompleted: false,
    completedLessonIds: [],
    chordMastery: {},
    transitions: {},
    history: [],
    streakDays: 0,
    lastStreakDate: '',
  };
}

export function loadProgressStore(): ProgressStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROGRESS);
    if (!raw) return createEmptyProgressStore();
    const parsed = JSON.parse(raw) as Partial<ProgressStore>;
    return {
      dayZeroCompleted: Boolean(parsed.dayZeroCompleted),
      completedLessonIds: Array.isArray(parsed.completedLessonIds)
        ? parsed.completedLessonIds
        : [],
      chordMastery: parsed.chordMastery ?? {},
      transitions: parsed.transitions ?? {},
      history: Array.isArray(parsed.history) ? parsed.history : [],
      streakDays: typeof parsed.streakDays === 'number' ? parsed.streakDays : 0,
      lastStreakDate: typeof parsed.lastStreakDate === 'string' ? parsed.lastStreakDate : '',
    };
  } catch {
    return createEmptyProgressStore();
  }
}

export function saveProgressStore(store: ProgressStore): void {
  try {
    localStorage.setItem(STORAGE_KEY_PROGRESS, JSON.stringify(store));
  } catch {
    // ignore storage quota / privacy errors
  }
}

export function selfRatingToClarity(rating?: SelfCheckRating): number {
  if (rating === 'clean') return 88;
  if (rating === 'buzzy') return 64;
  if (rating === 'struggled') return 42;
  return 72;
}

export function computeMasteryLevel(
  attempts: number,
  bestBpm: number,
  averageClarity: number
): MasteryLevel {
  if (attempts <= 0) return 'new';
  if (attempts >= 3 && bestBpm >= 70 && averageClarity >= 80) return 'mastered';
  if (attempts >= 2 && bestBpm >= 58 && averageClarity >= 68) return 'comfortable';
  return 'learning';
}

export function recordSessionInProgress(
  store: ProgressStore,
  result: SessionResult,
  selfRating?: SelfCheckRating
): ProgressStore {
  const now = result.timestamp ?? Date.now();
  const today = getLocalDateKey(new Date(now));
  const yesterday = getYesterdayKey();

  const chordIds =
    result.chordIds && result.chordIds.length > 0
      ? result.chordIds
      : result.chordSymbols;

  const micClarity =
    result.micSummary && result.micSummary.enabled && result.micSummary.totalBars > 0
      ? Math.round(result.micSummary.averageClarity)
      : undefined;

  const effectiveClarity = micClarity ?? selfRatingToClarity(selfRating ?? result.selfRating);

  // Update streak
  let nextStreak = store.streakDays;
  if (store.lastStreakDate !== today) {
    nextStreak = store.lastStreakDate === yesterday ? store.streakDays + 1 : 1;
  }

  // Update chord mastery records
  const nextChordMastery: Record<string, ChordMasteryRecord> = { ...store.chordMastery };
  const uniqueChordIds = Array.from(new Set(chordIds));

  for (const chordId of uniqueChordIds) {
    const prev = nextChordMastery[chordId];
    const perChordMic = result.micSummary?.perChordClarity[chordId];
    const chordClarity =
      typeof perChordMic === 'number' && !Number.isNaN(perChordMic)
        ? Math.round(perChordMic)
        : effectiveClarity;

    const attempts = (prev?.attempts ?? 0) + 1;
    const bestBpm = Math.max(prev?.bestBpm ?? 0, result.bpm);
    const averageClarity = prev
      ? Math.round(prev.averageClarity * 0.65 + chordClarity * 0.35)
      : chordClarity;

    nextChordMastery[chordId] = {
      chordId,
      attempts,
      bestBpm,
      averageClarity,
      level: computeMasteryLevel(attempts, bestBpm, averageClarity),
      lastPracticedAt: now,
    };
  }

  // Update consecutive chord transitions
  const nextTransitions: Record<string, TransitionRecord> = { ...store.transitions };
  if (chordIds.length >= 2) {
    for (let i = 0; i < chordIds.length; i += 1) {
      const fromId = chordIds[i];
      const toId = chordIds[(i + 1) % chordIds.length];
      if (fromId === toId) continue;

      const key = `${fromId}->${toId}`;
      const prev = nextTransitions[key];
      const toClarity = result.micSummary?.perChordClarity[toId] ?? effectiveClarity;
      const sessions = (prev?.sessions ?? 0) + 1;
      const bestBpm = Math.max(prev?.bestBpm ?? 0, result.bpm);
      const averageClarity = prev
        ? Math.round(prev.averageClarity * 0.65 + toClarity * 0.35)
        : Math.round(toClarity);

      nextTransitions[key] = {
        key,
        fromId,
        toId,
        sessions,
        bestBpm,
        averageClarity,
        lastPracticedAt: now,
      };
    }
  }

  // Update completed lessons
  const nextCompletedLessons = [...store.completedLessonIds];
  if (
    result.lessonId &&
    effectiveClarity >= 60 &&
    !nextCompletedLessons.includes(result.lessonId)
  ) {
    nextCompletedLessons.push(result.lessonId);
  }

  // Prepend session history entry
  const entryId = result.id ?? `sess_${now}`;
  const entry: SessionHistoryEntry = {
    id: entryId,
    timestamp: now,
    chordIds,
    chordSymbols: result.chordSymbols,
    bpm: result.bpm,
    strumsPerBar: result.strumsPerBar,
    elapsedSeconds: Math.round(result.elapsedSeconds),
    completedSwitches: result.completedSwitches,
    completedCycles: result.completedCycles,
    lessonId: result.lessonId,
    micClarity,
    selfRating: selfRating ?? result.selfRating,
  };

  const filteredHistory = store.history.filter((h) => h.id !== entryId);
  const nextHistory = [entry, ...filteredHistory].slice(0, MAX_HISTORY_ENTRIES);

  return {
    dayZeroCompleted: store.dayZeroCompleted,
    completedLessonIds: nextCompletedLessons,
    chordMastery: nextChordMastery,
    transitions: nextTransitions,
    history: nextHistory,
    streakDays: nextStreak,
    lastStreakDate: today,
  };
}

export function updateSessionSelfRating(
  store: ProgressStore,
  sessionId: string,
  rating: SelfCheckRating
): ProgressStore {
  const target = store.history.find((h) => h.id === sessionId);
  if (!target) return store;

  const newClarity = selfRatingToClarity(rating);
  const nextHistory = store.history.map((h) =>
    h.id === sessionId ? { ...h, selfRating: rating } : h
  );

  // Gently adjust mastery clarity if this session didn't have mic clarity
  const nextChordMastery = { ...store.chordMastery };
  if (target.micClarity === undefined) {
    for (const chordId of Array.from(new Set(target.chordIds))) {
      const rec = nextChordMastery[chordId];
      if (!rec) continue;
      const adjustedClarity = Math.round(rec.averageClarity * 0.5 + newClarity * 0.5);
      nextChordMastery[chordId] = {
        ...rec,
        averageClarity: adjustedClarity,
        level: computeMasteryLevel(rec.attempts, rec.bestBpm, adjustedClarity),
      };
    }
  }

  return {
    ...store,
    history: nextHistory,
    chordMastery: nextChordMastery,
  };
}

export function evaluateLearnerProgress(store: ProgressStore): LearnerEvaluation {
  const masteryValues = Object.values(store.chordMastery);
  const transitionValues = Object.values(store.transitions);

  const masteredChordsCount = masteryValues.filter((c) => c.level === 'mastered').length;
  const comfortableOrBetter = masteryValues.filter(
    (c) => c.level === 'mastered' || c.level === 'comfortable'
  ).length;

  const completedLessonsCount = store.completedLessonIds.length;
  const totalLessonsCount = BEGINNER_LESSONS.length;

  // Beginner Skill Score (0..100): balanced across Day-0, lessons, chords, and avg clarity
  const dayZeroPts = store.dayZeroCompleted ? 8 : 0;
  const lessonPts = Math.round((completedLessonsCount / totalLessonsCount) * 42);
  const chordPts = Math.min(30, comfortableOrBetter * 4 + masteredChordsCount * 2);
  const avgClarity =
    masteryValues.length > 0
      ? masteryValues.reduce((sum, c) => sum + c.averageClarity, 0) / masteryValues.length
      : 0;
  const clarityPts = Math.round((avgClarity / 100) * 20);
  const skillScore = Math.min(100, dayZeroPts + lessonPts + chordPts + clarityPts);

  let stageLabel = 'Day-0 Absolute Beginner';
  if (skillScore >= 80) stageLabel = 'Song-Ready Strummer';
  else if (skillScore >= 55) stageLabel = 'Growing Song Player';
  else if (skillScore >= 30) stageLabel = 'Confident Chord Switcher';
  else if (store.dayZeroCompleted || store.history.length > 0) {
    stageLabel = 'First-Chords Explorer';
  }

  const weakChords = [...masteryValues]
    .filter((c) => c.averageClarity < 76 || c.level === 'learning')
    .sort((a, b) => a.averageClarity - b.averageClarity)
    .slice(0, 3);

  const weakTransitions = [...transitionValues]
    .filter((t) => t.averageClarity < 78 || t.bestBpm < 65)
    .sort((a, b) => a.averageClarity - b.averageClarity || a.bestBpm - b.bestBpm)
    .slice(0, 3);

  const strengths: string[] = [];
  if (store.streakDays >= 2) {
    strengths.push(`${store.streakDays}-day practice streak`);
  }
  const topChords = [...masteryValues]
    .filter((c) => c.averageClarity >= 78)
    .sort((a, b) => b.averageClarity - a.averageClarity)
    .slice(0, 3)
    .map((c) => getChordById(c.chordId).symbol);
  if (topChords.length > 0) {
    strengths.push(`Cleanest chords: ${topChords.join(', ')}`);
  }
  if (completedLessonsCount > 0) {
    strengths.push(
      `Completed ${completedLessonsCount} of ${totalLessonsCount} guided lessons`
    );
  }
  if (strengths.length === 0) {
    strengths.push('Fresh start — zero bad habits to unlearn!');
  }

  // Pick next recommended drill: weakest transition first (if clarity < 68), otherwise next uncompleted lesson
  const nextLesson =
    BEGINNER_LESSONS.find((l) => !store.completedLessonIds.includes(l.id)) ??
    BEGINNER_LESSONS[BEGINNER_LESSONS.length - 1];

  let recommendedDrill: RecommendedDrill;
  if (weakTransitions.length > 0 && weakTransitions[0].averageClarity < 68) {
    const wt = weakTransitions[0];
    const fromSym = getChordById(wt.fromId).symbol;
    const toSym = getChordById(wt.toId).symbol;
    recommendedDrill = {
      title: `Polish ${fromSym} ↔ ${toSym}`,
      reason: `This switch averaged ${wt.averageClarity}% clarity — slowing down slightly with extra switch beats will make it click.`,
      chordIds: [wt.fromId, wt.toId],
      bpm: Math.max(48, Math.min(62, wt.bestBpm - 5 || 55)),
      strumsPerBar: 2,
      targetCycles: 8,
    };
  } else {
    recommendedDrill = {
      title: nextLesson.title,
      reason: nextLesson.subtitle,
      chordIds: nextLesson.chordIds,
      bpm: nextLesson.recommendedBpm,
      strumsPerBar: nextLesson.strumsPerBar,
      targetCycles: nextLesson.targetCycles,
      lessonId: nextLesson.id,
    };
  }

  return {
    skillScore,
    stageLabel,
    masteredChordsCount,
    completedLessonsCount,
    totalLessonsCount,
    strengths,
    weakChords,
    weakTransitions,
    recommendedDrill,
  };
}

export function buildLearnerSnapshot(
  store: ProgressStore,
  stats: PracticeStats,
  activeContext: { chordIds: string[]; bpm: number; strumsPerBar: number }
): LearnerProfileSnapshot {
  const evalResult = evaluateLearnerProgress(store);
  const strongChords = Object.values(store.chordMastery)
    .filter((c) => c.averageClarity >= 78)
    .sort((a, b) => b.averageClarity - a.averageClarity)
    .slice(0, 5)
    .map((c) => getChordById(c.chordId).symbol);

  return {
    skillScore: evalResult.skillScore,
    stageLabel: evalResult.stageLabel,
    streakDays: store.streakDays,
    totalSessions: stats.totalSessions,
    totalMinutes: Math.round(stats.totalSecondsPracticed / 60),
    totalSwitches: stats.totalSwitches,
    dayZeroCompleted: store.dayZeroCompleted,
    completedLessonIds: store.completedLessonIds,
    currentChords: activeContext.chordIds.map((id) => getChordById(id).symbol),
    currentBpm: activeContext.bpm,
    currentStrumsPerBar: activeContext.strumsPerBar,
    strongChords,
    weakChords: evalResult.weakChords.map((c) => ({
      chordId: getChordById(c.chordId).symbol,
      clarity: c.averageClarity,
      bestBpm: c.bestBpm,
    })),
    weakTransitions: evalResult.weakTransitions.map((t) => ({
      pair: `${getChordById(t.fromId).symbol} → ${getChordById(t.toId).symbol}`,
      clarity: t.averageClarity,
      bestBpm: t.bestBpm,
    })),
    recentSessions: store.history.slice(0, 5).map((h) => ({
      chords: h.chordSymbols.join(' → '),
      bpm: h.bpm,
      switches: h.completedSwitches,
      clarity: h.micClarity,
      selfRating: h.selfRating,
    })),
  };
}
