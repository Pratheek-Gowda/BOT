'use client';

import React, { useEffect, useState } from 'react';

interface AdminUser {
  visitor_id: string;
  user_name: string;
  ip_address: string;
  used_count: number;
  custom_limit: number;
  is_blocked: boolean;
  updated_at: string;
  total_input_tokens: number;
  total_output_tokens: number;
  total_chats: number;
}

interface AdminLog {
  id: number;
  user_name: string;
  ip_address: string;
  question: string;
  answer: string;
  input_tokens: number;
  output_tokens: number;
  created_at: string;
}

export default function AdminPage() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [pin, setPin] = useState('');
  const [loginError, setLoginError] = useState('');
  const [busy, setBusy] = useState(false);

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [stats, setStats] = useState({
    total_questions: 0,
    total_input_tokens: 0,
    total_output_tokens: 0,
  });

  const [limitInputs, setLimitInputs] = useState<Record<string, string>>({});
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    fetchDashboard();
  }, []);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  }

  async function fetchDashboard() {
    try {
      const res = await fetch('/api/admin', { cache: 'no-store' });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      const data = await res.json();
      if (res.ok && data.authenticated) {
        setAuthenticated(true);
        setUsers(data.users || []);
        setLogs(data.recentLogs || []);
        setStats(data.stats || { total_questions: 0, total_input_tokens: 0, total_output_tokens: 0 });
        const map: Record<string, string> = {};
        (data.users || []).forEach((u: AdminUser) => {
          map[u.visitor_id] = String(u.custom_limit);
        });
        setLimitInputs(map);
      }
    } catch {
      setAuthenticated(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!pin.trim() || busy) return;
    setBusy(true);
    setLoginError('');
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', pin: pin.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLoginError(data.error || 'Wrong PIN');
        return;
      }
      setPin('');
      await fetchDashboard();
    } catch {
      setLoginError('Network error');
    } finally {
      setBusy(false);
    }
  }

  async function runAction(payload: Record<string, unknown>, successMessage: string) {
    setBusy(true);
    try {
      const res = await fetch('/api/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        showToast(successMessage);
        setConfirmWipe(false);
        await fetchDashboard();
      }
    } finally {
      setBusy(false);
    }
  }

  // Estimated USD cost for gpt-oss-20b ($0.07 / 1M input, $0.30 / 1M output)
  const estCost = (
    (stats.total_input_tokens / 1_000_000) * 0.07 +
    (stats.total_output_tokens / 1_000_000) * 0.3
  ).toFixed(5);

  if (authenticated === null) {
    return (
      <div className="admin-center">
        <div className="admin-card">Loading Pratheek Enterprises Admin...</div>
        <style jsx>{`
          .admin-center {
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            background: #070b14;
            color: #f8fafc;
            font-family: system-ui, sans-serif;
          }
        `}</style>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="admin-center">
        <form className="login-box" onSubmit={handleLogin}>
          <div className="badge">PRATHEEK ENTERPRISES</div>
          <h1>Admin Control Panel</h1>
          <p>Enter your 4-digit admin PIN to manage users, limits, and logs.</p>
          <input
            type="password"
            inputMode="numeric"
            maxLength={8}
            autoFocus
            placeholder="••••"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
          />
          {loginError && <div className="err">{loginError}</div>}
          <button type="submit" disabled={busy}>
            {busy ? 'Verifying...' : 'Unlock Admin Panel'}
          </button>
        </form>

        <style jsx>{`
          .admin-center {
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 16px;
            background: radial-gradient(circle at top, #131c36, #070b14);
            color: #f8fafc;
            font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
          }
          .login-box {
            width: 100%;
            max-width: 390px;
            background: #111a2e;
            border: 1px solid rgba(129, 140, 248, 0.25);
            border-radius: 22px;
            padding: 28px;
            box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
            text-align: center;
          }
          .badge {
            font-size: 10.5px;
            font-weight: 800;
            letter-spacing: 1.2px;
            color: #818cf8;
            margin-bottom: 8px;
          }
          h1 {
            margin: 0 0 8px;
            font-size: 22px;
          }
          p {
            margin: 0 0 20px;
            font-size: 13.5px;
            color: #94a3b8;
            line-height: 1.5;
          }
          input {
            width: 100%;
            box-sizing: border-box;
            padding: 14px;
            border-radius: 14px;
            border: 1.5px solid rgba(129, 140, 248, 0.35);
            background: #070b14;
            color: #fff;
            font-size: 24px;
            font-weight: 700;
            letter-spacing: 8px;
            text-align: center;
            outline: none;
          }
          input:focus {
            border-color: #818cf8;
          }
          .err {
            color: #fb7185;
            font-size: 13px;
            font-weight: 600;
            margin-top: 10px;
          }
          button {
            width: 100%;
            margin-top: 18px;
            padding: 12px;
            border-radius: 12px;
            border: none;
            background: linear-gradient(135deg, #6366f1, #8b5cf6, #06b6d4);
            color: #fff;
            font-weight: 700;
            font-size: 14px;
            cursor: pointer;
          }
          button:disabled {
            opacity: 0.6;
          }
        `}</style>
      </div>
    );
  }

  return (
    <div className="admin-page">
      {toast && <div className="toast">{toast}</div>}

      <header className="topbar">
        <div>
          <div className="company">PRATHEEK ENTERPRISES</div>
          <h1>Pratheek&apos;s Bot — Admin Panel</h1>
        </div>
        <div className="top-actions">
          <a href="/" className="btn-ghost">
            ← Back to Bot
          </a>
          <button
            className="btn-ghost"
            onClick={() => runAction({ action: 'logout' }, 'Logged out')}
          >
            Lock Admin
          </button>
        </div>
      </header>

      <main className="container">
        {/* Global Stats */}
        <section className="stats-grid">
          <div className="stat-card">
            <span>Total Visitors</span>
            <strong>{users.length}</strong>
          </div>
          <div className="stat-card">
            <span>Total Questions</span>
            <strong>{stats.total_questions}</strong>
          </div>
          <div className="stat-card">
            <span>Tokens (In / Out)</span>
            <strong>
              {stats.total_input_tokens.toLocaleString()} / {stats.total_output_tokens.toLocaleString()}
            </strong>
          </div>
          <div className="stat-card">
            <span>Est. Cost (gpt-oss-20b)</span>
            <strong>${estCost}</strong>
          </div>
        </section>

        {/* Global Reset Controls */}
        <section className="toolbar">
          <div>
            <h2>Visitor Access & Limits</h2>
            <p>History stays saved when resetting counters or blocking users.</p>
          </div>
          <div className="toolbar-btns">
            <button
              className="btn-primary"
              disabled={busy}
              onClick={() =>
                runAction(
                  { action: 'reset_all_counters' },
                  'All visitor counters reset to 0 (history preserved).'
                )
              }
            >
              Reset All Counters
            </button>

            {!confirmWipe ? (
              <button
                className="btn-danger-outline"
                disabled={busy}
                onClick={() => setConfirmWipe(true)}
              >
                Reset All Data
              </button>
            ) : (
              <div className="confirm-group">
                <span>Delete all users & chats?</span>
                <button
                  className="btn-danger"
                  disabled={busy}
                  onClick={() =>
                    runAction({ action: 'reset_all_data' }, 'All users and chat history cleared.')
                  }
                >
                  Yes, Wipe All
                </button>
                <button className="btn-ghost" onClick={() => setConfirmWipe(false)}>
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Visitors Table */}
        <section className="panel">
          {users.length === 0 ? (
            <div className="empty">No visitors recorded yet.</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Visitor Name</th>
                    <th>IP / ID</th>
                    <th>Usage / Limit</th>
                    <th>Tokens</th>
                    <th>Status</th>
                    <th>Controls</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.visitor_id}>
                      <td>
                        <strong>{u.user_name || 'Guest'}</strong>
                        <div className="sub">
                          Last active: {new Date(u.updated_at).toLocaleString()}
                        </div>
                      </td>
                      <td>
                        <div>{u.ip_address || 'unknown'}</div>
                        <div className="sub">{u.visitor_id.slice(0, 8)}...</div>
                      </td>
                      <td>
                        <strong>
                          {u.used_count} / {u.is_blocked ? 0 : u.custom_limit}
                        </strong>
                        <div className="limit-edit">
                          <input
                            type="number"
                            min={0}
                            max={9999}
                            value={limitInputs[u.visitor_id] ?? String(u.custom_limit)}
                            onChange={(e) =>
                              setLimitInputs((prev) => ({
                                ...prev,
                                [u.visitor_id]: e.target.value,
                              }))
                            }
                          />
                          <button
                            className="btn-sm"
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                {
                                  action: 'set_limit',
                                  visitorId: u.visitor_id,
                                  limit: Number(limitInputs[u.visitor_id] ?? 5),
                                },
                                `Updated limit for ${u.user_name}`
                              )
                            }
                          >
                            Set Limit
                          </button>
                        </div>
                      </td>
                      <td>
                        {u.total_input_tokens}↑ / {u.total_output_tokens}↓
                      </td>
                      <td>
                        {u.is_blocked || u.custom_limit === 0 ? (
                          <span className="pill blocked">Blocked (Limit 0)</span>
                        ) : (
                          <span className="pill active">Active</span>
                        )}
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="btn-sm"
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                { action: 'reset_user', visitorId: u.visitor_id },
                                `Reset counter for ${u.user_name}`
                              )
                            }
                          >
                            Reset 0
                          </button>
                          <button
                            className="btn-sm"
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                {
                                  action: 'set_limit',
                                  visitorId: u.visitor_id,
                                  limit: Number(u.custom_limit || 5) + 5,
                                },
                                `Added +5 limit for ${u.user_name}`
                              )
                            }
                          >
                            +5 Limit
                          </button>
                          <button
                            className={`btn-sm ${u.is_blocked ? 'btn-unblock' : 'btn-block'}`}
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                {
                                  action: 'toggle_block',
                                  visitorId: u.visitor_id,
                                  block: !u.is_blocked,
                                },
                                u.is_blocked
                                  ? `Unblocked ${u.user_name} (Limit 5)`
                                  : `Blocked ${u.user_name} (Limit 0)`
                              )
                            }
                          >
                            {u.is_blocked ? 'Unblock' : 'Block'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent Chat History */}
        <section className="panel logs-panel">
          <h2>Recent Chat Logs (Preserved History)</h2>
          {logs.length === 0 ? (
            <div className="empty">No chat logs yet.</div>
          ) : (
            <div className="logs-list">
              {logs.map((log) => (
                <div key={log.id} className="log-item">
                  <div className="log-head">
                    <strong>{log.user_name || 'Guest'}</strong>
                    <span>
                      {log.ip_address} · {new Date(log.created_at).toLocaleString()} · In:{' '}
                      {log.input_tokens} / Out: {log.output_tokens}
                    </span>
                  </div>
                  <div className="log-q">Q: {log.question}</div>
                  <div className="log-a">A: {log.answer}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <style jsx>{`
        .admin-page {
          min-height: 100vh;
          background: #070b14;
          color: #f8fafc;
          font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
        }
        .toast {
          position: fixed;
          bottom: 20px;
          right: 20px;
          background: #10b981;
          color: #fff;
          padding: 10px 16px;
          border-radius: 12px;
          font-size: 13.5px;
          font-weight: 700;
          z-index: 50;
          box-shadow: 0 10px 25px rgba(0, 0, 0, 0.4);
        }
        .topbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 12px;
          padding: 18px 28px;
          background: #0f172a;
          border-bottom: 1px solid rgba(148, 163, 184, 0.14);
        }
        .company {
          font-size: 10.5px;
          font-weight: 800;
          letter-spacing: 1.2px;
          color: #818cf8;
        }
        h1 {
          margin: 2px 0 0;
          font-size: 20px;
        }
        .top-actions {
          display: flex;
          gap: 10px;
        }
        .container {
          max-width: 1180px;
          margin: 0 auto;
          padding: 24px 20px 48px;
          display: flex;
          flex-direction: column;
          gap: 22px;
        }
        .stats-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
          gap: 14px;
        }
        .stat-card {
          background: #111a2e;
          border: 1px solid rgba(148, 163, 184, 0.14);
          border-radius: 16px;
          padding: 18px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .stat-card span {
          font-size: 12.5px;
          color: #94a3b8;
        }
        .stat-card strong {
          font-size: 22px;
          color: #fff;
        }
        .toolbar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 14px;
          background: #111a2e;
          border: 1px solid rgba(148, 163, 184, 0.14);
          border-radius: 16px;
          padding: 18px 20px;
        }
        .toolbar h2 {
          margin: 0 0 4px;
          font-size: 17px;
        }
        .toolbar p {
          margin: 0;
          font-size: 13px;
          color: #94a3b8;
        }
        .toolbar-btns,
        .confirm-group {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 10px;
        }
        .confirm-group span {
          font-size: 13px;
          color: #fb7185;
          font-weight: 600;
        }
        .panel {
          background: #111a2e;
          border: 1px solid rgba(148, 163, 184, 0.14);
          border-radius: 16px;
          overflow: hidden;
        }
        .logs-panel {
          padding: 20px;
        }
        .logs-panel h2 {
          margin: 0 0 14px;
          font-size: 17px;
        }
        .table-wrap {
          overflow-x: auto;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13.5px;
        }
        th,
        td {
          padding: 14px 16px;
          text-align: left;
          border-bottom: 1px solid rgba(148, 163, 184, 0.12);
          vertical-align: top;
        }
        th {
          font-size: 11.5px;
          text-transform: uppercase;
          letter-spacing: 0.7px;
          color: #94a3b8;
          background: rgba(15, 23, 42, 0.6);
        }
        .sub {
          font-size: 11.5px;
          color: #94a3b8;
          margin-top: 3px;
        }
        .limit-edit {
          display: flex;
          gap: 6px;
          margin-top: 6px;
        }
        .limit-edit input {
          width: 64px;
          padding: 4px 8px;
          border-radius: 8px;
          border: 1px solid rgba(129, 140, 248, 0.35);
          background: #070b14;
          color: #fff;
          font-size: 12.5px;
        }
        .row-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }
        .pill {
          display: inline-block;
          padding: 4px 10px;
          border-radius: 999px;
          font-size: 11.5px;
          font-weight: 700;
        }
        .pill.active {
          background: rgba(16, 185, 129, 0.15);
          color: #34d399;
        }
        .pill.blocked {
          background: rgba(244, 63, 94, 0.16);
          color: #fb7185;
        }
        .btn-primary,
        .btn-danger,
        .btn-danger-outline,
        .btn-ghost,
        .btn-sm {
          border-radius: 10px;
          font-weight: 700;
          cursor: pointer;
          text-decoration: none;
          font-size: 13px;
          padding: 9px 14px;
          border: 1px solid transparent;
        }
        .btn-primary {
          background: linear-gradient(135deg, #6366f1, #3b82f6);
          color: #fff;
        }
        .btn-danger {
          background: #e11d48;
          color: #fff;
        }
        .btn-danger-outline {
          background: transparent;
          border-color: rgba(244, 63, 94, 0.45);
          color: #fb7185;
        }
        .btn-ghost {
          background: rgba(255, 255, 255, 0.05);
          border-color: rgba(148, 163, 184, 0.2);
          color: #e2e8f0;
        }
        .btn-sm {
          padding: 5px 10px;
          font-size: 12px;
          background: rgba(99, 102, 241, 0.16);
          border-color: rgba(129, 140, 248, 0.3);
          color: #c7d2fe;
        }
        .btn-block {
          background: rgba(244, 63, 94, 0.16);
          border-color: rgba(244, 63, 94, 0.35);
          color: #fda4af;
        }
        .btn-unblock {
          background: rgba(16, 185, 129, 0.16);
          border-color: rgba(16, 185, 129, 0.35);
          color: #6ee7b7;
        }
        .logs-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .log-item {
          padding: 14px;
          border-radius: 12px;
          background: #0b1222;
          border: 1px solid rgba(148, 163, 184, 0.12);
        }
        .log-head {
          display: flex;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 8px;
          font-size: 12px;
          color: #94a3b8;
          margin-bottom: 6px;
        }
        .log-head strong {
          color: #818cf8;
        }
        .log-q {
          font-weight: 700;
          font-size: 13.5px;
          margin-bottom: 4px;
        }
        .log-a {
          font-size: 13px;
          color: #cbd5e1;
          white-space: pre-wrap;
        }
        .empty {
          padding: 28px;
          text-align: center;
          color: #94a3b8;
          font-size: 14px;
        }
      `}</style>
    </div>
  );
}