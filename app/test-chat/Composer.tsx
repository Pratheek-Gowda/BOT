'use client';

import React from 'react';

interface ComposerProps {
  input: string;
  loading: boolean;
  blocked: boolean;
  unlocked: boolean;
  effectiveLimit: number;
  remaining: number;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onOpenPinModal: () => void;
}

export function Composer({
  input,
  loading,
  blocked,
  unlocked,
  effectiveLimit,
  remaining,
  onChange,
  onSubmit,
  onOpenPinModal,
}: ComposerProps) {
  return (
    <footer className="composer-wrap">
      {blocked || effectiveLimit === 0 ? (
        <div className="locked-bar">
          <span>Your question limit is currently set to 0 by Pratheek Enterprises.</span>
        </div>
      ) : !unlocked && remaining === 0 ? (
        <div className="locked-bar">
          <span>You&apos;ve used all {effectiveLimit} free questions.</span>
          <button className="primary-btn" onClick={onOpenPinModal}>
            Enter PIN to Continue
          </button>
        </div>
      ) : (
        <form
          className="composer-form"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <textarea
            className="composer-input"
            rows={1}
            placeholder="Ask Pratheek's Bot anything..."
            value={input}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                onSubmit();
              }
            }}
          />
          <button
            type="submit"
            className="send-btn"
            disabled={loading || !input.trim()}
            aria-label="Send message"
          >
            {loading ? (
              <span className="spinner" />
            ) : (
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            )}
          </button>
        </form>
      )}
    </footer>
  );
}