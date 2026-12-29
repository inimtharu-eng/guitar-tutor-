import React from 'react';
import { ArrowRight, RotateCcw, Trophy, Zap } from 'lucide-react';
import type { SessionResult } from '../types';
import { formatElapsed } from '../utils/time';

interface CompletionModalProps {
  result: SessionResult | null;
  onRepeatSame: () => void;
  onLevelUpBpm: () => void;
  onClose: () => void;
}

export const CompletionModal: React.FC<CompletionModalProps> = ({
  result,
  onRepeatSame,
  onLevelUpBpm,
  onClose,
}) => {
  if (!result) return null;

  const nextBpm = Math.min(200, result.bpm + 5);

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
      <div className="modal-panel narrow">
        <div className="victory-hero">
          <div className="victory-badge">
            <Trophy size={30} strokeWidth={2.1} />
          </div>

          <h2 className="victory-title">Goal Complete</h2>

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

          <div className="victory-actions">
            {result.bpm < 200 && (
              <button
                type="button"
                className="btn-primary btn-green"
                onClick={onLevelUpBpm}
              >
                <Zap size={17} fill="currentColor" />
                <span>Practice at {nextBpm} BPM</span>
              </button>
            )}

            <div className="victory-secondary-row">
              <button
                type="button"
                className="btn-primary btn-outline"
                onClick={onRepeatSame}
              >
                <RotateCcw size={15} />
                <span>Repeat</span>
              </button>
              <button
                type="button"
                className="btn-primary btn-outline"
                onClick={onClose}
              >
                <span>Done</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
