import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Mic,
  MicOff,
  Music2,
  Shuffle,
} from 'lucide-react';
import {
  askGuitarTutor,
  loadTutorSettings,
  saveTutorSettings,
} from './ai/tutorService';
import { LiveChordListener, type LiveChordFeedback } from './audio/chordListener';
import { MetronomeEngine } from './audio/metronomeEngine';
import { AiTutorDrawer } from './components/AiTutorDrawer';
import { ChordCard } from './components/ChordCard';
import { ChordPickerModal } from './components/ChordPickerModal';
import { CompletionModal } from './components/CompletionModal';
import { ControlDeck } from './components/ControlDeck';
import { HeaderBar } from './components/HeaderBar';
import { LearnView } from './components/LearnView';
import { ProgressView } from './components/ProgressView';
import { ShortcutsModal } from './components/ShortcutsModal';
import { TunerView } from './components/TunerView';
import { FINGER_LEGEND, PATTERN_PRESETS, getChordById } from './data/chords';
import {
  BEGINNER_LESSONS,
  findLessonMatchingChords,
  getAdjacentLessons,
  getLessonById,
  getRecommendedNextLesson,
  getTransitionTip,
} from './data/curriculum';
import type {
  AppTab,
  BeatTickEvent,
  BeginnerLesson,
  ChordDefinition,
  GoalConfig,
  GuitarTone,
  MetronomeSound,
  PracticeStats,
  ProgressStore,
  RecommendedDrill,
  SelfCheckRating,
  SessionResult,
  TutorMessage,
  TutorSettings,
} from './types';
import {
  buildLearnerSnapshot,
  evaluateLearnerProgress,
  loadProgressStore,
  recordSessionInProgress,
  saveProgressStore,
  updateSessionSelfRating,
} from './utils/progressStore';

const STORAGE_KEY_STATS = 'fretswitch_stats_v1';
const OPEN_SHUFFLE_POOL = ['A', 'C', 'D', 'E', 'G', 'Am', 'Dm', 'Em', 'F-easy'];

function getTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

