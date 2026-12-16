'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChatMessageList } from './ChatMessageList';
import { Composer } from './Composer';
import { NameModal, PinModal } from './Modals';
import { Sidebar } from './Sidebar';
import { getKatex } from './katex';
import './chat-theme.css';
import { ChatLog, Message } from './chat.types';

export default function TestChatPage() {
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
      <div className="ambient-glow glow-1" aria-hidden="true" />
      <div className="ambient-glow glow-2" aria-hidden="true" />
      <div className="ambient-glow glow-3" aria-hidden="true" />

      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        history={history}
        activeLogId={activeLogId}
        onNewChat={startNewChat}
        onSelectLog={openHistoryItem}
        blocked={blocked}
        unlocked={unlocked}
        usedCount={usedCount}
        effectiveLimit={effectiveLimit}
        remaining={remaining}
        progressPct={progressPct}
        onOpenPinModal={() => setPinModalOpen(true)}
      />

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-btn mobile-only"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open history"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              >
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

        <ChatMessageList
          messages={messages}
          userName={userName}
          katexReady={katexReady}
          loading={loading}
          error={error}
          copiedId={copiedId}
          onSelectPrompt={(prompt) => sendQuestion(prompt)}
          onCopy={handleCopy}
          messagesEndRef={messagesEndRef}
        />

        <Composer
          input={input}
          loading={loading}
          blocked={blocked}
          unlocked={unlocked}
          effectiveLimit={effectiveLimit}
          remaining={remaining}
          onChange={setInput}
          onSubmit={() => sendQuestion()}
          onOpenPinModal={() => setPinModalOpen(true)}
        />
      </main>

      <NameModal
        open={nameModalOpen}
        limit={limit}
        nameInput={nameInput}
        nameLoading={nameLoading}
        onChangeName={setNameInput}
        onSubmit={handleNameSubmit}
      />

      <PinModal
        open={pinModalOpen}
        effectiveLimit={effectiveLimit}
        pinInput={pinInput}
        pinError={pinError}
        pinLoading={pinLoading}
        onClose={() => setPinModalOpen(false)}
        onChangePin={setPinInput}
        onSubmit={handleUnlock}
      />
    </div>
  );
}