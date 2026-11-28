/** 1日3便 */
export type Slot = 'morning' | 'evening' | 'night';

/** whyを満たせたか */
export type WhyMet = 'yes' | 'partly' | 'no';

/** 使うAI */
export type AiKind = 'chatgpt' | 'claude' | 'gemini' | 'other';

/**
 * 依頼の状態
 * stock: ネタ帳（まだ頼んでいない） / planned: 旧版で便に載せたもの（ネタ帳として扱う） /
 * sent: 頼んだ（記録） / received・used: 旧版のふりかえり済み（記録として扱う）
 */
export type Status = 'stock' | 'planned' | 'sent' | 'received' | 'used';

/** users/{uid}/requests/{id} AIへの依頼 */
export interface Request {
  id: string;
  title: string;
  /** なぜこの依頼をするのか（why） */
  why: string;
  body: string;
  ai: AiKind;
  status: Status;
  /** 載せた便（受け箱なら null） */
  slot: Slot | null;
  /** 載せた日（YYYY-MM-DD。受け箱なら null） */
  date: string | null;
  /** 自分でやったら何分かかるか（時短の見込み。未入力は 0） */
  savedMin: number;
  /** 受け取ったときの役立ち度（0=未評価, 1〜5） */
  rating: number;
  /** 受け取った結果で why を満たせたか（未確認は null） */
  whyMet: WhyMet | null;
  /** ふりかえりメモ */
  memo: string;
  /** 定番の依頼から作られた場合の元ID */
  routineId: string | null;
  /** 「いつもの」ネタから作られた記録の元ID */
  netaId: string | null;
  /** ネタ帳で「いつもの」にしているか（頼んでも消えず、何度も出てくる） */
  pinned: boolean;
  /** 依頼した時刻（ms） */
  sentAt: number | null;
  /** 過ぎた便をあとから記録した（救済）か */
  late: boolean;
  createdAt: number;
}

export type RequestInput = Omit<Request, 'id' | 'createdAt'>;

/** users/{uid}/routines/{id} 定番の依頼（毎日・決まった曜日に自動で便に載る） */
export interface Routine {
  id: string;
  title: string;
  /** なぜこの依頼をするのか（why） */
  why: string;
  body: string;
  ai: AiKind;
  slot: Slot;
  /** 載せる曜日（0=日〜6=土） */
  weekdays: number[];
  savedMin: number;
  active: boolean;
  createdAt: number;
}

export type RoutineInput = Omit<Routine, 'id' | 'createdAt'>;
