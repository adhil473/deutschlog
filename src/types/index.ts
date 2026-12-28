export type Article = 'der' | 'die' | 'das' | 'none';

export type LevelTag = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';

export type Rating = 'again' | 'hard' | 'good' | 'easy';

export interface SM2State {
  easiness_factor: number;
  interval_days: number;
  repetitions: number;
  next_review_date: string; // YYYY-MM-DD
}

export interface VocabCard extends SM2State {
  id: number;
  german_word: string;
  article: Article;
  plural: string;
  english_meaning: string;
  example_sentence: string;
  level_tag: LevelTag;
  created_at: string;
}

export interface VocabCardInput {
  german_word: string;
  article: Article;
  plural: string;
  english_meaning: string;
  example_sentence: string;
  level_tag: LevelTag;
}

export interface StudyLog {
  id: number;
  log_date: string; // YYYY-MM-DD
  duration_minutes: number;
  topic: string;
  notes: string;
  created_at: string;
}

export interface StudyLogInput {
  log_date: string;
  duration_minutes: number;
  topic: string;
  notes: string;
}

export interface DaySummary {
  date: string; // YYYY-MM-DD
  label: string; // e.g. Mon
  minutes: number;
  sessions: number;
}

export interface StudyStats {
  currentStreak: number;
  longestStreak: number;
  totalMinutes: number;
  todayMinutes: number;
  weekMinutes: number;
  totalSessions: number;
  last7Days: DaySummary[];
}

export interface VocabStats {
  total: number;
  dueToday: number;
  mastered: number;
}

export type GrammarApplicability = 'noun' | 'non_noun' | 'both';

export interface GrammarTemplatePreview {
  prompt: string;
  example: string;
}

export interface GrammarRule {
  id: string;
  level: LevelTag;
  title: string;
  formula: string;
  appliesTo: GrammarApplicability;
  tip: string;
  buildTemplate: (word: string, article: Article) => GrammarTemplatePreview;
}

export interface GrammarSentence {
  id: number;
  vocab_id: number;
  rule_id: string;
  level_tag: LevelTag;
  user_sentence: string;
  created_at: string;
}

export interface GrammarSentenceInput {
  vocab_id: number;
  rule_id: string;
  level_tag: LevelTag;
  user_sentence: string;
}

