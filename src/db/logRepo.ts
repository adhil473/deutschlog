import type { SQLiteDatabase } from 'expo-sqlite';

import type { DaySummary, StudyLog, StudyLogInput, StudyStats } from '@/src/types';
import {
  addDays,
  formatWeekdayShort,
  getTodayDateString,
} from '@/src/utils/dates';

export async function getAllStudyLogs(db: SQLiteDatabase): Promise<StudyLog[]> {
  return db.getAllAsync<StudyLog>(
    `SELECT * FROM study_logs ORDER BY log_date DESC, id DESC`
  );
}

export async function getStudyLogById(
  db: SQLiteDatabase,
  id: number
): Promise<StudyLog | null> {
  return db.getFirstAsync<StudyLog>(
    `SELECT * FROM study_logs WHERE id = ?`,
    [id]
  );
}

export async function createStudyLog(
  db: SQLiteDatabase,
  input: StudyLogInput
): Promise<number> {
  const result = await db.runAsync(
    `INSERT INTO study_logs (log_date, duration_minutes, topic, notes)
     VALUES (?, ?, ?, ?)`,
    [
      input.log_date.trim(),
      Math.max(1, Math.round(input.duration_minutes)),
      input.topic.trim(),
      input.notes.trim(),
    ]
  );
  return result.lastInsertRowId;
}

export async function updateStudyLog(
  db: SQLiteDatabase,
  id: number,
  input: StudyLogInput
): Promise<void> {
  await db.runAsync(
    `UPDATE study_logs
     SET log_date = ?, duration_minutes = ?, topic = ?, notes = ?
     WHERE id = ?`,
    [
      input.log_date.trim(),
      Math.max(1, Math.round(input.duration_minutes)),
      input.topic.trim(),
      input.notes.trim(),
      id,
    ]
  );
}

export async function deleteStudyLog(
  db: SQLiteDatabase,
  id: number
): Promise<void> {
  await db.runAsync(`DELETE FROM study_logs WHERE id = ?`, [id]);
}

export function computeCurrentStreak(
  uniqueDatesDesc: string[],
  today: string = getTodayDateString()
): number {
  if (uniqueDatesDesc.length === 0) return 0;
  const dateSet = new Set(uniqueDatesDesc);
  const yesterday = addDays(today, -1);

  let cursor: string;
  if (dateSet.has(today)) {
    cursor = today;
  } else if (dateSet.has(yesterday)) {
    cursor = yesterday;
  } else {
    return 0;
  }

  let streak = 0;
  while (dateSet.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function computeLongestStreak(uniqueDatesDesc: string[]): number {
  if (uniqueDatesDesc.length === 0) return 0;
  const sortedAsc = [...new Set(uniqueDatesDesc)].sort();
  let longest = 1;
  let running = 1;

  for (let i = 1; i < sortedAsc.length; i += 1) {
    if (sortedAsc[i] === addDays(sortedAsc[i - 1], 1)) {
      running += 1;
      if (running > longest) longest = running;
    } else {
      running = 1;
    }
  }
  return longest;
}

export async function getStudyStats(
  db: SQLiteDatabase,
  today: string = getTodayDateString()
): Promise<StudyStats> {
  const dailyRows = await db.getAllAsync<{
    log_date: string;
    minutes: number;
    sessions: number;
  }>(
    `SELECT log_date, SUM(duration_minutes) as minutes, COUNT(*) as sessions
     FROM study_logs
     GROUP BY log_date
     ORDER BY log_date DESC`
  );

  const byDate = new Map<string, { minutes: number; sessions: number }>();
  let totalMinutes = 0;
  let totalSessions = 0;

  for (const row of dailyRows) {
    byDate.set(row.log_date, { minutes: row.minutes, sessions: row.sessions });
    totalMinutes += row.minutes;
    totalSessions += row.sessions;
  }

  const datesDesc = dailyRows.map((r) => r.log_date);
  const currentStreak = computeCurrentStreak(datesDesc, today);
  const longestStreak = computeLongestStreak(datesDesc);
  const todayMinutes = byDate.get(today)?.minutes ?? 0;

  const last7Days: DaySummary[] = [];
  let weekMinutes = 0;
  for (let offset = -6; offset <= 0; offset += 1) {
    const date = addDays(today, offset);
    const entry = byDate.get(date);
    const minutes = entry?.minutes ?? 0;
    const sessions = entry?.sessions ?? 0;
    weekMinutes += minutes;
    last7Days.push({
      date,
      label: formatWeekdayShort(date),
      minutes,
      sessions,
    });
  }

  return {
    currentStreak,
    longestStreak,
    totalMinutes,
    todayMinutes,
    weekMinutes,
    totalSessions,
    last7Days,
  };
}
