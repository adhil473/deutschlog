# Project Spec: DeutschLog (Offline German Learning Android App)

## 1. Overview
A lightweight, 100% offline Android app to log daily German study sessions, store German vocabulary with gender/plural/context metadata, and review due words using SM-2 spaced repetition with native German Text-to-Speech.

## 2. Scope Guardrails (v1)
- **Local-only:** No backend, no authentication, no cloud sync, no external paid APIs.
- **Target Platform:** Android first (test via Expo Go, build APK later with EAS Build).
- **Theme:** Clean dark-mode-first UI with high-contrast German article color coding.

## 3. Tech Stack
- **Framework:** React Native + Expo (Expo Router, file-based routing)
- **Language:** TypeScript (strict mode)
- **Styling:** NativeWind (Tailwind CSS for React Native)
- **Local Database:** `expo-sqlite` (using synchronous/modern async API)
- **Audio / Pronunciation:** `expo-speech` (`language: 'de-DE'`)
- **Icons:** `@expo/vector-icons` (Ionicons or Lucide)

## 4. German Gender Color System
Apply these colors consistently on word badges, borders, and flashcard reveals:
- `der` (masculine): Blue (`#3B82F6`)
- `die` (feminine): Red (`#EF4444`)
- `das` (neuter): Green (`#22C55E`)
- `none` (verbs, adjectives, phrases): Slate/Gray (`#64748B`)

## 5. Folder Structure
```text
app/
  _layout.tsx          # Root layout + DB initialization provider
  (tabs)/
    _layout.tsx        # Bottom tab navigator (Review, Vocab, Log)
    index.tsx          # Home / Due Flashcards Review screen
    vocab.tsx          # Vocabulary list with search & filters
    log.tsx            # Daily study log & streak tracker
  add-word.tsx         # Modal screen to add or edit a vocab card
  add-log.tsx          # Modal screen to log a study session
src/
  db/
    database.ts        # SQLite connection & table initialization
    vocabRepo.ts       # Typed CRUD + review update queries
    logRepo.ts         # Typed CRUD + streak calculation
  utils/
    sm2.ts             # SM-2 spaced repetition calculator
    tts.ts             # expo-speech helper for de-DE
  types/
    index.ts           # Shared TypeScript interfaces
```

## 6. SQLite Database Schema
```sql
CREATE TABLE IF NOT EXISTS vocab_cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  german_word TEXT NOT NULL,
  article TEXT NOT NULL CHECK(article IN ('der', 'die', 'das', 'none')) DEFAULT 'none',
  plural TEXT DEFAULT '',
  english_meaning TEXT NOT NULL,
  example_sentence TEXT DEFAULT '',
  level_tag TEXT NOT NULL DEFAULT 'A1',
  easiness_factor REAL NOT NULL DEFAULT 2.5,
  interval_days INTEGER NOT NULL DEFAULT 0,
  repetitions INTEGER NOT NULL DEFAULT 0,
  next_review_date TEXT NOT NULL, -- YYYY-MM-DD
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS study_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  log_date TEXT NOT NULL,         -- YYYY-MM-DD
  duration_minutes INTEGER NOT NULL,
  topic TEXT NOT NULL,
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

## 7. SM-2 Spaced Repetition Logic (`src/utils/sm2.ts`)
Map button taps to quality scores (`q`):
- Again: `q = 1` (resets repetitions to 0, interval to 1 day)
- Hard: `q = 3`
- Good: `q = 4`
- Easy: `q = 5`

```ts
export type Rating = 'again' | 'hard' | 'good' | 'easy';

export interface SM2State {
  easiness_factor: number;
  interval_days: number;
  repetitions: number;
  next_review_date: string; // YYYY-MM-DD
}

const QUALITY_MAP: Record<Rating, number> = {
  again: 1,
  hard: 3,
  good: 4,
  easy: 5,
};

