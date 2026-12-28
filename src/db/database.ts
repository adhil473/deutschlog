import type { SQLiteDatabase } from 'expo-sqlite';

import type { VocabCardInput } from '@/src/types';
import { getTodayDateString } from '@/src/utils/dates';

export const DATABASE_NAME = 'deutschlog.db';

export const STARTER_WORDS: VocabCardInput[] = [
  {
    article: 'der',
    german_word: 'Tisch',
    plural: 'die Tische',
    english_meaning: 'table',
    example_sentence: 'Das Buch liegt auf dem Tisch.',
    level_tag: 'A1',
  },
  {
    article: 'die',
    german_word: 'Küche',
    plural: 'die Küchen',
    english_meaning: 'kitchen',
    example_sentence: 'Wir kochen zusammen in der Küche.',
    level_tag: 'A1',
  },
  {
    article: 'das',
    german_word: 'Buch',
    plural: 'die Bücher',
    english_meaning: 'book',
    example_sentence: 'Ich lese jeden Abend ein Buch.',
    level_tag: 'A1',
  },
  {
    article: 'der',
    german_word: 'Bahnhof',
    plural: 'die Bahnhöfe',
    english_meaning: 'train station',
    example_sentence: 'Der Zug fährt vom Bahnhof ab.',
    level_tag: 'A1',
  },
  {
    article: 'die',
    german_word: 'Zeit',
    plural: 'die Zeiten',
    english_meaning: 'time',
    example_sentence: 'Hast du heute Nachmittag Zeit?',
    level_tag: 'A1',
  },
  {
    article: 'das',
    german_word: 'Wasser',
    plural: '',
    english_meaning: 'water',
    example_sentence: 'Ein Glas Wasser, bitte.',
    level_tag: 'A1',
  },
  {
    article: 'none',
    german_word: 'sprechen',
    plural: '',
    english_meaning: 'to speak',
    example_sentence: 'Sie spricht sehr gut Deutsch.',
    level_tag: 'A1',
  },
  {
    article: 'none',
    german_word: 'sich erinnern',
    plural: '',
    english_meaning: 'to remember',
    example_sentence: 'Ich erinnere mich an unseren Urlaub.',
    level_tag: 'A2',
  },
];

export async function initializeDatabase(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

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
      next_review_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS study_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      log_date TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL,
      topic TEXT NOT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS grammar_sentences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vocab_id INTEGER NOT NULL,
      rule_id TEXT NOT NULL,
      level_tag TEXT NOT NULL,
      user_sentence TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (vocab_id) REFERENCES vocab_cards(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_vocab_next_review ON vocab_cards(next_review_date);
    CREATE INDEX IF NOT EXISTS idx_vocab_article ON vocab_cards(article);
    CREATE INDEX IF NOT EXISTS idx_study_logs_date ON study_logs(log_date);
    CREATE INDEX IF NOT EXISTS idx_grammar_sentences_vocab_id ON grammar_sentences(vocab_id);
  `);

  // One-time starter deck seeding so the app is immediately testable offline.
  const seeded = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = ?`,
    ['starter_seeded_v1']
  );

  if (!seeded) {
    const existing = await db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) as count FROM vocab_cards`
    );
    const today = getTodayDateString();

    if ((existing?.count ?? 0) === 0) {
      await db.withTransactionAsync(async () => {
        for (const word of STARTER_WORDS) {
          await db.runAsync(
            `INSERT INTO vocab_cards
              (german_word, article, plural, english_meaning, example_sentence, level_tag, next_review_date)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              word.german_word,
              word.article,
              word.plural,
              word.english_meaning,
              word.example_sentence,
              word.level_tag,
              today,
            ]
          );
        }
        await db.runAsync(
          `INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)`,
          ['starter_seeded_v1', '1']
        );
      });
    } else {
      await db.runAsync(
        `INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)`,
        ['starter_seeded_v1', '1']
      );
    }
  }
}
