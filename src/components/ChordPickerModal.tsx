import React, { useState } from 'react';
import { Check, Volume2, X } from 'lucide-react';
import { CHORDS } from '../data/chords';
import type { ChordCategory, ChordDefinition } from '../types';
import { ChordDiagram } from './ChordDiagram';

interface ChordPickerModalProps {
  isOpen: boolean;
  slotIndex: number;
  currentChordId: string;
  onSelect: (chordId: string) => void;
  onPreview: (chord: ChordDefinition) => void;
  onClose: () => void;
}

export const ChordPickerModal: React.FC<ChordPickerModalProps> = ({
  isOpen,
  slotIndex,
  currentChordId,
  onSelect,
  onPreview,
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | ChordCategory>('all');

  if (!isOpen) return null;

  const filteredChords =
    filter === 'all' ? CHORDS : CHORDS.filter((c) => c.category === filter);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Choose chord for slot ${slotIndex + 1}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-head">
          <h2 className="modal-title">Chord #{slotIndex + 1}</h2>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="segmented" role="tablist" aria-label="Chord category" style={{ alignSelf: 'flex-start' }}>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              className={`segmented-btn ${filter === 'all' ? 'is-selected' : ''}`}
              onClick={() => setFilter('all')}
            >
              All ({CHORDS.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'major'}
              className={`segmented-btn ${filter === 'major' ? 'is-selected-blue' : ''}`}
              onClick={() => setFilter('major')}
            >
              Major ({CHORDS.filter((c) => c.category === 'major').length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'minor'}
              className={`segmented-btn ${filter === 'minor' ? 'is-selected-blue' : ''}`}
              onClick={() => setFilter('minor')}
            >
              Minor ({CHORDS.filter((c) => c.category === 'minor').length})
            </button>
          </div>

          <div className="picker-grid">
            {filteredChords.map((chord) => {
              const isCurrent = chord.id === currentChordId;
              return (
                <div
                  key={chord.id}
                  role="button"
                  tabIndex={0}
                  className={`picker-chord-tile ${isCurrent ? 'is-current' : ''}`}
                  onClick={() => onSelect(chord.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelect(chord.id);
                    }
                  }}
                >
                  <div className="picker-tile-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <span className="picker-chord-sym">{chord.symbol}</span>
                      {chord.badge && <span className="chord-badge-sup">{chord.badge}</span>}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      {isCurrent && (
                        <span
                          style={{
                            width: 20,
                            height: 20,
                            borderRadius: '50%',
                            background: '#20B562',
                            color: '#ffffff',
                            display: 'grid',
                            placeItems: 'center',
                          }}
                        >
                          <Check size={12} strokeWidth={2.8} />
                        </span>
                      )}
                      <button
                        type="button"
                        className="picker-preview-btn"
                        aria-label={`Listen to ${chord.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onPreview(chord);
                        }}
                      >
                        <Volume2 size={13} />
                      </button>
                    </div>
                  </div>

                  <ChordDiagram chord={chord} size="mini" />

                  <span className="picker-chord-name">{chord.name}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
