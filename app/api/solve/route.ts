import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSql } from '../../../lib/db';

const MODEL = 'gpt-oss-20b';
const FREE_LIMIT = 5;
const UNLOCK_PIN = process.env.BOT_UNLOCK_PIN || '2580';
const VISITOR_COOKIE = 'pratheek_vid';
const UNLOCK_COOKIE = 'pratheek_unlocked';

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

function getOrCreateVisitorId(req: NextRequest): { visitorId: string; isNew: boolean } {
  const existing = req.cookies.get(VISITOR_COOKIE)?.value?.trim();
  if (existing && existing.length >= 16) {
    return { visitorId: existing, isNew: false };
  }
  return { visitorId: crypto.randomUUID(), isNew: true };
}

function attachVisitorCookie(res: NextResponse, visitorId: string, isNew: boolean) {
  if (!isNew) return;
  res.cookies.set(VISITOR_COOKIE, visitorId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 24 * 365,
    path: '/',
  });
}

async function ensureTables() {
  const sql = getSql();
  await sql`
    CREATE TABLE IF NOT EXISTS bot_chats (
      id SERIAL PRIMARY KEY,
      visitor_id TEXT NOT NULL,
      ip_address TEXT NOT NULL DEFAULT 'unknown',
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      model TEXT NOT NULL,
      input_tokens INT DEFAULT 0,
      output_tokens INT DEFAULT 0,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS bot_unlocks (
      visitor_id TEXT PRIMARY KEY,
      unlocked_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
}

async function getUsageState(req: NextRequest, visitorId: string, ip: string) {
  const sql = getSql();
  const hasUnlockCookie = req.cookies.get(UNLOCK_COOKIE)?.value === '1';

  const unlockRows = await sql`
    SELECT visitor_id FROM bot_unlocks WHERE visitor_id = ${visitorId} LIMIT 1
  `;
  const unlocked = hasUnlockCookie || unlockRows.length > 0;

  let countRows;
  if (ip !== 'unknown') {
    countRows = await sql`
      SELECT COUNT(*)::int AS total
      FROM bot_chats
      WHERE visitor_id = ${visitorId} OR ip_address = ${ip}
    `;
  } else {
    countRows = await sql`
      SELECT COUNT(*)::int AS total
      FROM bot_chats
      WHERE visitor_id = ${visitorId}
    `;
  }

  const usedCount = Number(countRows[0]?.total ?? 0);
  return { usedCount, unlocked };
}

export async function GET(req: NextRequest) {
  try {
    await ensureTables();
    const sql = getSql();
    const { visitorId, isNew } = getOrCreateVisitorId(req);
    const ip = getClientIp(req);

    const { usedCount, unlocked } = await getUsageState(req, visitorId, ip);

    const rows = await sql`
      SELECT id, question, answer, model, input_tokens, output_tokens, created_at
      FROM bot_chats
      WHERE visitor_id = ${visitorId}
      ORDER BY created_at DESC
      LIMIT 30
    `;

    const res = NextResponse.json({
      logs: rows,
      usedCount,
      limit: FREE_LIMIT,
      unlocked,
      model: MODEL,
    });
    attachVisitorCookie(res, visitorId, isNew);
    return res;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load chat history';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureTables();
    const sql = getSql();
    const { visitorId, isNew } = getOrCreateVisitorId(req);
    const ip = getClientIp(req);

    const body = await req.json();

    // Handle PIN unlock request
    if (body?.action === 'unlock') {
      const enteredPin = String(body?.pin ?? '').trim();
      if (enteredPin !== UNLOCK_PIN) {
        const failRes = NextResponse.json(
          { error: 'Incorrect PIN. Please try again.' },
          { status: 401 }
        );
        attachVisitorCookie(failRes, visitorId, isNew);
        return failRes;
      }

      await sql`
        INSERT INTO bot_unlocks (visitor_id)
        VALUES (${visitorId})
        ON CONFLICT (visitor_id) DO NOTHING
      `;

      const okRes = NextResponse.json({ unlocked: true });
      attachVisitorCookie(okRes, visitorId, isNew);
      okRes.cookies.set(UNLOCK_COOKIE, '1', {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        maxAge: 60 * 60 * 24 * 30,
        path: '/',
      });
      return okRes;
    }

    // Handle chat prompt
    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    if (!question) {
      return NextResponse.json({ error: 'Please enter a message.' }, { status: 400 });
    }

    const { usedCount, unlocked } = await getUsageState(req, visitorId, ip);
    if (!unlocked && usedCount >= FREE_LIMIT) {
      const limitRes = NextResponse.json(
        {
          error: `Free limit of ${FREE_LIMIT} questions reached. Enter the PIN to unlock unlimited chats.`,
          limitReached: true,
          usedCount,
          limit: FREE_LIMIT,
        },
        { status: 403 }
      );
      attachVisitorCookie(limitRes, visitorId, isNew);
      return limitRes;
    }

    const baseUrl = process.env.NEON_AI_GATEWAY_BASE_URL?.replace(/\/$/, '');
    const token = process.env.NEON_AI_GATEWAY_TOKEN;

    if (!baseUrl || !token) {
      return NextResponse.json(
        { error: 'Missing NEON_AI_GATEWAY_BASE_URL or NEON_AI_GATEWAY_TOKEN.' },
        { status: 500 }
      );
    }

    // Keep short recent context (last 4 turns) so follow-ups feel natural without wasting tokens
    const recentHistory = Array.isArray(body?.history)
      ? body.history
          .slice(-4)
          .filter(
            (m: unknown): m is { role: 'user' | 'assistant'; content: string } =>
              typeof m === 'object' &&
              m !== null &&
              ((m as { role?: string }).role === 'user' ||
                (m as { role?: string }).role === 'assistant') &&
              typeof (m as { content?: string }).content === 'string'
          )
      : [];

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
            content:
              "You are Pratheek's Bot, a helpful, clear, and concise daily assistant built by Pratheek Enterprises. Help users with everyday questions, summaries, messages, planning, and quick calculations directly and accurately.",
          },
          ...recentHistory,
          { role: 'user', content: question },
        ],
      }),
    });

    const data = await gatewayRes.json();

    if (!gatewayRes.ok) {
      const errMsg = data?.error?.message || data?.message || 'AI Gateway request failed';
      return NextResponse.json({ error: errMsg }, { status: gatewayRes.status });
    }

    const answer = data?.choices?.[0]?.message?.content?.trim() || 'No response returned.';
    const inputTokens = Number(data?.usage?.prompt_tokens ?? 0);
    const outputTokens = Number(data?.usage?.completion_tokens ?? 0);

    const inserted = await sql`
      INSERT INTO bot_chats (visitor_id, ip_address, question, answer, model, input_tokens, output_tokens)
      VALUES (${visitorId}, ${ip}, ${question}, ${answer}, ${MODEL}, ${inputTokens}, ${outputTokens})
      RETURNING id, question, answer, model, input_tokens, output_tokens, created_at
    `;

    const res = NextResponse.json({
      entry: inserted[0],
      answer,
      model: MODEL,
      usage: { inputTokens, outputTokens },
      usedCount: usedCount + 1,
      limit: FREE_LIMIT,
      unlocked,
    });
    attachVisitorCookie(res, visitorId, isNew);
    return res;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Request failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}