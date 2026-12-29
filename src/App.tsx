import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, Music2, Shuffle } from 'lucide-react';
import { MetronomeEngine } from './audio/metronomeEngine';
import { ChordCard } from './components/ChordCard';
import { ChordPickerModal } from './components/ChordPickerModal';
import { CompletionModal } from './components/CompletionModal';
import { ControlDeck } from './components/ControlDeck';
import { HeaderBar } from './components/HeaderBar';
import { ShortcutsModal } from './components/ShortcutsModal';
import { FINGER_LEGEND, PATTERN_PRESETS, getChordById } from './data/chords';
import type {
  BeatTickEvent,
  ChordDefinition,
  GoalConfig,
  MetronomeSound,
  PracticeStats,
  SessionResult,
} from './types';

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

export function App() {
  const [patternIds, setPatternIds] = useState<string[]>(['A', 'D']);
  const [strumsPerBar, setStrumsPerBar] = useState<number>(3);
  const [bpm, setBpm] = useState<number>(65);
  const [metronomeSound, setMetronomeSound] = useState<MetronomeSound>('woodblock');
  const [metronomeEnabled, setMetronomeEnabled] = useState<boolean>(true);
  const [strumEnabled, setStrumEnabled] = useState<boolean>(true);
  const [countInEnabled, setCountInEnabled] = useState<boolean>(true);
  const [accentBeatOne, setAccentBeatOne] = useState<boolean>(true);
  const [showDiagrams, setShowDiagrams] = useState<boolean>(true);

  const [goal, setGoal] = useState<GoalConfig>({
    mode: 'time',
    targetSeconds: 120,
    targetCycles: 10,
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
  const [stats, setStats] = useState<PracticeStats>(() => loadStats());

  const engineRef = useRef<MetronomeEngine | null>(null);
  const presetsWrapRef = useRef<HTMLDivElement | null>(null);

  const latestRef = useRef({
    goal,
    bpm,
    patternIds,
    strumsPerBar,
    elapsedSeconds,
    completedBars,
    completedCycles,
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
    };
  }, [goal, bpm, patternIds, strumsPerBar, elapsedSeconds, completedBars, completedCycles]);

  const patternChords = useMemo(
    () => patternIds.map((id) => getChordById(id)),
    [patternIds]
  );

  const patternFrets = useMemo(
    () => patternChords.map((chord) => [...chord.frets]),
    [patternChords]
  );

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

      setSessionResult({
        goalMode: snap.goal.mode,
        elapsedSeconds: finalElapsed,
        completedCycles: finalCycles,
        completedSwitches: finalSwitches,
        bpm: snap.bpm,
        chordSymbols: snap.patternIds.map((id) => getChordById(id).symbol),
        strumsPerBar: snap.strumsPerBar,
      });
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

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finishGoalSession]);

  useEffect(() => {
    engineRef.current?.updateSettings({
      bpm,
      patternFrets,
      strumsPerBar,
      sound: metronomeSound,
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
    metronomeEnabled,
    strumEnabled,
    accentBeatOne,
    countInEnabled,
    goal.mode,
    goal.targetCycles,
  ]);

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
      setElapsedSeconds(0);
      setCompletedBars(0);
      setCompletedCycles(0);
      setActiveChordIndex(0);
    }

    setHasStartedSession(true);
    setIsPlaying(true);
    engineRef.current?.start({ resetPosition: startingFresh });
  }, [isPlaying, hasStartedSession]);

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
        return;
      }

      if (editingSlot !== null || helpOpen || sessionResult !== null) return;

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
      } else if (e.key === 'ArrowUp' && !isFormControl) {
        e.preventDefault();
        setBpm((prev) => Math.min(200, prev + 5));
      } else if (e.key === 'ArrowDown' && !isFormControl) {
        e.preventDefault();
        setBpm((prev) => Math.max(30, prev - 5));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingSlot, helpOpen, sessionResult, handleTogglePlay, handleReset]);

  const handlePatternLengthChange = (newLen: number) => {
    if (newLen === patternIds.length) return;
    handleReset();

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
    setPatternIds((prev) => prev.map((id, idx) => (idx === editingSlot ? chordId : id)));
    const picked = getChordById(chordId);
    engineRef.current?.playChordPreview(picked.frets);
    setEditingSlot(null);
  };

  const handleApplyPreset = (chordIds: string[], recommendedBpm: number) => {
    handleReset();
    setPatternIds(chordIds);
    setBpm(recommendedBpm);
    setPresetsOpen(false);
  };

  const handleShufflePattern = () => {
    handleReset();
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

  const handleGoalChange = (nextGoal: GoalConfig) => {
    if (nextGoal.mode !== goal.mode) {
      handleReset();
    }
    setGoal(nextGoal);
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
        goal={goal}
        elapsedSeconds={elapsedSeconds}
        completedCycles={completedCycles}
        completedSwitches={completedBars}
        progressRatio={progressRatio}
        stats={stats}
        showDiagrams={showDiagrams}
        onToggleDiagrams={() => setShowDiagrams((prev) => !prev)}
        onOpenHelp={() => setHelpOpen(true)}
      />

      <main className="workspace">
        <section className="stage-section" aria-label="Chord switching stage">
          {/* Open Toolbar directly on white canvas */}
          <div className="stage-toolbar">
            <div className="toolbar-group">
              <div className="segmented" role="group" aria-label="Pattern length">
                {[2, 3, 4].map((count) => (
                  <button
                    key={count}
                    type="button"
                    className={`segmented-btn ${patternIds.length === count ? 'is-selected-blue' : ''}`}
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
                        onClick={() => handleApplyPreset(preset.chords, preset.recommendedBpm)}
                      >
                        <span className="preset-item-name">{preset.name}</span>
                        <span className="preset-item-bpm tabular">{preset.recommendedBpm} BPM</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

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
    </div>
  );
}

export default App;
