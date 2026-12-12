'use client';

import React, { useEffect, useRef, useState } from 'react';

interface ChatLog {
  id: number;
  question: string;
  answer: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  created_at: string;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  tokens?: { input: number; output: number };
}

const SUGGESTIONS = [
  {
    title: 'Draft a polite message',
    prompt: 'Write a short, polite WhatsApp message asking to reschedule a meeting to tomorrow at 4 PM.',
  },
  {
    title: 'Summarize notes',
    prompt: 'Explain how to organize daily tasks using the 3-priority rule in 4 short bullet points.',
  },
  {
    title: 'Quick calculation',
    prompt: 'If a product costs ₹1,450 and has an 18% GST added, what is the final price?',
  },
  {
    title: 'Improve grammar & tone',
    prompt: 'Rewrite this professionally: "hey sir i cant come today bcz of urgent work will finish tomorrow."',
  },
  {
    title: 'Explain simply',
    prompt: 'Explain how compound interest works in simple terms with a small example.',
  },
  {
    title: 'Plan my evening',
    prompt: 'Make a simple 2-hour productive evening routine for studying and relaxing.',
  },
];

function renderFormattedText(text: string) {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <div key={lineIdx} style={{ minHeight: line.trim() === '' ? '0.6rem' : undefined }}>
        {parts.map((part, idx) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={idx}>{part.slice(2, -2)}</strong>;
          }
          if (part.startsWith('`') && part.endsWith('`')) {
            return (
              <code key={idx} className="inline-code">
                {part.slice(1, -1)}
              </code>
            );
          }
          return <React.Fragment key={idx}>{part}</React.Fragment>;
        })}
      </div>
    );
  });
}

