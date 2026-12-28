import type { SQLiteDatabase } from 'expo-sqlite';

import type {
  Article,
  LevelTag,
  Rating,
  VocabCard,
  VocabCardInput,
  VocabStats,
} from '@/src/types';
import { getTodayDateString } from '@/src/utils/dates';
import { calculateSM2 } from '@/src/utils/sm2';
import { STARTER_WORDS } from '@/src/db/database';

export interface VocabFilters {
  search?: string;
  article?: Article | 'all';
  level?: LevelTag | 'all';
}

export async function getAllVocabCards(
  db: SQLiteDatabase,
  filters: VocabFilters = {}
): Promise<VocabCard[]> {
  const clauses: string[] = [];
  const params: (string | number)[] = [];

  if (filters.article && filters.article !== 'all') {
    clauses.push('article = ?');
    params.push(filters.article);
  }

  if (filters.level && filters.level !== 'all') {
    clauses.push('level_tag = ?');
    params.push(filters.level);
  }

  if (filters.search && filters.search.trim().length > 0) {
    const query = `%${filters.search.trim()}%`;
    clauses.push(
      '(german_word LIKE ? OR english_meaning LIKE ? OR plural LIKE ? OR example_sentence LIKE ?)'
    );
    params.push(query, query, query, query);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  return db.getAllAsync<VocabCard>(
    `SELECT * FROM vocab_cards ${where} ORDER BY LOWER(german_word) ASC, id DESC`,
    params
  );
}

export async function getVocabCardById(
  db: SQLiteDatabase,
  id: number
): Promise<VocabCard | null> {
  return db.getFirstAsync<VocabCard>(
    `SELECT * FROM vocab_cards WHERE id = ?`,
    [id]
  );
}

export async function getDueVocabCards(
  db: SQLiteDatabase,
  today: string = getTodayDateString()
): Promise<VocabCard[]> {
  return db.getAllAsync<VocabCard>(
    `SELECT * FROM vocab_cards
     WHERE next_review_date <= ?
     ORDER BY next_review_date ASC, repetitions ASC, id ASC`,
    [today]
  );
}

export async function getVocabStats(
  db: SQLiteDatabase,
  today: string = getTodayDateString()
): Promise<VocabStats> {
  const row = await db.getFirstAsync<{
    total: number;
    dueToday: number;
    mastered: number;
  }>(
    `SELECT
       COUNT(*) as total,
       COALESCE(SUM(CASE WHEN next_review_date <= ? THEN 1 ELSE 0 END), 0) as dueToday,
       COALESCE(SUM(CASE WHEN interval_days >= 21 THEN 1 ELSE 0 END), 0) as mastered
     FROM vocab_cards`,
    [today]
  );

  return {
    total: row?.total ?? 0,
    dueToday: row?.dueToday ?? 0,
    mastered: row?.mastered ?? 0,
  };
}

export async function createVocabCard(
  db: SQLiteDatabase,
  input: VocabCardInput
): Promise<number> {
  const today = getTodayDateString();
  const result = await db.runAsync(
    `INSERT INTO vocab_cards
       (german_word, article, plural, english_meaning, example_sentence, level_tag, next_review_date)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      input.german_word.trim(),
      input.article,
      input.plural.trim(),
      input.english_meaning.trim(),
      input.example_sentence.trim(),
      input.level_tag,
      today,
    ]
  );
  return result.lastInsertRowId;
}

export async function updateVocabCard(
  db: SQLiteDatabase,
  id: number,
  input: VocabCardInput
): Promise<void> {
  await db.runAsync(
    `UPDATE vocab_cards
     SET german_word = ?, article = ?, plural = ?, english_meaning = ?, example_sentence = ?, level_tag = ?
     WHERE id = ?`,
    [
      input.german_word.trim(),
      input.article,
      input.plural.trim(),
      input.english_meaning.trim(),
      input.example_sentence.trim(),
      input.level_tag,
      id,
    ]
  );
}

export async function reviewVocabCard(
  db: SQLiteDatabase,
  card: VocabCard,
  rating: Rating
): Promise<VocabCard> {
  const next = calculateSM2(
    {
      easiness_factor: card.easiness_factor,
      interval_days: card.interval_days,
      repetitions: card.repetitions,
      next_review_date: card.next_review_date,
    },
    rating
  );

  await db.runAsync(
    `UPDATE vocab_cards
     SET easiness_factor = ?, interval_days = ?, repetitions = ?, next_review_date = ?
     WHERE id = ?`,
    [
      next.easiness_factor,
      next.interval_days,
      next.repetitions,
      next.next_review_date,
      card.id,
    ]
  );

  return {
    ...card,
    ...next,
  };
}

export async function resetVocabProgress(
  db: SQLiteDatabase,
  id: number
): Promise<void> {
  const today = getTodayDateString();
  await db.runAsync(
    `UPDATE vocab_cards
     SET easiness_factor = 2.5, interval_days = 0, repetitions = 0, next_review_date = ?
     WHERE id = ?`,
    [today, id]
  );
}

export async function deleteVocabCard(
  db: SQLiteDatabase,
  id: number
): Promise<void> {
  await db.runAsync(`DELETE FROM vocab_cards WHERE id = ?`, [id]);
}

export async function seedStarterWords(db: SQLiteDatabase): Promise<void> {
  const today = getTodayDateString();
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
  });
}
