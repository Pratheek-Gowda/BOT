'use client';

import React from 'react';

interface NameModalProps {
  open: boolean;
  limit: number;
  nameInput: string;
  nameLoading: boolean;
  onChangeName: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function NameModal({
  open,
  limit,
  nameInput,
  nameLoading,
  onChangeName,
  onSubmit,
}: NameModalProps) {
  if (!open) return null;

  return (
    <div className="modal-overlay">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-badge">WELCOME TO PRATHEEK ENTERPRISES</div>
        <h3 className="modal-title">What is your name?</h3>
        <p className="modal-desc">
          Enter your name to start chatting with Pratheek&apos;s Bot. This won&apos;t count toward
          your {limit} free questions.
        </p>
        <form onSubmit={onSubmit}>
          <input
            type="text"
            maxLength={50}
            autoFocus
            required
            className="name-input"
            placeholder="Enter your name..."
            value={nameInput}
            onChange={(e) => onChangeName(e.target.value)}
          />
          <div className="modal-actions">
            <button
              type="submit"
              className="primary-btn"
              disabled={nameLoading || !nameInput.trim()}
            >
              {nameLoading ? 'Starting...' : 'Start Chatting →'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface PinModalProps {
  open: boolean;
  effectiveLimit: number;
  pinInput: string;
  pinError: string;
  pinLoading: boolean;
  onClose: () => void;
  onChangePin: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function PinModal({
  open,
  effectiveLimit,
  pinInput,
  pinError,
  pinLoading,
  onClose,
  onChangePin,
  onSubmit,
}: PinModalProps) {
  if (!open) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-badge">PRATHEEK ENTERPRISES</div>
        <h3 className="modal-title">Unlock Unlimited Access</h3>
        <p className="modal-desc">
          Free visitors are limited to {effectiveLimit} questions. Enter your access PIN to unlock
          unlimited chats with Pratheek&apos;s Bot.
        </p>
        <form onSubmit={onSubmit}>
          <input
            type="password"
            inputMode="numeric"
            maxLength={8}
            autoFocus
            className="pin-input"
            placeholder="••••"
            value={pinInput}
            onChange={(e) => onChangePin(e.target.value)}
          />
          {pinError && <div className="pin-error">{pinError}</div>}
          <div className="modal-actions">
            <button type="button" className="secondary-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary-btn" disabled={pinLoading}>
              {pinLoading ? 'Checking...' : 'Unlock Now'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}