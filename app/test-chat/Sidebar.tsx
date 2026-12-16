'use client';

import React from 'react';
import { ChatLog } from './chat.types';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  history: ChatLog[];
  activeLogId: number | null;
  onNewChat: () => void;
  onSelectLog: (log: ChatLog) => void;
  blocked: boolean;
  unlocked: boolean;
  usedCount: number;
  effectiveLimit: number;
  remaining: number;
  progressPct: number;
  onOpenPinModal: () => void;
}

export function Sidebar({
  isOpen,
  onClose,
  history,
  activeLogId,
  onNewChat,
  onSelectLog,
  blocked,
  unlocked,
  usedCount,
  effectiveLimit,
  remaining,
  progressPct,
  onOpenPinModal,
}: SidebarProps) {
  return (
    <>
      {isOpen && <div className="backdrop" onClick={onClose} />}
      <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
        <div className="brand-box">
          <div className="brand-logo">
            <span>PE</span>
          </div>
          <div className="brand-text">
            <div className="brand-company">PRATHEEK ENTERPRISES</div>
            <div className="brand-name">Pratheek&apos;s Bot</div>
          </div>
        </div>

        <button className="new-chat-btn" onClick={onNewChat}>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          <span>New Chat</span>
        </button>

        <div className="sidebar-label">Recent Conversations</div>
        <div className="history-list">
          {history.length === 0 ? (
            <div className="history-empty">
              <div className="empty-icon">✦</div>
              <div>No chats yet. Start a conversation!</div>
            </div>
          ) : (
            history.map((item) => (
              <button
                key={item.id}
                className={`history-item ${activeLogId === item.id ? 'active' : ''}`}
                onClick={() => onSelectLog(item)}
              >
                <div className="history-q">{item.question}</div>
                <div className="history-meta">
                  <span>{new Date(item.created_at).toLocaleDateString()}</span>
                  <span className="meta-dot">•</span>
                  <span>
                    {item.input_tokens}↑ / {item.output_tokens}↓
                  </span>
                </div>
              </button>
            ))
          )}
        </div>

        <div className="usage-card">
          {blocked || effectiveLimit === 0 ? (
            <div className="usage-row">
              <span>Account Limit</span>
              <strong>0 (Paused)</strong>
            </div>
          ) : unlocked ? (
            <div className="unlocked-badge">
              <div className="unlocked-left">
                <span className="status-dot green" />
                <span>Unlimited Access</span>
              </div>
              <span className="pill-green">PIN Active</span>
            </div>
          ) : (
            <>
              <div className="usage-row">
                <span>Free Questions</span>
                <strong>
                  {Math.min(usedCount, effectiveLimit)} / {effectiveLimit}
                </strong>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
              <button className="unlock-link-btn" onClick={onOpenPinModal}>
                {remaining === 0 ? 'Limit Reached — Enter PIN →' : 'Have a PIN? Unlock Unlimited →'}
              </button>
            </>
          )}
        </div>
      </aside>
    </>
  );
}