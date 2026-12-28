import type { SQLiteDatabase } from 'expo-sqlite';

import { LEVEL_TAGS } from '@/src/constants/theme';
import type {
  GrammarSentence,
  GrammarSentenceInput,
  LevelTag,
  VocabCard,
} from '@/src/types';
import { getTodayDateString } from '@/src/utils/dates';

const CURRENT_LEVEL_META_KEY = 'current_level';

function isLevelTag(value: string | undefined | null): value is LevelTag {
  return Boolean(value && LEVEL_TAGS.includes(value as LevelTag));
}

export async function getCurrentLevel(db: SQLiteDatabase): Promise<LevelTag> {
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = ?`,
    [CURRENT_LEVEL_META_KEY]
  );
  return isLevelTag(row?.value) ? row.value : 'A1';
}

export async function setCurrentLevel(
  db: SQLiteDatabase,
  level: LevelTag
): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)`,
    [CURRENT_LEVEL_META_KEY, level]
  );
}

/**
 * Selects up to `limit` cards for the daily grammar workout.
 * Prioritizes cards with fewer saved grammar sentences, then due cards, then older/less-reviewed cards.
 */
export async function getDailyWorkoutQueue(
  db: SQLiteDatabase,
  limit = 10,
  today: string = getTodayDateString()
): Promise<VocabCard[]> {
  return db.getAllAsync<VocabCard>(
    `SELECT v.*
     FROM vocab_cards v
     LEFT JOIN (
       SELECT vocab_id, COUNT(*) AS sentence_count
       FROM grammar_sentences
       GROUP BY vocab_id
     ) gs ON gs.vocab_id = v.id
     ORDER BY
       COALESCE(gs.sentence_count, 0) ASC,
       CASE WHEN v.next_review_date <= ? THEN 0 ELSE 1 END ASC,
       v.next_review_date ASC,
       v.repetitions ASC,
       v.id ASC
     LIMIT ?`,
    [today, Math.max(1, limit)]
  );
}

export async function saveGrammarSentence(
  db: SQLiteDatabase,
  input: GrammarSentenceInput
): Promise<GrammarSentence> {
  const cleaned = input.user_sentence.trim();
  const result = await db.runAsync(
    `INSERT INTO grammar_sentences (vocab_id, rule_id, level_tag, user_sentence)
     VALUES (?, ?, ?, ?)`,
    [input.vocab_id, input.rule_id, input.level_tag, cleaned]
  );

  const created = await db.getFirstAsync<GrammarSentence>(
    `SELECT * FROM grammar_sentences WHERE id = ?`,
    [result.lastInsertRowId]
  );

  if (created) return created;

  return {
    id: result.lastInsertRowId,
    vocab_id: input.vocab_id,
    rule_id: input.rule_id,
    level_tag: input.level_tag,
    user_sentence: cleaned,
    created_at: new Date().toISOString(),
  };
}

export async function getSentencesForVocab(
  db: SQLiteDatabase,
  vocabId: number
): Promise<GrammarSentence[]> {
  return db.getAllAsync<GrammarSentence>(
    `SELECT * FROM grammar_sentences
     WHERE vocab_id = ?
     ORDER BY id DESC`,
    [vocabId]
  );
}

export async function deleteGrammarSentence(
  db: SQLiteDatabase,
  id: number
): Promise<void> {
  await db.runAsync(`DELETE FROM grammar_sentences WHERE id = ?`, [id]);
}
