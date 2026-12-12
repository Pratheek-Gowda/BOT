import { NextResponse } from 'next/server';
import { sql } from '../../../lib/db';

const MODEL = 'gpt-oss-20b';

export async function POST(req: Request) {
  try {
    const { question } = await req.json();

    if (!question || typeof question !== 'string' || !question.trim()) {
      return NextResponse.json({ error: 'Enter a prompt or task.' }, { status: 400 });
    }

    const baseUrl = process.env.NEON_AI_GATEWAY_BASE_URL?.replace(/\/$/, '');
    const token = process.env.NEON_AI_GATEWAY_TOKEN;

    if (!baseUrl || !token) {
      return NextResponse.json(
        { error: 'Missing NEON_AI_GATEWAY_BASE_URL or NEON_AI_GATEWAY_TOKEN.' },
        { status: 500 }
      );
    }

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
              'You are a helpful, clear, and concise daily assistant. Answer everyday questions, summaries, drafts, and simple problems directly and accurately.',
          },
          {
            role: 'user',
            content: question.trim(),
          },
        ],
      }),
    });

    const data = await gatewayRes.json();

    if (!gatewayRes.ok) {
      const errMsg = data?.error?.message || data?.message || 'AI Gateway request failed';
      return NextResponse.json({ error: errMsg }, { status: gatewayRes.status });
    }

    const answer = data?.choices?.[0]?.message?.content?.trim() || 'No response returned.';
    const inputTokens = data?.usage?.prompt_tokens ?? 0;
    const outputTokens = data?.usage?.completion_tokens ?? 0;

    await sql`
      INSERT INTO math_logs (question, answer, model, input_tokens, output_tokens)
      VALUES (${question.trim()}, ${answer}, ${MODEL}, ${inputTokens}, ${outputTokens})
    `;

    return NextResponse.json({
      answer,
      model: MODEL,
      usage: { inputTokens, outputTokens },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Request failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET() {
  try {
    const rows = await sql`
      SELECT id, question, answer, model, input_tokens, output_tokens, created_at
      FROM math_logs
      ORDER BY created_at DESC
      LIMIT 10
    `;
    return NextResponse.json({ logs: rows });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load logs';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}