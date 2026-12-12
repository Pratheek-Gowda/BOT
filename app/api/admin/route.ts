import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getSql } from '../../../lib/db';

const ADMIN_PIN = '5734';
const ADMIN_COOKIE = 'pe_admin_auth';

async function isAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  return cookieStore.get(ADMIN_COOKIE)?.value === '1';
}

export async function GET() {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ authenticated: false }, { status: 401 });
    }

    const sql = getSql();

    const users = await sql`
      SELECT
        u.visitor_id,
        u.user_name,
        u.ip_address,
        u.used_count,
        u.custom_limit,
        u.is_blocked,
        u.updated_at,
        COALESCE(SUM(c.input_tokens), 0)::INT AS total_input_tokens,
        COALESCE(SUM(c.output_tokens), 0)::INT AS total_output_tokens,
        COUNT(c.id)::INT AS total_chats
      FROM bot_users u
      LEFT JOIN bot_chats c ON u.visitor_id = c.visitor_id
      GROUP BY u.visitor_id, u.user_name, u.ip_address, u.used_count, u.custom_limit, u.is_blocked, u.updated_at
      ORDER BY u.updated_at DESC
    `;

    const statsRows = await sql`
      SELECT
        COUNT(*)::INT AS total_questions,
        COALESCE(SUM(input_tokens), 0)::INT AS total_input_tokens,
        COALESCE(SUM(output_tokens), 0)::INT AS total_output_tokens
      FROM bot_chats
    `;

    const recentLogs = await sql`
      SELECT id, user_name, ip_address, question, answer, input_tokens, output_tokens, created_at
      FROM bot_chats
      ORDER BY created_at DESC
      LIMIT 25
    `;

    return NextResponse.json({
      authenticated: true,
      users,
      stats: statsRows[0] || {
        total_questions: 0,
        total_input_tokens: 0,
        total_output_tokens: 0,
      },
      recentLogs,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load admin data';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const action = String(body?.action || '');

    // Login with PIN 5734
    if (action === 'login') {
      if (String(body?.pin || '').trim() !== ADMIN_PIN) {
        return NextResponse.json({ error: 'Invalid Admin PIN.' }, { status: 401 });
      }
      const res = NextResponse.json({ authenticated: true });
      res.cookies.set(ADMIN_COOKIE, '1', {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 12,
      });
      return res;
    }

    // Logout
    if (action === 'logout') {
      const res = NextResponse.json({ authenticated: false });
      res.cookies.delete(ADMIN_COOKIE);
      return res;
    }

    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const sql = getSql();

    // Reset single user's counter (preserves history & custom limit)
    if (action === 'reset_user') {
      const visitorId = String(body?.visitorId || '');
      await sql`
        UPDATE bot_users
        SET used_count = 0, updated_at = NOW()
        WHERE visitor_id = ${visitorId}
      `;
      return NextResponse.json({ ok: true });
    }

    // Set custom limit for a specific user
    if (action === 'set_limit') {
      const visitorId = String(body?.visitorId || '');
      const newLimit = Math.max(0, Math.min(10000, Number(body?.limit ?? 5)));
      await sql`
        UPDATE bot_users
        SET custom_limit = ${newLimit}, is_blocked = ${newLimit === 0}, updated_at = NOW()
        WHERE visitor_id = ${visitorId}
      `;
      return NextResponse.json({ ok: true });
    }

    // Block or Unblock a specific user (Block sets limit to 0; Unblock restores 5)
    if (action === 'toggle_block') {
      const visitorId = String(body?.visitorId || '');
      const block = Boolean(body?.block);
      await sql`
        UPDATE bot_users
        SET is_blocked = ${block},
            custom_limit = ${block ? 0 : 5},
            updated_at = NOW()
        WHERE visitor_id = ${visitorId}
      `;
      return NextResponse.json({ ok: true });
    }

    // Reset all counters (keeps history, custom limits & blocks intact)
    if (action === 'reset_all_counters') {
      await sql`
        UPDATE bot_users
        SET used_count = 0, updated_at = NOW()
      `;
      return NextResponse.json({ ok: true });
    }

    // Reset ALL data (deletes all users & chat history completely)
    if (action === 'reset_all_data') {
      await sql`DELETE FROM bot_chats`;
      await sql`DELETE FROM bot_users`;
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Admin action failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}