function loadStats(): PracticeStats {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(STORAGE_KEY_STATS);
    if (raw) {
      const parsed = JSON.parse(raw) as PracticeStats;
      return {
        totalSessions: parsed.totalSessions ?? 0,
        totalSwitches: parsed.totalSwitches ?? 0,
        totalSecondsPracticed: parsed.totalSecondsPracticed ?? 0,
        todaySessions: parsed.lastPracticeDate === today ? (parsed.todaySessions ?? 0) : 0,
        lastPracticeDate: today,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    totalSessions: 0,
    totalSwitches: 0,
    totalSecondsPracticed: 0,
    todaySessions: 0,
    lastPracticeDate: today,
  };
}

function saveStats(stats: PracticeStats): void {
  try {
    localStorage.setItem(STORAGE_KEY_STATS, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

const WELCOME_TUTOR_MESSAGE: TutorMessage = {
  id: 'welcome_0',
  role: 'assistant',
  timestamp: Date.now(),
  providerLabel: 'FretSwitch Coach',
  content:
    'Welcome! I am your **AI Guitar Tutor**.\nYou do not need any music background — ask me anything (like *"Why do my strings buzz?"* or *"Evaluate my progress"*), and I will read your real practice stats to guide your next step.\nTap **AI Settings** at the top if you want to connect a free OpenRouter or Groq key!',
};

const VALID_TABS: readonly AppTab[] = ['learn', 'tuner', 'practice', 'progress'];

function parseTabFromHash(hash: string): AppTab | null {
  const clean = hash.replace(/^#\/?/, '').toLowerCase();
  return VALID_TABS.includes(clean as AppTab) ? (clean as AppTab) : null;
}

const STORAGE_KEY_ACTIVE_LESSON = 'fretswitch_active_lesson_v1';

function loadInitialLesson(initialProgress: ProgressStore): BeginnerLesson {
  try {
    const savedId = localStorage.getItem(STORAGE_KEY_ACTIVE_LESSON);
    if (savedId) {
      const savedLesson = getLessonById(savedId);
      if (savedLesson && !initialProgress.completedLessonIds.includes(savedLesson.id)) {
        return savedLesson;
      }
    }
  } catch {
    // ignore storage errors
  }
  return getRecommendedNextLesson(initialProgress.completedLessonIds);
}

function saveActiveLessonId(lessonId: string | null): void {
  try {
    if (lessonId) localStorage.setItem(STORAGE_KEY_ACTIVE_LESSON, lessonId);
    else localStorage.removeItem(STORAGE_KEY_ACTIVE_LESSON);
  } catch {
    // ignore storage errors
  }
}

export function App() {
  const [progress, setProgress] = useState<ProgressStore>(() => loadProgressStore());
  const [stats, setStats] = useState<PracticeStats>(() => loadStats());
  const [initialLesson] = useState<BeginnerLesson>(() =>
    loadInitialLesson(loadProgressStore())
  );

  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    const hashTab = parseTabFromHash(window.location.hash);
    if (hashTab) return hashTab;
    const initialProgress = loadProgressStore();
    return initialProgress.history.length === 0 && !initialProgress.dayZeroCompleted
      ? 'learn'
      : 'practice';
  });

  const [activeLessonId, setActiveLessonId] = useState<string | null>(initialLesson.id);
  const [patternIds, setPatternIds] = useState<string[]>(initialLesson.chordIds);
  const [strumsPerBar, setStrumsPerBar] = useState<number>(initialLesson.strumsPerBar);
  const [bpm, setBpm] = useState<number>(initialLesson.recommendedBpm);
  const [metronomeSound, setMetronomeSound] = useState<MetronomeSound>('woodblock');
  const [guitarTone, setGuitarTone] = useState<GuitarTone>('steel');
  const [metronomeEnabled, setMetronomeEnabled] = useState<boolean>(true);
  const [strumEnabled, setStrumEnabled] = useState<boolean>(true);
  const [countInEnabled, setCountInEnabled] = useState<boolean>(true);
  const [accentBeatOne, setAccentBeatOne] = useState<boolean>(true);
  const [showDiagrams, setShowDiagrams] = useState<boolean>(!initialLesson.hideDiagrams);

  const [goal, setGoal] = useState<GoalConfig>({
    mode: 'reps',
    targetSeconds: 120,
    targetCycles: initialLesson.targetCycles,
  });

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [hasStartedSession, setHasStartedSession] = useState<boolean>(false);
  const [phase, setPhase] = useState<'idle' | 'count-in' | 'play'>('idle');
  const [activeChordIndex, setActiveChordIndex] = useState<number>(0);
  const [activeBeatInBar, setActiveBeatInBar] = useState<number | null>(null);
  const [isSwitchBeatNow, setIsSwitchBeatNow] = useState<boolean>(false);
  const [completedBars, setCompletedBars] = useState<number>(0);
  const [completedCycles, setCompletedCycles] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  const [editingSlot, setEditingSlot] = useState<number | null>(null);
  const [presetsOpen, setPresetsOpen] = useState<boolean>(false);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const [sessionResult, setSessionResult] = useState<SessionResult | null>(null);
  const [selectedSelfRating, setSelectedSelfRating] = useState<SelfCheckRating | undefined>(
    undefined
  );

  // Live Microphone Chord Listener state (Practice tab)
  const [micListenEnabled, setMicListenEnabled] = useState<boolean>(false);
  const [micFeedback, setMicFeedback] = useState<LiveChordFeedback | null>(null);
  const [micNotice, setMicNotice] = useState<string | null>(null);

  // AI Guitar Tutor Drawer state
  const [tutorOpen, setTutorOpen] = useState<boolean>(false);
  const [tutorSettings, setTutorSettings] = useState<TutorSettings>(() => loadTutorSettings());
  const [tutorMessages, setTutorMessages] = useState<TutorMessage[]>([WELCOME_TUTOR_MESSAGE]);
  const [tutorThinking, setTutorThinking] = useState<boolean>(false);
  const [tutorWarning, setTutorWarning] = useState<string | null>(null);

  const engineRef = useRef<MetronomeEngine | null>(null);
  const listenerRef = useRef<LiveChordListener | null>(null);
  const presetsWrapRef = useRef<HTMLDivElement | null>(null);

  const latestRef = useRef({
    goal,
    bpm,
    patternIds,
    strumsPerBar,
    elapsedSeconds,
    completedBars,
    completedCycles,
    activeLessonId,
    micListenEnabled,
  });

  useEffect(() => {
    latestRef.current = {
      goal,
      bpm,
      patternIds,
      strumsPerBar,
      elapsedSeconds,
      completedBars,
      completedCycles,
      activeLessonId,
      micListenEnabled,
    };
  }, [
    goal,
    bpm,
    patternIds,
    strumsPerBar,
    elapsedSeconds,
    completedBars,
    completedCycles,
    activeLessonId,
    micListenEnabled,
  ]);

  const patternChords = useMemo(
    () => patternIds.map((id) => getChordById(id)),
    [patternIds]
  );

  const patternFrets = useMemo(
    () => patternChords.map((chord) => [...chord.frets]),
    [patternChords]
  );

  const evaluation = useMemo(() => evaluateLearnerProgress(progress), [progress]);

  const activeLesson = useMemo(
    () => getLessonById(activeLessonId ?? undefined),
    [activeLessonId]
  );

  const effectiveLesson = useMemo(
    () => activeLesson ?? findLessonMatchingChords(patternIds, strumsPerBar),
    [activeLesson, patternIds, strumsPerBar]
  );

  const {
    currentIndex: lessonIndex,
    prevLesson,
    nextLesson,
  } = useMemo(
    () => getAdjacentLessons(effectiveLesson?.id, progress.completedLessonIds),
    [effectiveLesson?.id, progress.completedLessonIds]
  );

  const completionNextLesson = useMemo(
    () =>
      getAdjacentLessons(
        sessionResult?.lessonId ?? effectiveLesson?.id,
        progress.completedLessonIds
      ).nextLesson,
    [sessionResult?.lessonId, effectiveLesson?.id, progress.completedLessonIds]
  );

  const pairCoachTip = useMemo(() => {
    if (effectiveLesson) return effectiveLesson.anchorTip;
    if (patternIds.length >= 2) {
      return getTransitionTip(patternIds[0], patternIds[1]);
    }
    return null;
  }, [effectiveLesson, patternIds]);

  const finishGoalSession = useCallback(
    (finalOverride?: {
      elapsedSeconds?: number;
      completedBars?: number;
      completedCycles?: number;
    }) => {
      const snap = latestRef.current;
      engineRef.current?.stopAndReset();
      engineRef.current?.playGoalCompleteFanfare();

      const finalElapsed = finalOverride?.elapsedSeconds ?? snap.elapsedSeconds;
      const finalCycles = finalOverride?.completedCycles ?? snap.completedCycles;
      const finalSwitches =
        finalOverride?.completedBars ??
        (snap.goal.mode === 'reps'
          ? snap.goal.targetCycles * snap.patternIds.length
          : snap.completedBars);

      const micSummary = snap.micListenEnabled
        ? listenerRef.current?.getSessionSummary()
        : undefined;
      listenerRef.current?.resetSessionStats();

      setIsPlaying(false);
      setHasStartedSession(false);
      setPhase('idle');
      setActiveBeatInBar(null);
      setIsSwitchBeatNow(false);

      const today = getTodayKey();
      setStats((prev) => {
        const updated: PracticeStats = {
          totalSessions: prev.totalSessions + 1,
          totalSwitches: prev.totalSwitches + finalSwitches,
          totalSecondsPracticed: prev.totalSecondsPracticed + Math.round(finalElapsed),
          todaySessions: prev.lastPracticeDate === today ? prev.todaySessions + 1 : 1,
          lastPracticeDate: today,
        };
        saveStats(updated);
        return updated;
      });

      const matchedLessonId =
        snap.activeLessonId ??
        findLessonMatchingChords(snap.patternIds, snap.strumsPerBar)?.id;

      const now = Date.now();
      const result: SessionResult = {
        id: `sess_${now}`,
        timestamp: now,
        goalMode: snap.goal.mode,
        elapsedSeconds: finalElapsed,
        completedCycles: finalCycles,
        completedSwitches: finalSwitches,
        bpm: snap.bpm,
        chordIds: [...snap.patternIds],
        chordSymbols: snap.patternIds.map((id) => getChordById(id).symbol),
        strumsPerBar: snap.strumsPerBar,
        lessonId: matchedLessonId,
        micSummary,
      };

      setProgress((prev) => {
        const next = recordSessionInProgress(prev, result);
        saveProgressStore(next);
        saveActiveLessonId(getRecommendedNextLesson(next.completedLessonIds).id);
        return next;
      });

      setSelectedSelfRating(undefined);
      setSessionResult(result);
    },
    []
  );

  useEffect(() => {
    const engine = new MetronomeEngine(
      {
        bpm,
        patternFrets,
        strumsPerBar,
        sound: metronomeSound,
        guitarTone,
        metronomeEnabled,
        strumEnabled,
        accentBeatOne,
        countInEnabled,
        targetCycles: goal.mode === 'reps' ? goal.targetCycles : null,
      },
      (event: BeatTickEvent) => {
        setPhase(event.phase);
        setActiveChordIndex(event.chordIndex);
        setActiveBeatInBar(event.beatInBar);
        setIsSwitchBeatNow(event.isSwitchBeat);
        setCompletedBars(event.completedBars);
        setCompletedCycles(event.completedCycles);
      },
      () => {
        const snap = latestRef.current;
        const target = snap.goal.targetCycles;
        setCompletedCycles(target);
        setCompletedBars(target * snap.patternIds.length);
        finishGoalSession({
          completedCycles: target,
          completedBars: target * snap.patternIds.length,
        });
      }
    );

    engineRef.current = engine;
    listenerRef.current = new LiveChordListener();

    return () => {
      engine.dispose();
      engineRef.current = null;
      listenerRef.current?.stop();
      listenerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishGoalSession]);

  useEffect(() => {
    engineRef.current?.updateSettings({
      bpm,
      patternFrets,
      strumsPerBar,
      sound: metronomeSound,
      guitarTone,
      metronomeEnabled,
      strumEnabled,
      accentBeatOne,
      countInEnabled,
      targetCycles: goal.mode === 'reps' ? goal.targetCycles : null,
    });
  }, [
    bpm,
    patternFrets,
    strumsPerBar,
    metronomeSound,
    guitarTone,
    metronomeEnabled,
    strumEnabled,
    accentBeatOne,
    countInEnabled,
    goal.mode,
    goal.targetCycles,
  ]);

  // Keep LiveChordListener synced with the currently highlighted chord & bar
  useEffect(() => {
    if (!micListenEnabled || !listenerRef.current) return;
    const targetChord = patternChords[activeChordIndex] ?? patternChords[0];
    if (!targetChord) return;
    const barKey = `${completedBars}-${targetChord.id}`;
    const isActivelyPlayingChord = isPlaying && phase === 'play' && !isSwitchBeatNow;
    listenerRef.current.setTargetChord(targetChord, barKey, isActivelyPlayingChord);
  }, [micListenEnabled, patternChords, activeChordIndex, completedBars, isPlaying, phase, isSwitchBeatNow]);

  useEffect(() => {
    if (!isPlaying || phase !== 'play') return;

    let lastTimestamp = performance.now();
    const interval = window.setInterval(() => {
      const now = performance.now();
      const deltaSec = (now - lastTimestamp) / 1000;
      lastTimestamp = now;

      setElapsedSeconds((prev) => {
        const next = prev + deltaSec;
        const currentGoal = latestRef.current.goal;
        if (currentGoal.mode === 'time' && next >= currentGoal.targetSeconds) {
          window.clearInterval(interval);
          window.setTimeout(() => {
            finishGoalSession({ elapsedSeconds: currentGoal.targetSeconds });
          }, 0);
          return currentGoal.targetSeconds;
        }
        return next;
      });
    }, 100);

    return () => window.clearInterval(interval);
  }, [isPlaying, phase, finishGoalSession]);

  useEffect(() => {
    if (!presetsOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (presetsWrapRef.current && !presetsWrapRef.current.contains(e.target as Node)) {
        setPresetsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [presetsOpen]);

  const handleReset = useCallback(() => {
    engineRef.current?.stopAndReset();
    listenerRef.current?.resetSessionStats();
    setIsPlaying(false);
    setHasStartedSession(false);
    setPhase('idle');
    setActiveChordIndex(0);
    setActiveBeatInBar(null);
    setIsSwitchBeatNow(false);
    setCompletedBars(0);
    setCompletedCycles(0);
    setElapsedSeconds(0);
  }, []);

  const handleTabChange = useCallback(
    (nextTab: AppTab, options?: { pushHistory?: boolean }) => {
      if (nextTab !== 'practice') {
        if (isPlaying) {
          engineRef.current?.pause();
          setIsPlaying(false);
          setPhase('idle');
          setActiveBeatInBar(null);
          setIsSwitchBeatNow(false);
        }
        if (micListenEnabled) {
          listenerRef.current?.stop();
          setMicListenEnabled(false);
          setMicFeedback(null);
        }
      }
      setActiveTab(nextTab);

      const shouldPush = options?.pushHistory !== false;
      const targetHash = `#${nextTab}`;
      if (shouldPush && window.location.hash !== targetHash) {
        window.history.pushState({ tab: nextTab }, '', targetHash);
      }
    },
    [isPlaying, micListenEnabled]
  );

  // Initialize URL hash on first load without creating a duplicate Back step
  useEffect(() => {
    const targetHash = `#${activeTab}`;
    if (window.location.hash !== targetHash) {
      window.history.replaceState({ tab: activeTab }, '', targetHash);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync Browser Back / Forward (Alt + Left / Alt + Right) with app tabs
  useEffect(() => {
    const syncFromHistory = () => {
      const hashTab = parseTabFromHash(window.location.hash);
      if (hashTab) {
        handleTabChange(hashTab, { pushHistory: false });
      }
    };

    window.addEventListener('popstate', syncFromHistory);
    window.addEventListener('hashchange', syncFromHistory);
    return () => {
      window.removeEventListener('popstate', syncFromHistory);
      window.removeEventListener('hashchange', syncFromHistory);
    };
  }, [handleTabChange]);

  const handleTogglePlay = useCallback(() => {
    setSessionResult(null);
    if (isPlaying) {
      engineRef.current?.pause();
      setIsPlaying(false);
      setPhase('idle');
      setActiveBeatInBar(null);
      setIsSwitchBeatNow(false);
      return;
    }

    const startingFresh = !hasStartedSession;
    if (startingFresh) {
      listenerRef.current?.resetSessionStats();
      setElapsedSeconds(0);
      setCompletedBars(0);
      setCompletedCycles(0);
      setActiveChordIndex(0);
    }

    setHasStartedSession(true);
    setIsPlaying(true);
    engineRef.current?.start({ resetPosition: startingFresh });
  }, [isPlaying, hasStartedSession]);

  const handleToggleMicListen = async () => {
    if (micListenEnabled) {
      listenerRef.current?.stop();
      setMicListenEnabled(false);
      setMicFeedback(null);
      setMicNotice(null);
      return;
    }

    setMicNotice(null);
    const targetChord = patternChords[activeChordIndex] ?? patternChords[0];
    if (targetChord) {
      listenerRef.current?.setTargetChord(targetChord, `0-${targetChord.id}`, false);
    }

    const ok = await listenerRef.current?.start(
      (fb) => setMicFeedback(fb),
      (err) => {
        setMicNotice(err);
        setMicListenEnabled(false);
      }
    );

    if (ok) {
      setMicListenEnabled(true);
      if (strumEnabled) {
        setStrumEnabled(false);
        setMicNotice(
          'Mic Listen active! Guitar Strum audio was auto-muted so your mic hears only YOUR guitar (wear headphones if you want both).'
        );
      }
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isFormControl =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA');

      if (e.key === 'Escape') {
        setEditingSlot(null);
        setPresetsOpen(false);
        setHelpOpen(false);
        setSessionResult(null);
        setTutorOpen(false);
        return;
      }

      if (
        activeTab !== 'practice' ||
        tutorOpen ||
        editingSlot !== null ||
        helpOpen ||
        sessionResult !== null
      ) {
        return;
      }

      if (e.code === 'Space' && !isFormControl) {
        e.preventDefault();
        handleTogglePlay();
      } else if (
        (e.key === 'r' || e.key === 'R') &&
        !isFormControl &&
        !e.metaKey &&
        !e.ctrlKey
      ) {
        e.preventDefault();
        handleReset();
      } else if (
        (e.key === 'm' || e.key === 'M') &&
        !isFormControl &&
        !e.metaKey &&
        !e.ctrlKey
      ) {
        e.preventDefault();
        setMetronomeEnabled((prev) => !prev);
      } else if (
        e.key === 'ArrowUp' &&
        !isFormControl &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey
      ) {
        e.preventDefault();
        setBpm((prev) => Math.min(200, prev + 5));
      } else if (
        e.key === 'ArrowDown' &&
        !isFormControl &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey
      ) {
        e.preventDefault();
        setBpm((prev) => Math.max(30, prev - 5));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, tutorOpen, editingSlot, helpOpen, sessionResult, handleTogglePlay, handleReset]);

  const handlePatternLengthChange = (newLen: number) => {
    if (newLen === patternIds.length) return;
    handleReset();
    setActiveLessonId(null);

    setPatternIds((prev) => {
      if (newLen < prev.length) {
        return prev.slice(0, newLen);
      }
      const next = [...prev];
      const smartDefaults = ['A', 'D', 'E', 'G', 'C', 'Em', 'Am'];
      while (next.length < newLen) {
        const last = next[next.length - 1];
        const candidate =
          smartDefaults.find((id) => !next.includes(id)) ??
          smartDefaults.find((id) => id !== last) ??
          'G';
        next.push(candidate);
      }
      return next;
    });
  };

  const handleSelectChordForSlot = (chordId: string) => {
    if (editingSlot === null) return;
    setActiveLessonId(null);
    setPatternIds((prev) => prev.map((id, idx) => (idx === editingSlot ? chordId : id)));
    const picked = getChordById(chordId);
    engineRef.current?.playChordPreview(picked.frets);
    setEditingSlot(null);
  };

  const handleApplyPreset = (chordIds: string[], recommendedBpm: number) => {
    handleReset();
    setActiveLessonId(null);
    setPatternIds(chordIds);
    setBpm(recommendedBpm);
    setPresetsOpen(false);
  };

  const handleShufflePattern = () => {
    handleReset();
    setActiveLessonId(null);
    const len = patternIds.length;
    const pool = [...OPEN_SHUFFLE_POOL];
    const picked: string[] = [];
    for (let i = 0; i < len; i += 1) {
      const idx = Math.floor(Math.random() * pool.length);
      picked.push(pool.splice(idx, 1)[0]);
    }
    setPatternIds(picked);
  };

  const handlePreviewChord = (chord: ChordDefinition) => {
    engineRef.current?.playChordPreview(chord.frets);
  };

  const handlePreviewArpeggio = (chord: ChordDefinition) => {
    engineRef.current?.playChordArpeggio(chord.frets);
  };

  const handlePlaySingleString = (stringIndex: number) => {
    engineRef.current?.playSingleString(stringIndex, 0);
  };

  const handleGoalChange = (nextGoal: GoalConfig) => {
    if (nextGoal.mode !== goal.mode) {
      handleReset();
    }
    setGoal(nextGoal);
  };

  const handleLoadDrill = useCallback(
    (drill: RecommendedDrill) => {
      handleReset();
      setPatternIds(drill.chordIds);
      setBpm(drill.bpm);
      setStrumsPerBar(drill.strumsPerBar);
      setGoal((prev) => ({
        ...prev,
        mode: 'reps',
        targetCycles: drill.targetCycles,
      }));
      setActiveLessonId(drill.lessonId ?? null);
      setShowDiagrams(true);
      setTutorOpen(false);
      handleTabChange('practice');
    },
    [handleReset, handleTabChange]
  );

  const handleStartLesson = useCallback(
    (lesson: BeginnerLesson) => {
      handleReset();
      setPatternIds(lesson.chordIds);
      setBpm(lesson.recommendedBpm);
      setStrumsPerBar(lesson.strumsPerBar);
      setGoal((prev) => ({
        ...prev,
        mode: 'reps',
        targetCycles: lesson.targetCycles,
      }));
      setShowDiagrams(!lesson.hideDiagrams);
      setActiveLessonId(lesson.id);
      saveActiveLessonId(lesson.id);
      handleTabChange('practice');
    },
    [handleReset, handleTabChange]
  );

  const handleToggleDayZeroComplete = () => {
    setProgress((prev) => {
      const next: ProgressStore = {
        ...prev,
        dayZeroCompleted: !prev.dayZeroCompleted,
      };
      saveProgressStore(next);
      return next;
    });
  };

  const handleSelectSelfRating = (rating: SelfCheckRating) => {
    setSelectedSelfRating(rating);
    if (!sessionResult?.id) return;
    setProgress((prev) => {
      const next = updateSessionSelfRating(prev, sessionResult.id!, rating);
      saveProgressStore(next);
      return next;
    });
  };

  const handleSendTutorMessage = useCallback(
    async (text: string) => {
      const userMsg: TutorMessage = {
        id: `u_${Date.now()}`,
        role: 'user',
        content: text,
        timestamp: Date.now(),
      };
      setTutorMessages((prev) => [...prev, userMsg]);
      setTutorThinking(true);
      setTutorWarning(null);

      const snapshot = buildLearnerSnapshot(progress, stats, {
        chordIds: patternIds,
        bpm,
        strumsPerBar,
      });

      const reply = await askGuitarTutor(
        text,
        [...tutorMessages, userMsg],
        snapshot,
        tutorSettings,
        progress
      );

      if (reply.warning) {
        setTutorWarning(reply.warning);
      }

      const assistantMsg: TutorMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: reply.content,
        timestamp: Date.now(),
        providerLabel: reply.providerLabel,
        drill: reply.drill,
      };

      setTutorMessages((prev) => [...prev, assistantMsg]);
      setTutorThinking(false);
    },
    [progress, stats, patternIds, bpm, strumsPerBar, tutorMessages, tutorSettings]
  );

  const handleOpenTutorWithPrompt = useCallback(
    (prompt: string) => {
      setTutorOpen(true);
      void handleSendTutorMessage(prompt);
    },
    [handleSendTutorMessage]
  );

  const handleAskTutorReviewSession = () => {
    if (!sessionResult) return;
    const chordsText = sessionResult.chordSymbols.join(' → ');
    const micText =
      sessionResult.micSummary && sessionResult.micSummary.totalBars > 0
        ? ` My microphone clarity score was ${sessionResult.micSummary.averageClarity}% (${sessionResult.micSummary.cleanBars}/${sessionResult.micSummary.totalBars} clean bars).`
        : selectedSelfRating
          ? ` I rated it as "${selectedSelfRating}".`
          : '';

    const prompt = `I just finished practicing ${chordsText} at ${sessionResult.bpm} BPM (${sessionResult.completedSwitches} switches).${micText} Please evaluate how I did and tell me what I should practice next!`;
    setSessionResult(null);
    handleReset();
    handleOpenTutorWithPrompt(prompt);
  };

  const progressRatio = useMemo(() => {
    if (goal.mode === 'time') {
      return goal.targetSeconds > 0 ? elapsedSeconds / goal.targetSeconds : 0;
    }
    const totalTargetBars = goal.targetCycles * patternIds.length;
    if (totalTargetBars <= 0) return 0;
    const partialBar =
      phase === 'play' && activeBeatInBar !== null ? (activeBeatInBar - 1) / 4 : 0;
    return (completedBars + partialBar) / totalTargetBars;
  }, [goal, elapsedSeconds, patternIds.length, completedBars, phase, activeBeatInBar]);

  const currentChord = patternChords[activeChordIndex] ?? patternChords[0];
  const nextChordIndex = (activeChordIndex + 1) % patternChords.length;
  const nextChord = patternChords[nextChordIndex] ?? patternChords[0];

  return (
    <div className="app-shell">
      <HeaderBar
        activeTab={activeTab}
        onChangeTab={handleTabChange}
        goal={goal}
        elapsedSeconds={elapsedSeconds}
        completedCycles={completedCycles}
        completedSwitches={completedBars}
        progressRatio={progressRatio}
        stats={stats}
        streakDays={progress.streakDays}
        showDiagrams={showDiagrams}
        onToggleDiagrams={() => setShowDiagrams((prev) => !prev)}
        onOpenHelp={() => setHelpOpen(true)}
        onOpenTutor={() => setTutorOpen((prev) => !prev)}
        tutorOpen={tutorOpen}
      />

      <main className={`workspace ${activeTab === 'practice' ? 'is-practice' : ''}`}>
        {activeTab === 'learn' && (
          <LearnView
            progress={progress}
            onToggleDayZeroComplete={handleToggleDayZeroComplete}
            onPlayString={handlePlaySingleString}
            onPreviewChord={(id) => handlePreviewChord(getChordById(id))}
            onStartLesson={handleStartLesson}
            onOpenTuner={() => handleTabChange('tuner')}
            onOpenTutorWithPrompt={handleOpenTutorWithPrompt}
          />
        )}

        {activeTab === 'tuner' && (
          <TunerView onPlayReferenceString={handlePlaySingleString} />
        )}

        {activeTab === 'progress' && (
          <ProgressView
            progress={progress}
            stats={stats}
            evaluation={evaluation}
            onStartDrill={handleLoadDrill}
            onAskTutorEvaluate={() =>
              handleOpenTutorWithPrompt(
                'Please evaluate my guitar progress so far, point out my weakest spots, and recommend my next practice drill.'
              )
            }
          />
        )}

        {activeTab === 'practice' && (
          <div className="practice-layout">
            <div className="practice-main">
              <section className="stage-section" aria-label="Chord switching stage">
              {/* Open Toolbar directly on white canvas */}
              <div className="stage-toolbar">
                <div className="toolbar-group">
                  <div className="segmented" role="group" aria-label="Pattern length">
                    {[2, 3, 4].map((count) => (
                      <button
                        key={count}
                        type="button"
                        className={`segmented-btn ${
                          patternIds.length === count ? 'is-selected-blue' : ''
                        }`}
                        onClick={() => handlePatternLengthChange(count)}
                      >
                        {count} Chords
                      </button>
                    ))}
                  </div>

                  <div className="segmented" role="group" aria-label="Strums per bar">
                    {[
                      { val: 1, label: '1 + 3 sw' },
                      { val: 2, label: '2 + 2 sw' },
                      { val: 3, label: '3 + 1 sw' },
                      { val: 4, label: '4 strums' },
                    ].map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        className={`segmented-btn ${strumsPerBar === opt.val ? 'is-selected' : ''}`}
                        onClick={() => setStrumsPerBar(opt.val)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="toolbar-group">
                  {phase === 'count-in' && (
                    <div className="cue-status-pill is-count-in">
                      <span>Count-in</span>
                      <div className="count-in-dots tabular">
                        {[1, 2, 3, 4].map((b) => (
                          <span
                            key={b}
                            className={`count-in-dot ${activeBeatInBar === b ? 'is-now' : ''}`}
                          >
                            {b}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {phase === 'play' && !isSwitchBeatNow && (
                    <div className="cue-status-pill is-strum tabular">
                      <span>Strum {currentChord.symbol}</span>
                      <span>· {activeBeatInBar}/4</span>
                    </div>
                  )}

                  {phase === 'play' && isSwitchBeatNow && (
                    <div className="cue-status-pill is-switch">
                      <span>Switch</span>
                      <ArrowRight size={13} strokeWidth={2.5} />
                      <span>{nextChord.symbol}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    className={`flat-btn ${micListenEnabled ? 'is-mic-on' : ''}`}
                    onClick={() => void handleToggleMicListen()}
                    title="Listen to your real guitar through your microphone and score chord clarity"
                  >
                    {micListenEnabled ? <Mic size={14} /> : <MicOff size={14} />}
                    <span>{micListenEnabled ? 'Mic Listening' : 'Mic Listen'}</span>
                  </button>

                  <button type="button" className="flat-btn" onClick={handleShufflePattern}>
                    <Shuffle size={14} />
                    <span>Shuffle</span>
                  </button>

                  <div className="presets-wrap" ref={presetsWrapRef}>
                    <button
                      type="button"
                      className={`flat-btn ${presetsOpen ? 'is-active' : ''}`}
                      onClick={() => setPresetsOpen((prev) => !prev)}
                      aria-expanded={presetsOpen}
                    >
                      <Music2 size={14} />
                      <span>Presets</span>
                      <ChevronDown size={14} />
                    </button>

                    {presetsOpen && (
                      <div className="presets-popover" role="menu">
                        {PATTERN_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            className="preset-item"
                            onClick={() =>
                              handleApplyPreset(preset.chords, preset.recommendedBpm)
                            }
                          >
                            <span className="preset-item-name">{preset.name}</span>
                            <span className="preset-item-bpm tabular">
                              {preset.recommendedBpm} BPM
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Live Mic Chord Feedback Strip */}
              {micListenEnabled && (
                <div
                  className={`mic-live-strip is-${micFeedback?.status ?? 'silent'}`}
                  aria-live="polite"
                >
                  <div className="mic-live-left">
                    <span className="mic-live-dot" />
                    <strong>
                      {micFeedback ? micFeedback.hint : `Listening for ${currentChord.symbol}…`}
                    </strong>
                  </div>
                  <div className="mic-live-right tabular">
                    {micFeedback && micFeedback.status !== 'silent' ? (
                      <span>Clarity {micFeedback.clarity}%</span>
                    ) : (
                      <span>Strum your guitar near the mic</span>
                    )}
                  </div>
                </div>
              )}

              {micNotice && (
                <div className="alert-banner is-warn" style={{ marginTop: -8 }}>
                  <span>{micNotice}</span>
                </div>
              )}

              {/* 2, 3, or 4 Clean White Chord Cards */}
              <div className={`chord-grid cols-${patternChords.length}`}>
                {patternChords.map((chord, idx) => {
                  const isCurrentCard = phase === 'play' && activeChordIndex === idx;
                  const isUpNext =
                    phase === 'play' &&
                    isSwitchBeatNow &&
                    idx === nextChordIndex &&
                    nextChordIndex !== activeChordIndex;

                  return (
                    <ChordCard
                      key={`${idx}-${chord.id}`}
                      chord={chord}
                      slotIndex={idx}
                      patternLength={patternChords.length}
                      strumsPerBar={strumsPerBar}
                      isCurrentCard={isCurrentCard}
                      isUpNext={isUpNext}
                      activeBeatInBar={isCurrentCard ? activeBeatInBar : null}
                      isSwitchBeatNow={isCurrentCard && isSwitchBeatNow}
                      showDiagram={showDiagrams}
                      onSelectChange={() => setEditingSlot(idx)}
                      onPreviewAudio={() => handlePreviewChord(chord)}
                      onPreviewArpeggio={() => handlePreviewArpeggio(chord)}
                    />
                  );
                })}
              </div>

              {/* Clean Finger Color Key */}
              {showDiagrams && (
                <div className="finger-legend-bar" aria-label="Finger legend">
                  {FINGER_LEGEND.map((item) => (
                    <span key={item.finger} className="legend-item">
                      <span className="legend-dot" style={{ backgroundColor: item.color }}>
                        {item.finger}
                      </span>
                      <span>{item.name}</span>
                    </span>
                  ))}
                  <span className="legend-item">
                    <span className="legend-glyph">○</span>
                    <span>Open</span>
                  </span>
                  <span className="legend-item">
                    <span className="legend-glyph mute">×</span>
                    <span>Mute</span>
                  </span>
                </div>
              )}
            </section>

            {/* Open Minimal Control Row */}
            <ControlDeck
              bpm={bpm}
              onChangeBpm={setBpm}
              metronomeSound={metronomeSound}
              onChangeSound={(nextSound) => {
                setMetronomeSound(nextSound);
                if (!isPlaying && metronomeEnabled) {
                  engineRef.current?.playSampleClick(nextSound);
                }
              }}
              guitarTone={guitarTone}
              onChangeGuitarTone={(nextTone) => {
                setGuitarTone(nextTone);
                engineRef.current?.updateSettings({ guitarTone: nextTone });
                if (!isPlaying && patternChords[0]) {
                  engineRef.current?.playChordPreview(patternChords[0].frets);
                }
              }}
              metronomeEnabled={metronomeEnabled}
              onToggleMetronome={() => setMetronomeEnabled((prev) => !prev)}
              strumEnabled={strumEnabled}
              onToggleStrum={() => setStrumEnabled((prev) => !prev)}
              countInEnabled={countInEnabled}
              onToggleCountIn={() => setCountInEnabled((prev) => !prev)}
              accentBeatOne={accentBeatOne}
              onToggleAccent={() => setAccentBeatOne((prev) => !prev)}
              goal={goal}
              onChangeGoal={handleGoalChange}
              isPlaying={isPlaying}
              hasStartedSession={hasStartedSession}
              elapsedSeconds={elapsedSeconds}
              completedSwitches={completedBars}
              completedCycles={completedCycles}
              onTogglePlay={handleTogglePlay}
              onReset={handleReset}
            />
            </div>

            <aside
              className="practice-side-panel"
              aria-label="Lesson tips and navigation"
            >
              <div className="side-panel-badges">
                {effectiveLesson ? (
                  <>
                    <span className="lesson-num-badge tabular">
                      Lesson {lessonIndex + 1} / {BEGINNER_LESSONS.length}
                    </span>
                    {progress.completedLessonIds.includes(effectiveLesson.id) && (
                      <span className="lesson-done-tag">
                        <CheckCircle2 size={13} />
                        <span>Done</span>
                      </span>
                    )}
                  </>
                ) : (
                  <span className="lesson-num-badge">Practice Tips</span>
                )}
              </div>

              <h2 className="side-panel-title">
                {effectiveLesson
                  ? effectiveLesson.title
                  : patternChords.map((c) => c.symbol).join(' → ')}
              </h2>

              {pairCoachTip && (
                <div className="side-tip-highlight">
                  <div className="side-tip-label">
                    <Lightbulb size={17} />
                    <span>Finger Tip</span>
                  </div>
                  <p className="side-tip-body">{pairCoachTip}</p>
                </div>
              )}

              <div className="side-tips-section">
                <div className="side-tips-heading">
                  {effectiveLesson ? 'How to play this lesson' : 'Chord Tips'}
                </div>
                {effectiveLesson ? (
                  <ol className="side-tips-list">
                    {effectiveLesson.steps.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ol>
                ) : (
                  <ul className="side-tips-list">
                    {Array.from(
                      new Map(patternChords.map((c) => [c.id, c])).values()
                    ).map((chord) => (
                      <li key={chord.id}>
                        <strong>{chord.symbol}:</strong> {chord.tip}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="side-panel-actions">
                {nextLesson && (
                  <>
                    <div className="side-next-meta">
                      <span>Up next</span>
                      <strong>{nextLesson.title}</strong>
                    </div>
                    <button
                      type="button"
                      className="btn-primary btn-blue"
                      onClick={() => handleStartLesson(nextLesson)}
                      title={`Next: ${nextLesson.title}`}
                    >
                      <span>Next Lesson</span>
                      <ChevronRight size={18} strokeWidth={2.5} />
                    </button>
                  </>
                )}

                {prevLesson && (
                  <button
                    type="button"
                    className="btn-primary btn-outline"
                    onClick={() => handleStartLesson(prevLesson)}
                    title={`Previous: ${prevLesson.title}`}
                  >
                    <ChevronLeft size={16} />
                    <span>Previous Lesson</span>
                  </button>
                )}
              </div>
            </aside>
          </div>
        )}
      </main>

      <ChordPickerModal
        isOpen={editingSlot !== null}
        slotIndex={editingSlot ?? 0}
        currentChordId={editingSlot !== null ? patternIds[editingSlot] : ''}
        onSelect={handleSelectChordForSlot}
        onPreview={handlePreviewChord}
        onClose={() => setEditingSlot(null)}
      />

      <CompletionModal
        result={sessionResult}
        selectedRating={selectedSelfRating}
        nextLesson={completionNextLesson}
        onNextLesson={(lesson) => {
          setSessionResult(null);
          handleStartLesson(lesson);
        }}
        onSelectRating={handleSelectSelfRating}
        onAskTutorReview={handleAskTutorReviewSession}
        onRepeatSame={() => {
          setSessionResult(null);
          handleReset();
          setHasStartedSession(true);
          setIsPlaying(true);
          engineRef.current?.start({ resetPosition: true });
        }}
        onLevelUpBpm={() => {
          const bumped = Math.min(200, bpm + 5);
          setBpm(bumped);
          setSessionResult(null);
          handleReset();
          engineRef.current?.updateSettings({ bpm: bumped });
          setHasStartedSession(true);
          setIsPlaying(true);
          engineRef.current?.start({ resetPosition: true });
        }}
        onClose={() => {
          setSessionResult(null);
          handleReset();
        }}
      />

      <ShortcutsModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} />

      <AiTutorDrawer
        isOpen={tutorOpen}
        messages={tutorMessages}
        isThinking={tutorThinking}
        warningMsg={tutorWarning}
        settings={tutorSettings}
        onChangeSettings={(next) => {
          setTutorSettings(next);
          saveTutorSettings(next);
        }}
        onSendMessage={(text) => void handleSendTutorMessage(text)}
        onClearChat={() => {
          setTutorMessages([WELCOME_TUTOR_MESSAGE]);
          setTutorWarning(null);
        }}
        onLoadDrill={handleLoadDrill}
        onClose={() => setTutorOpen(false)}
      />
    </div>
  );
}

export default App;
