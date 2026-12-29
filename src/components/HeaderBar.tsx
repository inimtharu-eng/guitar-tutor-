import React from 'react';
import { Clock, Eye, EyeOff, HelpCircle, Repeat, Zap } from 'lucide-react';
import type { GoalConfig, PracticeStats } from '../types';
import { formatElapsed, formatTime } from '../utils/time';

interface HeaderBarProps {
  goal: GoalConfig;
  elapsedSeconds: number;
  completedCycles: number;
  completedSwitches: number;
  progressRatio: number;
  stats: PracticeStats;
  showDiagrams: boolean;
  onToggleDiagrams: () => void;
  onOpenHelp: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  goal,
  elapsedSeconds,
  completedCycles,
  completedSwitches,
  progressRatio,
  stats,
  showDiagrams,
  onToggleDiagrams,
  onOpenHelp,
}) => {
  const pct = Math.min(100, Math.max(0, progressRatio * 100));
  const remainingSeconds = Math.max(0, goal.targetSeconds - elapsedSeconds);

  return (
    <header className="lesson-header">
      <div className="lesson-header-inner">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <path
                d="M4 7h16M4 12h16M4 17h16"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                opacity="0.45"
              />
              <path
                d="M7 4v16M12 4v16M17 4v16"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="7" cy="12" r="2.5" fill="#FFFFFF" />
              <circle cx="12" cy="17" r="2.5" fill="#20B562" />
              <circle cx="17" cy="12" r="2.5" fill="#FFFFFF" />
            </svg>
          </div>
          <span className="brand-title">FretSwitch</span>
        </div>

        <div className="header-progress-wrap" aria-label="Practice goal progress">
          <div
            className="progress-track"
            role="progressbar"
            aria-valuenow={Math.round(pct)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress-fill" style={{ width: `${pct}%` }} />
          </div>

          <div className="progress-meta-text tabular">
            {goal.mode === 'time' ? (
              <>
                <Clock size={15} strokeWidth={2.2} />
                <span>{formatTime(remainingSeconds)}</span>
              </>
            ) : (
              <>
                <Repeat size={15} strokeWidth={2.2} />
                <span>
                  {completedCycles} / {goal.targetCycles}
                </span>
                <span style={{ color: '#CBD5E1' }}>·</span>
                <span style={{ color: '#606875' }}>{formatElapsed(elapsedSeconds)}</span>
              </>
            )}
          </div>
        </div>

        <div className="header-actions">
          <div
            className="streak-pill tabular"
            title={`${stats.totalSessions} completed · ${stats.totalSwitches} switches`}
          >
            <Zap size={14} fill="#E69B00" color="#E69B00" />
            <span>{stats.todaySessions}</span>
            {completedSwitches > 0 && (
              <span style={{ color: '#606875', fontWeight: 500 }}>· {completedSwitches}</span>
            )}
          </div>

          <button
            type="button"
            className={`flat-btn ${showDiagrams ? 'is-active' : ''}`}
            onClick={onToggleDiagrams}
            title={showDiagrams ? 'Hide diagrams' : 'Show diagrams'}
          >
            {showDiagrams ? <Eye size={15} /> : <EyeOff size={15} />}
            <span>Diagrams</span>
          </button>

          <button
            type="button"
            className="flat-btn icon-only"
            onClick={onOpenHelp}
            title="Keyboard shortcuts"
            aria-label="Keyboard shortcuts"
          >
            <HelpCircle size={16} />
          </button>
        </div>
      </div>
    </header>
  );
};
