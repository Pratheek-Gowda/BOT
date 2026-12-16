export interface ChatLog {
  id: number;
  question: string;
  answer: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  created_at: string;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  tokens?: { input: number; output: number };
}

export interface SuggestionItem {
  tag: string;
  color: string;
  title: string;
  prompt: string;
}

export interface KatexGlobal {
  renderToString: (
    tex: string,
    options?: { displayMode?: boolean; throwOnError?: boolean }
  ) => string;
}