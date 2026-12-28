import type { Article, LevelTag, Rating } from '@/src/types';

export interface ArticleTheme {
  color: string;
  tint: string;
  border: string;
  label: string;
  genderLabel: string;
  shortLabel: string;
}

export const ARTICLE_THEME: Record<Article, ArticleTheme> = {
  der: {
    color: '#3B82F6',
    tint: 'rgba(59, 130, 246, 0.16)',
    border: 'rgba(59, 130, 246, 0.55)',
    label: 'der',
    genderLabel: 'Masculine',
    shortLabel: 'der',
  },
  die: {
    color: '#EF4444',
    tint: 'rgba(239, 68, 68, 0.16)',
    border: 'rgba(239, 68, 68, 0.55)',
    label: 'die',
    genderLabel: 'Feminine',
    shortLabel: 'die',
  },
  das: {
    color: '#22C55E',
    tint: 'rgba(34, 197, 94, 0.16)',
    border: 'rgba(34, 197, 94, 0.55)',
    label: 'das',
    genderLabel: 'Neuter',
    shortLabel: 'das',
  },
  none: {
    color: '#64748B',
    tint: 'rgba(100, 116, 139, 0.2)',
    border: 'rgba(100, 116, 139, 0.5)',
    label: 'none',
    genderLabel: 'Verb / Adj / Phrase',
    shortLabel: '—',
  },
};

export const ARTICLES: Article[] = ['der', 'die', 'das', 'none'];

export const LEVEL_TAGS: LevelTag[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

export const RATING_META: Record<
  Rating,
  { label: string; color: string; bg: string; border: string }
> = {
  again: {
    label: 'Again',
    color: '#F87171',
    bg: 'rgba(239, 68, 68, 0.16)',
    border: 'rgba(239, 68, 68, 0.45)',
  },
  hard: {
    label: 'Hard',
    color: '#FBBF24',
    bg: 'rgba(245, 158, 11, 0.16)',
    border: 'rgba(245, 158, 11, 0.45)',
  },
  good: {
    label: 'Good',
    color: '#60A5FA',
    bg: 'rgba(59, 130, 246, 0.16)',
    border: 'rgba(59, 130, 246, 0.45)',
  },
  easy: {
    label: 'Easy',
    color: '#4ADE80',
    bg: 'rgba(34, 197, 94, 0.16)',
    border: 'rgba(34, 197, 94, 0.45)',
  },
};

export const COLORS = {
  canvas: '#0B1120',
  surface: '#111827',
  surfaceElevated: '#1E293B',
  borderSubtle: '#1F2937',
  borderStrong: '#334155',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  accent: '#3B82F6',
  streak: '#F59E0B',
  danger: '#EF4444',
  success: '#22C55E',
};

export const TOPIC_SUGGESTIONS = [
  'Vocabulary',
  'Grammar',
  'Listening',
  'Reading',
  'Speaking',
  'Writing',
  'Review',
];

export const DURATION_PRESETS = [15, 30, 45, 60, 90];
