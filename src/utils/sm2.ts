import type { Rating, SM2State } from '@/src/types';
import { formatDateYYYYMMDD } from '@/src/utils/dates';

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
  const next_review_date = formatDateYYYYMMDD(nextDate);

  return {
    easiness_factor: Number(easiness_factor.toFixed(2)),
    interval_days,
    repetitions,
    next_review_date,
  };
}

export function formatIntervalShort(days: number): string {
  if (days <= 0) return 'Now';
  if (days < 14) return `${days}d`;
  if (days < 30) return `${Math.round(days / 7)}w`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${(days / 365).toFixed(1)}y`;
}

export function previewInterval(current: SM2State, rating: Rating): string {
  const next = calculateSM2(current, rating);
  return formatIntervalShort(next.interval_days);
}
