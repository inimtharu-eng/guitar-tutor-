import React from 'react';
import { FINGER_COLOR_MAP } from '../data/chords';
import type { ChordDefinition } from '../types';

interface ChordDiagramProps {
  chord: ChordDefinition;
  size?: 'normal' | 'compact' | 'mini';
  highlight?: 'none' | 'strum' | 'switch' | 'next';
}

const STRING_LABELS = ['E', 'A', 'D', 'G', 'B', 'e'];

/**
 * Clean, flat SVG guitar fretboard diagram with distinct finger colors,
 * barre bars, muted (X) / open (O) markers, and fret position labels.
 */
export const ChordDiagram: React.FC<ChordDiagramProps> = ({
  chord,
  size = 'normal',
  highlight = 'none',
}) => {
  const numFrets = 4;
  const numStrings = 6;

  const padLeft = 28;
  const padRight = 18;
  const padTop = 26;
  const padBottom = size === 'mini' ? 12 : 24;
  const stringGap = 24;
  const fretGap = 27;

  const gridWidth = stringGap * (numStrings - 1);
  const gridHeight = fretGap * numFrets;
  const vbWidth = padLeft + gridWidth + padRight;
  const vbHeight = padTop + gridHeight + padBottom;

  const displayWidth = size === 'mini' ? 110 : size === 'compact' ? 150 : 176;

  const getStringX = (stringIdx: number) => padLeft + stringIdx * stringGap;
  const getFretCenterY = (absFret: number) => {
    const relFret = absFret - chord.baseFret + 1;
    return padTop + (relFret - 0.5) * fretGap;
  };

  const nutColor = highlight === 'strum' ? '#3B5BFF' : '#191919';

  return (
    <svg
      width={displayWidth}
      viewBox={`0 0 ${vbWidth} ${vbHeight}`}
      role="img"
      aria-label={`${chord.name} guitar chord diagram`}
      style={{ display: 'block', overflow: 'visible' }}
    >
      {/* Pure white fretboard backdrop */}
      <rect
        x={padLeft}
        y={padTop}
        width={gridWidth}
        height={gridHeight}
        rx={3}
        fill="#FFFFFF"
      />

      {chord.baseFret > 1 && (
        <text
          x={padLeft - 8}
          y={padTop + fretGap * 0.5 + 4}
          textAnchor="end"
          fontSize="11.5"
          fontWeight="700"
          fill="#606875"
          fontFamily="Inter, Arial, sans-serif"
        >
          {chord.baseFret}fr
        </text>
      )}

      {/* Fret wires */}
      {Array.from({ length: numFrets + 1 }).map((_, idx) => {
        const y = padTop + idx * fretGap;
        const isNut = idx === 0 && chord.baseFret === 1;
        return (
          <line
            key={`fret-${idx}`}
            x1={padLeft - (isNut ? 1.5 : 0)}
            x2={padLeft + gridWidth + (isNut ? 1.5 : 0)}
            y1={y}
            y2={y}
            stroke={isNut ? nutColor : '#E2E8F0'}
            strokeWidth={isNut ? 5 : 1.5}
            strokeLinecap="round"
          />
        );
      })}

      {/* 6 Strings */}
      {Array.from({ length: numStrings }).map((_, sIdx) => {
        const x = getStringX(sIdx);
        const strokeWidth = 2.2 - sIdx * 0.21;
        return (
          <line
            key={`str-${sIdx}`}
            x1={x}
            x2={x}
            y1={padTop}
            y2={padTop + gridHeight}
            stroke="#94A3B8"
            strokeWidth={strokeWidth}
          />
        );
      })}

      {/* Muted (X) & Open (O) markers */}
      {chord.frets.map((fret, sIdx) => {
        const x = getStringX(sIdx);
        const markerY = padTop - 13;

        if (fret === -1) {
          return (
            <g key={`mute-${sIdx}`} stroke="#DC2626" strokeWidth="2" strokeLinecap="round">
              <line x1={x - 4} y1={markerY - 4} x2={x + 4} y2={markerY + 4} />
              <line x1={x + 4} y1={markerY - 4} x2={x - 4} y2={markerY + 4} />
            </g>
          );
        }

        if (fret === 0) {
          return (
            <circle
              key={`open-${sIdx}`}
              cx={x}
              cy={markerY}
              r={4.6}
              fill="#FFFFFF"
              stroke="#191919"
              strokeWidth="2"
            />
          );
        }
        return null;
      })}

      {/* Optional Barre Bar */}
      {chord.barre && (() => {
        const { fret, fromIndex, toIndex, finger } = chord.barre;
        const y = getFretCenterY(fret);
        const x1 = getStringX(fromIndex);
        const x2 = getStringX(toIndex);
        const color = FINGER_COLOR_MAP[finger] ?? '#3B5BFF';
        const barHeight = 19;

        return (
          <g key="barre">
            <rect
              x={x1 - 9.5}
              y={y - barHeight / 2}
              width={x2 - x1 + 19}
              height={barHeight}
              rx={barHeight / 2}
              fill={color}
              stroke="#FFFFFF"
              strokeWidth="1.6"
            />
            <text
              x={(x1 + x2) / 2}
              y={y + 4}
              textAnchor="middle"
              fontSize="11.2"
              fontWeight="700"
              fill="#FFFFFF"
              fontFamily="Inter, Arial, sans-serif"
            >
              {finger}
            </text>
          </g>
        );
      })()}

      {/* Finger Dots */}
      {chord.frets.map((fret, sIdx) => {
        if (fret <= 0) return null;

        if (
          chord.barre &&
          fret === chord.barre.fret &&
          sIdx >= chord.barre.fromIndex &&
          sIdx <= chord.barre.toIndex
        ) {
          return null;
        }

        const cx = getStringX(sIdx);
        const cy = getFretCenterY(fret);
        const finger = chord.fingers[sIdx];
        const fill = FINGER_COLOR_MAP[finger] ?? '#191919';

        return (
          <g key={`dot-${sIdx}`}>
            <circle cx={cx} cy={cy} r={9.6} fill={fill} stroke="#FFFFFF" strokeWidth="1.8" />
            {finger > 0 && (
              <text
                x={cx}
                y={cy + 3.8}
                textAnchor="middle"
                fontSize="11"
                fontWeight="700"
                fill="#FFFFFF"
                fontFamily="Inter, Arial, sans-serif"
              >
                {finger}
              </text>
            )}
          </g>
        );
      })}

      {/* String Labels */}
      {size !== 'mini' &&
        STRING_LABELS.map((label, sIdx) => (
          <text
            key={`lbl-${sIdx}`}
            x={getStringX(sIdx)}
            y={padTop + gridHeight + 17}
            textAnchor="middle"
            fontSize="10.5"
            fontWeight="600"
            fill={chord.frets[sIdx] === -1 ? '#CBD5E1' : '#606875'}
            fontFamily="Inter, Arial, sans-serif"
          >
            {label}
          </text>
        ))}
    </svg>
  );
};
