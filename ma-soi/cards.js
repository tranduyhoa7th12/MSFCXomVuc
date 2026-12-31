'use strict';
// Luật hai game bài: Tiến lên miền Nam (4 người) và Phỏm (5 người).
// Không phụ thuộc phòng chơi, chỉ nhận danh sách id người chơi theo thứ tự ngồi.
// Lá bài là số nguyên 0..51: id >> 2 là hạng, id & 3 là chất (0 bích, 1 chuồn, 2 rô, 3 cơ).
const { randomInt } = require('crypto');

const SUITS = ['♠', '♣', '♦', '♥'];
const TL_RANKS = ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2'];
const label = id => TL_RANKS[id >> 2] + SUITS[id & 3];

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const deal = () => shuffle(Array.from({ length: 52 }, (_, i) => i));
const combos = (list, k) => {
  const out = [];
  const go = (start, cur) => {
    if (cur.length === k) { out.push([...cur]); return; }
    for (let i = start; i < list.length; i++) { cur.push(list[i]); go(i + 1, cur); cur.pop(); }
  };
  go(0, []);
  return out;
};
const asArray = x => (Array.isArray(x) ? x : x == null ? [] : [x]);
function cleanCards(payload, hand) {
  const cards = asArray(payload);
  if (!cards.length || cards.some(c => !Number.isInteger(c)) || new Set(cards).size !== cards.length) {
    throw new Error('Hãy chọn bài trước.');
  }
  if (cards.some(c => !hand.includes(c))) throw new Error('Bạn không có lá bài này.');
  return cards;
}

// =====================================================================
// Tiến lên miền Nam
// Thứ tự: 3 < 4 < ... < K < A < 2; chất: bích < chuồn < rô < cơ.
// =====================================================================
const tlRank = id => id >> 2;

// Nhận diện bộ bài: lẻ, đôi, sám, tứ quý, sảnh (>=3 lá liên tiếp), đôi thông (>=3 đôi liên tiếp). Sảnh và đôi thông không có 2.
function analyze(cards) {
  const c = [...cards].sort((a, b) => a - b);
  const n = c.length;
  if (!n || new Set(c).size !== n) return null;
  const r = c.map(tlRank);
  const high = c[n - 1];
  if (n === 1) return { type: 'single', len: 1, high };
  if (r.every(x => x === r[0])) return n <= 4 ? { type: ['pair', 'triple', 'quad'][n - 2], len: n, high } : null;
  if (r[n - 1] >= 12) return null; // sảnh và đôi thông không chứa 2
  if (n >= 3 && r.every((x, i) => i === 0 || x === r[i - 1] + 1)) return { type: 'run', len: n, high };
  if (n >= 6 && n % 2 === 0) {
    const ok = r.every((x, i) => (i % 2 === 1 ? x === r[i - 1] : i === 0 || x === r[i - 1] + 1));
    if (ok) return { type: 'pairs', len: n / 2, high };
  }
  return null;
}

// cur có đánh đè được prev không (kể cả chặt heo).
function beats(prev, cur) {
  if (!prev) return true;
  if (cur.type === prev.type && cur.len === prev.len) return cur.high > prev.high;
  const twoSingle = prev.type === 'single' && tlRank(prev.high) === 12;
  const twoPair = prev.type === 'pair' && tlRank(prev.high) === 12;
  if (cur.type === 'quad') return twoSingle || twoPair;
  if (cur.type === 'pairs' && cur.len === 3) return twoSingle;
  if (cur.type === 'pairs' && cur.len >= 4) {
    return twoSingle || twoPair || prev.type === 'quad' || (prev.type === 'pairs' && prev.len < cur.len);
  }
  return false;
}

const TL_TYPE = { single: 'lẻ', pair: 'đôi', triple: 'sám', quad: 'tứ quý', run: 'sảnh', pairs: 'đôi thông' };

