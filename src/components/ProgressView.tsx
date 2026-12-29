import React from 'react';
import {
  ArrowRight,
  Award,
  Flame,
  Play,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { CHORDS, getChordById } from '../data/chords';
import type {
  LearnerEvaluation,
  PracticeStats,
  ProgressStore,
  RecommendedDrill,
} from '../types';
import { formatElapsed } from '../utils/time';

interface ProgressViewProps {
  progress: ProgressStore;
  stats: PracticeStats;
  evaluation: LearnerEvaluation;
  onStartDrill: (drill: RecommendedDrill) => void;
  onAskTutorEvaluate: () => void;
}

const BEGINNER_CORE_CHORD_IDS = ['Em', 'Am', 'A', 'D', 'E', 'G', 'C', 'Dm', 'F-easy'];

function formatShortDate(timestamp: number): string {
  const d = new Date(timestamp);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const ProgressView: React.FC<ProgressViewProps> = ({
  progress,
  stats,
  evaluation,
  onStartDrill,
  onAskTutorEvaluate,
}) => {
  const totalMinutes = Math.max(
    stats.totalSecondsPracticed > 0 ? 1 : 0,
    Math.round(stats.totalSecondsPracticed / 60)
  );

  const displayedChords = BEGINNER_CORE_CHORD_IDS.map((id) => ({
    def: getChordById(id),
    record: progress.chordMastery[id],
  }));

  // Include any extra chords user practiced beyond the beginner 9
  const extraChords = Object.values(progress.chordMastery)
    .filter((rec) => !BEGINNER_CORE_CHORD_IDS.includes(rec.chordId))
    .map((rec) => ({
      def: CHORDS.find((c) => c.id === rec.chordId) ?? getChordById(rec.chordId),
      record: rec,
    }));

  const allChordTiles = [...displayedChords, ...extraChords];

  return (
    <div className="view-stack">
      {/* Top Skill Score + KPI Row */}
      <section className="progress-hero-grid">
        <div className="score-card">
          <div className="score-card-head">
            <span className="pill-tag is-green">
              <Award size={13} />
              <span>{evaluation.stageLabel}</span>
            </span>
            <span className="score-big tabular">
              {evaluation.skillScore}
              <small>/100</small>
            </span>
          </div>

          <div className="progress-track" style={{ flex: 'none', width: '100%', height: 10 }}>
            <div className="progress-fill" style={{ width: `${evaluation.skillScore}%` }} />
          </div>

          <ul className="strengths-list">
            {evaluation.strengths.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>

        <div className="kpi-four-grid tabular">
          <div className="kpi-tile">
            <span className="kpi-icon is-amber">
              <Flame size={16} />
            </span>
            <span className="kpi-val">{progress.streakDays}</span>
            <span className="kpi-lbl">Day Streak</span>
          </div>

          <div className="kpi-tile">
            <span className="kpi-icon is-blue">
              <Target size={16} />
            </span>
            <span className="kpi-val">{stats.totalSessions}</span>
            <span className="kpi-lbl">Sessions</span>
          </div>

          <div className="kpi-tile">
            <span className="kpi-icon is-green">
              <TrendingUp size={16} />
            </span>
            <span className="kpi-val">{stats.totalSwitches}</span>
            <span className="kpi-lbl">Total Switches</span>
          </div>

          <div className="kpi-tile">
            <span className="kpi-icon">
              <Award size={16} />
            </span>
            <span className="kpi-val">{totalMinutes}m</span>
            <span className="kpi-lbl">Time Practiced</span>
          </div>
        </div>
      </section>

      {/* Recommended Next Step + AI Evaluation CTA */}
      <section className="recommended-banner">
        <div className="recommended-copy">
          <span className="section-eyebrow">Recommended Next Drill</span>
          <h2 className="section-title">{evaluation.recommendedDrill.title}</h2>
          <p className="page-subtitle">{evaluation.recommendedDrill.reason}</p>
          <div className="lesson-chords-pills" style={{ marginTop: 10 }}>
            {evaluation.recommendedDrill.chordIds.map((id, idx) => (
              <React.Fragment key={`${id}-${idx}`}>
                <span className="chord-mini-pill">{getChordById(id).symbol}</span>
                {idx < evaluation.recommendedDrill.chordIds.length - 1 && (
                  <ArrowRight size={12} color="#94A3B8" />
                )}
              </React.Fragment>
            ))}
            <span className="status-chip tabular" style={{ marginLeft: 6 }}>
              {evaluation.recommendedDrill.bpm} BPM
            </span>
          </div>
        </div>

        <div className="recommended-actions">
          <button
            type="button"
            className="btn-primary btn-green"
            onClick={() => onStartDrill(evaluation.recommendedDrill)}
          >
            <Play size={16} fill="currentColor" />
            <span>Practice This Now</span>
          </button>

          <button type="button" className="btn-primary btn-outline" onClick={onAskTutorEvaluate}>
            <Sparkles size={15} />
            <span>Ask AI Tutor to Evaluate Me</span>
          </button>
        </div>
      </section>

      {/* Chord Mastery Matrix */}
      <section className="section-card">
        <div className="section-card-head">
          <div>
            <span className="section-eyebrow">Chord Mastery</span>
            <h2 className="section-title">Your Core Beginner Chords</h2>
          </div>
          <span className="stage-progress-badge tabular">
            {evaluation.masteredChordsCount} mastered · {evaluation.completedLessonsCount}/
            {evaluation.totalLessonsCount} lessons
          </span>
        </div>

        <div className="mastery-grid">
          {allChordTiles.map(({ def, record }) => {
            const level = record?.level ?? 'new';
            return (
              <div key={def.id} className={`mastery-tile is-${level}`}>
                <div className="mastery-tile-top">
                  <span className="mastery-sym">
                    {def.symbol}
                    {def.badge ? <small className="mastery-sup">{def.badge}</small> : null}
                  </span>
                  <span className={`mastery-pill is-${level}`}>{level}</span>
                </div>
                <div className="mastery-name">{def.name}</div>
                <div className="mastery-meta tabular">
                  {record ? (
                    <>
                      <span>{record.averageClarity}% clarity</span>
                      <span>·</span>
                      <span>{record.bestBpm} BPM</span>
                    </>
                  ) : (
                    <span>Not practiced yet</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Weak Spots & Recent History Two-Column */}
      <section className="two-col-section">
        <div className="section-card">
          <div className="section-card-head">
            <div>
              <span className="section-eyebrow">Diagnostics</span>
              <h2 className="section-title">Transitions to Polish</h2>
            </div>
          </div>

          {evaluation.weakTransitions.length === 0 ? (
            <p className="empty-state-text">
              Complete a couple of practice sessions (with Mic Listen or Self-Check) and I will
              automatically pinpoint which chord switches need the most love.
            </p>
          ) : (
            <div className="diagnostics-list">
              {evaluation.weakTransitions.map((tr) => {
                const fromSym = getChordById(tr.fromId).symbol;
                const toSym = getChordById(tr.toId).symbol;
                return (
                  <div key={tr.key} className="diagnostic-row">
                    <div>
                      <div className="diagnostic-pair">
                        {fromSym} → {toSym}
                      </div>
                      <div className="diagnostic-sub tabular">
                        Avg clarity {tr.averageClarity}% · Best {tr.bestBpm} BPM ({tr.sessions}{' '}
                        {tr.sessions === 1 ? 'run' : 'runs'})
                      </div>
                    </div>

                    <button
                      type="button"
                      className="flat-btn"
                      onClick={() =>
                        onStartDrill({
                          title: `Polish ${fromSym} ↔ ${toSym}`,
                          reason: 'Focused 2-chord transition drill.',
                          chordIds: [tr.fromId, tr.toId],
                          bpm: Math.max(48, tr.bestBpm - 5),
                          strumsPerBar: 2,
                          targetCycles: 8,
                        })
                      }
                    >
                      <Play size={12} fill="currentColor" />
                      <span>Drill</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="section-card">
          <div className="section-card-head">
            <div>
              <span className="section-eyebrow">Activity Log</span>
              <h2 className="section-title">Recent Practice Sessions</h2>
            </div>
          </div>

          {progress.history.length === 0 ? (
            <p className="empty-state-text">
              No completed sessions yet — finish your first practice run and it will appear here
              with your speed and clarity score!
            </p>
          ) : (
            <div className="history-list">
              {progress.history.slice(0, 8).map((entry) => (
                <div key={entry.id} className="history-row">
                  <div>
                    <div className="history-chords">{entry.chordSymbols.join(' → ')}</div>
                    <div className="history-meta tabular">
                      {formatShortDate(entry.timestamp)} · {entry.bpm} BPM ·{' '}
                      {entry.completedSwitches} switches · {formatElapsed(entry.elapsedSeconds)}
                    </div>
                  </div>

                  <div className="history-score-col">
                    {typeof entry.micClarity === 'number' ? (
                      <span
                        className={`status-chip tabular ${
                          entry.micClarity >= 72 ? 'is-done' : 'is-warn'
                        }`}
                      >
                        Mic {entry.micClarity}%
                      </span>
                    ) : entry.selfRating ? (
                      <span
                        className={`status-chip ${
                          entry.selfRating === 'clean'
                            ? 'is-done'
                            : entry.selfRating === 'buzzy'
                              ? 'is-warn'
                              : ''
                        }`}
                      >
                        {entry.selfRating === 'clean'
                          ? 'Clean'
                          : entry.selfRating === 'buzzy'
                            ? 'A bit buzzy'
                            : 'Tricky'}
                      </span>
                    ) : (
                      <span className="status-chip">Done</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
