'use client';

import { useEffect, useState } from 'react';

type LogItem = {
  id: number;
  question: string;
  answer: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
};

export default function HomePage() {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [tokens, setTokens] = useState<{ inputTokens: number; outputTokens: number } | null>(null);
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function loadLogs() {
    const res = await fetch('/api/solve');
    if (res.ok) {
      const data = await res.json();
      setLogs(data.logs || []);
    }
  }

  useEffect(() => {
    loadLogs();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;

    setLoading(true);
    setError('');
    setAnswer('');
    setTokens(null);

    try {
      const res = await fetch('/api/solve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');

      setAnswer(data.answer);
      setTokens(data.usage);
      loadLogs();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 720, margin: '40px auto', padding: '0 16px' }}>
      <h1 style={{ fontSize: 24, marginBottom: 4 }}>Math Solver Test</h1>
      <p style={{ color: '#94a3b8', marginTop: 0 }}>Powered by Neon AI Gateway + Neon</p>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <textarea
          rows={3}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Example: Solve 2x^2 - 5x - 3 = 0"
          style={{
            padding: 12,
            borderRadius: 8,
            border: '1px solid #334155',
            background: '#1e293b',
            color: '#f8fafc',
            fontSize: 16,
          }}
        />
        <button
          type="submit"
          disabled={loading}
          style={{
            padding: '10px 16px',
            borderRadius: 8,
            border: 'none',
            background: '#2563eb',
            color: '#fff',
            fontWeight: 600,
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          {loading ? 'Solving...' : 'Solve Math Question'}
        </button>
      </form>

      {error && (
        <div style={{ marginTop: 16, padding: 12, borderRadius: 8, background: '#450a0a', color: '#fca5a5' }}>
          {error}
        </div>
      )}

      {answer && (
        <section style={{ marginTop: 20, padding: 16, borderRadius: 8, background: '#1e293b', border: '1px solid #334155' }}>
          <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{answer}</div>
          {tokens && (
            <p style={{ marginTop: 12, marginBottom: 0, fontSize: 13, color: '#94a3b8' }}>
              Tokens used — Input: {tokens.inputTokens} | Output: {tokens.outputTokens}
            </p>
          )}
        </section>
      )}

      {logs.length > 0 && (
        <section style={{ marginTop: 32 }}>
          <h2 style={{ fontSize: 18 }}>Recent Questions (Saved in Neon)</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {logs.map((item) => (
              <div key={item.id} style={{ padding: 12, borderRadius: 8, background: '#111827', border: '1px solid #1f2937' }}>
                <div style={{ fontWeight: 600 }}>{item.question}</div>
                <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 4 }}>
                  In: {item.input_tokens} | Out: {item.output_tokens}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}