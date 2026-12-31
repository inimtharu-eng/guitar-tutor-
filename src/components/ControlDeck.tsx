import React, { useRef } from 'react';
import {
  Clock,
  Gauge,
  Hand,
  Music,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GoalConfig, GoalMode, GuitarTone, MetronomeSound } from '../types';
import { formatElapsed, formatTime } from '../utils/time';

interface ControlDeckProps {
  bpm: number;
  onChangeBpm: (nextBpm: number) => void;
  metronomeSound: MetronomeSound;
  onChangeSound: (sound: MetronomeSound) => void;
  guitarTone: GuitarTone;
  onChangeGuitarTone: (tone: GuitarTone) => void;
  metronomeEnabled: boolean;
  onToggleMetronome: () => void;
  strumEnabled: boolean;
  onToggleStrum: () => void;
  countInEnabled: boolean;
  onToggleCountIn: () => void;
  accentBeatOne: boolean;
  onToggleAccent: () => void;
  goal: GoalConfig;
  onChangeGoal: (next: GoalConfig) => void;
  isPlaying: boolean;
  hasStartedSession: boolean;
  elapsedSeconds: number;
  completedSwitches: number;
  completedCycles: number;
  onTogglePlay: () => void;
  onReset: () => void;
}

const TIME_PRESETS = [60, 120, 180, 300];
const REPS_PRESETS = [5, 10, 15, 25];

const SOUND_OPTIONS: { id: MetronomeSound; label: string }[] = [
  { id: 'woodblock', label: 'Wood' },
  { id: 'click', label: 'Click' },
  { id: 'soft', label: 'Soft' },
];

const GUITAR_TONE_OPTIONS: { id: GuitarTone; label: string }[] = [
  { id: 'steel', label: 'Steel' },
  { id: 'nylon', label: 'Nylon' },
  { id: 'electric', label: 'Electric' },
];

