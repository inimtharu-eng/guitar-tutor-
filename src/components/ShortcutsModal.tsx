import React from 'react';
import { X } from 'lucide-react';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel narrow">
        <div className="modal-head">
          <h2 className="modal-title">Shortcuts</h2>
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
          <div className="shortcuts-list">
            <div className="shortcut-row">
              <span>Start / Pause</span>
              <kbd>Space</kbd>
            </div>
            <div className="shortcut-row">
              <span>Reset</span>
              <kbd>R</kbd>
            </div>
            <div className="shortcut-row">
              <span>Tempo ±5 BPM</span>
              <span>
                <kbd>↑</kbd> <kbd>↓</kbd>
              </span>
            </div>
            <div className="shortcut-row">
              <span>Mute / Unmute</span>
              <kbd>M</kbd>
            </div>
            <div className="shortcut-row">
              <span>Close dialog</span>
              <kbd>Esc</kbd>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
