import React from 'react';
import { ArrowRight, ListMusic, RefreshCw, Volume2 } from 'lucide-react';
import type { ChordDefinition } from '../types';
import { ChordDiagram } from './ChordDiagram';

interface ChordCardProps {
  chord: ChordDefinition;
  slotIndex: number;
  patternLength: number;
  strumsPerBar: number;
  isCurrentCard: boolean;
  isUpNext: boolean;
  activeBeatInBar: number | null;
  isSwitchBeatNow: boolean;
  showDiagram: boolean;
  onSelectChange: () => void;
  onPreviewAudio: () => void;
  onPreviewArpeggio: () => void;
}

export const ChordCard: React.FC<ChordCardProps> = ({
  chord,
  slotIndex,
  patternLength,
  strumsPerBar,
  isCurrentCard,
  isUpNext,
  activeBeatInBar,
  isSwitchBeatNow,
  showDiagram,
  onSelectChange,
  onPreviewAudio,
  onPreviewArpeggio,
}) => {
  const isChordLit = isCurrentCard && activeBeatInBar !== null && !isSwitchBeatNow;

  const cardClass = [
    'chord-card',
    !showDiagram ? 'no-diagram' : '',
    isCurrentCard && activeBeatInBar !== null
      ? isSwitchBeatNow
        ? 'is-active-switch'
        : 'is-active-strum'
      : '',
    isUpNext ? 'is-up-next' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const diagramHighlight = isChordLit
    ? 'strum'
    : isUpNext
      ? 'next'
      : isCurrentCard && isSwitchBeatNow
        ? 'switch'
        : 'none';

  return (
    <article className={cardClass}>
      <div className="chord-card-top">
        <div className="chord-slot-meta">
          <span className="slot-num">{slotIndex + 1}</span>
          <span className="chord-full-name" title={chord.name}>
            {chord.name}
          </span>
          {isUpNext && <span className="up-next-tag">Next</span>}
        </div>

        <div className="chord-card-tools">
          <button
            type="button"
            className={`mini-tool-btn ${patternLength === 4 ? 'audio-btn' : ''}`}
            onClick={onPreviewAudio}
            title={`Listen to real ${chord.name} strum`}
            aria-label={`Listen to real ${chord.name} strum`}
          >
            <Volume2 size={14} />
            {patternLength < 4 && <span>Strum</span>}
          </button>
          <button
            type="button"
            className={`mini-tool-btn ${patternLength === 4 ? 'audio-btn' : ''}`}
            onClick={onPreviewArpeggio}
            title={`Hear ${chord.name} strings one by one`}
            aria-label={`Hear ${chord.name} strings one by one`}
          >
            <ListMusic size={14} />
            {patternLength < 4 && <span>1-by-1</span>}
          </button>
          <button
            type="button"
            className="mini-tool-btn"
            onClick={onSelectChange}
            title={`Change chord ${slotIndex + 1}`}
          >
            <RefreshCw size={12} />
            <span>Change</span>
          </button>
        </div>
      </div>

      {/* Rhythm Strip on pure white */}
      <div className="rhythm-strip" aria-label={`Bar ${slotIndex + 1}: ${chord.symbol}`}>
        {[1, 2, 3, 4].map((beat) => {
          const isStrumBeat = beat <= strumsPerBar;
          const isBeatNow = isCurrentCard && activeBeatInBar === beat;

          return (
            <div key={beat} className="beat-col">
              <div className="beat-symbol-cell">
                {beat === 1 ? (
                  <button
                    type="button"
                    className={`chord-letter-btn ${isChordLit ? 'is-lit' : ''}`}
                    onClick={onSelectChange}
                    title={`Change ${chord.name}`}
                  >
                    <span>{chord.symbol}</span>
                    {chord.badge && <span className="chord-badge-sup">{chord.badge}</span>}
                  </button>
                ) : isStrumBeat ? (
                  <span
                    className={`strum-dash ${isBeatNow ? 'is-lit' : ''}`}
                    aria-label="Strum"
                  />
                ) : (
                  <span
                    className={`switch-gap ${isBeatNow ? 'is-lit' : ''}`}
                    aria-label="Switch"
                  >
                    <ArrowRight size={13} strokeWidth={2.6} />
                  </span>
                )}
              </div>

              <span
                className={`beat-num tabular ${
                  isBeatNow ? (isStrumBeat ? 'is-lit-strum' : 'is-lit-switch') : ''
                }`}
              >
                {beat}
              </span>
            </div>
          );
        })}
      </div>

      {showDiagram && (
        <div className="diagram-box">
          <ChordDiagram
            chord={chord}
            size={patternLength === 4 ? 'compact' : 'normal'}
            highlight={diagramHighlight}
          />
        </div>
      )}
    </article>
  );
};
