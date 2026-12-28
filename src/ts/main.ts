import { User } from 'firebase/auth';
import { onAuthChange, loginWithGoogle, logout } from './auth';
import { showToast, openOverlay, closeOverlay, textEl, iconEl, button } from './ui';
import { submitFeedback } from './feedback';
import { appTodayKey, addDays, currentSlotOf, dateKey, labelOf, shortLabelOf } from './dates';
import {
  SLOTS, SLOT_INFO, AI_KINDS, AI_INFO, WEEKDAY_LABEL, IDEAS, LIMITS, FORMAT_EXAMPLES, RESCUE_DAYS, WHY_STARTERS,
  isSentStatus, buildPrompt,
} from './templates';
import {
  subscribeRequests, createRequest, updateRequest, deleteRequest,
  subscribeRoutines, updateRoutine, deleteRoutine,
} from './store';
import { slotsByDate, streakOf, bestStreakOf, fullDaysOf } from './stats';
import { AiKind, Request, Routine, Slot } from './types';
import { initClickTracking, track } from './analytics';
import { db } from './firebase';
import { mountPushPanel, forgetPushOnLogout } from './webpush';
import { computeRank, XP_HINT } from './yudane-waku';
import { announceRankUp, renderRankCard } from './wakuwaku';

initClickTracking();

// ============================================================
// DOM refs
// ============================================================
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const loginScreen = $('login-screen');
const appEl = $('app');
const userInfo = $('user-info');
const userAvatar = $<HTMLImageElement>('user-avatar');
const userName = $('user-name');
const btnGoogleLogin = $<HTMLButtonElement>('btn-google-login');
const btnLogout = $<HTMLButtonElement>('btn-logout');
const pushBox = $('push-box');

const tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.tabs__btn'));
const panels = Array.from(document.querySelectorAll<HTMLElement>('.panel'));
const countNeta = $('count-neta');

const todayLoading = $('today-loading');
const todayBody = $('today-body');
const todayDate = $('today-date');
const todayTitle = $('today-title');
const todayStreak = $('today-streak');
const todayDots = $('today-dots');
const suggestLabel = $('suggest-label');
const suggestCard = $('suggest-card');
const btnSuggestSend = $<HTMLButtonElement>('btn-suggest-send');
const btnSuggestNext = $<HTMLButtonElement>('btn-suggest-next');
const btnSuggestDone = $<HTMLButtonElement>('btn-suggest-done');
const quickForm = $<HTMLFormElement>('quick-form');
const inputQuick = $<HTMLTextAreaElement>('input-quick');
const quickAi = $('quick-ai');
const btnQuickSend = $<HTMLButtonElement>('btn-quick-send');
const todayLog = $('today-log');
const todayLogEmpty = $('today-log-empty');

const btnNetaAdd = $<HTMLButtonElement>('btn-neta-add');
const netaPinnedBox = $('neta-pinned-box');
const netaPinned = $('neta-pinned');
const netaOtherBox = $('neta-other-box');
const netaOther = $('neta-other');
const netaEmpty = $('neta-empty');
const ideaFilter = $('idea-filter');
const ideaList = $('idea-list');

const statStreak = $('stat-streak');
const statBest = $('stat-best');
const statMonth = $('stat-month');
const statFull = $('stat-full');
const calTitle = $('cal-title');
const calendarEl = $('calendar');
const calMonthSummary = $('cal-month-summary');
const btnCalPrev = $<HTMLButtonElement>('btn-cal-prev');
const btnCalNext = $<HTMLButtonElement>('btn-cal-next');
const goodList = $('good-list');
const goodEmpty = $('good-empty');

const btnFab = $<HTMLButtonElement>('btn-fab');

const netaOverlay = $('neta-modal-overlay');
const netaForm = $<HTMLFormElement>('neta-form');
const netaModalTitle = $('neta-modal-title');
const inputNetaTitle = $<HTMLInputElement>('input-neta-title');
const inputNetaBody = $<HTMLTextAreaElement>('input-neta-body');
const netaAi = $('neta-ai');
const inputNetaPinned = $<HTMLInputElement>('input-neta-pinned');
const netaMore = $<HTMLDetailsElement>('neta-more');
const inputNetaWhy = $<HTMLTextAreaElement>('input-neta-why');
const netaSlot = $('neta-slot');
const inputBPurpose = $<HTMLTextAreaElement>('input-b-purpose');
const inputBContext = $<HTMLTextAreaElement>('input-b-context');
const inputBFormat = $<HTMLInputElement>('input-b-format');
const formatChips = $('format-chips');
const btnBuild = $<HTMLButtonElement>('btn-build');
const btnNetaDelete = $<HTMLButtonElement>('btn-neta-delete');
const btnNetaSubmit = $<HTMLButtonElement>('btn-neta-submit');

const rescueOverlay = $('rescue-modal-overlay');
const rescueForm = $<HTMLFormElement>('rescue-form');
const rescueTitle = $('rescue-title');
const rescueSlot = $('rescue-slot');
const inputRescueTitle = $<HTMLInputElement>('input-rescue-title');
const btnRescueSubmit = $<HTMLButtonElement>('btn-rescue-submit');

const confirmOverlay = $('confirm-dialog-overlay');
const confirmTitle = $('confirm-dialog-title');
const confirmText = $('confirm-dialog-text');
const btnConfirmCancel = $<HTMLButtonElement>('btn-confirm-cancel');
const btnConfirmOk = $<HTMLButtonElement>('btn-confirm-ok');

const feedbackBtn = $<HTMLButtonElement>('feedback-btn');
const feedbackOverlay = $('feedback-modal-overlay');
const inputFeedbackMessage = $<HTMLTextAreaElement>('input-feedback-message');
const btnFeedbackClose = $<HTMLButtonElement>('btn-feedback-close');
const btnFeedbackSend = $<HTMLButtonElement>('btn-feedback-send');

