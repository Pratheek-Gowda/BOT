import { createOpenAI } from '@ai-sdk/openai';
import { generateText } from 'ai';
import { NextResponse } from 'next/server';
import { sql } from '../../../lib/db';

const neonGateway = createOpenAI({
  baseURL: `${process.env.NEON_AI_GATEWAY_BASE_URL}/v1`,
  apiKey: process.env.NEON_AI_GATEWAY_TOKEN,
});

const MODEL = 'gpt-oss-20b';

export async function POST(req: Request) {
  try {
    const { question } = await req.json();

    if (!question || typeof question !== 'string' || !question.trim()) {
      return NextResponse.json({ error: 'Enter a prompt or task.' }, { status: 400 });
    }

    const result = await generateText({
      model: neonGateway.chat(MODEL),
      system:
        'You are a helpful, clear, and concise daily assistant. Answer everyday questions, summaries, drafts, and simple problems directly and accurately.',
      prompt: question.trim(),
    });

    const inputTokens = result.usage?.inputTokens ?? 0;
    const outputTokens = result.usage?.outputTokens ?? 0;

    await sql`
      INSERT INTO math_logs (question, answer, model, input_tokens, output_tokens)
      VALUES (${question.trim()}, ${result.text}, ${MODEL}, ${inputTokens}, ${outputTokens})
    `;

    return NextResponse.json({
      answer: result.text,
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