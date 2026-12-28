// 毎晩21時ごろ（Vercel Cron・UTC 12時）、今日まだAIにゆだねていない人に、おやすみ便をすすめる
import { runCron, daysBetween } from './_push';
import type { Req, Res } from './_push';
import { ACTIVE_DAYS, buildReminder, daysAgo } from './_reminder';

const SENT_STATUSES = ['sent', 'received', 'used'];

export default function handler(req: Req, res: Res): Promise<void> {
  return runCron(req, res, async (db, uid, today) => {
    // 頼んだ記録（users/{uid}/requests の status が sent/received/used で、date が YYYY-MM-DD）
    const snap = await db.collection('users').doc(uid).collection('requests').where('date', '>=', daysAgo(today, ACTIVE_DAYS)).get();
    const dates = snap.docs
      .map((d) => d.data())
      .filter((r) => SENT_STATUSES.includes(r.status) && typeof r.date === 'string' && !Number.isNaN(daysBetween(r.date, today)))
      .map((r) => r.date as string);
    const body = buildReminder(dates, today);
    if (!body) return null;
    return { title: 'AIゆだね便', body, tag: 'daily-reminder' };
  });
}