class TienLen {
  // startId: người thắng ván trước (được đánh trước). Không có thì ai giữ 3♠ đánh trước và phải đánh kèm 3♠.
  constructor(ids, names, startId, opts = {}) {
    this.kind = opts.kind || 'tienlen';
    this.ids = ids;
    this.names = names;
    const size = opts.hand || 13;
    const deck = deal();
    this.hands = ids.map((_, i) => deck.slice(i * size, i * size + size).sort((a, b) => a - b));
    const known = startId != null && ids.includes(startId);
    this.turn = known ? ids.indexOf(startId) : opts.randomStart ? randomInt(ids.length) : this.hands.findIndex(h => h.includes(0));
    this.mustThree = !known && !opts.randomStart;
    this.last = null;      // { seat, cards, a }
    this.passed = new Set();
    this.played = ids.map(() => 0);
    this.over = false;
    this.result = null;
    this.turnSeconds = 45;
  }

  get turnId() { return this.ids[this.turn]; }
  seatOf(id) { return this.ids.indexOf(id); }

  act(seat, type, payload) {
    if (this.over) throw new Error('Ván đã kết thúc.');
    if (seat !== this.turn) throw new Error('Chưa đến lượt bạn.');
    const notes = [];
    if (type === 'pass') {
      if (!this.last) throw new Error('Bạn đang đánh đầu vòng, không được bỏ lượt.');
      this.passed.add(seat);
      this.advance();
      return notes;
    }
    if (type !== 'play') throw new Error('Hành động không hợp lệ.');
    const hand = this.hands[seat];
    const cards = cleanCards(payload, hand);
    const a = this.analyzeCards(cards);
    if (!a) throw new Error('Bộ bài này không hợp lệ.');
    if (this.mustThree && !cards.includes(0)) throw new Error('Ván đầu phải đánh kèm 3♠.');
    if (this.last && !this.canBeat(this.last.a, a)) {
      throw new Error(this.last.a.type === a.type ? 'Bài của bạn chưa lớn hơn bài trên bàn.' : `Bài trên bàn là ${TL_TYPE[this.last.a.type]}, bạn cần đánh cùng loại.`);
    }
    const chop = this.last && a.type !== this.last.a.type;
    if (chop) notes.push(`⚔️ ${this.names[seat]} chặt ${this.names[this.last.seat]} bằng ${TL_TYPE[a.type]}.`);
    this.hands[seat] = hand.filter(c => !cards.includes(c));
    this.played[seat]++;
    this.mustThree = false;
    const prev = this.last;
    this.last = { seat, cards: [...cards].sort((x, y) => x - y), a };
    this.afterPlay(seat, a, prev, notes);
    if (!this.hands[seat].length) this.finish(seat, notes, cards);
    else this.advance();
    return notes;
  }

  analyzeCards(cards) { return analyze(cards); }
  canBeat(prev, cur) { return beats(prev, cur); }
  afterPlay() {}

  // Sang người kế tiếp chưa bỏ lượt; vòng mới khi mọi người khác đã bỏ.
  advance() {
    let s = (this.turn + 1) % this.ids.length;
    while (this.passed.has(s)) s = (s + 1) % this.ids.length;
    if (this.last && s === this.last.seat) {
      this.last = null;
      this.passed.clear();
    }
    this.turn = s;
  }

  // Hết giờ: đánh đầu vòng thì đánh lá nhỏ nhất, còn lại bỏ lượt.
  auto() {
    const hand = this.hands[this.turn];
    return this.act(this.turn, this.last ? 'pass' : 'play', this.last ? null : [hand[0]]);
  }

  finish(winSeat, notes) {
    this.over = true;
    const deltas = {};
    const lines = [];
    let total = 0;
    this.ids.forEach((id, i) => {
      if (i === winSeat) return;
      const left = this.hands[i].length;
      const cong = this.played[i] === 0;
      const lose = left * (cong ? 2 : 1);
      total += lose;
      deltas[id] = -lose;
      lines.push(`${this.names[i]}: còn ${left} lá${cong ? ' (cóng, nhân đôi)' : ''}, -${lose}`);
    });
    deltas[this.ids[winSeat]] = total;
    this.result = { winnerId: this.ids[winSeat], deltas, lines, title: `🏆 ${this.names[winSeat]} thắng (+${total})` };
    notes.push(this.result.title);
  }

