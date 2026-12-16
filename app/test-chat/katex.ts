import { KatexGlobal } from './chat.types';

export function getKatex(): KatexGlobal | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { katex?: KatexGlobal }).katex ?? null;
}

export function renderMathHtml(tex: string, displayMode: boolean): string | null {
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