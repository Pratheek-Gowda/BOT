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

interface KatexGlobal {
  renderToString: (
    tex: string,
    options?: { displayMode?: boolean; throwOnError?: boolean }
  ) => string;
}

const SUGGESTIONS = [
  {
    tag: 'Writing',
    color: '#6366f1',
    title: 'Draft a polite message',
    prompt: 'Write a short, polite WhatsApp message asking to reschedule a meeting to tomorrow at 4 PM.',
  },
  {
    tag: 'Productivity',
    color: '#0ea5e9',
    title: 'Summarize notes',
    prompt: 'Explain how to organize daily tasks using the 3-priority rule in 4 short bullet points.',
  },
  {
    tag: 'Math',
    color: '#10b981',
    title: 'Quick calculation',
    prompt: 'If a product costs ₹1,450 and has an 18% GST added, what is the final price?',
  },
  {
    tag: 'Polish',
    color: '#f59e0b',
    title: 'Improve grammar & tone',
    prompt: 'Rewrite this professionally: "hey sir i cant come today bcz of urgent work will finish tomorrow."',
  },
  {
    tag: 'Learning',
    color: '#ec4899',
    title: 'Explain simply',
    prompt: 'Explain how compound interest works in simple terms with a small example.',
  },
  {
    tag: 'Planning',
    color: '#8b5cf6',
    title: 'Plan my evening',
    prompt: 'Make a simple 2-hour productive evening routine for studying and relaxing.',
  },
];

function getKatex(): KatexGlobal | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { katex?: KatexGlobal }).katex ?? null;
}

function renderMathHtml(tex: string, displayMode: boolean): string | null {
  const katex = getKatex();
  if (!katex) return null;
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
    });
  } catch {
    return null;
  }
}