  // Mọi cách đánh hợp lệ lúc này (dùng cho kiểm thử).
  legalPlays(seat) {
    const hand = this.hands[seat];
    const out = [];
    for (let m = 1; m < 1 << hand.length; m++) {
      const cards = hand.filter((_, i) => m & (1 << i));
      const a = this.analyzeCards(cards);
      if (!a || (this.mustThree && !cards.includes(0))) continue;
      if (!this.last || this.canBeat(this.last.a, a)) out.push(cards);
    }
    return out;
  }

  viewFor(seat) {
    return {
      kind: this.kind,
      seats: this.ids.map((id, i) => ({ id, count: this.hands[i].length, passed: this.passed.has(i) })),
      hand: seat >= 0 ? this.hands[seat] : [],
      turnId: this.over ? null : this.turnId,
      last: this.last ? { by: this.ids[this.last.seat], cards: this.last.cards, type: TL_TYPE[this.last.a.type] } : null,
      canPass: !this.over && seat === this.turn && !!this.last,
      mustThree: this.mustThree,
    };
  }
}

// =====================================================================
// Sâm lốc (5 người, mỗi người 10 lá). Giống Tiến lên nhưng:
// không so chất (cùng số thì không đè được), không có đôi thông, chỉ tứ quý mới chặt được heo,
// và không được hết bài bằng quân 2 (thối 2).
// =====================================================================
class SamLoc extends TienLen {
  constructor(ids, names, startId) {
    super(ids, names, startId, { kind: 'samloc', hand: 10, randomStart: true });
    this.extra = ids.map(() => 0); // tiền chặt trả ngay giữa ván
    this.turnSeconds = 40;
  }

  analyzeCards(cards) {
    const a = analyze(cards);
    return a && a.type !== 'pairs' ? a : null;
  }

  canBeat(prev, cur) {
    if (cur.type === prev.type && cur.len === prev.len) return tlRank(cur.high) > tlRank(prev.high);
    return cur.type === 'quad' && prev.type === 'single' && tlRank(prev.high) === 12;
  }

  afterPlay(seat, a, prev, notes) {
    if (!prev || a.type !== 'quad') return;
    const heo = prev.a.type === 'single';
    const fee = heo ? 15 : 10;
    this.extra[prev.seat] -= fee;
    this.extra[seat] += fee;
    notes.push(`💰 ${this.names[prev.seat]} bị chặt ${heo ? 'heo' : 'tứ quý'}, trả ${this.names[seat]} ${fee} lá.`);
  }

  finish(winSeat, notes, cards) {
    this.over = true;
    const n = this.ids.length;
    const deltas = {};
    const lines = [];
    const thoi = cards.some(c => tlRank(c) === 12); // hết bài bằng quân 2
    if (thoi) {
      this.ids.forEach((id, i) => { deltas[id] = i === winSeat ? -10 * (n - 1) : 10; });
      lines.push(`${this.names[winSeat]} đánh quân 2 cuối cùng nên phải trả mỗi người 10 lá.`);
    } else {
      let total = 0;
      this.ids.forEach((id, i) => {
        if (i === winSeat) return;
        const left = this.hands[i].length;
        const twos = this.hands[i].filter(c => tlRank(c) === 12).length;
        const cong = this.played[i] === 0;
        const lose = (cong ? 15 : left) + 5 * twos;
        total += lose;
        deltas[id] = -lose;
        lines.push(`${this.names[i]}: ${cong ? 'cóng (15 lá)' : `còn ${left} lá`}${twos ? `, thối ${twos} quân 2 (+${5 * twos})` : ''}, -${lose}`);
      });
      deltas[this.ids[winSeat]] = total;
    }
    this.ids.forEach((id, i) => {
      if (this.extra[i]) { deltas[id] += this.extra[i]; lines.push(`${this.names[i]}: tiền chặt ${this.extra[i] > 0 ? '+' : ''}${this.extra[i]}`); }
    });
    const title = thoi ? `💥 ${this.names[winSeat]} thối 2!` : `🏆 ${this.names[winSeat]} thắng (+${deltas[this.ids[winSeat]]})`;
    this.result = { winnerId: thoi ? null : this.ids[winSeat], deltas, lines, title };
    notes.push(title);
  }
}

