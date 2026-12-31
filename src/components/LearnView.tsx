import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Play,
  Radio,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { FINGER_LEGEND, getChordById } from '../data/chords';
import { BEGINNER_LESSONS, BUZZ_FREE_RULES, GUITAR_STRINGS } from '../data/curriculum';
import type { BeginnerLesson, ProgressStore } from '../types';
import { ChordDiagram } from './ChordDiagram';

interface LearnViewProps {
  progress: ProgressStore;
  onToggleDayZeroComplete: () => void;
  onPlayString: (stringIndex: number) => void;
  onPreviewChord: (chordId: string) => void;
  onStartLesson: (lesson: BeginnerLesson) => void;
  onOpenTuner: () => void;
  onOpenTutorWithPrompt: (prompt: string) => void;
}

export const LearnView: React.FC<LearnViewProps> = ({
  progress,
  onToggleDayZeroComplete,
  onPlayString,
  onPreviewChord,
  onStartLesson,
  onOpenTuner,
  onOpenTutorWithPrompt,
}) => {
  const [dayZeroExpanded, setDayZeroExpanded] = useState<boolean>(!progress.dayZeroCompleted);
  const [activeStringIdx, setActiveStringIdx] = useState<number | null>(null);
  const sampleChord = getChordById('Am');

  const nextLesson =
    BEGINNER_LESSONS.find((l) => !progress.completedLessonIds.includes(l.id)) ??
    BEGINNER_LESSONS[0];

  const stages = Array.from(new Set(BEGINNER_LESSONS.map((l) => l.stage)));

  const handlePluckString = (idx: number) => {
    setActiveStringIdx(idx);
    onPlayString(idx);
    window.setTimeout(() => {
      setActiveStringIdx((prev) => (prev === idx ? null : prev));
    }, 650);
  };

  return (
    <div className="view-stack">
      {/* Top Hero Banner: Next Recommended Step */}
      <section className="hero-banner">
        <div className="hero-banner-copy">
          <span className="pill-tag is-blue">
            <BookOpen size={13} />
            <span>Zero-to-Song Guided Path</span>
          </span>
          <h1 className="page-title">
            {progress.completedLessonIds.length === 0
              ? 'Start Your Guitar Journey from Day 0'
              : `Next Up: ${nextLesson.title}`}
          </h1>
          <p className="page-subtitle">
            {progress.completedLessonIds.length === 0
              ? 'No music background needed! Follow each short step below — tune your strings, learn your first 2 easy chords, and let your AI Tutor guide your progress.'
              : nextLesson.subtitle}
          </p>
        </div>

        <div className="hero-banner-actions">
          <button
            type="button"
            className="btn-primary btn-green"
            onClick={() => onStartLesson(nextLesson)}
          >
            <Play size={16} fill="currentColor" />
            <span>
              {progress.completedLessonIds.length === 0
                ? 'Try Lesson 1 (Em ↔ Am)'
                : 'Start Next Lesson'}
            </span>
          </button>

          <div className="hero-secondary-row">
            <button type="button" className="flat-btn" onClick={onOpenTuner}>
              <Radio size={14} />
              <span>Tune Guitar First</span>
            </button>
            <button
              type="button"
              className="flat-btn"
              onClick={() =>
                onOpenTutorWithPrompt(
                  'I am an absolute beginner with zero music knowledge. How should I start today?'
                )
              }
            >
              <Sparkles size={14} />
              <span>Ask AI Tutor</span>
            </button>
          </div>
        </div>
      </section>

      {/* Day-0 Interactive Basics */}
      <section className="section-card">
        <div className="section-card-head">
          <div>
            <div className="section-eyebrow">
              <span>Stage 0 · Before Your First Chord</span>
              {progress.dayZeroCompleted && (
                <span className="status-chip is-done">
                  <CheckCircle2 size={12} />
                  <span>Completed</span>
                </span>
              )}
            </div>
            <h2 className="section-title">Day-0 Guitar Basics (No Music Theory Needed)</h2>
          </div>

          <div className="section-head-actions">
            <button
              type="button"
              className={`flat-btn ${progress.dayZeroCompleted ? 'is-active' : ''}`}
              onClick={onToggleDayZeroComplete}
            >
              <CheckCircle2 size={14} />
              <span>{progress.dayZeroCompleted ? 'Done' : 'Mark Basics Done'}</span>
            </button>
            <button
              type="button"
              className="flat-btn icon-only"
              onClick={() => setDayZeroExpanded((prev) => !prev)}
              aria-label={dayZeroExpanded ? 'Collapse Day-0 Basics' : 'Expand Day-0 Basics'}
            >
              {dayZeroExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
          </div>
        </div>

        {dayZeroExpanded && (
          <div className="day-zero-grid">
            {/* Card 1: 6 Interactive Strings */}
            <div className="sub-panel">
              <div className="sub-panel-title">1. Meet Your 6 Strings (Click to Hear!)</div>
              <p className="sub-panel-desc">
                Remember the order from thickest (top) to thinnest (bottom) with:{' '}
                <strong>“Eddie Ate Dynamite, Good Bye Eddie”</strong>.
              </p>

              <div className="strings-interactive-list">
                {GUITAR_STRINGS.map((str) => (
                  <button
                    key={str.note}
                    type="button"
                    className={`string-row-btn ${activeStringIdx === str.index ? 'is-ringing' : ''}`}
                    onClick={() => handlePluckString(str.index)}
                  >
                    <span className="string-num-badge">#{str.stringNumber}</span>
                    <span className="string-note-name">{str.label}</span>
                    <span className="string-mnemonic">“{str.mnemonicWord}”</span>
                    <span className="string-desc-mini">{str.description}</span>
                    <Volume2 size={14} className="string-audio-ico" />
                  </button>
                ))}
              </div>
            </div>

            {/* Card 2: How to Read a Chord Box */}
            <div className="sub-panel">
              <div className="sub-panel-title">2. How to Read a Chord Diagram</div>
              <p className="sub-panel-desc">
                Imagine holding your guitar upright facing you. Vertical lines are the 6 strings;
                horizontal boxes are the <strong>frets</strong> (numbered 1, 2, 3 from the top).
              </p>

              <div className="chord-anatomy-row">
                <div className="chord-anatomy-diagram">
                  <ChordDiagram chord={sampleChord} size="compact" />
                  <span className="anatomy-caption">Example: A Minor (Am)</span>
                </div>

                <ul className="anatomy-bullets">
                  <li>
                    <strong>Colored circles (1–4):</strong> Which left-hand finger presses that
                    spot.
                  </li>
                  <li>
                    <strong>○ Open circle:</strong> Play that string without pressing any finger.
                  </li>
                  <li>
                    <strong>× Red cross:</strong> Skip / do not strum that string.
                  </li>
                </ul>
              </div>

              <div className="mini-finger-strip">
                {FINGER_LEGEND.map((item) => (
                  <span key={item.finger} className="legend-item">
                    <span className="legend-dot" style={{ backgroundColor: item.color }}>
                      {item.finger}
                    </span>
                    <span>{item.name}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* Card 3: 3 Rules to Stop String Buzz */}
            <div className="sub-panel sub-panel-full">
              <div className="sub-panel-title">3. Three Golden Rules for Clean, Buzz-Free Sound</div>
              <div className="rules-three-col">
                {BUZZ_FREE_RULES.map((rule, idx) => (
                  <div key={rule.title} className="rule-card">
                    <span className="rule-step-num">{idx + 1}</span>
                    <div>
                      <div className="rule-title">{rule.title}</div>
                      <p className="rule-detail">{rule.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 5-Stage Guided Beginner Roadmap */}
      <section className="roadmap-stack">
        {stages.map((stageNum) => {
          const stageLessons = BEGINNER_LESSONS.filter((l) => l.stage === stageNum);
          const stageTitle = stageLessons[0]?.stageTitle ?? `Stage ${stageNum}`;
          const completedInStage = stageLessons.filter((l) =>
            progress.completedLessonIds.includes(l.id)
          ).length;

          return (
            <div key={stageNum} className="stage-block">
              <div className="stage-block-head">
                <h2 className="stage-block-title">{stageTitle}</h2>
                <span className="stage-progress-badge tabular">
                  {completedInStage} / {stageLessons.length} done
                </span>
              </div>

              <div className="lessons-grid">
                {stageLessons.map((lesson) => {
                  const isDone = progress.completedLessonIds.includes(lesson.id);
                  const isRecommended = lesson.id === nextLesson.id && !isDone;
                  return (
                    <article
                      key={lesson.id}
                      className={`lesson-card ${isDone ? 'is-completed' : ''} ${
                        isRecommended ? 'is-recommended' : ''
                      }`}
                    >
                      <div className="lesson-card-top">
                        <div className="lesson-chords-pills">
                          {lesson.chordIds.map((cid, idx) => {
                            const chord = getChordById(cid);
                            return (
                              <React.Fragment key={`${lesson.id}-${cid}-${idx}`}>
                                <button
                                  type="button"
                                  className="chord-mini-pill chord-mini-pill-btn"
                                  onClick={() => onPreviewChord(cid)}
                                  title={`Click to hear real ${chord.name} sound`}
                                  aria-label={`Hear real ${chord.name} chord`}
                                >
                                  <Volume2 size={11} />
                                  <span>{chord.symbol}</span>
                                </button>
                                {idx < lesson.chordIds.length - 1 && (
                                  <ArrowRight size={12} color="#94A3B8" />
                                )}
                              </React.Fragment>
                            );
                          })}
                        </div>

                        {isDone ? (
                          <span className="status-chip is-done">
                            <CheckCircle2 size={12} />
                            <span>Done</span>
                          </span>
                        ) : isRecommended ? (
                          <span className="status-chip is-next">Recommended</span>
                        ) : (
                          <span className="status-chip tabular">{lesson.recommendedBpm} BPM</span>
                        )}
                      </div>

                      <h3 className="lesson-card-title">{lesson.title}</h3>
                      <p className="lesson-card-sub">{lesson.subtitle}</p>

                      <ol className="lesson-steps-list">
                        {lesson.steps.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>

                      <div className="anchor-tip-box">
                        <strong>Finger Trick:</strong> {lesson.anchorTip}
                      </div>

                      <div className="lesson-card-footer">
                        <span className="lesson-meta-text tabular">
                          {lesson.recommendedBpm} BPM ·{' '}
                          {lesson.strumsPerBar === 4
                            ? '4 strums'
                            : `${lesson.strumsPerBar} + ${4 - lesson.strumsPerBar} sw`}{' '}
                          · {lesson.targetCycles} cycles
                        </span>

                        <button
                          type="button"
                          className={`flat-btn ${isRecommended ? 'is-active' : ''}`}
                          onClick={() => onStartLesson(lesson)}
                        >
                          <Play size={13} fill="currentColor" />
                          <span>{isDone ? 'Practice Again' : 'Start Lesson'}</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
};
