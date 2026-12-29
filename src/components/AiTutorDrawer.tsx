import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ExternalLink,
  KeyRound,
  Play,
  Send,
  Settings,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getChordById } from '../data/chords';
import type {
  RecommendedDrill,
  TutorMessage,
  TutorProvider,
  TutorSettings,
} from '../types';

interface AiTutorDrawerProps {
  isOpen: boolean;
  messages: TutorMessage[];
  isThinking: boolean;
  warningMsg: string | null;
  settings: TutorSettings;
  onChangeSettings: (next: TutorSettings) => void;
  onSendMessage: (text: string) => void;
  onClearChat: () => void;
  onLoadDrill: (drill: RecommendedDrill) => void;
  onClose: () => void;
}

const QUICK_PROMPTS = [
  'Evaluate my progress so far',
  'What should I practice next?',
  'Why do my guitar strings buzz?',
  'How do I switch chords faster?',
  'My fingertips hurt — is that normal?',
];

/** Renders simple bold (**text**) and line breaks cleanly without raw HTML injection */
function renderFormattedText(content: string): React.ReactNode {
  return content.split('\n').map((line, lineIdx) => {
    const parts = line.split(/(\*\*.*?\*\*)/g);
    return (
      <p key={lineIdx} className="tutor-msg-line">
        {parts.map((part, pIdx) => {
          if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return <strong key={pIdx}>{part.slice(2, -2)}</strong>;
          }
          return <React.Fragment key={pIdx}>{part}</React.Fragment>;
        })}
      </p>
    );
  });
}

