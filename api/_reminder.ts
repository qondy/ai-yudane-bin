// 夜の通知の判定（Firestore に触れない小さな関数。push-cron.ts から使う）
import { daysBetween } from './_push';

/** 直近この日数に記録がない人には送らない（使っていない人を追いかけない） */
export const ACTIVE_DAYS = 30;

/** YYYY-MM-DD の n 日前 */
export function daysAgo(today: string, n: number): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

/** 前日から数えた連続日数（今日は含めない。直近30日の中だけ数える） */
export function streakBefore(dates: Set<string>, today: string): number {
  let count = 0;
  while (count < ACTIVE_DAYS && dates.has(daysAgo(today, count + 1))) count += 1;
  return count;
}

/**
 * 頼んだ記録の日付（YYYY-MM-DD・アプリの「今日」は朝4時区切り）から、今夜の文面を決める。
 * 今日もう頼んでいる・直近30日に1回も頼んでいない → null（送らない）
 */
export function buildReminder(recordDates: string[], today: string): string | null {
  const recent = new Set(
    recordDates.filter((d) => {
      const diff = daysBetween(d, today);
      return !Number.isNaN(diff) && diff >= 0 && diff <= ACTIVE_DAYS;
    }),
  );
  if (recent.size === 0) return null;
  if (recent.has(today)) return null;
  const streak = streakBefore(recent, today);
  return streak >= 2
    ? `${streak}日連続でゆだねています。おやすみ便でひとつ頼んで、今日もつなげましょう。`
    : '今日はまだゆだねていません。おやすみ便で、時間のかかる調べものをAIに預けてみませんか？';
}
