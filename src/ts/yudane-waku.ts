// AIゆだね便のワクワク要素: 依頼した数・受け取った数・活用した数で、ランク（称号）が上がる。
// 保存データは増やさず、記録（requests）から計算する。
import { Request } from './types';
import { RankDef, RankState, rankOf } from './wakuwaku';

export const RANKS: RankDef[] = [
  { name: 'ゆだね見習い', min: 0 },
  { name: 'AI使い始め', min: 60 },
  { name: '依頼上手', min: 160 },
  { name: '任せ上手', min: 360 },
  { name: 'ゆだね名人', min: 700 },
  { name: 'AIの船長', min: 1200 },
];

export const XP_HINT = '頼む +8 / 👍役に立った +10';

/**
 * 経験値 = 頼んだ数×8 ＋ 👍（★4以上）×10（ネタ帳のままのものは数えない）。
 * 旧版の「受け取った +5」「活用した +10」もそのまま数え、ランクが下がらないようにする
 */
export function computeRank(requests: Request[]): RankState {
  let xp = 0;
  requests.forEach((r) => {
    if (r.status === 'stock' || r.status === 'planned') return;
    xp += 8;
    if (r.status === 'received' || r.status === 'used') xp += 5;
    if (r.status === 'used' || r.rating >= 4) xp += 10;
  });
  return rankOf(xp, RANKS);
}