// ============================================================
// Icons（開発者定義の固定SVGのみ）
// ============================================================
const svg = (inner: string, size = 22): string =>
  `<svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

const SLOT_ICON: Record<Slot, string> = {
  morning: '<circle cx="32" cy="32" r="10"/><path d="M32 10 V16"/><path d="M32 48 V54"/><path d="M10 32 H16"/><path d="M48 32 H54"/><path d="M16.4 16.4 L20.7 20.7"/><path d="M43.3 43.3 L47.6 47.6"/><path d="M16.4 47.6 L20.7 43.3"/><path d="M43.3 20.7 L47.6 16.4"/>',
  evening: '<path d="M12 30 L32 14 L52 30"/><path d="M18 26 V50 H46 V26"/><path d="M28 50 V38 H36 V50"/>',
  night: '<path d="M38 12 A20 20 0 1 0 52 42 A16 16 0 0 1 38 12 Z"/><path d="M18 14 V20"/><path d="M15 17 H21"/>',
};

const slotIcon = (slot: Slot, size = 22): HTMLElement => iconEl(svg(SLOT_ICON[slot], size), 'slot-icon');

// ============================================================
// ネタ（ネタ帳の依頼・旧版の定番・アイデアをひとつの形で扱う）
// ============================================================
type NetaKind = 'req' | 'routine' | 'idea';

interface Neta {
  key: string;
  kind: NetaKind;
  id: string;
  title: string;
  why: string;
  body: string;
  ai: AiKind;
  /** いつもの（頼んでも消えない） */
  pinned: boolean;
  /** 出したい時間帯（なしは null） */
  slot: Slot | null;
}

// ============================================================
// State
// ============================================================
type Tab = 'today' | 'neta' | 'record';

interface State {
  uid: string | null;
  unsubscribes: (() => void)[];
  requests: Request[];
  routines: Routine[];
  loaded: { requests: boolean; routines: boolean };
  tab: Tab;
  /** 「別のネタ」で何個目を出しているか */
  suggestOffset: number;
  /** よく使うAI（「自分で書いて頼む」とアイデアで使う） */
  defaultAi: AiKind;
  ideaSlot: Slot;
  calMonth: { y: number; m: number };
  pending: Set<string>;
  confirmAction: (() => Promise<void>) | null;
  /** ネタモーダル（編集中のネタ。新規は null） */
  editing: Neta | null;
  formAi: AiKind;
  formSlot: Slot | null;
  /** あとから記録 */
  rescueDayKey: string;
  rescueSlot: Slot;
}

const AI_STORAGE_KEY = 'yudane-default-ai';

function loadDefaultAi(): AiKind {
  try {
    const v = localStorage.getItem(AI_STORAGE_KEY);
    return AI_KINDS.includes(v as AiKind) ? (v as AiKind) : 'chatgpt';
  } catch {
    return 'chatgpt';
  }
}

function saveDefaultAi(ai: AiKind): void {
  try {
    localStorage.setItem(AI_STORAGE_KEY, ai);
  } catch {
    // 保存できなくても動作は続ける
  }
}

const now = new Date();
const state: State = {
  uid: null,
  unsubscribes: [],
  requests: [],
  routines: [],
  loaded: { requests: false, routines: false },
  tab: 'today',
  suggestOffset: 0,
  defaultAi: loadDefaultAi(),
  ideaSlot: currentSlotOf(),
  calMonth: { y: now.getFullYear(), m: now.getMonth() },
  pending: new Set(),
  confirmAction: null,
  editing: null,
  formAi: 'chatgpt',
  formSlot: null,
  rescueDayKey: '',
  rescueSlot: 'morning',
};

// ============================================================
// Helpers
// ============================================================
const allLoaded = (): boolean => state.loaded.requests && state.loaded.routines;
const today = (): string => appTodayKey();
const findReq = (id: string): Request | undefined => state.requests.find((r) => r.id === id);

/** 頼んだ記録（旧版の受け取った・活用したも含む） */
const logs = (): Request[] => state.requests.filter((r) => isSentStatus(r.status) && r.date);
const logsOn = (key: string): Request[] =>
  logs().filter((r) => r.date === key).sort((a, b) => (a.sentAt ?? a.createdAt) - (b.sentAt ?? b.createdAt));
const sentSlotsOn = (key: string): Set<Slot> => slotsByDate(state.requests).get(key) ?? new Set();

/** ネタ帳のネタ（旧版で便に載せたまま頼まなかった依頼・定番も含む） */
function netaList(): Neta[] {
  const reqs: Neta[] = state.requests.filter((r) => r.status === 'stock' || r.status === 'planned').map((r) => ({
    key: `req:${r.id}`, kind: 'req', id: r.id, title: r.title, why: r.why, body: r.body, ai: r.ai,
    pinned: r.pinned, slot: r.slot,
  }));
  const routines: Neta[] = state.routines.map((rt) => ({
    key: `routine:${rt.id}`, kind: 'routine', id: rt.id, title: rt.title, why: rt.why, body: rt.body, ai: rt.ai,
    pinned: rt.active, slot: rt.slot,
  }));
  return [...routines, ...reqs];
}

const ideaNetas = (slot: Slot): Neta[] => IDEAS.filter((i) => i.slot === slot).map((i, n) => ({
  key: `idea:${slot}:${n}`, kind: 'idea', id: `${slot}:${n}`, title: i.title, why: '', body: i.body, ai: state.defaultAi,
  pinned: false, slot: i.slot,
}));

/** その「いつもの」を今日もう頼んだか */
function sentTodayFrom(n: Neta): boolean {
  const key = today();
  return state.requests.some((r) => r.date === key && isSentStatus(r.status)
    && ((n.kind === 'routine' && r.routineId === n.id) || (n.kind === 'req' && r.netaId === n.id)));
}

/**
 * 「いま頼むならこれ」の候補の並び。
 * 今の時間帯のいつもの → ほかのいつもの → ネタ（今の時間帯向け→古い順） → 今の時間帯のアイデア。
 * 今日もう頼んだいつものは出さない
 */
function suggestions(): Neta[] {
  const slot = currentSlotOf();
  const netas = netaList();
  const pinned = netas.filter((n) => n.pinned && !sentTodayFrom(n));
  const pinnedNow = pinned.filter((n) => n.slot === slot);
  const pinnedOther = pinned.filter((n) => n.slot !== slot);
  const others = netas.filter((n) => !n.pinned && n.kind === 'req')
    .sort((a, b) => (findReq(a.id)?.createdAt ?? 0) - (findReq(b.id)?.createdAt ?? 0));
  const othersNow = others.filter((n) => n.slot === slot);
  const othersRest = others.filter((n) => n.slot !== slot);
  return [...pinnedNow, ...pinnedOther, ...othersNow, ...othersRest, ...ideaNetas(slot)];
}

function currentSuggestion(): Neta | null {
  const list = suggestions();
  if (list.length === 0) return null;
  return list[state.suggestOffset % list.length];
}

const timeLabel = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const dayLabel = (key: string): string => (key === today() ? '今日' : shortLabelOf(key));

/** 同じキーの処理が進行中なら何もしない（二重送信防止） */
async function withLock(key: string, fn: () => Promise<void>, errorMessage = '保存に失敗しました。通信環境を確認してください'): Promise<boolean> {
  if (state.pending.has(key)) return false;
  state.pending.add(key);
  renderAll();
  try {
    await fn();
    return true;
  } catch (err) {
    console.error(err);
    showToast(errorMessage);
    return false;
  } finally {
    state.pending.delete(key);
    renderAll();
  }
}

function askConfirm(title: string, text: string, action: () => Promise<void>, okLabel = '削除する', danger = true): void {
  confirmTitle.textContent = title;
  confirmText.textContent = text;
  btnConfirmOk.textContent = okLabel;
  btnConfirmOk.className = danger ? 'btn btn--danger' : 'btn btn--primary';
  state.confirmAction = action;
  openOverlay(confirmOverlay);
  btnConfirmCancel.focus();
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

/** 依頼文をコピーしてAIを新しいタブで開く（ポップアップブロックを避けるため、開くのはクリック直後に同期で行う） */
async function copyAndOpen(text: string, ai: AiKind): Promise<void> {
  const copying = copyText(text);
  const url = AI_INFO[ai].url;
  if (url) window.open(url, '_blank', 'noopener');
  const ok = await copying;
  showToast(ok
    ? (url ? `コピーしました。${AI_INFO[ai].label}に貼り付けて送ってください` : 'コピーしました')
    : 'コピーできませんでした。文章を長押ししてコピーしてください');
}

const textOf = (n: Pick<Neta, 'title' | 'body'>): string => n.body.trim() || n.title;
const copyLabel = (ai: AiKind): string => (AI_INFO[ai].url ? `コピーして${AI_INFO[ai].label}を開く` : 'コピーして記録');

/** 今日の記録が増えたあとのお知らせ（スタンプが3つそろったら優先） */
function announceSent(key: string, beforeSlots: number, copied: boolean): void {
  const afterSlots = sentSlotsOn(key).size;
  if (beforeSlots < SLOTS.length && afterSlots === SLOTS.length) {
    showToast('朝・帰宅後・寝る前のスタンプがそろいました！');
  } else if (!copied) {
    showToast(`今日の${logsOn(key).length}回目を記録しました`);
  }
}

// ============================================================
// Actions
// ============================================================
/** ネタを頼む。いつもの・アイデアは記録を新しく作り、ふつうのネタはそのまま記録に変わる（ネタ帳から消える） */
function sendNeta(n: Neta, copy: boolean): void {
  if (copy) void copyAndOpen(textOf(n), n.ai);
  if (!state.uid) return;
  const uid = state.uid;
  const key = today();
  const slot = currentSlotOf();
  const before = sentSlotsOn(key).size;
  const sentAt = Date.now();
  void withLock(`neta:${n.key}`, async () => {
    if (n.kind === 'req' && !n.pinned) {
      await updateRequest(uid, n.id, { status: 'sent', date: key, slot, sentAt, late: false });
    } else {
      await createRequest(uid, {
        title: n.title, why: n.why, body: n.body, ai: n.ai, status: 'sent', slot, date: key,
        savedMin: 0, rating: 0, whyMet: null, memo: '', sentAt, late: false, pinned: false,
        routineId: n.kind === 'routine' ? n.id : null,
        netaId: n.kind === 'req' ? n.id : null,
      });
    }
    state.suggestOffset = 0;
    announceSent(key, before, copy);
  });
}

/** 記録を取り消す。いつもの・定番から作った記録は消し、それ以外はネタ帳に戻す */
function undoLog(r: Request): void {
  if (!state.uid) return;
  const uid = state.uid;
  void withLock(`log:${r.id}`, async () => {
    if (r.routineId || r.netaId) {
      await deleteRequest(uid, r.id);
      showToast('取り消しました');
    } else {
      await updateRequest(uid, r.id, { status: 'stock', date: null, slot: null, sentAt: null, late: false, rating: 0 });
      showToast('取り消しました。ネタ帳に戻しています');
    }
  });
}

function toggleLike(r: Request): void {
  if (!state.uid) return;
  const uid = state.uid;
  const liked = r.rating >= 4;
  void withLock(`log:${r.id}`, async () => {
    await updateRequest(uid, r.id, { rating: liked ? 0 : 5 });
    if (!liked) showToast('👍 役に立った、を記録しました');
  });
}

function togglePinned(n: Neta): void {
  if (!state.uid || n.kind === 'idea') return;
  const uid = state.uid;
  const next = !n.pinned;
  void withLock(`neta:${n.key}`, async () => {
    if (n.kind === 'routine') await updateRoutine(uid, n.id, { active: next });
    else await updateRequest(uid, n.id, { pinned: next });
    showToast(next ? '「いつもの」にしました' : '「いつもの」から外しました');
  });
}

function confirmDeleteNeta(n: Neta, after?: () => void): void {
  if (n.kind === 'idea') return;
  askConfirm('ネタを削除しますか？', `「${n.title}」を削除します。これまでに頼んだ記録は残ります。`, async () => {
    if (!state.uid) return;
    const uid = state.uid;
    const ok = await withLock(`neta:${n.key}`, () => (n.kind === 'routine' ? deleteRoutine(uid, n.id) : deleteRequest(uid, n.id)), '削除に失敗しました');
    if (ok) {
      after?.();
      showToast('削除しました');
    }
  });
}

// ============================================================
// Card builders
// ============================================================
function tag(text: string, className = ''): HTMLElement {
  return textEl('span', `tag ${className}`.trim(), text);
}

function preview(text: string): HTMLElement {
  const p = textEl('p', 'req-card__body', text);
  if (text.length > 80 || text.includes('\n')) {
    p.classList.add('is-clamped');
    p.title = 'タップで全文を表示';
    p.addEventListener('click', () => p.classList.toggle('is-clamped'));
  }
  return p;
}

function whyLine(why: string): HTMLElement {
  const w = document.createElement('p');
  w.className = 'req-card__why';
  w.append(textEl('span', 'req-card__why-label', 'why'), textEl('span', 'req-card__why-text', why));
  return w;
}

function netaTags(n: Neta): HTMLElement[] {
  const tags = [tag(AI_INFO[n.ai].label, 'tag--ai')];
  if (n.pinned) tags.push(tag('いつもの', 'tag--routine'));
  if (n.kind === 'idea') tags.push(tag('アイデア', 'tag--bin'));
  if (n.slot && (n.pinned || n.kind === 'idea')) tags.push(tag(`${SLOT_INFO[n.slot].when}向け`, 'tag--bin'));
  return tags;
}

function netaCard(n: Neta): HTMLElement {
  const busy = state.pending.has(`neta:${n.key}`);
  const card = document.createElement('article');
  card.className = `req-card${n.pinned ? ' is-routine' : ' is-planned'}`;
  const tagWrap = document.createElement('div');
  tagWrap.className = 'req-card__tags';
  tagWrap.append(...netaTags(n));
  card.append(textEl('h3', 'req-card__title', n.title), tagWrap);
  if (n.why.trim()) card.append(whyLine(n.why));
  if (n.body.trim()) card.append(preview(n.body));
  const actions = document.createElement('div');
  actions.className = 'req-card__actions';
  const add = (label: string, cls: string, fn: () => void, track: string): void => {
    const b = button(label, `btn ${cls} btn--sm`, fn);
    b.disabled = busy;
    b.dataset.track = track;
    actions.append(b);
  };
  add('いま頼む', 'btn--primary', () => sendNeta(n, true), 'neta-send');
  add(n.pinned ? '★ いつもの' : '☆ いつもの', 'btn--ghost', () => togglePinned(n), 'neta-pin');
  add('編集', 'btn--ghost', () => openNetaModal({ edit: n }), 'neta-edit');
  add('削除', 'btn--ghost is-danger', () => confirmDeleteNeta(n), 'neta-delete');
  card.append(actions);
  return card;
}

/** 今日ゆだねたこと・役に立った依頼の1行 */
function logRow(r: Request, ctx: 'today' | 'good'): HTMLElement {
  const busy = state.pending.has(`log:${r.id}`);
  const row = document.createElement('div');
  row.className = 'log-row';
  const main = document.createElement('div');
  main.className = 'log-row__main';
  const meta = document.createElement('div');
  meta.className = 'log-row__meta';
  if (r.slot) meta.append(slotIcon(r.slot, 16));
  const when = ctx === 'today'
    ? (r.sentAt ? timeLabel(r.sentAt) : '')
    : (r.date ? dayLabel(r.date) : '');
  meta.append(textEl('span', '', [when, AI_INFO[r.ai].label, r.late ? 'あとから記録' : ''].filter(Boolean).join('・')));
  main.append(textEl('p', 'log-row__title', r.title), meta);
  if (r.why.trim()) main.append(textEl('p', 'log-row__why', `why：${r.why}`));
  row.append(main);

  const actions = document.createElement('div');
  actions.className = 'log-row__actions';
  const liked = r.rating >= 4;
  if (ctx === 'today') {
    const like = button(liked ? '👍 役に立った' : '👍', `btn btn--sm ${liked ? 'btn--primary' : 'btn--ghost'}`, () => toggleLike(r));
    like.setAttribute('aria-pressed', String(liked));
    like.setAttribute('aria-label', '役に立った');
    like.dataset.track = 'log-like';
    const undo = button('取り消す', 'btn btn--ghost btn--sm', () => undoLog(r));
    undo.dataset.track = 'log-undo';
    [like, undo].forEach((b) => { b.disabled = busy; });
    actions.append(like, undo);
  } else {
    const again = button('ネタ帳に入れる', 'btn btn--ghost btn--sm', () => openNetaModal({
      prefill: { title: r.title, why: r.why, body: r.body, ai: r.ai, pinned: true, slot: r.slot },
    }));
    again.dataset.track = 'good-to-neta';
    actions.append(again);
  }
  row.append(actions);
  return row;
}

// ============================================================
// Render
// ============================================================
function renderTabs(): void {
  tabButtons.forEach((b) => {
    const active = b.dataset.tab === state.tab;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-selected', String(active));
  });
  panels.forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== state.tab));
  const n = netaList().length;
  countNeta.textContent = n > 0 ? String(n) : '';
}

function renderChoice<T extends string | number>(
  el: HTMLElement, options: T[], current: T, label: (v: T) => string, onPick: (v: T) => void, cls = 'chip',
): void {
  el.replaceChildren(...options.map((v) => {
    const b = button(label(v), `${cls}${v === current ? ' is-active' : ''}`, () => onPick(v));
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(v === current));
    return b;
  }));
}

function renderToday(): void {
  const loaded = allLoaded();
  todayLoading.classList.toggle('hidden', loaded);
  todayBody.classList.toggle('hidden', !loaded);
  if (!loaded) return;

  const key = today();
  const nowSlot = currentSlotOf();
  const sent = sentSlotsOn(key);
  const count = logsOn(key).length;
  todayDate.textContent = labelOf(key);
  todayStreak.textContent = String(streakOf(slotsByDate(state.requests), key));
  if (count === 0) {
    todayTitle.textContent = '空いた時間に、AIにひとつ頼んでみましょう';
  } else if (sent.size === SLOTS.length) {
    todayTitle.textContent = `今日は${count}回ゆだねました。スタンプが3つそろいました！`;
  } else {
    todayTitle.textContent = `今日は${count}回ゆだねました`;
  }
  todayDots.replaceChildren(...SLOTS.map((s) => {
    const dot = document.createElement('span');
    dot.className = `bin-dot${sent.has(s) ? ' is-done' : ''}${s === nowSlot ? ' is-now' : ''}`;
    dot.append(slotIcon(s, 18), textEl('span', 'bin-dot__label', SLOT_INFO[s].when));
    return dot;
  }));

  // いま頼むならこれ
  const n = currentSuggestion();
  const total = suggestions().length;
  suggestLabel.textContent = n?.kind === 'idea' ? 'いま頼むならこれ（アイデア）' : 'いま頼むならこれ';
  if (n) {
    const tagWrap = document.createElement('div');
    tagWrap.className = 'req-card__tags';
    tagWrap.append(...netaTags(n));
    const parts: HTMLElement[] = [textEl('h2', 'suggest__title', n.title), tagWrap];
    if (n.why.trim()) parts.push(whyLine(n.why));
    if (n.body.trim()) parts.push(preview(n.body));
    suggestCard.replaceChildren(...parts);
    btnSuggestSend.textContent = copyLabel(n.ai);
  }
  const busy = n ? state.pending.has(`neta:${n.key}`) : true;
  btnSuggestSend.disabled = busy;
  btnSuggestDone.disabled = busy;
  btnSuggestNext.disabled = total <= 1;

  renderChoice(quickAi, AI_KINDS, state.defaultAi, (v) => AI_INFO[v].label, (v) => {
    state.defaultAi = v;
    saveDefaultAi(v);
    renderToday();
  });
  btnQuickSend.disabled = state.pending.has('quick');

  const todays = logsOn(key);
  todayLog.replaceChildren(...todays.map((r) => logRow(r, 'today')));
  todayLogEmpty.classList.toggle('hidden', todays.length > 0);
}

function renderNeta(): void {
  const list = netaList();
  const pinned = list.filter((n) => n.pinned);
  const others = list.filter((n) => !n.pinned);
  netaPinnedBox.classList.toggle('hidden', pinned.length === 0);
  netaPinned.replaceChildren(...pinned.map(netaCard));
  netaOtherBox.classList.toggle('hidden', others.length === 0);
  netaOther.replaceChildren(...others.map(netaCard));
  netaEmpty.classList.toggle('hidden', !allLoaded() || list.length > 0);

  renderChoice(ideaFilter, SLOTS, state.ideaSlot, (s) => SLOT_INFO[s].when, (s) => {
    state.ideaSlot = s;
    renderNeta();
  }, 'segmented__btn');
  ideaList.replaceChildren(...IDEAS.filter((i) => i.slot === state.ideaSlot).map((idea) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'idea-card';
    b.dataset.track = 'idea-add';
    b.append(textEl('span', 'idea-card__title', idea.title), textEl('span', 'idea-card__meta', 'タップしてネタ帳に入れる'));
    b.addEventListener('click', () => openNetaModal({
      prefill: { title: idea.title, body: idea.body, ai: state.defaultAi, pinned: false, slot: idea.slot },
    }));
    return b;
  }));
}

function renderRecord(): void {
  const byDate = slotsByDate(state.requests);
  const key = today();
  statStreak.textContent = `${streakOf(byDate, key)}日`;
  statBest.textContent = `${bestStreakOf(byDate)}日`;
  statFull.textContent = `${fullDaysOf(byDate)}日`;
  const thisMonthPrefix = key.slice(0, 7);
  statMonth.textContent = `${logs().filter((r) => (r.date as string).startsWith(thisMonthPrefix)).length}回`;

  const { y, m } = state.calMonth;
  calTitle.textContent = `${y}年${m + 1}月`;
  const first = new Date(y, m, 1);
  const days = new Date(y, m + 1, 0).getDate();
  const rescuable = new Set(Array.from({ length: RESCUE_DAYS }, (_, i) => addDays(key, -(i + 1))));
  const cells: HTMLElement[] = WEEKDAY_LABEL.map((w) => textEl('span', 'calendar__wd', w));
  for (let i = 0; i < first.getDay(); i += 1) cells.push(textEl('span', 'calendar__cell is-blank', ''));
  let monthCount = 0;
  for (let d = 1; d <= days; d += 1) {
    const k = dateKey(new Date(y, m, d));
    const stamps = byDate.get(k)?.size ?? 0;
    const n = logsOn(k).length;
    monthCount += n;
    const canRescue = rescuable.has(k);
    const cell = textEl(canRescue ? 'button' : 'span',
      `calendar__cell level-${stamps}${k === key ? ' is-today' : ''}${k > key ? ' is-future' : ''}${canRescue ? ' is-rescuable' : ''}`, String(d));
    cell.title = `${m + 1}月${d}日：${n}回${canRescue ? '（タップであとから記録）' : ''}`;
    if (canRescue) {
      (cell as HTMLButtonElement).type = 'button';
      cell.dataset.track = 'calendar-rescue';
      cell.addEventListener('click', () => openRescueModal(k));
    }
    cells.push(cell);
  }
  calendarEl.replaceChildren(...cells);
  calMonthSummary.textContent = `この月：${monthCount}回ゆだねました`;
  const thisMonth = new Date();
  btnCalNext.disabled = y > thisMonth.getFullYear() || (y === thisMonth.getFullYear() && m >= thisMonth.getMonth());

  const good = logs().filter((r) => r.rating >= 4)
    .sort((a, b) => (b.sentAt ?? b.createdAt) - (a.sentAt ?? a.createdAt)).slice(0, 20);
  goodList.replaceChildren(...good.map((r) => logRow(r, 'good')));
  goodEmpty.classList.toggle('hidden', good.length > 0);
}

// ランク（称号）。依頼・定番がすべて読み込まれてから判定する（読み込み前の0件で保存してしまわないため）
function renderRank(): void {
  const box = document.getElementById('rank-box');
  if (!box || !state.uid || !allLoaded()) return;
  const r = computeRank(state.requests);
  renderRankCard(box, r, XP_HINT);
  announceRankUp(`yudane-rank-${state.uid}`, r, true, `Lv.${r.level} になりました。AIにゆだねる力が、ちゃんと育っています。`);
}

function renderAll(): void {
  renderRank();
  renderTabs();
  if (!state.uid) return;
  if (state.tab === 'today') renderToday();
  if (state.tab === 'neta') renderNeta();
  if (state.tab === 'record') renderRecord();
  if (netaOverlay.classList.contains('is-open')) renderNetaForm();
  btnNetaSubmit.disabled = state.pending.has('neta-form');
  btnRescueSubmit.disabled = state.pending.has('rescue-form');
}

// ============================================================
// 今日：いま頼む・自分で書いて頼む
// ============================================================
btnSuggestSend.addEventListener('click', () => {
  const n = currentSuggestion();
  if (n) sendNeta(n, true);
});
btnSuggestDone.addEventListener('click', () => {
  const n = currentSuggestion();
  if (n) sendNeta(n, false);
});
btnSuggestNext.addEventListener('click', () => {
  state.suggestOffset += 1;
  renderToday();
});

quickForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!state.uid) return;
  const uid = state.uid;
  const text = inputQuick.value.trim();
  if (!text) {
    showToast('頼みたいことを書いてください');
    inputQuick.focus();
    return;
  }
  if (text.length > LIMITS.body) {
    showToast('文字数が多すぎます');
    return;
  }
  if (state.pending.has('quick')) return;
  const ai = state.defaultAi;
  void copyAndOpen(text, ai);
  const key = today();
  const before = sentSlotsOn(key).size;
  void withLock('quick', async () => {
    await createRequest(uid, {
      title: text.split('\n')[0].slice(0, 30), why: '', body: text, ai, status: 'sent', slot: currentSlotOf(), date: key,
      savedMin: 0, rating: 0, whyMet: null, memo: '', routineId: null, netaId: null, pinned: false,
      sentAt: Date.now(), late: false,
    });
    inputQuick.value = '';
    announceSent(key, before, true);
  });
});

// ============================================================
// ネタモーダル
// ============================================================
interface NetaModalOptions {
  edit?: Neta;
  prefill?: Partial<Pick<Neta, 'title' | 'why' | 'body' | 'ai' | 'pinned' | 'slot'>>;
}

function renderNetaForm(): void {
  renderChoice(netaAi, AI_KINDS, state.formAi, (v) => AI_INFO[v].label, (v) => { state.formAi = v; renderNetaForm(); });
  // 旧版の定番は時間帯が必須なので「指定なし」を出さない
  const slotOptions: (Slot | 'none')[] = state.editing?.kind === 'routine' ? [...SLOTS] : ['none', ...SLOTS];
  renderChoice<Slot | 'none'>(netaSlot, slotOptions, state.formSlot ?? 'none',
    (v) => (v === 'none' ? '指定なし' : SLOT_INFO[v].when),
    (v) => { state.formSlot = v === 'none' ? null : v; renderNetaForm(); }, 'segmented__btn');
}

function openNetaModal(opts: NetaModalOptions = {}): void {
  const { edit, prefill } = opts;
  state.editing = edit ?? null;
  netaModalTitle.textContent = edit ? 'ネタを編集' : 'ネタを追加';
  inputNetaTitle.value = edit?.title ?? prefill?.title ?? '';
  inputNetaBody.value = edit?.body ?? prefill?.body ?? '';
  inputNetaWhy.value = edit?.why ?? prefill?.why ?? '';
  inputNetaPinned.checked = edit?.pinned ?? prefill?.pinned ?? false;
  state.formAi = edit?.ai ?? prefill?.ai ?? state.defaultAi;
  state.formSlot = edit?.slot ?? prefill?.slot ?? null;
  inputBPurpose.value = '';
  inputBContext.value = '';
  inputBFormat.value = '';
  netaMore.open = Boolean(inputNetaWhy.value.trim());
  btnNetaDelete.classList.toggle('hidden', !edit);
  renderNetaForm();
  openOverlay(netaOverlay);
  inputNetaTitle.focus();
}

function closeNetaModal(): void {
  closeOverlay(netaOverlay);
  state.editing = null;
}

netaForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.uid) return;
  const uid = state.uid;
  const body = inputNetaBody.value.trim();
  const why = inputNetaWhy.value.trim();
  let title = inputNetaTitle.value.trim();
  if (!title && body) title = body.split('\n')[0].slice(0, 30);
  if (!title) {
    showToast('何を頼むかを入力してください');
    inputNetaTitle.focus();
    return;
  }
  if (title.length > LIMITS.title || body.length > LIMITS.body || why.length > LIMITS.why) {
    showToast('文字数が多すぎます');
    return;
  }
  const pinned = inputNetaPinned.checked;
  const editing = state.editing;
  const ok = await withLock('neta-form', async () => {
    if (editing?.kind === 'routine') {
      await updateRoutine(uid, editing.id, {
        title, why, body, ai: state.formAi, active: pinned, ...(state.formSlot ? { slot: state.formSlot } : {}),
      });
    } else if (editing?.kind === 'req') {
      // 旧版で便に載せたままのものも、ネタ帳のネタに戻す
      await updateRequest(uid, editing.id, {
        title, why, body, ai: state.formAi, pinned, slot: state.formSlot, status: 'stock', date: null,
      });
    } else {
      await createRequest(uid, {
        title, why, body, ai: state.formAi, status: 'stock', slot: state.formSlot, date: null, pinned,
        savedMin: 0, rating: 0, whyMet: null, memo: '', routineId: null, netaId: null, sentAt: null, late: false,
      });
    }
  });
  if (!ok) return;
  closeNetaModal();
  showToast(editing ? '保存しました' : 'ネタ帳に入れました');
});

btnBuild.addEventListener('click', () => {
  const purpose = inputBPurpose.value.trim();
  if (!purpose) {
    showToast('目的を入力してください');
    inputBPurpose.focus();
    return;
  }
  const built = buildPrompt(purpose, inputBContext.value.trim(), inputBFormat.value.trim());
  const apply = (): void => {
    inputNetaBody.value = built.slice(0, LIMITS.body);
    if (!inputNetaTitle.value.trim()) inputNetaTitle.value = purpose.split('\n')[0].slice(0, 30);
    inputNetaBody.focus();
  };
  if (inputNetaBody.value.trim()) {
    askConfirm('依頼文を置き換えますか？', '今書いてある依頼文は、ビルダーで組み立てた文章に置き換わります。', async () => apply(), '置き換える', false);
  } else {
    apply();
  }
});

// くわしくを開いたとき、why が書いてあれば「目的」に引き継ぐ
netaMore.addEventListener('toggle', () => {
  if (netaMore.open && !inputBPurpose.value.trim() && inputNetaWhy.value.trim()) {
    inputBPurpose.value = inputNetaWhy.value.trim();
  }
});

formatChips.replaceChildren(...FORMAT_EXAMPLES.map((f) => button(f, 'chip chip--example', () => {
  const cur = inputBFormat.value.trim();
  inputBFormat.value = cur ? `${cur}、${f}` : f;
})));

// why のきっかけチップ（タップすると入力欄に入る）
document.querySelectorAll<HTMLElement>('.why-starters').forEach((wrap) => {
  const target = document.getElementById(wrap.dataset.target ?? '') as HTMLTextAreaElement | null;
  if (!target) return;
  wrap.replaceChildren(...WHY_STARTERS.map((w) => {
    const b = button(w, 'chip chip--example', () => {
      const cur = target.value.trim();
      target.value = (cur ? `${cur}、${w}` : w).slice(0, LIMITS.why);
      target.focus();
    });
    b.dataset.track = 'why-starter';
    return b;
  }));
});

btnNetaDelete.addEventListener('click', () => {
  if (state.editing) confirmDeleteNeta(state.editing, closeNetaModal);
});
$('btn-neta-close').addEventListener('click', closeNetaModal);
$('btn-neta-cancel').addEventListener('click', closeNetaModal);

// ============================================================
// あとから記録
// ============================================================
function renderRescueForm(): void {
  rescueTitle.textContent = `${shortLabelOf(state.rescueDayKey)}に記録する`;
  const sent = sentSlotsOn(state.rescueDayKey);
  renderChoice(rescueSlot, SLOTS, state.rescueSlot, (s) => `${SLOT_INFO[s].when}${sent.has(s) ? ' ✓' : ''}`,
    (s) => { state.rescueSlot = s; renderRescueForm(); }, 'segmented__btn');
}

function openRescueModal(day: string): void {
  state.rescueDayKey = day;
  const sent = sentSlotsOn(day);
  state.rescueSlot = SLOTS.find((s) => !sent.has(s)) ?? 'morning';
  inputRescueTitle.value = '';
  renderRescueForm();
  openOverlay(rescueOverlay);
}

function closeRescueModal(): void {
  closeOverlay(rescueOverlay);
}

rescueForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.uid) return;
  const uid = state.uid;
  const day = state.rescueDayKey;
  const slot = state.rescueSlot;
  const title = inputRescueTitle.value.trim() || 'AIに頼んだ';
  if (title.length > LIMITS.title) {
    showToast('文字数が多すぎます');
    return;
  }
  const ok = await withLock('rescue-form', async () => {
    await createRequest(uid, {
      title, why: '', body: '', ai: state.defaultAi, status: 'sent', slot, date: day,
      savedMin: 0, rating: 0, whyMet: null, memo: '', routineId: null, netaId: null, pinned: false,
      sentAt: Date.now(), late: true,
    });
  });
  if (!ok) return;
  closeRescueModal();
  showToast(`${shortLabelOf(day)}に1回記録しました`);
});

$('btn-rescue-close').addEventListener('click', closeRescueModal);
$('btn-rescue-cancel').addEventListener('click', closeRescueModal);

// ============================================================
// Events
// ============================================================
tabButtons.forEach((b) => {
  b.addEventListener('click', () => {
    state.tab = (b.dataset.tab as Tab) ?? 'today';
    renderAll();
    window.scrollTo({ top: 0 });
  });
});

btnFab.addEventListener('click', () => openNetaModal());
btnNetaAdd.addEventListener('click', () => openNetaModal());

btnCalPrev.addEventListener('click', () => {
  const { y, m } = state.calMonth;
  state.calMonth = m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 };
  renderRecord();
});
btnCalNext.addEventListener('click', () => {
  const { y, m } = state.calMonth;
  state.calMonth = m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 };
  renderRecord();
});

// Confirm dialog
btnConfirmCancel.addEventListener('click', () => {
  state.confirmAction = null;
  closeOverlay(confirmOverlay);
});
btnConfirmOk.addEventListener('click', async () => {
  const action = state.confirmAction;
  state.confirmAction = null;
  closeOverlay(confirmOverlay);
  if (action) await action();
});

// 背景クリック・Escで閉じる（確認ダイアログを最優先）
const overlayClosers: [HTMLElement, () => void][] = [
  [confirmOverlay, () => { state.confirmAction = null; closeOverlay(confirmOverlay); }],
  [rescueOverlay, closeRescueModal],
  [netaOverlay, closeNetaModal],
  [feedbackOverlay, () => closeOverlay(feedbackOverlay)],
];
overlayClosers.forEach(([overlay, close]) => {
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const open = overlayClosers.find(([o]) => o.classList.contains('is-open'));
  if (open) open[1]();
});

// Feedback
feedbackBtn.addEventListener('click', () => {
  openOverlay(feedbackOverlay);
  inputFeedbackMessage.focus();
});
btnFeedbackClose.addEventListener('click', () => closeOverlay(feedbackOverlay));
btnFeedbackSend.addEventListener('click', async () => {
  const message = inputFeedbackMessage.value.trim();
  if (!message) {
    showToast('メッセージを入力してください');
    return;
  }
  if (btnFeedbackSend.disabled) return;
  btnFeedbackSend.disabled = true;
  btnFeedbackSend.textContent = '送信中…';
  const ok = await submitFeedback(message);
  btnFeedbackSend.disabled = false;
  btnFeedbackSend.textContent = '送信する';
  if (ok) {
    inputFeedbackMessage.value = '';
    closeOverlay(feedbackOverlay);
    showToast('送信しました。ありがとうございます！');
  } else {
    showToast('送信に失敗しました。時間をおいて再度お試しください');
  }
});

// 開きっぱなしでも時間帯や日付の切り替わりに追従する
window.setInterval(() => {
  if (state.uid && !document.hidden) renderAll();
}, 60000);
document.addEventListener('visibilitychange', () => {
  if (state.uid && !document.hidden) renderAll();
});

// ============================================================
// Auth
// ============================================================
btnGoogleLogin.addEventListener('click', async () => {
  if (btnGoogleLogin.disabled) return;
  btnGoogleLogin.disabled = true;
  try {
    await loginWithGoogle();
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
      console.error(err);
      showToast('ログインに失敗しました。もう一度お試しください');
    }
  } finally {
    btnGoogleLogin.disabled = false;
  }
});

let loggingOut = false;
btnLogout.addEventListener('click', async () => {
  if (loggingOut) return;
  loggingOut = true;
  try {
    // この端末に前の人の通知が届き続けないよう、ログアウトの前に通知の登録を外す
    if (state.uid) await forgetPushOnLogout(db, state.uid);
    await logout();
  } catch (err) {
    console.error(err);
    showToast('ログアウトに失敗しました');
  } finally {
    loggingOut = false;
  }
});

const onLoadError = (err: Error): void => {
  console.error(err);
  showToast('データの読み込みに失敗しました。再読み込みしてください');
};

function onLogin(user: User): void {
  state.uid = user.uid;
  loginScreen.classList.add('hidden');
  appEl.classList.remove('hidden');
  userInfo.classList.remove('hidden');
  userAvatar.src = user.photoURL ?? '';
  userAvatar.classList.toggle('hidden', !user.photoURL);
  userAvatar.alt = user.displayName ?? '';
  userName.textContent = user.displayName ?? '';
  state.unsubscribes = [
    subscribeRequests(user.uid, (list) => {
      state.requests = list;
      state.loaded.requests = true;
      renderAll();
    }, onLoadError),
    subscribeRoutines(user.uid, (list) => {
      state.routines = list;
      state.loaded.routines = true;
      renderAll();
    }, onLoadError),
    mountPushPanel({
      box: pushBox,
      db,
      user,
      description: '毎晩21時ごろ、今日まだAIにゆだねていないときにお知らせします。',
      onTrack: (name) => track(name),
    }),
  ];
  renderAll();
}

function onLogout(): void {
  state.unsubscribes.forEach((u) => u());
  state.unsubscribes = [];
  state.uid = null;
  state.requests = [];
  state.routines = [];
  state.loaded = { requests: false, routines: false };
  state.suggestOffset = 0;
  [netaOverlay, rescueOverlay, confirmOverlay].forEach(closeOverlay);
  state.editing = null;
  appEl.classList.add('hidden');
  loginScreen.classList.remove('hidden');
  userInfo.classList.add('hidden');
  document.getElementById('rank-box')?.classList.add('hidden');
}

onAuthChange((user) => (user ? onLogin(user) : onLogout()));