export const AiTutorDrawer: React.FC<AiTutorDrawerProps> = ({
  isOpen,
  messages,
  isThinking,
  warningMsg,
  settings,
  onChangeSettings,
  onSendMessage,
  onClearChat,
  onLoadDrill,
  onClose,
}) => {
  const [input, setInput] = useState<string>('');
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen && !showSettings) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, messages, isThinking, showSettings]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isThinking) return;
    setInput('');
    onSendMessage(trimmed);
  };

  const handleProviderSelect = (provider: TutorProvider) => {
    onChangeSettings({ ...settings, provider });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const activeProviderLabel =
    settings.provider === 'openrouter'
      ? 'OpenRouter (Free AI)'
      : settings.provider === 'groq'
        ? 'Groq (Free Fast AI)'
        : 'Smart Coach (Offline)';

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="AI Guitar Tutor"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="tutor-drawer">
        <div className="drawer-head">
          <div className="drawer-title-wrap">
            <div className="tutor-avatar">
              <Sparkles size={16} />
            </div>
            <div>
              <h2 className="drawer-title">AI Guitar Tutor</h2>
              <span className="drawer-sub">{activeProviderLabel}</span>
            </div>
          </div>

          <div className="drawer-head-actions">
            <button
              type="button"
              className={`flat-btn ${showSettings ? 'is-active' : ''}`}
              onClick={() => setShowSettings((prev) => !prev)}
              title="AI Model & API Key Settings"
            >
              <Settings size={14} />
              <span>{showSettings ? 'Back to Chat' : 'AI Settings'}</span>
            </button>

            {!showSettings && messages.length > 1 && (
              <button
                type="button"
                className="flat-btn icon-only"
                onClick={onClearChat}
                title="Clear conversation"
                aria-label="Clear conversation"
              >
                <Trash2 size={14} />
              </button>
            )}

            <button
              type="button"
              className="modal-close"
              onClick={onClose}
              aria-label="Close AI Tutor"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {showSettings ? (
          <div className="drawer-settings-body">
            <div className="settings-section">
              <h3 className="settings-heading">Choose Your Tutor Engine</h3>
              <p className="settings-desc">
                Works offline out of the box, or connect a <strong>100% free</strong> OpenRouter or
                Groq API key (no credit card needed) for live conversational AI coaching.
              </p>

              <div className="provider-cards">
                <button
                  type="button"
                  className={`provider-card ${settings.provider === 'offline' ? 'is-selected' : ''}`}
                  onClick={() => handleProviderSelect('offline')}
                >
                  <div className="provider-card-title">Built-in Smart Coach (Offline)</div>
                  <div className="provider-card-sub">
                    Instant progress evaluation & beginner tips — zero signup or key needed.
                  </div>
                </button>

                <button
                  type="button"
                  className={`provider-card ${
                    settings.provider === 'openrouter' ? 'is-selected' : ''
                  }`}
                  onClick={() => handleProviderSelect('openrouter')}
                >
                  <div className="provider-card-title">OpenRouter Free AI (Recommended)</div>
                  <div className="provider-card-sub">
                    Free no-card account · Uses openrouter/free (~50 chats/day).
                  </div>
                </button>

                <button
                  type="button"
                  className={`provider-card ${settings.provider === 'groq' ? 'is-selected' : ''}`}
                  onClick={() => handleProviderSelect('groq')}
                >
                  <div className="provider-card-title">Groq Free Fast AI</div>
                  <div className="provider-card-sub">
                    Free no-card account · Ultra-fast replies with Qwen / GPT-OSS (~100/day).
                  </div>
                </button>
              </div>
            </div>

            {settings.provider === 'openrouter' && (
              <div className="settings-section">
                <label className="field-label" htmlFor="openrouter-key">
                  <KeyRound size={13} />
                  <span>OpenRouter API Key (saved only in your browser)</span>
                </label>
                <input
                  id="openrouter-key"
                  type="password"
                  className="text-input"
                  placeholder="sk-or-v1-..."
                  value={settings.openRouterKey}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, openRouterKey: e.target.value })
                  }
                />

                <label className="field-label" htmlFor="openrouter-model" style={{ marginTop: 10 }}>
                  <span>Model ID</span>
                </label>
                <input
                  id="openrouter-model"
                  type="text"
                  className="text-input"
                  value={settings.openRouterModel}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, openRouterModel: e.target.value })
                  }
                />

                <div className="key-guide-box">
                  <strong>How to get a free OpenRouter key (2 mins, no card):</strong>
                  <ol>
                    <li>
                      Visit{' '}
                      <a
                        href="https://openrouter.ai/keys"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-link"
                      >
                        openrouter.ai/keys <ExternalLink size={11} />
                      </a>{' '}
                      and sign in free.
                    </li>
                    <li>Click “Create Key”, copy it, and paste it above.</li>
                    <li>Keep model set to <code>openrouter/free</code> so it stays free!</li>
                  </ol>
                </div>
              </div>
            )}

            {settings.provider === 'groq' && (
              <div className="settings-section">
                <label className="field-label" htmlFor="groq-key">
                  <KeyRound size={13} />
                  <span>Groq API Key (saved only in your browser)</span>
                </label>
                <input
                  id="groq-key"
                  type="password"
                  className="text-input"
                  placeholder="gsk_..."
                  value={settings.groqKey}
                  onChange={(e) => onChangeSettings({ ...settings, groqKey: e.target.value })}
                />

                <label className="field-label" htmlFor="groq-model" style={{ marginTop: 10 }}>
                  <span>Model ID</span>
                </label>
                <input
                  id="groq-model"
                  type="text"
                  className="text-input"
                  value={settings.groqModel}
                  onChange={(e) => onChangeSettings({ ...settings, groqModel: e.target.value })}
                />

                <div className="key-guide-box">
                  <strong>How to get a free Groq key (2 mins, no card):</strong>
                  <ol>
                    <li>
                      Visit{' '}
                      <a
                        href="https://console.groq.com/keys"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-link"
                      >
                        console.groq.com/keys <ExternalLink size={11} />
                      </a>{' '}
                      and sign in free.
                    </li>
                    <li>Click “Create API Key”, copy it, and paste it above.</li>
                    <li>
                      Try <code>qwen/qwen3-32b</code> or <code>openai/gpt-oss-20b</code>.
                    </li>
                  </ol>
                </div>
              </div>
            )}

            {savedNotice && (
              <div className="saved-pill">
                <Check size={14} />
                <span>Saved!</span>
              </div>
            )}

            <button
              type="button"
              className="btn-primary btn-green"
              onClick={() => setShowSettings(false)}
            >
              <span>Done & Return to Tutor Chat</span>
            </button>
          </div>
        ) : (
          <>
            <div className="drawer-messages">
              {warningMsg && <div className="alert-banner is-warn">{warningMsg}</div>}

              {messages.map((msg) => (
                <div key={msg.id} className={`tutor-bubble is-${msg.role}`}>
                  {msg.role === 'assistant' && msg.providerLabel && (
                    <div className="tutor-bubble-meta">{msg.providerLabel}</div>
                  )}
                  <div className="tutor-bubble-text">{renderFormattedText(msg.content)}</div>

                  {msg.drill && (
                    <div className="tutor-drill-card">
                      <div className="tutor-drill-top">
                        <strong>{msg.drill.title}</strong>
                        <span className="status-chip tabular">{msg.drill.bpm} BPM</span>
                      </div>
                      <div className="lesson-chords-pills">
                        {msg.drill.chordIds.map((cid, idx) => (
                          <React.Fragment key={`${msg.id}-${cid}-${idx}`}>
                            <span className="chord-mini-pill">{getChordById(cid).symbol}</span>
                            {idx < msg.drill!.chordIds.length - 1 && (
                              <ArrowRight size={11} color="#94A3B8" />
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="btn-primary btn-green tutor-drill-btn"
                        onClick={() => onLoadDrill(msg.drill!)}
                      >
                        <Play size={14} fill="currentColor" />
                        <span>Load Drill in Practice</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {isThinking && (
                <div className="tutor-bubble is-assistant">
                  <div className="tutor-bubble-meta">Thinking…</div>
                  <div className="tutor-bubble-text">Reviewing your progress and crafting advice…</div>
                </div>
              )}

              <div ref={endRef} />
            </div>

            <div className="drawer-footer">
              <div className="quick-chips-row">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="quick-chip"
                    disabled={isThinking}
                    onClick={() => onSendMessage(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              <form className="tutor-input-form" onSubmit={handleSubmit}>
                <input
                  type="text"
                  className="text-input"
                  placeholder="Ask anything about guitar, chords, or your progress…"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={isThinking}
                />
                <button
                  type="submit"
                  className="send-btn"
                  disabled={isThinking || !input.trim()}
                  aria-label="Send message"
                >
                  <Send size={16} />
                </button>
              </form>
            </div>
          </>
        )}
      </aside>
    </div>
  );
};