// =====================================================================
// Phỏm (tá lả) - hiện chưa dùng trong phòng chơi, giữ lại để bật lại khi cần

// A thấp nhất (A=1 điểm ... K=13 điểm). Phỏm là 3-4 lá cùng hạng hoặc >=3 lá liên tiếp cùng chất (A chỉ đứng đầu: A-2-3).
// =====================================================================
const HAND = 9;        // số lá mỗi người, người đánh đầu có 10
const MAX_EAT = 3;     // mỗi người ăn tối đa 3 lá
const MAX_DISCARD = 4; // mỗi người đánh tối đa 4 lá thì hạ bài
const pRank = id => ((id >> 2) + 2) % 13; // A=0, 2=1, ..., K=12
const pVal = id => pRank(id) + 1;
const pSort = (a, b) => pRank(a) - pRank(b) || (a & 3) - (b & 3);

function isMeld(cards) {
  const n = cards.length;
  if (n < 3 || new Set(cards).size !== n) return false;
  const r = cards.map(pRank);
  if (r.every(x => x === r[0])) return n <= 4;
  if (cards.every(c => (c & 3) === (cards[0] & 3))) {
    const s = [...r].sort((a, b) => a - b);
    return s.every((x, i) => i === 0 || x === s[i - 1] + 1);
  }
  return false;
}

// Tất cả phỏm có thể tạo từ một nhóm bài.
function candidateMelds(hand) {
  const out = [];
  const byRank = {};
  const bySuit = {};
  for (const c of hand) {
    (byRank[pRank(c)] ||= []).push(c);
    (bySuit[c & 3] ||= []).push(c);
  }
  for (const group of Object.values(byRank)) {
    if (group.length >= 3) out.push(...combos(group, 3));
    if (group.length === 4) out.push([...group]);
  }
  for (const group of Object.values(bySuit)) {
    const s = [...group].sort(pSort);
    for (let i = 0; i < s.length; i++) {
      for (let j = i + 2; j < s.length; j++) {
        const seg = s.slice(i, j + 1);
        if (isMeld(seg)) out.push(seg);
        else break;
      }
    }
  }
  return out;
}

// Cách xếp phỏm cho ít điểm rác nhất.
function bestArrangement(hand) {
  const melds = candidateMelds(hand);
  const go = remaining => {
    if (!remaining.length) return { left: 0, melds: [], rest: [] };
    const c = remaining[0];
    const rest = remaining.slice(1);
    const skip = go(rest);
    let best = { left: skip.left + pVal(c), melds: skip.melds, rest: [c, ...skip.rest] };
    for (const m of melds) {
      if (!m.includes(c) || !m.every(x => remaining.includes(x))) continue;
      const sub = go(remaining.filter(x => !m.includes(x)));
      if (sub.left < best.left) best = { left: sub.left, melds: [m, ...sub.melds], rest: sub.rest };
    }
    return best;
  };
  return go([...hand].sort(pSort));
}

class Phom {
  constructor(ids, names, firstId) {
    this.kind = 'phom';
    this.ids = ids;
    this.names = names;
    const n = ids.length;
    const deck = deal();
    this.hands = ids.map((_, i) => deck.slice(i * HAND, i * HAND + HAND));
    this.turn = firstId != null && ids.includes(firstId) ? ids.indexOf(firstId) : randomInt(n);
    this.hands[this.turn].push(deck[n * HAND]);
    this.deck = deck.slice(n * HAND + 1);
    this.stage = 'discard'; // người đi đầu có 10 lá, đánh luôn
    this.laid = ids.map(() => []);       // phỏm đã ăn, mở sẵn
    this.discards = ids.map(() => []);   // { card, eaten }
    this.eaten = ids.map(() => 0);
    this.last = null;                    // { seat, card } lá vừa đánh, người kế tiếp được ăn
    this.over = false;
    this.result = null;
    this.turnSeconds = 40;
    this.hands.forEach(h => h.sort(pSort));
  }