export default function HomePage() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [history, setHistory] = useState<ChatLog[]>([]);
  const [activeLogId, setActiveLogId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [usedCount, setUsedCount] = useState(0);
  const [limit, setLimit] = useState(5);
  const [unlocked, setUnlocked] = useState(false);

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinLoading, setPinLoading] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem('pratheek_theme');
    if (savedTheme === 'light' || savedTheme === 'dark') {
      setTheme(savedTheme);
    }
    loadInitialData();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  async function loadInitialData() {
    try {
      const res = await fetch('/api/solve', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) {
        setHistory(Array.isArray(data.logs) ? data.logs : []);
        setUsedCount(Number(data.usedCount ?? 0));
        setLimit(Number(data.limit ?? 5));
        setUnlocked(Boolean(data.unlocked));
      }
    } catch {
      // Ignore initial load network errors quietly
    }
  }

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    window.localStorage.setItem('pratheek_theme', next);
  }

  function startNewChat() {
    setActiveLogId(null);
    setMessages([]);
    setError('');
    setSidebarOpen(false);
  }

  function openHistoryItem(log: ChatLog) {
    setActiveLogId(log.id);
    setError('');
    setMessages([
      { id: `u-${log.id}`, role: 'user', content: log.question },
      {
        id: `a-${log.id}`,
        role: 'assistant',
        content: log.answer,
        tokens: { input: log.input_tokens, output: log.output_tokens },
      },
    ]);
    setSidebarOpen(false);
  }

  async function sendQuestion(promptText?: string) {
    const text = (promptText ?? input).trim();
    if (!text || loading) return;

    if (!unlocked && usedCount >= limit) {
      setPinModalOpen(true);
      return;
    }

    setError('');
    setInput('');
    setLoading(true);

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
    };
    const priorMessages = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await fetch('/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text, history: priorMessages }),
      });

      const data = await res.json();

      if (res.status === 403 && data.limitReached) {
        setMessages((prev) => prev.filter((m) => m.id !== userMsg.id));
        setUsedCount(Number(data.usedCount ?? limit));
        setPinModalOpen(true);
        return;
      }

      if (!res.ok) {
        setError(data.error || 'Something went wrong.');
        return;
      }

      const botMsg: Message = {
        id: `bot-${Date.now()}`,
        role: 'assistant',
        content: data.answer,
        tokens: {
          input: Number(data.usage?.inputTokens ?? 0),
          output: Number(data.usage?.outputTokens ?? 0),
        },
      };

      setMessages((prev) => [...prev, botMsg]);
      setUsedCount(Number(data.usedCount ?? usedCount + 1));
      setUnlocked(Boolean(data.unlocked));

      if (data.entry) {
        setHistory((prev) => [data.entry, ...prev]);
        setActiveLogId(data.entry.id);
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (!pinInput.trim() || pinLoading) return;

    setPinError('');
    setPinLoading(true);
    try {
      const res = await fetch('/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unlock', pin: pinInput.trim() }),
      });
      const data = await res.json();

      if (!res.ok) {
        setPinError(data.error || 'Incorrect PIN.');
        return;
      }

      setUnlocked(true);
      setPinModalOpen(false);
      setPinInput('');
      setError('');
    } catch {
      setPinError('Could not verify PIN. Try again.');
    } finally {
      setPinLoading(false);
    }
  }

  function handleCopy(id: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  const remaining = Math.max(0, limit - usedCount);
  const progressPct = Math.min(100, Math.round((usedCount / limit) * 100));

  return (
    <div className="app-shell" data-theme={theme}>
      {/* Mobile backdrop */}
      {sidebarOpen && <div className="backdrop" onClick={() => setSidebarOpen(false)} />}

      {/* Left Sidebar: History */}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="brand-box">
          <div className="brand-logo">PE</div>
          <div>
            <div className="brand-company">PRATHEEK ENTERPRISES</div>
            <div className="brand-name">Pratheek&apos;s Bot</div>
          </div>
        </div>

        <button className="new-chat-btn" onClick={startNewChat}>
          + New Chat
        </button>

        <div className="sidebar-label">Your History</div>
        <div className="history-list">
          {history.length === 0 ? (
            <div className="history-empty">No chats yet. Ask your first question!</div>
          ) : (
            history.map((item) => (
              <button
                key={item.id}
                className={`history-item ${activeLogId === item.id ? 'active' : ''}`}
                onClick={() => openHistoryItem(item)}
              >
                <div className="history-q">{item.question}</div>
                <div className="history-meta">
                  {new Date(item.created_at).toLocaleDateString()} · In {item.input_tokens} / Out{' '}
                  {item.output_tokens}
                </div>
              </button>
            ))
          )}
        </div>

        {/* Usage / PIN Footer */}
        <div className="usage-card">
          {unlocked ? (
            <div className="unlocked-badge">
              <span>Unlimited Access</span>
              <span className="pill-green">PIN Active</span>
            </div>
          ) : (
            <>
              <div className="usage-row">
                <span>Free Questions</span>
                <strong>
                  {Math.min(usedCount, limit)} / {limit}
                </strong>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
              <button className="unlock-link-btn" onClick={() => setPinModalOpen(true)}>
                {remaining === 0 ? 'Limit Reached — Enter PIN' : 'Have a PIN? Unlock Unlimited'}
              </button>
            </>
          )}
        </div>
      </aside>

      {/* Right Main Panel: Chat */}
      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-btn mobile-only"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open history"
            >
              ☰
            </button>
            <div>
              <h1 className="topbar-title">Pratheek&apos;s Bot</h1>
              <span className="topbar-sub">Pratheek Enterprises · Daily Assistant</span>
            </div>
          </div>

          <div className="topbar-right">
            <span className="status-pill">
              {unlocked ? 'Unlimited' : `${remaining} left`}
            </span>
            <button className="theme-btn" onClick={toggleTheme}>
              {theme === 'dark' ? '☀ Light' : '☾ Dark'}
            </button>
          </div>
        </header>

        <section className="chat-scroll">
          {messages.length === 0 ? (
            <div className="welcome-wrap">
              <div className="welcome-badge">PRATHEEK ENTERPRISES</div>
              <h2 className="welcome-title">How can Pratheek&apos;s Bot help you today?</h2>
              <p className="welcome-sub">
                Pick a suggestion below or type any daily task, question, message draft, or quick
                calculation.
              </p>

              <div className="suggestions-grid">
                {SUGGESTIONS.map((s, idx) => (
                  <button
                    key={idx}
                    className="suggestion-card"
                    onClick={() => sendQuestion(s.prompt)}
                  >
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
                  <div className={`msg-bubble ${msg.role}`}>
                    <div className="msg-sender">
                      {msg.role === 'user' ? 'You' : "Pratheek's Bot"}
                    </div>
                    <div className="msg-content">{renderFormattedText(msg.content)}</div>
                    {msg.role === 'assistant' && (
                      <div className="msg-footer">
                        {msg.tokens && (
                          <span className="token-text">
                            In: {msg.tokens.input} · Out: {msg.tokens.output}
                          </span>
                        )}
                        <button
                          className="copy-btn"
                          onClick={() => handleCopy(msg.id, msg.content)}
                        >
                          {copiedId === msg.id ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="msg-row assistant">
                  <div className="msg-bubble assistant">
                    <div className="msg-sender">Pratheek&apos;s Bot</div>
                    <div className="typing-text">Thinking...</div>
                  </div>
                </div>
              )}

              {error && <div className="error-banner">{error}</div>}
              <div ref={messagesEndRef} />
            </div>
          )}
        </section>

        {/* Bottom Input */}
        <footer className="composer-wrap">
          {!unlocked && remaining === 0 ? (
            <div className="locked-bar">
              <span>You have used all {limit} free questions.</span>
              <button className="primary-btn" onClick={() => setPinModalOpen(true)}>
                Enter PIN to Continue
              </button>
            </div>
          ) : (
            <form
              className="composer-form"
              onSubmit={(e) => {
                e.preventDefault();
                sendQuestion();
              }}
            >
              <textarea
                className="composer-input"
                rows={1}
                placeholder="Ask Pratheek's Bot anything..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendQuestion();
                  }
                }}
              />
              <button
                type="submit"
                className="primary-btn"
                disabled={loading || !input.trim()}
              >
                {loading ? 'Sending...' : 'Send'}
              </button>
            </form>
          )}
        </footer>
      </main>

      {/* PIN Unlock Modal */}
      {pinModalOpen && (
        <div className="modal-overlay" onClick={() => setPinModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-badge">PRATHEEK ENTERPRISES</div>
            <h3 className="modal-title">Unlock Unlimited Access</h3>
            <p className="modal-desc">
              Free visitors are limited to {limit} questions. Enter your access PIN to continue
              using Pratheek&apos;s Bot.
            </p>
            <form onSubmit={handleUnlock}>
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                autoFocus
                className="pin-input"
                placeholder="Enter PIN"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
              />
              {pinError && <div className="pin-error">{pinError}</div>}
              <div className="modal-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setPinModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="primary-btn" disabled={pinLoading}>
                  {pinLoading ? 'Checking...' : 'Unlock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <style jsx global>{`
        * {
          box-sizing: border-box;
        }
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif;
        }
        .app-shell[data-theme='dark'] {
          --bg: #0b1120;
          --sidebar: #0f172a;
          --surface: #162033;
          --surface-hover: #1e293b;
          --border: #24324a;
          --text: #f1f5f9;
          --muted: #94a3b8;
          --accent: #3b82f6;
          --accent-hover: #2563eb;
          --user-bubble: #1d4ed8;
          --user-text: #ffffff;
          --bot-bubble: #162033;
          --code-bg: #0b1120;
          --danger: #ef4444;
          --success: #10b981;
        }
        .app-shell[data-theme='light'] {
          --bg: #f8fafc;
          --sidebar: #ffffff;
          --surface: #ffffff;
          --surface-hover: #f1f5f9;
          --border: #e2e8f0;
          --text: #0f172a;
          --muted: #64748b;
          --accent: #2563eb;
          --accent-hover: #1d4ed8;
          --user-bubble: #2563eb;
          --user-text: #ffffff;
          --bot-bubble: #ffffff;
          --code-bg: #f1f5f9;
          --danger: #dc2626;
          --success: #059669;
        }
        .app-shell {
          display: flex;
          height: 100vh;
          width: 100vw;
          overflow: hidden;
          background: var(--bg);
          color: var(--text);
        }
        .sidebar {
          width: 280px;
          flex-shrink: 0;
          background: var(--sidebar);
          border-right: 1px solid var(--border);
          display: flex;
          flex-direction: column;
          padding: 16px;
          gap: 12px;
          z-index: 30;
        }
        .brand-box {
          display: flex;
          align-items: center;
          gap: 10px;
          padding-bottom: 10px;
          border-bottom: 1px solid var(--border);
        }
        .brand-logo {
          width: 38px;
          height: 38px;
          border-radius: 10px;
          background: var(--accent);
          color: #fff;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          font-size: 14px;
          letter-spacing: 0.5px;
        }
        .brand-company {
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 1px;
          color: var(--accent);
        }
        .brand-name {
          font-size: 16px;
          font-weight: 700;
        }
        .new-chat-btn {
          width: 100%;
          padding: 10px 12px;
          border-radius: 10px;
          border: 1px dashed var(--border);
          background: transparent;
          color: var(--text);
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s;
        }
        .new-chat-btn:hover {
          background: var(--surface-hover);
        }
        .sidebar-label {
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 0.8px;
          color: var(--muted);
          font-weight: 600;
          margin-top: 4px;
        }
        .history-list {
          flex: 1;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .history-empty {
          font-size: 13px;
          color: var(--muted);
          padding: 12px 4px;
        }
        .history-item {
          text-align: left;
          padding: 10px;
          border-radius: 10px;
          border: 1px solid transparent;
          background: transparent;
          color: var(--text);
          cursor: pointer;
          transition: background 0.15s, border-color 0.15s;
        }
        .history-item:hover {
          background: var(--surface-hover);
        }
        .history-item.active {
          background: var(--surface-hover);
          border-color: var(--accent);
        }
        .history-q {
          font-size: 13px;
          font-weight: 500;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .history-meta {
          font-size: 11px;
          color: var(--muted);
          margin-top: 3px;
        }
        .usage-card {
          padding: 12px;
          border-radius: 12px;
          background: var(--surface);
          border: 1px solid var(--border);
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .usage-row {
          display: flex;
          justify-content: space-between;
          font-size: 12px;
          color: var(--muted);
        }
        .usage-row strong {
          color: var(--text);
        }
        .progress-track {
          height: 6px;
          border-radius: 999px;
          background: var(--border);
          overflow: hidden;
        }
        .progress-fill {
          height: 100%;
          background: var(--accent);
          transition: width 0.25s ease;
        }
        .unlock-link-btn {
          background: transparent;
          border: none;
          color: var(--accent);
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          padding: 2px 0 0;
          text-align: left;
        }
        .unlocked-badge {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 12px;
          font-weight: 600;
        }
        .pill-green {
          background: rgba(16, 185, 129, 0.15);
          color: var(--success);
          padding: 3px 8px;
          border-radius: 999px;
          font-size: 11px;
        }
        .main-panel {
          flex: 1;
          display: flex;
          flex-direction: column;
          min-width: 0;
        }
        .topbar {
          height: 62px;
          padding: 0 20px;
          border-bottom: 1px solid var(--border);
          background: var(--sidebar);
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .topbar-left {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .topbar-title {
          margin: 0;
          font-size: 16px;
          font-weight: 700;
        }
        .topbar-sub {
          font-size: 12px;
          color: var(--muted);
        }
        .topbar-right {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .status-pill {
          font-size: 12px;
          font-weight: 600;
          padding: 5px 10px;
          border-radius: 999px;
          background: var(--surface-hover);
          border: 1px solid var(--border);
          color: var(--muted);
        }
        .theme-btn,
        .icon-btn {
          padding: 7px 12px;
          border-radius: 9px;
          border: 1px solid var(--border);
          background: var(--surface);
          color: var(--text);
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
        }
        .theme-btn:hover,
        .icon-btn:hover {
          background: var(--surface-hover);
        }
        .mobile-only {
          display: none;
        }
        .chat-scroll {
          flex: 1;
          overflow-y: auto;
          padding: 24px 20px;
        }
        .welcome-wrap {
          max-width: 780px;
          margin: 24px auto;
          text-align: center;
        }
        .welcome-badge {
          display: inline-block;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 1.2px;
          color: var(--accent);
          background: rgba(59, 130, 246, 0.12);
          padding: 5px 12px;
          border-radius: 999px;
          margin-bottom: 14px;
        }
        .welcome-title {
          margin: 0 0 8px;
          font-size: 28px;
          font-weight: 800;
        }
        .welcome-sub {
          margin: 0 auto 28px;
          max-width: 520px;
          font-size: 14px;
          color: var(--muted);
          line-height: 1.5;
        }
        .suggestions-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 12px;
          text-align: left;
        }
        .suggestion-card {
          padding: 14px;
          border-radius: 12px;
          border: 1px solid var(--border);
          background: var(--surface);
          color: var(--text);
          cursor: pointer;
          transition: transform 0.12s, border-color 0.15s, background 0.15s;
        }
        .suggestion-card:hover {
          border-color: var(--accent);
          background: var(--surface-hover);
          transform: translateY(-1px);
        }
        .suggestion-title {
          font-size: 13px;
          font-weight: 700;
          margin-bottom: 6px;
        }
        .suggestion-prompt {
          font-size: 12px;
          color: var(--muted);
          line-height: 1.4;
        }
        .messages-wrap {
          max-width: 780px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .msg-row {
          display: flex;
        }
        .msg-row.user {
          justify-content: flex-end;
        }
        .msg-row.assistant {
          justify-content: flex-start;
        }
        .msg-bubble {
          max-width: 82%;
          padding: 12px 16px;
          border-radius: 14px;
          line-height: 1.55;
          font-size: 14px;
        }
        .msg-bubble.user {
          background: var(--user-bubble);
          color: var(--user-text);
          border-bottom-right-radius: 4px;
        }
        .msg-bubble.assistant {
          background: var(--bot-bubble);
          border: 1px solid var(--border);
          border-bottom-left-radius: 4px;
        }
        .msg-sender {
          font-size: 11px;
          font-weight: 700;
          opacity: 0.75;
          margin-bottom: 5px;
        }
        .inline-code {
          background: var(--code-bg);
          padding: 2px 5px;
          border-radius: 5px;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 12.5px;
        }
        .msg-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-top: 10px;
          padding-top: 8px;
          border-top: 1px solid var(--border);
        }
        .token-text {
          font-size: 11px;
          color: var(--muted);
        }
        .copy-btn {
          background: transparent;
          border: 1px solid var(--border);
          color: var(--muted);
          font-size: 11px;
          padding: 3px 8px;
          border-radius: 6px;
          cursor: pointer;
        }
        .copy-btn:hover {
          color: var(--text);
          border-color: var(--accent);
        }
        .typing-text {
          color: var(--muted);
          font-style: italic;
        }
        .error-banner {
          padding: 10px 14px;
          border-radius: 10px;
          background: rgba(239, 68, 68, 0.12);
          border: 1px solid var(--danger);
          color: var(--danger);
          font-size: 13px;
        }
        .composer-wrap {
          padding: 14px 20px;
          border-top: 1px solid var(--border);
          background: var(--sidebar);
        }
        .composer-form {
          max-width: 780px;
          margin: 0 auto;
          display: flex;
          gap: 10px;
          align-items: flex-end;
        }
        .composer-input {
          flex: 1;
          padding: 12px 14px;
          border-radius: 12px;
          border: 1px solid var(--border);
          background: var(--surface);
          color: var(--text);
          font-size: 14px;
          font-family: inherit;
          resize: none;
          outline: none;
        }
        .composer-input:focus {
          border-color: var(--accent);
        }
        .locked-bar {
          max-width: 780px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 10px 14px;
          border-radius: 12px;
          background: var(--surface);
          border: 1px solid var(--border);
          font-size: 13px;
        }
        .primary-btn {
          padding: 11px 18px;
          border-radius: 10px;
          border: none;
          background: var(--accent);
          color: #ffffff;
          font-weight: 600;
          font-size: 14px;
          cursor: pointer;
          transition: background 0.15s;
        }
        .primary-btn:hover:not(:disabled) {
          background: var(--accent-hover);
        }
        .primary-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .secondary-btn {
          padding: 10px 16px;
          border-radius: 10px;
          border: 1px solid var(--border);
          background: transparent;
          color: var(--text);
          font-weight: 600;
          font-size: 14px;
          cursor: pointer;
        }
        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.65);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
          z-index: 50;
        }
        .modal-card {
          width: 100%;
          max-width: 380px;
          background: var(--sidebar);
          border: 1px solid var(--border);
          border-radius: 16px;
          padding: 22px;
        }
        .modal-badge {
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 1px;
          color: var(--accent);
          margin-bottom: 6px;
        }
        .modal-title {
          margin: 0 0 8px;
          font-size: 19px;
        }
        .modal-desc {
          margin: 0 0 16px;
          font-size: 13px;
          color: var(--muted);
          line-height: 1.5;
        }
        .pin-input {
          width: 100%;
          padding: 12px;
          border-radius: 10px;
          border: 1px solid var(--border);
          background: var(--surface);
          color: var(--text);
          font-size: 18px;
          letter-spacing: 4px;
          text-align: center;
          outline: none;
        }
        .pin-input:focus {
          border-color: var(--accent);
        }
        .pin-error {
          margin-top: 8px;
          font-size: 12px;
          color: var(--danger);
        }
        .modal-actions {
          display: flex;
          justify-content: flex-end;
          gap: 10px;
          margin-top: 16px;
        }
        .backdrop {
          display: none;
        }
        @media (max-width: 768px) {
          .mobile-only {
            display: inline-flex;
          }
          .sidebar {
            position: fixed;
            top: 0;
            bottom: 0;
            left: 0;
            transform: translateX(-100%);
            transition: transform 0.2s ease;
          }
          .sidebar.open {
            transform: translateX(0);
          }
          .backdrop {
            display: block;
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.5);
            z-index: 20;
          }
          .msg-bubble {
            max-width: 92%;
          }
        }
      `}</style>
    </div>
  );
}
