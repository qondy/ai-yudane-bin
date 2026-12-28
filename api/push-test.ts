import { runTest } from './_push';
import type { Req, Res } from './_push';

// アプリ名: AIゆだね便
export default function handler(req: Req, res: Res): Promise<void> {
  return runTest(req, res, { title: 'AIゆだね便', body: 'テスト通知です。この端末に通知が届いています。', tag: 'push-test' });
}