export function calculateSM2(current: SM2State, rating: Rating): SM2State {
  const q = QUALITY_MAP[rating];
  let { easiness_factor, interval_days, repetitions } = current;

  if (q < 3) {
    repetitions = 0;
    interval_days = 1;
  } else {
    if (repetitions === 0) {
      interval_days = 1;
    } else if (repetitions === 1) {
      interval_days = 6;
    } else {
      interval_days = Math.round(interval_days * easiness_factor);
    }
    repetitions += 1;
  }

  easiness_factor = Math.max(
    1.3,
    easiness_factor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
  );

  const nextDate = new Date();
  nextDate.setDate(nextDate.getDate() + interval_days);
  const next_review_date = nextDate.toISOString().split('T')[0];

  return {
    easiness_factor: Number(easiness_factor.toFixed(2)),
    interval_days,
    repetitions,
    next_review_date,
  };
}
```

## 8. Core Screen Requirements
- **Review Tab (`index.tsx`):**
  - Queries cards where `next_review_date <= today`.
  - Shows front of card (German word only, or English prompt—toggleable) with a speaker button using `expo-speech` (`de-DE`).
  - Tap card to reveal article color badge, plural, English meaning, and example sentence (with its own speaker button).
  - Bottom rating bar: Again, Hard, Good, Easy — updates card via `calculateSM2`.
  - Empty state showing today's study streak and a quick button to add a new word.
- **Vocab Tab (`vocab.tsx`):**
  - Search bar (searches German word and English meaning).
  - Filter chips for article (All, `der`, `die`, `das`, `none`) and CEFR level (All, A1, A2, B1, B2).
  - Floating `+` button opening `add-word.tsx`.
  - Tap a word to edit/delete or play pronunciation.
- **Study Log Tab (`log.tsx`):**
  - Top summary showing current daily streak (consecutive days with at least 1 log) and total minutes this week.
  - Chronological list of study entries showing date, duration, topic, and notes.
  - Floating `+` button opening `add-log.tsx`.

## 9. Daily 10-Word Grammar Workout (Cumulative Hybrid Mode)

### Overview
A dedicated daily working session that takes up to 10 vocabulary words per day and applies cumulative German grammar rules based on the user's global current level (`A1` → `C1`).
- **Cumulative rule logic:** Selecting `A2` includes all `A1` + `A2` rules; selecting `B1` includes `A1` + `A2` + `B1`, etc.
- **Hybrid UX (fast baseline + deep-dive):** Each rule displays a concise formula, a dynamic template prompt (tailored to the word's `article` / type), and an optional input box where the user can type their own applied sentence, play it via `expo-speech` (`de-DE`), and save it locally to the card.
- **Auto-logging:** Completing all 10 words prompts a one-tap log into `study_logs` with elapsed minutes and topic `"Daily Grammar Workout – <LEVEL>"`.

### Database Schema Additions (`src/db/database.ts`)
Add to `initializeDatabase()` without altering existing tables or `starter_seeded_v1`:

```sql
CREATE TABLE IF NOT EXISTS grammar_sentences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vocab_id INTEGER NOT NULL,
  rule_id TEXT NOT NULL,
  level_tag TEXT NOT NULL,
  user_sentence TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (vocab_id) REFERENCES vocab_cards(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_grammar_sentences_vocab_id
  ON grammar_sentences(vocab_id);
```

Store the global current level in the existing `app_meta` table under key `'current_level'` (default `'A1'`).

### New Files & Architecture
```text
src/
  constants/
    grammarRules.ts    # Cumulative CEFR rule definitions (A1–B1), formulas, noun vs. none applicability, template generators
  db/
    grammarRepo.ts     # getCurrentLevel, setCurrentLevel, getDailyWorkoutQueue(limit=10), saveGrammarSentence, getSentencesForVocab, deleteGrammarSentence
app/
  (tabs)/
    workout.tsx        # 4th tab: Daily 10-Word Grammar Workout screen
```

### Cumulative Grammar Rules (`src/constants/grammarRules.ts`)
Filter rules dynamically by:
1. `levelRank(rule.level) <= levelRank(currentLevel)`
2. `wordType = card.article === 'none' ? 'non_noun' : 'noun'` matches `rule.appliesTo` (`'noun' | 'non_noun' | 'both'`).

Starter rule set:
- **A1:** `a1_nominativ` (noun), `a1_akkusativ` (noun), `a1_negation_kein` (noun), `a1_possessive` (noun), `a1_negation_nicht` (non_noun), `a1_modal` (both), `a1_question` (both)
- **A2:** `a2_perfekt` (both), `a2_weil_dass` (both), `a2_dativ` (noun), `a2_comparative` (non_noun)
- **B1:** `b1_konjunktiv2` (both), `b1_passive` (both), `b1_relative` (noun)

### Screen Requirements (`app/(tabs)/workout.tsx`)
- **Top Bar:** Global Level selector pills (`A1`, `A2`, `B1`, `B2`, `C1`) persisted via `app_meta`, plus progress indicator (`Word 1 of 10`).
- **Word Card Header:** Shows current word with `ArticleBadge`, `english_meaning`, `plural` (if noun), and one-tap `de-DE` TTS button.
- **Cumulative Grammar Checklist:** Displays all applicable rules grouped/badged by CEFR level. Each rule card shows: Rule Title, Formula, Generated Template Prompt, Check/Done toggle, and an expandable Your Sentence input with Save and Listen (`de-DE`) buttons.
- **Queue Navigation:** Previous / Next Word buttons and a Swap Word option to pick a different card from `vocab_cards`.
- **Completion State:** After word 10 (or tapping Finish Session), show session summary (rules practiced, sentences saved, elapsed minutes) and a one-tap Log to Study Log button calling `createStudyLog`.
- **Vocab Integration:** Inside `app/add-word.tsx` (edit mode) and the reveal face of `app/(tabs)/index.tsx`, display saved `grammar_sentences` for that word beneath the main example sentence.

