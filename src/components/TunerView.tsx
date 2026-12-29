import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Lock, Mic, MicOff, Unlock, Volume2 } from 'lucide-react';
import { MicrophoneTuner, type GuitarTunerReading } from '../audio/pitchDetector';
import { GUITAR_STRINGS } from '../data/curriculum';

interface TunerViewProps {
  onPlayReferenceString: (stringIndex: number) => void;
}

export const TunerView: React.FC<TunerViewProps> = ({ onPlayReferenceString }) => {
  const [isListening, setIsListening] = useState<boolean>(false);
  const [reading, setReading] = useState<GuitarTunerReading | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lockedStringIndex, setLockedStringIndex] = useState<number | null>(null);
  const [tunedStrings, setTunedStrings] = useState<number[]>([]);
  const [ringingRefIdx, setRingingRefIdx] = useState<number | null>(null);

  const tunerRef = useRef<MicrophoneTuner | null>(null);
  const inTuneStreakRef = useRef<{ idx: number; count: number }>({ idx: -1, count: 0 });

  useEffect(() => {
    const tuner = new MicrophoneTuner();
    tunerRef.current = tuner;
    return () => {
      tuner.stop();
      tunerRef.current = null;
    };
  }, []);

  useEffect(() => {
    tunerRef.current?.setLockedString(lockedStringIndex);
  }, [lockedStringIndex]);

  const handleToggleMic = async () => {
    if (isListening) {
      tunerRef.current?.stop();
      setIsListening(false);
      setReading(null);
      return;
    }

    setErrorMsg(null);
    const ok = await tunerRef.current?.start(
      (nextReading) => {
        setReading(nextReading);
        if (nextReading && nextReading.isInTune) {
          const idx = nextReading.targetString.index;
          if (inTuneStreakRef.current.idx === idx) {
            inTuneStreakRef.current.count += 1;
          } else {
            inTuneStreakRef.current = { idx, count: 1 };
          }
          if (inTuneStreakRef.current.count >= 6) {
            setTunedStrings((prev) => (prev.includes(idx) ? prev : [...prev, idx]));
          }
        } else {
          inTuneStreakRef.current = { idx: -1, count: 0 };
        }
      },
      (err) => {
        setErrorMsg(err);
        setIsListening(false);
      }
    );

    if (ok) {
      setIsListening(true);
    }
  };

  const handlePlayString = (idx: number) => {
    setRingingRefIdx(idx);
    onPlayReferenceString(idx);
    window.setTimeout(() => {
      setRingingRefIdx((prev) => (prev === idx ? null : prev));
    }, 650);
  };

  const needlePercent = reading ? ((reading.centsOffset + 50) / 100) * 100 : 50;

  const statusText = !isListening
    ? 'Click “Start Microphone Tuner” and pluck one open string at a time.'
    : !reading
      ? 'Listening… pluck any single open string loudly and let it ring.'
      : reading.isInTune
        ? `Perfect! String #${reading.targetString.stringNumber} (${reading.targetString.label}) is IN TUNE.`
        : reading.direction === 'flat'
          ? `Too Low (Flat ${reading.centsOffset}¢) — tighten the tuning peg slowly.`
          : `Too High (Sharp +${reading.centsOffset}¢) — loosen the tuning peg slowly.`;

  return (
    <div className="view-stack">
      <section className="tuner-shell">
        <div className="tuner-top-row">
          <div>
            <h1 className="page-title">6-String Guitar Tuner</h1>
            <p className="page-subtitle">
              Standard tuning (E A D G B e). All microphone processing stays 100% private inside
              your browser.
            </p>
          </div>

          <button
            type="button"
            className={`btn-primary ${isListening ? 'btn-dark' : 'btn-green'} tuner-cta`}
            onClick={() => void handleToggleMic()}
          >
            {isListening ? <MicOff size={18} /> : <Mic size={18} />}
            <span>{isListening ? 'Stop Tuner' : 'Start Microphone Tuner'}</span>
          </button>
        </div>

        {errorMsg && <div className="alert-banner is-error">{errorMsg}</div>}

        {/* Main Flat Gauge Display */}
        <div
          className={`tuner-meter-card ${
            reading?.isInTune ? 'is-in-tune' : reading ? 'is-detecting' : ''
          }`}
        >
          <div className="tuner-note-display">
            <span className="tuner-string-tag">
              {reading
                ? `String #${reading.targetString.stringNumber} · ${reading.targetString.label}`
                : lockedStringIndex !== null
                  ? `Locked: String #${GUITAR_STRINGS[lockedStringIndex].stringNumber} (${GUITAR_STRINGS[lockedStringIndex].label})`
                  : 'Auto-Detect String'}
            </span>

            <div className="tuner-big-note tabular">
              {reading ? reading.targetString.note : '—'}
            </div>

            <div className="tuner-freq-meta tabular">
              {reading
                ? `${reading.frequency.toFixed(1)} Hz · Target ${reading.targetString.frequency.toFixed(1)} Hz`
                : 'Pluck a string to measure pitch'}
            </div>
          </div>

          {/* Flat Cents Scale */}
          <div className="tuner-scale-wrap" aria-label="Tuning cents meter">
            <div className="tuner-scale-labels">
              <span>♭ Too Low (Tighten)</span>
              <span className="center-ok">In Tune</span>
              <span>Too High (Loosen) ♯</span>
            </div>

            <div className="tuner-bar-track">
              <div className="tuner-sweet-spot" />
              <div className="tuner-center-tick" />
              {reading && (
                <div
                  className={`tuner-needle ${reading.isInTune ? 'is-ok' : ''}`}
                  style={{ left: `${needlePercent}%` }}
                />
              )}
            </div>

            <div className="tuner-scale-ticks tabular">
              <span>-50¢</span>
              <span>-25¢</span>
              <span>0¢</span>
              <span>+25¢</span>
              <span>+50¢</span>
            </div>
          </div>

          <div
            className={`tuner-guidance-pill ${
              reading?.isInTune ? 'is-ok' : reading ? 'is-adjust' : ''
            }`}
          >
            {reading?.isInTune && <CheckCircle2 size={15} />}
            <span>{statusText}</span>
          </div>
        </div>

        {/* 6 Interactive String Pegs */}
        <div className="tuner-strings-section">
          <div className="tuner-strings-head">
            <h2 className="section-title">Reference Strings (Click speaker to hear, or lock one)</h2>
            <span className="stage-progress-badge tabular">
              {tunedStrings.length} / 6 tuned
            </span>
          </div>

          <div className="tuner-pegs-grid">
            {GUITAR_STRINGS.map((str) => {
              const isDetected = reading?.targetString.index === str.index;
              const isLocked = lockedStringIndex === str.index;
              const isTuned = tunedStrings.includes(str.index);

              return (
                <div
                  key={str.note}
                  className={`tuner-peg-card ${isDetected ? 'is-detected' : ''} ${
                    isTuned ? 'is-tuned' : ''
                  } ${ringingRefIdx === str.index ? 'is-ringing' : ''}`}
                >
                  <div className="tuner-peg-top">
                    <span className="string-num-badge">#{str.stringNumber}</span>
                    {isTuned && <CheckCircle2 size={15} color="#20B562" />}
                  </div>

                  <div className="tuner-peg-note">{str.note}</div>
                  <div className="tuner-peg-sub">
                    {str.label} · {str.frequency.toFixed(0)} Hz
                  </div>

                  <div className="tuner-peg-actions">
                    <button
                      type="button"
                      className="mini-tool-btn"
                      onClick={() => handlePlayString(str.index)}
                      title={`Hear ${str.label} string`}
                    >
                      <Volume2 size={13} />
                      <span>Hear</span>
                    </button>

                    <button
                      type="button"
                      className={`mini-tool-btn ${isLocked ? 'is-locked' : ''}`}
                      onClick={() =>
                        setLockedStringIndex((prev) => (prev === str.index ? null : str.index))
                      }
                      title={isLocked ? 'Unlock auto-detect' : `Lock tuner to ${str.label}`}
                    >
                      {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
                      <span>{isLocked ? 'Locked' : 'Lock'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Beginner Safety Tip */}
        <div className="beginner-tip-banner">
          <strong>Beginner Tuning Tip:</strong> Pluck the string gently every 2 seconds while turning
          the peg in <em>tiny quarter-turns</em>. Always check you are turning the peg connected to
          the string you are plucking so you never over-tighten a string!
        </div>
      </section>
    </div>
  );
};
