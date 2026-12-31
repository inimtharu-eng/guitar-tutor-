import React from 'react';
import { ArrowRight, Mic, RotateCcw, Sparkles, Trophy, X, Zap } from 'lucide-react';
import type { BeginnerLesson, SelfCheckRating, SessionResult } from '../types';
import { formatElapsed } from '../utils/time';

interface CompletionModalProps {
  result: SessionResult | null;
  selectedRating?: SelfCheckRating;
  nextLesson?: BeginnerLesson | null;
  onNextLesson?: (lesson: BeginnerLesson) => void;
  onSelectRating: (rating: SelfCheckRating) => void;
  onAskTutorReview: () => void;
  onRepeatSame: () => void;
  onLevelUpBpm: () => void;
  onClose: () => void;
}

const SELF_CHECK_OPTIONS: Array<{ value: SelfCheckRating; label: string; sub: string }> = [
  { value: 'clean', label: 'Clean & Smooth', sub: 'Felt good!' },
  { value: 'buzzy', label: 'A Bit Buzzy', sub: 'Almost there' },
  { value: 'struggled', label: 'Still Tricky', sub: 'Need slower speed' },
];

export const CompletionModal: React.FC<CompletionModalProps> = ({
  result,
  selectedRating,
  nextLesson,
  onNextLesson,
  onSelectRating,
  onAskTutorReview,
  onRepeatSame,
  onLevelUpBpm,
  onClose,
}) => {
  if (!result) return null;

  const nextBpm = Math.min(200, result.bpm + 5);
  const hasMicData = Boolean(
    result.micSummary && result.micSummary.enabled && result.micSummary.totalBars > 0
  );

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Goal complete"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel narrow victory-modal-panel">
        <button
          type="button"
          className="modal-close victory-close-btn"
          onClick={onClose}
          aria-label="Close popup"
          title="Close"
        >
          <X size={16} />
        </button>

        <div className="victory-hero">
          <div className="victory-title-row">
            <div className="victory-badge">
              <Trophy size={22} strokeWidth={2.2} />
            </div>
            <h2 className="victory-title">Session Complete!</h2>
          </div>

          <div className="victory-pattern">
            {result.chordSymbols.map((sym, idx) => (
              <React.Fragment key={`${sym}-${idx}`}>
                <span>{sym}</span>
                {idx < result.chordSymbols.length - 1 && (
                  <ArrowRight size={14} strokeWidth={2.4} />
                )}
              </React.Fragment>
            ))}
          </div>

          <div className="victory-stats-grid tabular">
            <div className="victory-stat">
              <span className="victory-stat-val">{formatElapsed(result.elapsedSeconds)}</span>
              <span className="victory-stat-lbl">Time</span>
            </div>
            <div className="victory-stat">
              <span className="victory-stat-val">{result.completedSwitches}</span>
              <span className="victory-stat-lbl">Switches</span>
            </div>
            <div className="victory-stat">
              <span className="victory-stat-val">{result.bpm}</span>
              <span className="victory-stat-lbl">BPM</span>
            </div>
          </div>

          {hasMicData && result.micSummary ? (
            <div className="victory-mic-box">
              <div className="victory-mic-head">
                <Mic size={14} />
                <span>Microphone Evaluation</span>
              </div>
              <div className="victory-mic-score tabular">
                <strong>{result.micSummary.averageClarity}%</strong> average clarity ·{' '}
                {result.micSummary.cleanBars}/{result.micSummary.totalBars} clean bars
              </div>
            </div>
          ) : (
            <div className="self-check-box">
              <div className="self-check-label">How did your chords sound? (Saves to Progress)</div>
              <div className="self-check-row">
                {SELF_CHECK_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`self-check-btn ${
                      selectedRating === opt.value ? 'is-selected' : ''
                    }`}
                    onClick={() => onSelectRating(opt.value)}
                  >
                    <strong>{opt.label}</strong>
                    <span>{opt.sub}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="victory-actions">
            {nextLesson && onNextLesson && (
              <button
                type="button"
                className="btn-primary btn-green"
                onClick={() => onNextLesson(nextLesson)}
              >
                <span>Next Lesson: {nextLesson.title}</span>
                <ArrowRight size={17} strokeWidth={2.4} />
              </button>
            )}

            <button
              type="button"
              className="btn-primary btn-blue"
              onClick={onAskTutorReview}
            >
              <Sparkles size={16} />
              <span>Ask AI Tutor to Review Session</span>
            </button>

            <div className="victory-secondary-row">
              <button
                type="button"
                className="btn-primary btn-outline"
                onClick={onRepeatSame}
              >
                <RotateCcw size={15} />
                <span>Do Again</span>
              </button>

              {result.bpm < 200 ? (
                <button
                  type="button"
                  className="btn-primary btn-outline"
                  onClick={onLevelUpBpm}
                >
                  <Zap size={15} fill="currentColor" />
                  <span>{nextBpm} BPM</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary btn-outline"
                  onClick={onClose}
                >
                  <span>Done</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