export const ControlDeck: React.FC<ControlDeckProps> = ({
  bpm,
  onChangeBpm,
  metronomeSound,
  onChangeSound,
  guitarTone,
  onChangeGuitarTone,
  metronomeEnabled,
  onToggleMetronome,
  strumEnabled,
  onToggleStrum,
  countInEnabled,
  onToggleCountIn,
  accentBeatOne,
  onToggleAccent,
  goal,
  onChangeGoal,
  isPlaying,
  hasStartedSession,
  elapsedSeconds,
  completedSwitches,
  completedCycles,
  onTogglePlay,
  onReset,
}) => {
  const tapTimesRef = useRef<number[]>([]);

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2400);
    recent.push(now);
    if (recent.length > 6) recent.shift();
    tapTimesRef.current = recent;

    if (recent.length >= 2) {
      let totalInterval = 0;
      for (let i = 1; i < recent.length; i += 1) {
        totalInterval += recent[i] - recent[i - 1];
      }
      const avgMs = totalInterval / (recent.length - 1);
      const calculatedBpm = Math.round(60000 / avgMs);
      onChangeBpm(Math.max(30, Math.min(200, calculatedBpm)));
    }
  };

  const setGoalMode = (mode: GoalMode) => {
    onChangeGoal({ ...goal, mode });
  };

  const adjustTimeTarget = (deltaSec: number) => {
    const next = Math.max(30, Math.min(1800, goal.targetSeconds + deltaSec));
    onChangeGoal({ ...goal, targetSeconds: next });
  };

  const adjustCyclesTarget = (delta: number) => {
    const next = Math.max(1, Math.min(100, goal.targetCycles + delta));
    onChangeGoal({ ...goal, targetCycles: next });
  };

  return (
    <section className="control-deck" aria-label="Practice controls">
      {/* TEMPO & AUDIO */}
      <div className="deck-panel">
        <div className="deck-panel-head">
          <span className="deck-title">
            <Gauge size={15} />
            Tempo
          </span>

          <div className="segmented" role="group" aria-label="Metronome tone">
            {SOUND_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`segmented-btn ${metronomeSound === opt.id ? 'is-selected' : ''}`}
                style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                onClick={() => onChangeSound(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="bpm-readout-row">
          <div className="bpm-big">
            <span className="bpm-number tabular">{bpm}</span>
            <span className="bpm-unit">BPM</span>
          </div>

          <button type="button" className="flat-btn" onClick={handleTapTempo}>
            <Hand size={14} />
            <span>Tap</span>
          </button>
        </div>

        <div className="bpm-slider-row">
          <button
            type="button"
            className="step-btn"
            onClick={() => onChangeBpm(Math.max(30, bpm - 5))}
            aria-label="Decrease tempo by 5 BPM"
          >
            -5
          </button>
          <button
            type="button"
            className="step-btn"
            onClick={() => onChangeBpm(Math.max(30, bpm - 1))}
            aria-label="Decrease tempo by 1 BPM"
          >
            −
          </button>

          <input
            type="range"
            min={30}
            max={200}
            step={1}
            value={bpm}
            onChange={(e) => onChangeBpm(Number(e.target.value))}
            className="flat-slider"
            aria-label="Tempo in beats per minute"
          />

          <button
            type="button"
            className="step-btn"
            onClick={() => onChangeBpm(Math.min(200, bpm + 1))}
            aria-label="Increase tempo by 1 BPM"
          >
            +
          </button>
          <button
            type="button"
            className="step-btn"
            onClick={() => onChangeBpm(Math.min(200, bpm + 5))}
            aria-label="Increase tempo by 5 BPM"
          >
            +5
          </button>
        </div>

        <div className="metronome-chips-row">
          <button
            type="button"
            className={`toggle-chip ${metronomeEnabled ? 'is-on' : 'is-muted'}`}
            onClick={onToggleMetronome}
          >
            {metronomeEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            <span>Click</span>
          </button>

          <button
            type="button"
            className={`toggle-chip ${strumEnabled ? 'is-on' : ''}`}
            onClick={onToggleStrum}
          >
            <Music size={13} />
            <span>Guitar Strum</span>
          </button>

          <button
            type="button"
            className={`toggle-chip ${countInEnabled ? 'is-on' : ''}`}
            onClick={onToggleCountIn}
          >
            Count-in
          </button>

          <button
            type="button"
            className={`toggle-chip ${accentBeatOne ? 'is-on' : ''}`}
            onClick={onToggleAccent}
          >
            Accent 1
          </button>
        </div>

        <div className="guitar-tone-row">
          <span className="guitar-tone-label">Guitar Sound</span>
          <div className="segmented" role="group" aria-label="Guitar sound tone">
            {GUITAR_TONE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`segmented-btn ${guitarTone === opt.id ? 'is-selected-blue' : ''}`}
                style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                onClick={() => onChangeGuitarTone(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* PRACTICE GOAL */}
      <div className="deck-panel">
        <div className="deck-panel-head">
          <span className="deck-title">
            {goal.mode === 'time' ? <Clock size={15} /> : <Repeat size={15} />}
            Goal
          </span>

          <div className="segmented" role="tablist" aria-label="Goal type">
            <button
              type="button"
              role="tab"
              aria-selected={goal.mode === 'time'}
              className={`segmented-btn ${goal.mode === 'time' ? 'is-selected-green' : ''}`}
              style={{ padding: '4px 12px', fontSize: '0.78rem' }}
              onClick={() => setGoalMode('time')}
            >
              Time
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={goal.mode === 'reps'}
              className={`segmented-btn ${goal.mode === 'reps' ? 'is-selected-green' : ''}`}
              style={{ padding: '4px 12px', fontSize: '0.78rem' }}
              onClick={() => setGoalMode('reps')}
            >
              Reps
            </button>
          </div>
        </div>

        {goal.mode === 'time' ? (
          <>
            <div className="goal-stepper-row">
              <span className="goal-readout-main tabular">{formatTime(goal.targetSeconds)}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="step-btn"
                  onClick={() => adjustTimeTarget(-30)}
                  aria-label="Subtract 30 seconds"
                >
                  −
                </button>
                <button
                  type="button"
                  className="step-btn"
                  onClick={() => adjustTimeTarget(30)}
                  aria-label="Add 30 seconds"
                >
                  +
                </button>
              </div>
            </div>

            <div className="goal-presets-row">
              {TIME_PRESETS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  className={`preset-chip ${goal.targetSeconds === sec ? 'is-selected' : ''}`}
                  onClick={() => onChangeGoal({ ...goal, targetSeconds: sec })}
                >
                  {sec / 60}m
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <div className="goal-stepper-row">
              <span className="goal-readout-main tabular">
                {goal.targetCycles} {goal.targetCycles === 1 ? 'cycle' : 'cycles'}
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="step-btn"
                  onClick={() => adjustCyclesTarget(-1)}
                  aria-label="Decrease cycles"
                >
                  −
                </button>
                <button
                  type="button"
                  className="step-btn"
                  onClick={() => adjustCyclesTarget(1)}
                  aria-label="Increase cycles"
                >
                  +
                </button>
              </div>
            </div>

            <div className="goal-presets-row">
              {REPS_PRESETS.map((cycles) => (
                <button
                  key={cycles}
                  type="button"
                  className={`preset-chip ${goal.targetCycles === cycles ? 'is-selected' : ''}`}
                  onClick={() => onChangeGoal({ ...goal, targetCycles: cycles })}
                >
                  {cycles}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* PRIMARY ACTION */}
      <div className="deck-panel action-hub">
        <div className="live-session-stats tabular">
          <span>
            Time <strong>{formatElapsed(elapsedSeconds)}</strong>
          </span>
          <span>
            Switches <strong>{completedSwitches}</strong>
            {completedCycles > 0 ? ` · ${completedCycles}c` : ''}
          </span>
        </div>

        <button
          type="button"
          className={`btn-primary ${isPlaying ? 'btn-dark' : 'btn-green'}`}
          onClick={onTogglePlay}
        >
          {isPlaying ? (
            <>
              <Pause size={18} fill="currentColor" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play size={18} fill="currentColor" />
              <span>{hasStartedSession ? 'Resume' : 'Start Practice'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          className="btn-primary btn-outline"
          onClick={onReset}
          disabled={!hasStartedSession && !isPlaying}
        >
          <RotateCcw size={15} />
          <span>Reset</span>
        </button>
      </div>
    </section>
  );
};
