'use client';

import React from 'react';
import { SUGGESTIONS } from './suggestions';
import { renderFormattedText } from './markdown';
import { Message } from './chat.types';

interface ChatMessageListProps {
  messages: Message[];
  userName: string;
  katexReady: boolean;
  loading: boolean;
  error: string;
  copiedId: string | null;
  onSelectPrompt: (prompt: string) => void;
  onCopy: (id: string, content: string) => void;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
}

export function ChatMessageList({
  messages,
  userName,
  katexReady,
  loading,
  error,
  copiedId,
  onSelectPrompt,
  onCopy,
  messagesEndRef,
}: ChatMessageListProps) {
  return (
    <section className="chat-scroll">
      {messages.length === 0 ? (
        <div className="welcome-wrap">
          <div className="welcome-badge">
            <span className="sparkle">✦</span> PRATHEEK ENTERPRISES AI
          </div>
          <h2 className="welcome-title">
            {userName ? `Welcome, ${userName}! ` : ''}
            What can <span className="gradient-text">Pratheek&apos;s Bot</span> help you with today?
          </h2>
          <p className="welcome-sub">
            Pick a quick starter below or type any daily task, message draft, study question, or
            instant calculation.
          </p>

          <div className="suggestions-grid">
            {SUGGESTIONS.map((s, idx) => (
              <button
                key={idx}
                className="suggestion-card"
                onClick={() => onSelectPrompt(s.prompt)}
              >
                <div className="suggestion-top">
                  <span
                    className="suggestion-tag"
                    style={{
                      color: s.color,
                      backgroundColor: `${s.color}18`,
                      borderColor: `${s.color}33`,
                    }}
                  >
                    {s.tag}
                  </span>
                  <span className="suggestion-arrow">↗</span>
                </div>
                <div className="suggestion-title">{s.title}</div>
                <div className="suggestion-prompt">{s.prompt}</div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="messages-wrap">
          {messages.map((msg) => (
            <div key={msg.id} className={`msg-row ${msg.role}`}>
              {msg.role === 'assistant' && <div className="avatar bot-avatar">PE</div>}
              <div className={`msg-bubble ${msg.role}`}>
                <div className="msg-sender">
                  {msg.role === 'user' ? userName || 'You' : "Pratheek's Bot"}
                </div>
                <div className="msg-content">
                  {renderFormattedText(msg.content, katexReady)}
                </div>
                {msg.role === 'assistant' && (
                  <div className="msg-footer">
                    {msg.tokens && (
                      <span className="token-text">
                        In: {msg.tokens.input} · Out: {msg.tokens.output}
                      </span>
                    )}
                    <button
                      className={`copy-btn ${copiedId === msg.id ? 'copied' : ''}`}
                      onClick={() => onCopy(msg.id, msg.content)}
                    >
                      {copiedId === msg.id ? '✓ Copied' : 'Copy'}
                    </button>
                  </div>
                )}
              </div>
              {msg.role === 'user' && (
                <div className="avatar user-avatar">
                  {(userName || 'You').slice(0, 2).toUpperCase()}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="msg-row assistant">
              <div className="avatar bot-avatar">PE</div>
              <div className="msg-bubble assistant typing-bubble">
                <div className="msg-sender">Pratheek&apos;s Bot</div>
                <div className="typing-dots" aria-label="Thinking">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            </div>
          )}

          {error && <div className="error-banner">{error}</div>}
          <div ref={messagesEndRef} />
        </div>
      )}
    </section>
  );
}