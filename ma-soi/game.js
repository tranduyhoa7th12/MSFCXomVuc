'use strict';
// Toàn bộ luật chơi. Muốn đổi thời gian hoặc số vai thì sửa ở phần đầu file.
const { randomInt, randomUUID } = require('crypto');

const SPEED = Number(process.env.SPEED) || 1; // SPEED=10 để chạy nhanh khi test
const SECONDS = { night: 45, witch: 30, day: 150, vote: 45, hunter: 25 };
const MIN_PLAYERS = 6;
const MAX_PLAYERS = 10;

const ROLE_SETS = {
  6: ['wolf', 'seer', 'guard', 'witch', 'hunter', 'villager'],
  7: ['wolf', 'wolf', 'seer', 'guard', 'witch', 'hunter', 'villager'],
  8: ['wolf', 'wolf', 'seer', 'guard', 'witch', 'hunter', 'villager', 'villager'],
  9: ['wolf', 'wolf', 'seer', 'guard', 'guard', 'witch', 'hunter', 'villager', 'villager'],
  10: ['wolf', 'wolf', 'seer', 'guard', 'guard', 'witch', 'hunter', 'villager', 'villager', 'villager'],
};
const ROLE_NAMES = {
  wolf: 'Ma Sói', seer: 'Tiên tri', guard: 'Bảo vệ',
  witch: 'Phù thủy', hunter: 'Thợ săn', villager: 'Dân làng',
};

const AVATARS = ['🐶', '🐱', '🦊', '🐼', '🐸', '🐵', '🐯', '🐰', '🐻', '🐨', '🦁', '🐮'];

// Chỉ nhận biểu tượng có sẵn hoặc ảnh JPEG nhỏ do trình duyệt đã thu nhỏ.
function cleanAvatar(a) {
  if (AVATARS.includes(a)) return a;
  if (typeof a === 'string' && a.length <= 12000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(a)) return a;
  return AVATARS[randomInt(AVATARS.length)];
}

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

class Room {
  constructor(code, onChange) {
    this.code = code;
    this.onChange = onChange;
    this.players = [];
    this.hostId = null;
    this.messages = [];
    this.msgSeq = 0;
    this.gameNo = 0;
    this.timer = null;
    this.resetGame();
  }

  resetGame() {
    clearTimeout(this.timer);
    this.phase = 'lobby';
    this.day = 0;
    this.deadline = null;
    this.winner = null;
    this.history = []; // diễn biến ván, chỉ gửi khi đã kết thúc
    this.finalRoles = [];
    this.night = {};
    this.votes = {};
    this.ready = new Set();
    this.lastGuarded = {}; // id Bảo vệ -> người đã bảo vệ đêm trước
    this.potions = { heal: true, poison: true };
    this.hunterId = null;
    this.afterHunter = null;
    for (const p of this.players) { p.role = null; p.alive = true; }
  }

  get(id) { return this.players.find(p => p.id === id); }
  alive() { return this.players.filter(p => p.alive); }
  aliveRole(role) { return this.alive().find(p => p.role === role); }
  wolves() { return this.alive().filter(p => p.role === 'wolf'); }
  names(ids) { return ids.map(id => this.get(id).name).join(', '); }

  record(line) { this.history.at(-1)?.lines.push(line); }
  section(title) { this.history.push({ title, lines: [] }); }