  get turnId() { return this.ids[this.turn]; }
  seatOf(id) { return this.ids.indexOf(id); }
  prevSeat(seat) { return (seat - 1 + this.ids.length) % this.ids.length; }

  eatOptions(seat) {
    if (this.stage !== 'draw' || !this.last || this.last.seat !== this.prevSeat(seat) || this.eaten[seat] >= MAX_EAT) return [];
    const hand = this.hands[seat];
    const out = [];
    for (let k = 2; k <= 4; k++) for (const c of combos(hand, k)) if (isMeld([...c, this.last.card])) out.push(c);
    return out;
  }

  canWin(seat) {
    return this.stage === 'discard' && bestArrangement(this.hands[seat]).left === 0;
  }

  act(seat, type, payload) {
    if (this.over) throw new Error('Ván đã kết thúc.');
    if (seat !== this.turn) throw new Error('Chưa đến lượt bạn.');
    const name = this.names[seat];
    const hand = this.hands[seat];
    const notes = [];
    if (type === 'draw') {
      if (this.stage !== 'draw') throw new Error('Bạn đã bốc rồi, hãy đánh một lá.');
      hand.push(this.deck.pop());
      hand.sort(pSort);
      this.last = null;
      this.stage = 'discard';
    } else if (type === 'eat') {
      if (this.stage !== 'draw') throw new Error('Bạn đã bốc rồi, hãy đánh một lá.');
      if (this.eaten[seat] >= MAX_EAT) throw new Error(`Mỗi người chỉ ăn tối đa ${MAX_EAT} lá.`);
      if (!this.last || this.last.seat !== this.prevSeat(seat)) throw new Error('Không có lá nào để ăn.');
      const options = this.eatOptions(seat);
      if (!options.length) throw new Error('Bạn không có phỏm nào với lá này.');
      let use = options[0];
      if (asArray(payload).length) {
        use = cleanCards(payload, hand);
        if (!isMeld([...use, this.last.card])) throw new Error('Các lá bạn chọn không tạo thành phỏm với lá này.');
      }
      const meld = [...use, this.last.card].sort(pSort);
      this.hands[seat] = hand.filter(c => !use.includes(c));
      this.laid[seat].push(meld);
      this.discards[this.last.seat].find(d => d.card === this.last.card).eaten = true;
      this.eaten[seat]++;
      notes.push(`🍽️ ${name} ăn ${label(this.last.card)} của ${this.names[this.last.seat]} (${this.eaten[seat]}/${MAX_EAT}).`);
      this.last = null;
      this.stage = 'discard';
    } else if (type === 'discard') {
      if (this.stage !== 'discard') throw new Error('Hãy bốc hoặc ăn một lá trước.');
      const [card] = cleanCards(payload, hand);
      this.hands[seat] = hand.filter(c => c !== card);
      this.discards[seat].push({ card, eaten: false });
      this.last = { seat, card };
      this.turn = (seat + 1) % this.ids.length;
      this.stage = 'draw';
      const full = this.discards.every(d => d.length >= MAX_DISCARD);
      if (!this.deck.length || full) this.showdown(notes, !this.deck.length ? 'Hết bài nọc, hạ bài.' : 'Mọi người đã đánh đủ lá, hạ bài.');
    } else if (type === 'win') {
      if (!this.canWin(seat)) throw new Error('Bài của bạn chưa ù được (cần xếp hết thành phỏm).');
      this.win(seat, notes);
    } else {
      throw new Error('Hành động không hợp lệ.');
    }
    return notes;
  }

