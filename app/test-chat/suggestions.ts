import { SuggestionItem } from './chat.types';

export const SUGGESTIONS: SuggestionItem[] = [
  {
    tag: 'Writing',
    color: '#6366f1',
    title: 'Draft a polite message',
    prompt: 'Write a short, polite WhatsApp message asking to reschedule a meeting to tomorrow at 4 PM.',
  },
  {
    tag: 'Productivity',
    color: '#0ea5e9',
    title: 'Summarize notes',
    prompt: 'Explain how to organize daily tasks using the 3-priority rule in 4 short bullet points.',
  },
  {
    tag: 'Math',
    color: '#10b981',
    title: 'Quick calculation',
    prompt: 'If a product costs ₹1,450 and has an 18% GST added, what is the final price?',
  },
  {
    tag: 'Polish',
    color: '#f59e0b',
    title: 'Improve grammar & tone',
    prompt: 'Rewrite this professionally: "hey sir i cant come today bcz of urgent work will finish tomorrow."',
  },
  {
    tag: 'Learning',
    color: '#ec4899',
    title: 'Explain simply',
    prompt: 'Explain how compound interest works in simple terms with a small example.',
  },
  {
    tag: 'Planning',
    color: '#8b5cf6',
    title: 'Plan my evening',
    prompt: 'Make a simple 2-hour productive evening routine for studying and relaxing.',
  },
];