  // ---------- Người chơi ----------
  addPlayer(name, avatar) {
    if (this.phase !== 'lobby') throw new Error('Phòng đang chơi, hãy đợi ván sau.');
    if (this.players.length >= MAX_PLAYERS) throw new Error('Phòng đã đủ người.');
    if (this.players.some(p => p.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('Tên này đã có người dùng.');
    }
    const p = { id: randomUUID().slice(0, 8), token: randomUUID(), name, avatar: cleanAvatar(avatar), role: null, alive: true, online: false };
    this.players.push(p);
    this.hostId ||= p.id;
    this.system(`${name} đã vào phòng.`);
    return p;
  }

  removePlayer(id) {
    if (!['lobby', 'over'].includes(this.phase)) return;
    const p = this.get(id);
    if (!p) return;
    this.players = this.players.filter(x => x !== p);
    if (this.hostId === id) this.hostId = this.players[0]?.id ?? null;
    this.system(`${p.name} đã rời phòng.`);
  }

  // ---------- Chat ----------
  // to: 'all' | 'wolf' | 'dead' | id của một người (tin riêng)
  push(to, from, text) {
    this.messages.push({ n: ++this.msgSeq, to, from, text });
    if (this.messages.length > 300) this.messages.shift();
  }
  system(text, to = 'all') { this.push(to, null, text); }

  // Thợ săn chưa bắn thì chưa được vào kênh người chết (tránh bị mách nước).
  isGhost(p) {
    return !['lobby', 'over'].includes(this.phase) && !p.alive && p.id !== this.hunterId;
  }

  canSee(p, m) {
    if (m.to === 'all') return true;
    if (m.to === 'wolf') return p.role === 'wolf';
    if (m.to === 'dead') return this.phase === 'over' || this.isGhost(p);
    return m.to === p.id;
  }

  chatChannel(p) {
    if (this.phase === 'lobby' || this.phase === 'over') return 'all';
    if (this.isGhost(p)) return 'dead';
    if (!p.alive) return null;
    if (this.phase === 'day' || this.phase === 'vote') return 'all';
    return p.role === 'wolf' ? 'wolf' : null;
  }

  chat(p, text) {
    const channel = this.chatChannel(p);
    if (!channel) throw new Error('Lúc này bạn không được nói.');
    this.push(channel, p.name, text);
  }

  // ---------- Vòng chơi ----------
  setPhase(phase, onTimeout, seconds = SECONDS[phase]) {
    clearTimeout(this.timer);
    this.phase = phase;
    const ms = (seconds * 1000) / SPEED;
    this.deadline = Date.now() + ms;
    this.timer = setTimeout(() => { onTimeout.call(this); this.onChange(); }, ms);
  }

  start() {
    this.players = this.players.filter(p => p.online);
    const n = this.players.length;
    if (n < MIN_PLAYERS) throw new Error(`Cần ít nhất ${MIN_PLAYERS} người đang online.`);
    this.resetGame();
    this.gameNo++;
    this.messages = [];
    const roles = shuffle(ROLE_SETS[n]);
    this.players.forEach((p, i) => { p.role = roles[i]; });
    this.system(`Ván mới: ${n} người, trong đó có ${roles.filter(r => r === 'wolf').length} Ma Sói.`);
    for (const p of this.players) this.system(`Vai của bạn: ${ROLE_NAMES[p.role]}.`, p.id);
    this.startNight();
  }

  startNight() {
    this.day++;
    this.night = { guards: {}, wolf: {}, seerDone: false, heal: false, poison: null };
    this.section(`Đêm ${this.day}`);
    this.system(`🌙 Đêm ${this.day}. Cả làng đi ngủ.`);
    this.setPhase('night', this.startWitch);
  }

  checkNightDone() {
    const wolvesDone = this.wolves().every(w => this.night.wolf[w.id]);
    const guardDone = this.alive().every(p => p.role !== 'guard' || this.night.guards[p.id]);
    const seerDone = !this.aliveRole('seer') || this.night.seerDone;
    if (wolvesDone && guardDone && seerDone) this.startWitch();
  }

  startWitch() {
    // Phiếu cắn nhiều nhất; hòa thì chọn ngẫu nhiên trong số đó.
    const top = this.topTargets(this.night.wolf);
    this.night.victim = top.length ? top[randomInt(top.length)] : null;
    this.lastGuarded = { ...this.night.guards };
    for (const [g, t] of Object.entries(this.night.guards)) this.record(`Bảo vệ ${this.get(g).name} che ${this.get(t).name}`);
    this.record(this.night.victim ? `Sói cắn ${this.get(this.night.victim).name}` : 'Sói không cắn ai');

    const witch = this.aliveRole('witch');
    const canAct = witch && (this.potions.heal || this.potions.poison);
    // Phù thủy đã chết/hết thuốc vẫn chờ một lúc để không bị lộ.
    this.setPhase('witch', this.endNight, canAct ? SECONDS.witch : 6 + randomInt(7));
  }

  endNight() {
    const { victim, guards, heal, poison } = this.night;
    const dead = new Set();
    if (victim && !Object.values(guards).includes(victim) && !heal) dead.add(victim);
    if (poison) dead.add(poison);
    const ids = shuffle([...dead]);
    for (const id of ids) this.get(id).alive = false;
    this.record(ids.length ? `Chết: ${this.names(ids)}` : 'Không ai chết');
    this.system(ids.length ? `☀️ Trời sáng. Đêm qua đã chết: ${this.names(ids)}.` : '☀️ Trời sáng. Đêm qua không ai chết.');
    this.afterDeaths(ids, poison, this.startDay);
  }

  // Xử lý Thợ săn trước, rồi mới xét thắng thua.
  afterDeaths(ids, poisonedId, next) {
    const hunter = ids.map(id => this.get(id)).find(p => p.role === 'hunter' && p.id !== poisonedId);
    if (hunter && this.alive().length) {
      this.hunterId = hunter.id;
      this.afterHunter = next;
      this.system(`🏹 ${hunter.name} là Thợ săn và được bắn một người.`);
      this.setPhase('hunter', () => this.shoot(null));
      return;
    }
    if (!this.checkWin()) next.call(this);
  }

  shoot(targetId) {
    const hunter = this.get(this.hunterId);
    this.hunterId = null;
    if (targetId) {
      this.get(targetId).alive = false;
      this.record(`Thợ săn ${hunter.name} bắn ${this.get(targetId).name}`);
      this.system(`💥 ${hunter.name} đã bắn ${this.get(targetId).name}.`);
    } else {
      this.record(`Thợ săn ${hunter.name} không bắn ai`);
      this.system(`${hunter.name} không bắn ai.`);
    }
    if (!this.checkWin()) this.afterHunter.call(this);
  }

  startDay() {
    this.ready = new Set();
    this.section(`Ngày ${this.day}`);
    this.system(`Ngày ${this.day}: mọi người thảo luận.`);
    this.setPhase('day', this.startVote);
  }

  startVote() {
    this.votes = {};
    this.system('🗳️ Bắt đầu bỏ phiếu treo cổ.');
    this.setPhase('vote', this.endVote);
  }

  topTargets(votes) {
    const count = {};
    for (const t of Object.values(votes)) count[t] = (count[t] || 0) + 1;
    const max = Math.max(0, ...Object.values(count));
    return Object.keys(count).filter(t => count[t] === max);
  }

  endVote() {
    const lines = Object.entries(this.votes)
      .map(([v, t]) => `${this.get(v).name} → ${t === 'skip' ? 'bỏ qua' : this.get(t).name}`);
    if (lines.length) this.system(`Phiếu: ${lines.join('; ')}.`);
    const top = this.topTargets(this.votes);
    if (top.length !== 1 || top[0] === 'skip') {
      this.record('Không ai bị treo cổ');
      this.system('Không ai bị treo cổ.');
      this.startNight();
      return;
    }
    this.get(top[0]).alive = false;
    const count = Object.values(this.votes).filter(t => t === top[0]).length;
    this.record(`Treo cổ ${this.get(top[0]).name} (${count} phiếu)`);
    this.system(`⚰️ ${this.get(top[0]).name} bị treo cổ.`);
    this.afterDeaths([top[0]], null, this.startNight);
  }

  checkWin() {
    const wolves = this.wolves().length;
    const others = this.alive().length - wolves;
    if (wolves > 0 && wolves < others) return false;
    this.winner = wolves === 0 ? 'village' : 'wolf';
    clearTimeout(this.timer);
    this.phase = 'over';
    this.deadline = null;
    this.hunterId = null;
    this.finalRoles = this.players.map(p => ({ name: p.name, role: ROLE_NAMES[p.role] }));
    this.system(this.winner === 'village' ? '🎉 Dân làng chiến thắng!' : '🐺 Ma Sói chiến thắng!');
    this.system(`Vai: ${this.players.map(p => `${p.name} (${ROLE_NAMES[p.role]})`).join(', ')}.`);
    return true;
  }

  // ---------- Hành động từ người chơi ----------
  // Danh sách hành động hợp lệ lúc này; dùng cho cả giao diện lẫn kiểm tra phía máy chủ.
  actions(p) {
    const ids = list => list.map(x => x.id);
    const alive = this.alive();
    const others = alive.filter(x => x !== p);
    if (this.phase === 'hunter') {
      return p.id === this.hunterId ? [{ type: 'shoot', label: 'Bắn', targets: ids(alive), skip: 'Không bắn' }] : [];
    }
    if (!p.alive) return [];
    if (this.phase === 'vote') {
      return [{ type: 'vote', label: 'Bỏ phiếu', targets: ids(others), skip: 'Bỏ qua', chosen: this.votes[p.id] }];
    }
    if (this.phase === 'day') {
      return this.ready.has(p.id) ? [] : [{ type: 'ready', label: 'Sẵn sàng bỏ phiếu' }];
    }
    if (this.phase === 'night') {
      if (p.role === 'wolf') {
        return [{ type: 'bite', label: 'Cắn', targets: ids(alive.filter(x => x.role !== 'wolf')), chosen: this.night.wolf[p.id] }];
      }
      if (p.role === 'guard' && !this.night.guards[p.id]) {
        return [{ type: 'guard', label: 'Bảo vệ', targets: ids(alive.filter(x => x.id !== this.lastGuarded[p.id])) }];
      }
      if (p.role === 'seer' && !this.night.seerDone) {
        return [{ type: 'see', label: 'Soi', targets: ids(others) }];
      }
    }
    if (this.phase === 'witch' && p.role === 'witch' && !this.night.witchDone) {
      const list = [];
      if (this.potions.heal && this.night.victim) list.push({ type: 'heal', label: `Cứu ${this.get(this.night.victim).name}` });
      if (this.potions.poison) list.push({ type: 'poison', label: 'Đầu độc', targets: ids(others) });
      if (this.potions.heal || this.potions.poison) list.push({ type: 'witchDone', label: 'Xong' });
      return list;
    }
    return [];
  }

  act(p, type, target) {
    const a = this.actions(p).find(x => x.type === type);
    if (!a) throw new Error('Hành động không hợp lệ.');
    if (a.targets && !a.targets.includes(target) && !(a.skip && target === 'skip')) {
      throw new Error('Mục tiêu không hợp lệ.');
    }
    switch (type) {
      case 'shoot':
        this.shoot(target === 'skip' ? null : target);
        break;
      case 'vote':
        this.votes[p.id] = target;
        if (this.alive().every(x => this.votes[x.id])) this.endVote();
        break;
      case 'ready':
        this.ready.add(p.id);
        if (this.alive().every(x => this.ready.has(x.id))) this.startVote();
        break;
      case 'bite':
        this.night.wolf[p.id] = target;
        this.system(`${p.name} muốn cắn ${this.get(target).name}.`, 'wolf');
        this.checkNightDone();
        break;
      case 'guard':
        this.night.guards[p.id] = target;
        this.system(`Đêm nay bạn bảo vệ ${this.get(target).name}.`, p.id);
        this.checkNightDone();
        break;
      case 'see': {
        this.night.seerDone = true;
        const isWolf = this.get(target).role === 'wolf';
        this.record(`Tiên tri soi ${this.get(target).name}: ${isWolf ? 'là Sói' : 'không phải Sói'}`);
        this.system(`🔮 ${this.get(target).name} ${isWolf ? 'LÀ Ma Sói' : 'không phải Ma Sói'}.`, p.id);
        this.checkNightDone();
        break;
      }
      case 'heal':
        this.potions.heal = false;
        this.night.heal = true;
        this.record(`Phù thủy cứu ${this.get(this.night.victim).name}`);
        this.system('Bạn đã dùng thuốc cứu.', p.id);
        break;
      case 'poison':
        this.potions.poison = false;
        this.night.poison = target;
        this.record(`Phù thủy đầu độc ${this.get(target).name}`);
        this.system(`Bạn đã đầu độc ${this.get(target).name}.`, p.id);
        break;
      case 'witchDone':
        this.night.witchDone = true;
        this.endNight();
        break;
    }
  }

  // Chỉ gửi cho mỗi người đúng những gì họ được biết.
  viewFor(p) {
    const over = this.phase === 'over';
    return {
      code: this.code,
      phase: this.phase,
      day: this.day,
      secondsLeft: this.deadline && !(this.phase === 'witch' && !this.actions(p).length) ? Math.max(0, Math.round((this.deadline - Date.now()) / 1000)) : null,
      winner: this.winner,
      gameNo: this.gameNo,
      summary: over ? { history: this.history, roles: this.finalRoles } : null,
      minPlayers: MIN_PLAYERS,
      you: { id: p.id, role: p.role && ROLE_NAMES[p.role], alive: p.alive, host: p.id === this.hostId, channel: this.chatChannel(p) },
      players: this.players.map(x => ({
        id: x.id,
        name: x.name,
        avatar: x.avatar,
        alive: x.alive,
        online: x.online,
        host: x.id === this.hostId,
        role: x.role && (over || x === p || (p.role === 'wolf' && x.role === 'wolf')) ? ROLE_NAMES[x.role] : null,
        votes: this.phase === 'vote' ? Object.values(this.votes).filter(t => t === x.id).length : 0,
      })),
      actions: this.actions(p),
      messages: this.messages.filter(m => this.canSee(p, m)).map(m => ({
        n: m.n, from: m.from, text: m.text,
        kind: m.to === 'all' ? (m.from ? 'all' : 'system') : m.to === 'wolf' ? 'wolf' : m.to === 'dead' ? 'dead' : 'private',
      })),
    };
  }
}

module.exports = { Room };
