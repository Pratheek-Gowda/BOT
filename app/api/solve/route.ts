import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getSql } from '../../../lib/db';

const MODEL = 'gpt-oss-20b';
const DEFAULT_LIMIT = 5;
const UNLOCK_PIN = '2580';
const VISITOR_COOKIE = 'pe_visitor_id';
const UNLOCK_COOKIE = 'pe_unlocked';

function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

async function ensureTables(sql: ReturnType<typeof getSql>) {
  await sql`
    CREATE TABLE IF NOT EXISTS bot_chats (
      id SERIAL PRIMARY KEY,
      visitor_id TEXT NOT NULL,
      ip_address TEXT,
      user_name TEXT DEFAULT 'Guest',
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      model TEXT NOT NULL,
      input_tokens INT DEFAULT 0,
      output_tokens INT DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;

  await sql`ALTER TABLE bot_chats ADD COLUMN IF NOT EXISTS user_name TEXT DEFAULT 'Guest'`;
  await sql`ALTER TABLE bot_chats ADD COLUMN IF NOT EXISTS visitor_id TEXT DEFAULT 'legacy'`;
  await sql`ALTER TABLE bot_chats ADD COLUMN IF NOT EXISTS ip_address TEXT`;

  await sql`
    CREATE TABLE IF NOT EXISTS bot_users (
      visitor_id TEXT PRIMARY KEY,
      user_name TEXT NOT NULL DEFAULT 'Guest',
      ip_address TEXT,
      used_count INT NOT NULL DEFAULT 0,
      custom_limit INT NOT NULL DEFAULT 5,
      is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
}

async function getOrCreateVisitor(
  sql: ReturnType<typeof getSql>,
  visitorId: string,
  ip: string
) {
  const existing = await sql`
    SELECT visitor_id, user_name, ip_address, used_count, custom_limit, is_blocked
    FROM bot_users
    WHERE visitor_id = ${visitorId}
    LIMIT 1
  `;

  if (existing.length > 0) {
    return existing[0];
  }

  // Also check if same IP already has a record so incognito/cookie clear inherits limit/block
  const byIp =
    ip !== 'unknown'
      ? await sql`
          SELECT visitor_id, user_name, ip_address, used_count, custom_limit, is_blocked
          FROM bot_users
          WHERE ip_address = ${ip}
          ORDER BY updated_at DESC
          LIMIT 1
        `
      : [];

  const initialUsed = byIp.length > 0 ? Number(byIp[0].used_count ?? 0) : 0;
  const initialLimit = byIp.length > 0 ? Number(byIp[0].custom_limit ?? DEFAULT_LIMIT) : DEFAULT_LIMIT;
  const initialBlocked = byIp.length > 0 ? Boolean(byIp[0].is_blocked) : false;
  const initialName = byIp.length > 0 && byIp[0].user_name ? String(byIp[0].user_name) : 'Guest';

  const inserted = await sql`
    INSERT INTO bot_users (visitor_id, user_name, ip_address, used_count, custom_limit, is_blocked)
    VALUES (${visitorId}, ${initialName}, ${ip}, ${initialUsed}, ${initialLimit}, ${initialBlocked})
    ON CONFLICT (visitor_id) DO UPDATE SET ip_address = ${ip}
    RETURNING visitor_id, user_name, ip_address, used_count, custom_limit, is_blocked
  `;

  return inserted[0];
}

export async function GET(req: Request) {
  try {
    const sql = getSql();
    await ensureTables(sql);

    const cookieStore = await cookies();
    let visitorId = cookieStore.get(VISITOR_COOKIE)?.value;
    let isNewCookie = false;

    if (!visitorId) {
      visitorId = crypto.randomUUID();
      isNewCookie = true;
    }

    const ip = getClientIp(req);
    const visitor = await getOrCreateVisitor(sql, visitorId, ip);
    const unlocked =
      cookieStore.get(UNLOCK_COOKIE)?.value === '1' && !Boolean(visitor.is_blocked);

    const logs = await sql`
      SELECT id, question, answer, model, input_tokens, output_tokens, created_at
      FROM bot_chats
      WHERE visitor_id = ${visitorId}
      ORDER BY created_at DESC
      LIMIT 30
    `;

    const res = NextResponse.json({
      logs,
      userName: visitor.user_name === 'Guest' ? '' : visitor.user_name,
      usedCount: Number(visitor.used_count ?? 0),
      limit: Boolean(visitor.is_blocked) ? 0 : Number(visitor.custom_limit ?? DEFAULT_LIMIT),
      blocked: Boolean(visitor.is_blocked),
      unlocked,
    });

    if (isNewCookie) {
      res.cookies.set(VISITOR_COOKIE, visitorId, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 365,
      });
    }

    return res;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load chat data';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const sql = getSql();
    await ensureTables(sql);

    const cookieStore = await cookies();
    let visitorId = cookieStore.get(VISITOR_COOKIE)?.value;
    let isNewCookie = false;

    if (!visitorId) {
      visitorId = crypto.randomUUID();
      isNewCookie = true;
    }

    const ip = getClientIp(req);
    const visitor = await getOrCreateVisitor(sql, visitorId, ip);
    const body = await req.json();

    const attachVisitorCookie = (response: NextResponse) => {
      if (isNewCookie) {
        response.cookies.set(VISITOR_COOKIE, visitorId!, {
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          maxAge: 60 * 60 * 24 * 365,
        });
      }
      return response;
    };

    // 1. Save Visitor Name Action
    if (body?.action === 'set_name') {
      const cleanName = String(body.name || '')
        .trim()
        .slice(0, 60);

      if (!cleanName) {
        return attachVisitorCookie(
          NextResponse.json({ error: 'Please enter your name.' }, { status: 400 })
        );
      }

      await sql`
        UPDATE bot_users
        SET user_name = ${cleanName}, ip_address = ${ip}, updated_at = NOW()
        WHERE visitor_id = ${visitorId}
      `;

      return attachVisitorCookie(
        NextResponse.json({
          userName: cleanName,
          usedCount: Number(visitor.used_count ?? 0),
          limit: Boolean(visitor.is_blocked) ? 0 : Number(visitor.custom_limit ?? DEFAULT_LIMIT),
          blocked: Boolean(visitor.is_blocked),
        })
      );
    }

    // 2. PIN 2580 Unlock Action
    if (body?.action === 'unlock') {
      if (Boolean(visitor.is_blocked)) {
        return attachVisitorCookie(
          NextResponse.json(
            { error: 'Your access is currently paused (limit set to 0) by admin.' },
            { status: 403 }
          )
        );
      }

      if (String(body.pin || '').trim() !== UNLOCK_PIN) {
        return attachVisitorCookie(
          NextResponse.json({ error: 'Incorrect PIN. Please try again.' }, { status: 401 })
        );
      }

      const res = NextResponse.json({ unlocked: true });
      res.cookies.set(UNLOCK_COOKIE, '1', {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      });
      return attachVisitorCookie(res);
    }

    // 3. Chat Message Action
    const question = String(body?.question || '').trim();
    if (!question) {
      return attachVisitorCookie(
        NextResponse.json({ error: 'Enter a message first.' }, { status: 400 })
      );
    }

    const isBlocked = Boolean(visitor.is_blocked);
    const effectiveLimit = isBlocked ? 0 : Number(visitor.custom_limit ?? DEFAULT_LIMIT);
    const usedCount = Number(visitor.used_count ?? 0);
    const unlocked = cookieStore.get(UNLOCK_COOKIE)?.value === '1' && !isBlocked;

    if (isBlocked || effectiveLimit === 0) {
      return attachVisitorCookie(
        NextResponse.json(
          {
            error: 'Your question limit is set to 0. Contact Pratheek Enterprises for access.',
            limitReached: true,
            blocked: true,
            usedCount,
            limit: 0,
          },
          { status: 403 }
        )
      );
    }

    if (!unlocked && usedCount >= effectiveLimit) {
      return attachVisitorCookie(
        NextResponse.json(
          {
            error: `Free limit of ${effectiveLimit} questions reached.`,
            limitReached: true,
            usedCount,
            limit: effectiveLimit,
          },
          { status: 403 }
        )
      );
    }

    const baseUrl = process.env.NEON_AI_GATEWAY_BASE_URL?.replace(/\/$/, '');
    const token = process.env.NEON_AI_GATEWAY_TOKEN;

    if (!baseUrl || !token) {
      return attachVisitorCookie(
        NextResponse.json(
          { error: 'Missing NEON_AI_GATEWAY_BASE_URL or NEON_AI_GATEWAY_TOKEN.' },
          { status: 500 }
        )
      );
    }

    const priorHistory = Array.isArray(body.history) ? body.history.slice(-6) : [];
    const formattedHistory = priorHistory
      .filter(
        (m: { role?: string; content?: string }) =>
          (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'
      )
      .map((m: { role: string; content: string }) => ({
        role: m.role,
        content: m.content.slice(0, 2000),
      }));

    const userName = String(visitor.user_name || 'Guest');

    const gatewayRes = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: 'system',
            content: `You are Pratheek's Bot, a helpful, clear, and polite daily AI assistant created by Pratheek Enterprises. You are chatting with ${userName}. Answer everyday questions, summaries, drafts, and simple problems directly and accurately.`,
          },
          ...formattedHistory,
          { role: 'user', content: question },
        ],
      }),
    });

    const data = await gatewayRes.json();

    if (!gatewayRes.ok) {
      const errMsg = data?.error?.message || data?.message || 'AI Gateway request failed';
      return attachVisitorCookie(NextResponse.json({ error: errMsg }, { status: gatewayRes.status }));
    }

    const answer = data?.choices?.[0]?.message?.content?.trim() || 'No response returned.';
    const inputTokens = Number(data?.usage?.prompt_tokens ?? 0);
    const outputTokens = Number(data?.usage?.completion_tokens ?? 0);

    const insertedChat = await sql`
      INSERT INTO bot_chats (visitor_id, ip_address, user_name, question, answer, model, input_tokens, output_tokens)
      VALUES (${visitorId}, ${ip}, ${userName}, ${question}, ${answer}, ${MODEL}, ${inputTokens}, ${outputTokens})
      RETURNING id, question, answer, model, input_tokens, output_tokens, created_at
    `;

    const updatedUser = await sql`
      UPDATE bot_users
      SET used_count = used_count + 1, ip_address = ${ip}, updated_at = NOW()
      WHERE visitor_id = ${visitorId}
      RETURNING used_count, custom_limit, is_blocked
    `;

    const newUsed = Number(updatedUser[0]?.used_count ?? usedCount + 1);
    const newLimit = Boolean(updatedUser[0]?.is_blocked)
      ? 0
      : Number(updatedUser[0]?.custom_limit ?? effectiveLimit);

    return attachVisitorCookie(
      NextResponse.json({
        answer,
        model: MODEL,
        usage: { inputTokens, outputTokens },
        usedCount: newUsed,
        limit: newLimit,
        unlocked,
        entry: insertedChat[0],
      })
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Request failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}