  win(seat, notes) {
    this.over = true;
    const n = this.ids.length;
    const deltas = {};
    this.ids.forEach((id, i) => { deltas[id] = i === seat ? 2 * (n - 1) : -2; });
    this.result = {
      winnerId: this.ids[seat], deltas, title: `🎉 ${this.names[seat]} ù! (+${deltas[this.ids[seat]]})`,
      lines: ['Mỗi người còn lại bị trừ 2 điểm.'], hands: this.revealHands(),
    };
    notes.push(this.result.title);
  }

  revealHands() {
    return this.ids.map((id, i) => {
      const arr = bestArrangement(this.hands[i]);
      return { id, melds: [...this.laid[i], ...arr.melds], rest: arr.rest, left: arr.left };
    });
  }

  showdown(notes, why) {
    this.over = true;
    const n = this.ids.length;
    const hands = this.revealHands();
    notes.push(`🃏 ${why}`);
    const order = hands.map((h, i) => ({ i, left: h.left })).sort((a, b) => a.left - b.left || a.i - b.i);
    const deltas = {};
    const lines = [];
    let r = 0;
    while (r < n) {
      let e = r;
      while (e + 1 < n && order[e + 1].left === order[r].left) e++;
      let sum = 0;
      for (let k = r; k <= e; k++) sum += n - 1 - 2 * k;
      const share = sum / (e - r + 1);
      for (let k = r; k <= e; k++) {
        deltas[this.ids[order[k].i]] = share;
        lines.push(`${this.names[order[k].i]}: ${order[k].left} điểm rác, ${share > 0 ? '+' : ''}${share}`);
      }
      r = e + 1;
    }
    const winner = order[0];
    this.result = { winnerId: this.ids[winner.i], deltas, lines, hands, title: `🏆 ${this.names[winner.i]} ít điểm nhất (${winner.left})` };
    notes.push(this.result.title);
  }

  // Hết giờ: chưa bốc thì bốc; đã bốc thì ù nếu được, không thì đánh lá bỏ đi đỡ thiệt nhất.
  auto() {
    const seat = this.turn;
    if (this.stage === 'draw') return this.act(seat, 'draw');
    if (this.canWin(seat)) return this.act(seat, 'win');
    const hand = this.hands[seat];
    let pick = hand[0];
    let key = [Infinity, 0];
    for (const c of hand) {
      const left = bestArrangement(hand.filter(x => x !== c)).left;
      if (left < key[0] || (left === key[0] && pVal(c) > key[1])) { key = [left, pVal(c)]; pick = c; }
    }
    return this.act(seat, 'discard', [pick]);
  }

  // Mọi hành động hợp lệ lúc này (dùng cho kiểm thử).
  legalActions(seat) {
    if (seat !== this.turn || this.over) return [];
    if (this.stage === 'draw') {
      const out = [{ type: 'draw' }];
      if (this.eatOptions(seat).length) out.push({ type: 'eat' });
      return out;
    }
    const out = this.hands[seat].map(c => ({ type: 'discard', payload: [c] }));
    if (this.canWin(seat)) out.push({ type: 'win' });
    return out;
  }

  viewFor(seat) {
    const mine = seat >= 0 ? this.hands[seat] : [];
    const arr = mine.length ? bestArrangement(mine) : { melds: [], rest: [] };
    const myTurn = seat === this.turn && !this.over;
    return {
      kind: 'phom',
      seats: this.ids.map((id, i) => ({
        id, count: this.hands[i].length, laid: this.laid[i], discards: this.discards[i], eaten: this.eaten[i],
      })),
      hand: mine,
      groups: arr.melds,
      rest: arr.rest,
      deckCount: this.deck.length,
      turnId: this.over ? null : this.turnId,
      stage: this.stage,
      last: this.last ? { by: this.ids[this.last.seat], card: this.last.card } : null,
      canEat: myTurn && this.eatOptions(seat).length > 0,
      canWin: myTurn && this.canWin(seat),
      maxEat: MAX_EAT,
    };
  }
}

module.exports = { TienLen, SamLoc, Phom, analyze, beats, isMeld, bestArrangement, candidateMelds, label, pVal };