function renderInline(text: string, katexReady: boolean): React.ReactNode[] {
  // Match display/inline LaTeX, bold, italic, and inline code
  const tokenRegex =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)([^$\n]+?)(?<!\s)\$|\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g;

  const parts = text.split(tokenRegex);
  const result: React.ReactNode[] = [];

  for (let idx = 0; idx < parts.length; idx++) {
    const part = parts[idx];
    if (!part) continue;

    // Skip the inner capture group produced by $(...)$
    if (
      idx > 0 &&
      parts[idx - 1]?.startsWith('$') &&
      parts[idx - 1]?.endsWith('$') &&
      !parts[idx - 1]?.startsWith('$$') &&
      parts[idx - 1].slice(1, -1) === part
    ) {
      continue;
    }

    // Display math: $$...$$ or \[...\]
    if (
      (part.startsWith('$$') && part.endsWith('$$')) ||
      (part.startsWith('\\[') && part.endsWith('\\]'))
    ) {
      const tex = part.slice(2, -2);
      const html = katexReady ? renderMathHtml(tex, true) : null;
      if (html) {
        result.push(
          <span
            key={idx}
            className="math-display"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      } else {
        result.push(<code key={idx} className="inline-code">{tex}</code>);
      }
      continue;
    }

    // Inline math: \(...\)
    if (part.startsWith('\\(') && part.endsWith('\\)')) {
      const tex = part.slice(2, -2);
      const html = katexReady ? renderMathHtml(tex, false) : null;
      if (html) {
        result.push(
          <span
            key={idx}
            className="math-inline"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      } else {
        result.push(<code key={idx} className="inline-code">{tex}</code>);
      }
      continue;
    }

    // Inline math: $...$ (skip plain currency like $20.00)
    if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
      const tex = part.slice(1, -1);
      const looksLikeCurrency = /^\d[\d,.]*$/.test(tex.trim());
      if (!looksLikeCurrency && katexReady) {
        const html = renderMathHtml(tex, false);
        if (html) {
          result.push(
            <span
              key={idx}
              className="math-inline"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
          continue;
        }
      }
      result.push(<React.Fragment key={idx}>{part}</React.Fragment>);
      continue;
    }

    if (part.startsWith('**') && part.endsWith('**')) {
      result.push(<strong key={idx}>{part.slice(2, -2)}</strong>);
      continue;
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      result.push(<em key={idx}>{part.slice(1, -1)}</em>);
      continue;
    }

    if (part.startsWith('`') && part.endsWith('`')) {
      result.push(
        <code key={idx} className="inline-code">
          {part.slice(1, -1)}
        </code>
      );
      continue;
    }

    result.push(<React.Fragment key={idx}>{part}</React.Fragment>);
  }

  return result;
}

function renderFormattedText(text: string, katexReady: boolean) {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // 1. Fenced code block (``` ... ```)
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(
        <pre key={`code-${i}`} className="md-code-block">
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // 2. Multi-line Display Math block ($$ ... $$ or \[ ... \])
    if (trimmed === '$$' || trimmed === '\\[') {
      const endToken = trimmed === '$$' ? '$$' : '\\]';
      const mathLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== endToken) {
        mathLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const tex = mathLines.join('\n');
      const html = katexReady ? renderMathHtml(tex, true) : null;
      blocks.push(
        html ? (
          <div
            key={`math-${i}`}
            className="math-block"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <pre key={`math-${i}`} className="md-code-block">
            <code>{tex}</code>
          </pre>
        )
      );
      continue;
    }

    // 3. Markdown Table block (| col | col |)
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const tableLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim().startsWith('|') &&
        lines[i].trim().endsWith('|')
      ) {
        tableLines.push(lines[i].trim());
        i++;
      }

      if (tableLines.length >= 2) {
        const parseRow = (row: string) =>
          row
            .slice(1, -1)
            .split('|')
            .map((cell) => cell.trim());

        const headers = parseRow(tableLines[0]);
        const isSeparator = /^\|?[\s:-]+\|/.test(tableLines[1]);
        const bodyRows = tableLines.slice(isSeparator ? 2 : 1).map(parseRow);

        blocks.push(
          <div key={`tbl-${i}`} className="md-table-wrap">
            <table className="md-table">
              <thead>
                <tr>
                  {headers.map((h, idx) => (
                    <th key={idx}>{renderInline(h, katexReady)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bodyRows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {headers.map((_, cIdx) => (
                      <td key={cIdx}>{renderInline(row[cIdx] || '', katexReady)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }
    }

    // 4. Horizontal rule (---)
    if (/^---+$/.test(trimmed)) {
      blocks.push(<hr key={`hr-${i}`} className="md-hr" />);
      i++;
      continue;
    }

    // 5. Headings (#, ##, ###, ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(3, headingMatch[1].length);
      blocks.push(
        <div key={`h-${i}`} className={`md-heading md-h${level}`}>
          {renderInline(headingMatch[2], katexReady)}
        </div>
      );
      i++;
      continue;
    }

    // 6. Bullet list items (- or *)
    if (/^[-*]\s+/.test(trimmed)) {
      const listItems: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="md-list">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInline(item, katexReady)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // 7. Numbered list items (1. 2. 3.)
    if (/^\d+\.\s+/.test(trimmed)) {
      const listItems: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="md-list">
          {listItems.map((item, idx) => (
            <li key={idx}>{renderInline(item, katexReady)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // 8. Normal paragraph / blank spacing
    blocks.push(
      <div key={`p-${i}`} style={{ minHeight: trimmed === '' ? '0.6rem' : undefined }}>
        {renderInline(line, katexReady)}
      </div>
    );
    i++;
  }

  return blocks;
}

export default function HomePage() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [katexReady, setKatexReady] = useState(false);

  const [userName, setUserName] = useState('');
  const [nameModalOpen, setNameModalOpen] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [nameLoading, setNameLoading] = useState(false);

  const [history, setHistory] = useState<ChatLog[]>([]);
  const [activeLogId, setActiveLogId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [usedCount, setUsedCount] = useState(0);
  const [limit, setLimit] = useState(5);
  const [blocked, setBlocked] = useState(false);
  const [unlocked, setUnlocked] = useState(false);

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinLoading, setPinLoading] = useState(false);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Load KaTeX CSS & JS from CDN once for real textbook math rendering
  useEffect(() => {
    if (getKatex()) {
      setKatexReady(true);
      return;
    }

    if (!document.getElementById('katex-css')) {
      const link = document.createElement('link');
      link.id = 'katex-css';
      link.rel = 'stylesheet';
      link.href = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css';
      document.head.appendChild(link);
    }

    const existingScript = document.getElementById('katex-js') as HTMLScriptElement | null;
    if (existingScript) {
      existingScript.addEventListener('load', () => setKatexReady(true));
      return;
    }

    const script = document.createElement('script');
    script.id = 'katex-js';
    script.src = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js';
    script.async = true;
    script.onload = () => setKatexReady(true);
    document.head.appendChild(script);
  }, []);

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
        setBlocked(Boolean(data.blocked));
        setUnlocked(Boolean(data.unlocked));

        const serverName = String(data.userName || '').trim();
        const localName = window.localStorage.getItem('pratheek_user_name') || '';
        const finalName = serverName || localName;

        if (finalName) {
          setUserName(finalName);
          if (!serverName && localName) {
            saveNameToServer(localName);
          }
        } else {
          setNameModalOpen(true);
        }
      }
    } catch {
      const localName = window.localStorage.getItem('pratheek_user_name') || '';
      if (localName) setUserName(localName);
      else setNameModalOpen(true);
    }
  }

  async function saveNameToServer(cleanName: string) {
    try {
      await fetch('/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'set_name', name: cleanName }),
      });
    } catch {
      // Quiet fallback
    }
  }

  async function handleNameSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = nameInput.trim();
    if (!clean || nameLoading) return;

    setNameLoading(true);
    try {
      window.localStorage.setItem('pratheek_user_name', clean);
      setUserName(clean);
      await saveNameToServer(clean);
      setNameModalOpen(false);
      setNameInput('');
    } finally {
      setNameLoading(false);
    }
  }

  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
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
    if (!userName) {
      setNameModalOpen(true);
      return;
    }

    const text = (promptText ?? input).trim();
    if (!text || loading) return;

    if (blocked || limit === 0) {
      setError('Your access is currently paused (limit set to 0) by admin.');
      return;
    }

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
        if (data.blocked) {
          setBlocked(true);
          setLimit(0);
          setError(data.error || 'Your question limit is set to 0.');
        } else {
          setPinModalOpen(true);
        }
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
      if (typeof data.limit === 'number') setLimit(data.limit);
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

  const effectiveLimit = blocked ? 0 : limit;
  const remaining = Math.max(0, effectiveLimit - usedCount);
  const progressPct =
    effectiveLimit > 0 ? Math.min(100, Math.round((usedCount / effectiveLimit) * 100)) : 100;

  return (
    <div className="app-shell" data-theme={theme}>
      {/* Ambient Background Glows */}
      <div className="ambient-glow glow-1" aria-hidden="true" />
      <div className="ambient-glow glow-2" aria-hidden="true" />
      <div className="ambient-glow glow-3" aria-hidden="true" />

      {/* Mobile backdrop */}
      {sidebarOpen && <div className="backdrop" onClick={() => setSidebarOpen(false)} />}

      {/* Left Sidebar: History */}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="brand-box">
          <div className="brand-logo">
            <span>PE</span>
          </div>
          <div className="brand-text">
            <div className="brand-company">PRATHEEK ENTERPRISES</div>
            <div className="brand-name">Pratheek&apos;s Bot</div>
          </div>
        </div>

        <button className="new-chat-btn" onClick={startNewChat}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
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
                onClick={() => openHistoryItem(item)}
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

        {/* Usage / PIN Footer */}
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
              <button className="unlock-link-btn" onClick={() => setPinModalOpen(true)}>
                {remaining === 0 ? 'Limit Reached — Enter PIN →' : 'Have a PIN? Unlock Unlimited →'}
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
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <div>
              <h1 className="topbar-title">Pratheek&apos;s Bot</h1>
              <span className="topbar-sub">
                {userName
                  ? `Hi, ${userName} · Pratheek Enterprises`
                  : 'Pratheek Enterprises · Smart Daily Assistant'}
              </span>
            </div>
          </div>

          <div className="topbar-right">
            <span className={`status-pill ${unlocked && !blocked ? 'unlimited' : ''}`}>
              <span className={`status-dot ${unlocked && !blocked ? 'green' : 'blue'}`} />
              {blocked || effectiveLimit === 0
                ? '0 left'
                : unlocked
                ? 'Unlimited'
                : `${remaining} left`}
            </span>
            <button className="theme-btn" onClick={toggleTheme} aria-label="Toggle theme">
              {theme === 'light' ? '☾ Dark' : '☀ Bright'}
            </button>
          </div>
        </header>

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
                    onClick={() => sendQuestion(s.prompt)}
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
                          onClick={() => handleCopy(msg.id, msg.content)}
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

        {/* Bottom Floating Composer */}
        <footer className="composer-wrap">
          {blocked || effectiveLimit === 0 ? (
            <div className="locked-bar">
              <span>Your question limit is currently set to 0 by Pratheek Enterprises.</span>
            </div>
          ) : !unlocked && remaining === 0 ? (
            <div className="locked-bar">
              <span>You&apos;ve used all {effectiveLimit} free questions.</span>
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
                className="send-btn"
                disabled={loading || !input.trim()}
                aria-label="Send message"
              >
                {loading ? (
                  <span className="spinner" />
                ) : (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="22" y1="2" x2="11" y2="13" />
                    <polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                )}
              </button>
            </form>
          )}
        </footer>
      </main>

      {/* Welcome Name Modal (Free — Does Not Use Any Question Quota) */}
      {nameModalOpen && (
        <div className="modal-overlay">
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-badge">WELCOME TO PRATHEEK ENTERPRISES</div>
            <h3 className="modal-title">What is your name?</h3>
            <p className="modal-desc">
              Enter your name to start chatting with Pratheek&apos;s Bot. This won&apos;t count
              toward your {limit} free questions.
            </p>
            <form onSubmit={handleNameSubmit}>
              <input
                type="text"
                maxLength={50}
                autoFocus
                required
                className="name-input"
                placeholder="Enter your name..."
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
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
      )}

      {/* PIN Unlock Modal */}
      {pinModalOpen && (
        <div className="modal-overlay" onClick={() => setPinModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-badge">PRATHEEK ENTERPRISES</div>
            <h3 className="modal-title">Unlock Unlimited Access</h3>
            <p className="modal-desc">
              Free visitors are limited to {effectiveLimit} questions. Enter your access PIN to
              unlock unlimited chats with Pratheek&apos;s Bot.
            </p>
            <form onSubmit={handleUnlock}>
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                autoFocus
                className="pin-input"
                placeholder="••••"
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
                  {pinLoading ? 'Checking...' : 'Unlock Now'}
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
        html,
        body {
          margin: 0;
          padding: 0;
          font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto,
            Inter, sans-serif;
          -webkit-font-smoothing: antialiased;
        }

        /* BRIGHT, MODERN DEFAULT LIGHT THEME */
        .app-shell[data-theme='light'] {
          --bg: #f6f8ff;
          --sidebar: rgba(255, 255, 255, 0.78);
          --topbar: rgba(255, 255, 255, 0.75);
          --surface: rgba(255, 255, 255, 0.92);
          --surface-solid: #ffffff;
          --surface-hover: #f1f5ff;
          --border: rgba(99, 102, 241, 0.14);
          --border-strong: rgba(99, 102, 241, 0.28);
          --text: #0f172a;
          --muted: #64748b;
          --accent: #4f46e5;
          --accent-2: #0ea5e9;
          --accent-grad: linear-gradient(135deg, #4f46e5 0%, #7c3aed 55%, #0ea5e9 100%);
          --user-bubble: linear-gradient(135deg, #4f46e5 0%, #2563eb 100%);
          --user-text: #ffffff;
          --bot-bubble: rgba(255, 255, 255, 0.95);
          --code-bg: #eef2ff;
          --code-text: #3730a3;
          --danger: #e11d48;
          --success: #059669;
          --shadow-sm: 0 2px 10px rgba(79, 70, 229, 0.06);
          --shadow-md: 0 10px 30px rgba(79, 70, 229, 0.1);
          --shadow-lg: 0 20px 50px rgba(15, 23, 42, 0.14);
          --glow-1: rgba(99, 102, 241, 0.22);
          --glow-2: rgba(14, 165, 233, 0.2);
          --glow-3: rgba(236, 72, 153, 0.15);
        }

        /* SLEEK VIBRANT DARK THEME */
        .app-shell[data-theme='dark'] {
          --bg: #070b14;
          --sidebar: rgba(15, 23, 42, 0.76);
          --topbar: rgba(15, 23, 42, 0.72);
          --surface: rgba(22, 32, 54, 0.85);
          --surface-solid: #111a2e;
          --surface-hover: rgba(38, 52, 82, 0.75);
          --border: rgba(148, 163, 184, 0.14);
          --border-strong: rgba(129, 140, 248, 0.35);
          --text: #f8fafc;
          --muted: #94a3b8;
          --accent: #818cf8;
          --accent-2: #38bdf8;
          --accent-grad: linear-gradient(135deg, #6366f1 0%, #8b5cf6 55%, #06b6d4 100%);
          --user-bubble: linear-gradient(135deg, #4f46e5 0%, #3b82f6 100%);
          --user-text: #ffffff;
          --bot-bubble: rgba(22, 32, 54, 0.88);
          --code-bg: rgba(15, 23, 42, 0.9);
          --code-text: #a5b4fc;
          --danger: #fb7185;
          --success: #34d399;
          --shadow-sm: 0 4px 14px rgba(0, 0, 0, 0.25);
          --shadow-md: 0 12px 32px rgba(0, 0, 0, 0.35);
          --shadow-lg: 0 24px 60px rgba(0, 0, 0, 0.55);
          --glow-1: rgba(99, 102, 241, 0.18);
          --glow-2: rgba(14, 165, 233, 0.14);
          --glow-3: rgba(168, 85, 247, 0.14);
        }

        .app-shell {
          position: relative;
          display: flex;
          height: 100vh;
          width: 100vw;
          overflow: hidden;
          background: var(--bg);
          color: var(--text);
        }

        .ambient-glow {
          position: fixed;
          border-radius: 50%;
          filter: blur(90px);
          pointer-events: none;
          z-index: 0;
        }
        .glow-1 {
          width: 440px;
          height: 440px;
          top: -120px;
          left: 18%;
          background: var(--glow-1);
        }
        .glow-2 {
          width: 420px;
          height: 420px;
          bottom: -140px;
          right: 8%;
          background: var(--glow-2);
        }
        .glow-3 {
          width: 320px;
          height: 320px;
          top: 38%;
          right: 26%;
          background: var(--glow-3);
        }

        .sidebar {
          position: relative;
          z-index: 30;
          width: 290px;
          flex-shrink: 0;
          background: var(--sidebar);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          border-right: 1px solid var(--border);
          display: flex;
          flex-direction: column;
          padding: 18px 16px;
          gap: 14px;
        }
        .brand-box {
          display: flex;
          align-items: center;
          gap: 12px;
          padding-bottom: 14px;
          border-bottom: 1px solid var(--border);
        }
        .brand-logo {
          width: 42px;
          height: 42px;
          border-radius: 13px;
          background: var(--accent-grad);
          color: #fff;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          font-size: 15px;
          letter-spacing: 0.6px;
          box-shadow: 0 8px 20px rgba(79, 70, 229, 0.32);
          flex-shrink: 0;
        }
        .brand-company {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1.1px;
          color: var(--accent);
        }
        .brand-name {
          font-size: 17px;
          font-weight: 800;
          letter-spacing: -0.3px;
        }
        .new-chat-btn {
          width: 100%;
          padding: 11px 14px;
          border-radius: 12px;
          border: none;
          background: var(--accent-grad);
          color: #ffffff;
          font-weight: 700;
          font-size: 13.5px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          box-shadow: 0 6px 18px rgba(79, 70, 229, 0.25);
          transition: transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease;
        }
        .new-chat-btn:hover {
          transform: translateY(-1px);
          box-shadow: 0 10px 24px rgba(79, 70, 229, 0.34);
          filter: brightness(1.04);
        }
        .sidebar-label {
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 0.9px;
          color: var(--muted);
          font-weight: 700;
          padding: 2px 4px 0;
        }
        .history-list {
          flex: 1;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 6px;
          padding-right: 2px;
        }
        .history-list::-webkit-scrollbar,
        .chat-scroll::-webkit-scrollbar {
          width: 6px;
        }
        .history-list::-webkit-scrollbar-thumb,
        .chat-scroll::-webkit-scrollbar-thumb {
          background: var(--border-strong);
          border-radius: 999px;
        }
        .history-empty {
          font-size: 13px;
          color: var(--muted);
          padding: 24px 12px;
          text-align: center;
          border-radius: 14px;
          border: 1px dashed var(--border-strong);
          background: var(--surface);
        }
        .empty-icon {
          font-size: 18px;
          color: var(--accent);
          margin-bottom: 6px;
        }
        .history-item {
          text-align: left;
          padding: 11px 12px;
          border-radius: 12px;
          border: 1px solid transparent;
          background: transparent;
          color: var(--text);
          cursor: pointer;
          transition: background 0.15s, border-color 0.15s, transform 0.12s;
        }
        .history-item:hover {
          background: var(--surface-hover);
        }
        .history-item.active {
          background: var(--surface-solid);
          border-color: var(--border-strong);
          box-shadow: var(--shadow-sm);
        }
        .history-q {
          font-size: 13.5px;
          font-weight: 600;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .history-meta {
          display: flex;
          align-items: center;
          gap: 5px;
          font-size: 11px;
          color: var(--muted);
          margin-top: 4px;
        }
        .meta-dot {
          opacity: 0.5;
        }
        .usage-card {
          padding: 14px;
          border-radius: 16px;
          background: var(--surface);
          border: 1px solid var(--border);
          box-shadow: var(--shadow-sm);
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .usage-row {
          display: flex;
          justify-content: space-between;
          font-size: 12.5px;
          color: var(--muted);
        }
        .usage-row strong {
          color: var(--text);
        }
        .progress-track {
          height: 7px;
          border-radius: 999px;
          background: var(--border);
          overflow: hidden;
        }
        .progress-fill {
          height: 100%;
          border-radius: 999px;
          background: var(--accent-grad);
          transition: width 0.3s ease;
        }
        .unlock-link-btn {
          background: transparent;
          border: none;
          color: var(--accent);
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          padding: 2px 0 0;
          text-align: left;
        }
        .unlock-link-btn:hover {
          text-decoration: underline;
        }
        .unlocked-badge {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 12.5px;
          font-weight: 700;
        }
        .unlocked-left {
          display: flex;
          align-items: center;
          gap: 7px;
        }
        .status-dot {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          display: inline-block;
        }
        .status-dot.green {
          background: var(--success);
          box-shadow: 0 0 8px var(--success);
        }
        .status-dot.blue {
          background: var(--accent);
        }
        .pill-green {
          background: rgba(16, 185, 129, 0.14);
          color: var(--success);
          padding: 4px 9px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 700;
        }

        .main-panel {
          position: relative;
          z-index: 10;
          flex: 1;
          display: flex;
          flex-direction: column;
          min-width: 0;
        }
        .topbar {
          height: 68px;
          padding: 0 24px;
          border-bottom: 1px solid var(--border);
          background: var(--topbar);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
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
          font-size: 17px;
          font-weight: 800;
          letter-spacing: -0.3px;
        }
        .topbar-sub {
          font-size: 12px;
          color: var(--muted);
          font-weight: 500;
        }
        .topbar-right {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .status-pill {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          font-size: 12px;
          font-weight: 700;
          padding: 6px 12px;
          border-radius: 999px;
          background: var(--surface);
          border: 1px solid var(--border);
          color: var(--text);
          box-shadow: var(--shadow-sm);
        }
        .status-pill.unlimited {
          border-color: rgba(16, 185, 129, 0.35);
          color: var(--success);
        }
        .theme-btn,
        .icon-btn {
          padding: 7px 14px;
          border-radius: 999px;
          border: 1px solid var(--border);
          background: var(--surface);
          color: var(--text);
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: var(--shadow-sm);
          transition: transform 0.12s, background 0.15s, border-color 0.15s;
        }
        .theme-btn:hover,
        .icon-btn:hover {
          background: var(--surface-hover);
          border-color: var(--border-strong);
          transform: translateY(-1px);
        }
        .mobile-only {
          display: none;
          padding: 8px 10px;
        }

        .chat-scroll {
          flex: 1;
          overflow-y: auto;
          padding: 28px 24px;
        }
        .welcome-wrap {
          max-width: 840px;
          margin: 18px auto 32px;
          text-align: center;
          animation: fadeUp 0.35s ease;
        }
        .welcome-badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 1.2px;
          color: var(--accent);
          background: var(--surface);
          border: 1px solid var(--border-strong);
          padding: 6px 14px;
          border-radius: 999px;
          margin-bottom: 18px;
          box-shadow: var(--shadow-sm);
        }
        .sparkle {
          font-size: 13px;
        }
        .welcome-title {
          margin: 0 0 12px;
          font-size: clamp(26px, 4vw, 38px);
          font-weight: 800;
          letter-spacing: -0.8px;
          line-height: 1.18;
        }
        .gradient-text {
          background: var(--accent-grad);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }
        .welcome-sub {
          margin: 0 auto 32px;
          max-width: 540px;
          font-size: 15px;
          color: var(--muted);
          line-height: 1.6;
        }
        .suggestions-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(245px, 1fr));
          gap: 14px;
          text-align: left;
        }
        .suggestion-card {
          padding: 18px;
          border-radius: 18px;
          border: 1px solid var(--border);
          background: var(--surface);
          backdrop-filter: blur(12px);
          color: var(--text);
          cursor: pointer;
          box-shadow: var(--shadow-sm);
          transition: transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
        }
        .suggestion-card:hover {
          border-color: var(--border-strong);
          box-shadow: var(--shadow-md);
          transform: translateY(-3px);
        }
        .suggestion-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 10px;
        }
        .suggestion-tag {
          font-size: 11px;
          font-weight: 700;
          padding: 3px 9px;
          border-radius: 999px;
          border: 1px solid transparent;
        }
        .suggestion-arrow {
          color: var(--muted);
          font-size: 14px;
          transition: transform 0.15s ease, color 0.15s ease;
        }
        .suggestion-card:hover .suggestion-arrow {
          color: var(--accent);
          transform: translate(2px, -2px);
        }
        .suggestion-title {
          font-size: 14.5px;
          font-weight: 700;
          margin-bottom: 6px;
        }
        .suggestion-prompt {
          font-size: 12.5px;
          color: var(--muted);
          line-height: 1.48;
        }

        .messages-wrap {
          max-width: 820px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }
        .msg-row {
          display: flex;
          align-items: flex-end;
          gap: 10px;
          animation: fadeUp 0.22s ease;
        }
        .msg-row.user {
          justify-content: flex-end;
        }
        .msg-row.assistant {
          justify-content: flex-start;
        }
        .avatar {
          width: 32px;
          height: 32px;
          border-radius: 11px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 11px;
          font-weight: 800;
          flex-shrink: 0;
        }
        .bot-avatar {
          background: var(--accent-grad);
          color: #ffffff;
          box-shadow: 0 4px 12px rgba(79, 70, 229, 0.28);
        }
        .user-avatar {
          background: var(--surface-solid);
          border: 1px solid var(--border-strong);
          color: var(--accent);
        }
        .msg-bubble {
          max-width: 78%;
          min-width: 0;
          padding: 14px 18px;
          border-radius: 20px;
          line-height: 1.6;
          font-size: 14.5px;
          box-shadow: var(--shadow-sm);
        }
        .msg-bubble.user {
          background: var(--user-bubble);
          color: var(--user-text);
          border-bottom-right-radius: 6px;
          box-shadow: 0 8px 22px rgba(79, 70, 229, 0.25);
        }
        .msg-bubble.assistant {
          background: var(--bot-bubble);
          border: 1px solid var(--border);
          border-bottom-left-radius: 6px;
        }
        .msg-sender {
          font-size: 11px;
          font-weight: 800;
          letter-spacing: 0.3px;
          opacity: 0.72;
          margin-bottom: 5px;
        }
        .inline-code {
          background: var(--code-bg);
          color: var(--code-text);
          padding: 2px 6px;
          border-radius: 6px;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 12.5px;
          font-weight: 600;
        }
        .msg-bubble.user .inline-code {
          background: rgba(255, 255, 255, 0.2);
          color: #ffffff;
        }

        /* Markdown & KaTeX Textbook Math Styles */
        .math-inline {
          display: inline-block;
          vertical-align: middle;
        }
        .math-display,
        .math-block {
          display: block;
          overflow-x: auto;
          padding: 8px 4px;
          margin: 8px 0;
          text-align: center;
        }
        .md-code-block {
          background: var(--code-bg);
          color: var(--code-text);
          padding: 12px 14px;
          border-radius: 12px;
          overflow-x: auto;
          font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
          font-size: 12.5px;
          line-height: 1.5;
          margin: 10px 0;
          border: 1px solid var(--border);
        }
        .md-table-wrap {
          width: 100%;
          overflow-x: auto;
          margin: 12px 0;
          border-radius: 12px;
          border: 1px solid var(--border-strong);
        }
        .md-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13.5px;
          text-align: left;
        }
        .md-table th,
        .md-table td {
          padding: 10px 12px;
          border-bottom: 1px solid var(--border);
          vertical-align: middle;
        }
        .md-table th {
          background: var(--code-bg);
          color: var(--code-text);
          font-weight: 700;
          white-space: nowrap;
        }
        .md-table tr:last-child td {
          border-bottom: none;
        }
        .md-heading {
          font-weight: 800;
          margin: 14px 0 6px;
          line-height: 1.3;
        }
        .md-h1 {
          font-size: 18px;
        }
        .md-h2 {
          font-size: 16px;
        }
        .md-h3 {
          font-size: 14.5px;
          color: var(--accent);
        }
        .md-hr {
          border: none;
          border-top: 1px solid var(--border-strong);
          margin: 12px 0;
        }
        .md-list {
          margin: 6px 0;
          padding-left: 20px;
        }
        .md-list li {
          margin-bottom: 4px;
        }

        .msg-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-top: 12px;
          padding-top: 9px;
          border-top: 1px solid var(--border);
        }
        .token-text {
          font-size: 11px;
          color: var(--muted);
          font-weight: 500;
        }
        .copy-btn {
          background: var(--surface-hover);
          border: 1px solid var(--border);
          color: var(--muted);
          font-size: 11.5px;
          font-weight: 700;
          padding: 4px 10px;
          border-radius: 8px;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .copy-btn:hover {
          color: var(--accent);
          border-color: var(--border-strong);
        }
        .copy-btn.copied {
          color: var(--success);
          border-color: rgba(16, 185, 129, 0.4);
          background: rgba(16, 185, 129, 0.1);
        }

        .typing-bubble {
          min-width: 110px;
        }
        .typing-dots {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 0;
        }
        .typing-dots span {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: var(--accent);
          animation: bounceDot 1.2s infinite ease-in-out;
        }
        .typing-dots span:nth-child(2) {
          animation-delay: 0.16s;
        }
        .typing-dots span:nth-child(3) {
          animation-delay: 0.32s;
        }

        .error-banner {
          padding: 12px 16px;
          border-radius: 14px;
          background: rgba(225, 29, 72, 0.1);
          border: 1px solid rgba(225, 29, 72, 0.35);
          color: var(--danger);
          font-size: 13.5px;
          font-weight: 600;
        }

        .composer-wrap {
          padding: 14px 24px 20px;
          background: linear-gradient(to top, var(--bg) 60%, transparent);
        }
        .composer-form {
          max-width: 820px;
          margin: 0 auto;
          display: flex;
          gap: 10px;
          align-items: flex-end;
          padding: 8px 8px 8px 16px;
          border-radius: 20px;
          border: 1px solid var(--border-strong);
          background: var(--surface-solid);
          box-shadow: var(--shadow-md);
          transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }
        .composer-form:focus-within {
          border-color: var(--accent);
          box-shadow: 0 12px 34px rgba(79, 70, 229, 0.18);
        }
        .composer-input {
          flex: 1;
          padding: 10px 4px;
          border: none;
          background: transparent;
          color: var(--text);
          font-size: 14.5px;
          font-family: inherit;
          resize: none;
          outline: none;
          line-height: 1.45;
        }
        .composer-input::placeholder {
          color: var(--muted);
        }
        .send-btn {
          width: 42px;
          height: 42px;
          border-radius: 14px;
          border: none;
          background: var(--accent-grad);
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          box-shadow: 0 6px 16px rgba(79, 70, 229, 0.3);
          transition: transform 0.15s ease, opacity 0.15s ease;
        }
        .send-btn:hover:not(:disabled) {
          transform: scale(1.04);
        }
        .send-btn:disabled {
          opacity: 0.45;
          cursor: not-allowed;
          box-shadow: none;
        }
        .spinner {
          width: 16px;
          height: 16px;
          border: 2.5px solid rgba(255, 255, 255, 0.35);
          border-top-color: #ffffff;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
        }
        .locked-bar {
          max-width: 820px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 18px;
          border-radius: 18px;
          background: var(--surface-solid);
          border: 1px solid var(--border-strong);
          box-shadow: var(--shadow-md);
          font-size: 14px;
          font-weight: 600;
        }
        .primary-btn {
          padding: 10px 20px;
          border-radius: 12px;
          border: none;
          background: var(--accent-grad);
          color: #ffffff;
          font-weight: 700;
          font-size: 13.5px;
          cursor: pointer;
          box-shadow: 0 6px 16px rgba(79, 70, 229, 0.28);
          transition: transform 0.15s ease, filter 0.15s ease;
        }
        .primary-btn:hover:not(:disabled) {
          transform: translateY(-1px);
          filter: brightness(1.06);
        }
        .primary-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .secondary-btn {
          padding: 10px 16px;
          border-radius: 12px;
          border: 1px solid var(--border-strong);
          background: transparent;
          color: var(--text);
          font-weight: 700;
          font-size: 13.5px;
          cursor: pointer;
        }
        .secondary-btn:hover {
          background: var(--surface-hover);
        }

        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.45);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 16px;
          z-index: 50;
          animation: fadeIn 0.18s ease;
        }
        .modal-card {
          width: 100%;
          max-width: 400px;
          background: var(--surface-solid);
          border: 1px solid var(--border-strong);
          border-radius: 22px;
          padding: 26px;
          box-shadow: var(--shadow-lg);
          animation: fadeUp 0.22s ease;
        }
        .modal-badge {
          font-size: 10.5px;
          font-weight: 800;
          letter-spacing: 1.2px;
          color: var(--accent);
          margin-bottom: 6px;
        }
        .modal-title {
          margin: 0 0 8px;
          font-size: 21px;
          font-weight: 800;
        }
        .modal-desc {
          margin: 0 0 18px;
          font-size: 13.5px;
          color: var(--muted);
          line-height: 1.55;
        }
        .name-input {
          width: 100%;
          padding: 13px 15px;
          border-radius: 14px;
          border: 1.5px solid var(--border-strong);
          background: var(--bg);
          color: var(--text);
          font-size: 15px;
          font-weight: 600;
          outline: none;
          transition: border-color 0.15s ease;
        }
        .name-input:focus {
          border-color: var(--accent);
        }
        .pin-input {
          width: 100%;
          padding: 14px;
          border-radius: 14px;
          border: 1.5px solid var(--border-strong);
          background: var(--bg);
          color: var(--text);
          font-size: 22px;
          font-weight: 700;
          letter-spacing: 8px;
          text-align: center;
          outline: none;
          transition: border-color 0.15s ease;
        }
        .pin-input:focus {
          border-color: var(--accent);
        }
        .pin-error {
          margin-top: 8px;
          font-size: 12.5px;
          font-weight: 600;
          color: var(--danger);
        }
        .modal-actions {
          display: flex;
          justify-content: flex-end;
          gap: 10px;
          margin-top: 18px;
        }

        .backdrop {
          display: none;
        }

        @keyframes fadeUp {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes fadeIn {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }
        @keyframes bounceDot {
          0%,
          80%,
          100% {
            transform: scale(0.6);
            opacity: 0.45;
          }
          40% {
            transform: scale(1);
            opacity: 1;
          }
        }
        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }

        @media (max-width: 768px) {
          .mobile-only {
            display: inline-flex;
            align-items: center;
            justify-content: center;
          }
          .sidebar {
            position: fixed;
            top: 0;
            bottom: 0;
            left: 0;
            transform: translateX(-100%);
            transition: transform 0.22s ease;
          }
          .sidebar.open {
            transform: translateX(0);
          }
          .backdrop {
            display: block;
            position: fixed;
            inset: 0;
            background: rgba(15, 23, 42, 0.45);
            backdrop-filter: blur(4px);
            z-index: 20;
          }
          .topbar {
            padding: 0 14px;
          }
          .chat-scroll {
            padding: 20px 14px;
          }
          .composer-wrap {
            padding: 10px 14px 16px;
          }
          .msg-bubble {
            max-width: 86%;
          }
          .avatar {
            display: none;
          }
        }
      `}</style>
    </div>
  );
}
