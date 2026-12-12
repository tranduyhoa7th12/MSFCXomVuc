'use strict';
// Máy chủ HTTP thuần Node (không cần npm install).
// Trình duyệt nhận dữ liệu qua Server-Sent Events và gửi hành động bằng POST.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { randomInt } = require('crypto');
const { Room } = require('./game');

const PORT = process.env.PORT || 3000;
const INDEX = path.join(__dirname, 'public', 'index.html');
const MAX_ROOMS = 200;

const rooms = new Map();    // mã phòng -> Room
const sessions = new Map(); // token -> { room, id }
const streams = new Map();  // token -> response SSE
const leaveTimers = new Map();

function send(token) {
  const s = sessions.get(token);
  const res = streams.get(token);
  const p = s && s.room.get(s.id);
  if (res && p) res.write(`data: ${JSON.stringify(s.room.viewFor(p))}\n\n`);
}

function broadcast(room) {
  for (const p of room.players) send(p.token);
}

function newRoom() {
  if (rooms.size >= MAX_ROOMS) throw new Error('Máy chủ đã đầy phòng.');
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do code = Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join('');
  while (rooms.has(code));
  const room = new Room(code, () => broadcast(room));
  room.emptySince = Date.now();
  rooms.set(code, room);
  return room;
}

function join({ name, code, avatar }) {
  name = String(name || '').trim().slice(0, 16);
  code = String(code || '').trim().toUpperCase();
  if (!name) throw new Error('Hãy nhập tên.');
  const room = code ? rooms.get(code) : newRoom();
  if (!room) throw new Error('Không tìm thấy phòng.');
  const p = room.addPlayer(name, avatar);
  sessions.set(p.token, { room, id: p.id });
  broadcast(room);
  return { token: p.token };
}

function command({ token, type, target, text }) {
  const s = sessions.get(token);
  const p = s && s.room.get(s.id);
  if (!p) throw new Error('Phiên đã hết hạn.');
  const { room } = s;
  const isHost = room.hostId === p.id;

  if (type === 'chat') {
    const clean = String(text || '').trim().slice(0, 300);
    if (!clean) return {};
    if (Date.now() - (p.lastChat || 0) < 400) throw new Error('Bạn gửi quá nhanh.');
    p.lastChat = Date.now();
    room.chat(p, clean);
  } else if (type === 'start') {
    if (!isHost || room.phase !== 'lobby') throw new Error('Chỉ chủ phòng được bắt đầu.');
    room.start();
  } else if (type === 'again') {
    if (!isHost || room.phase !== 'over') throw new Error('Chỉ chủ phòng được mở ván mới.');
    room.resetGame();
    room.messages = [];
  } else if (type === 'kick') {
    const other = room.get(target);
    if (!other || !room.canKick(p, other)) throw new Error('Không thể kick người này.');
    const res = streams.get(other.token);
    streams.delete(other.token);
    res?.end('data: {"kicked":true}\n\n');
    clearTimeout(leaveTimers.get(other.token));
    sessions.delete(other.token);
    other.online = false;
    room.kick(other);
  } else if (type === 'leave') {
    if (!['lobby', 'over'].includes(room.phase)) throw new Error('Không thể rời khi đang chơi.');
    room.removePlayer(p.id);
    sessions.delete(token);
  } else {
    room.act(p, type, target);
  }
  broadcast(room);
  return {};
}

function events(req, res, token) {
  const s = sessions.get(token);
  const p = s && s.room.get(s.id);
  if (!p) { res.writeHead(404).end(); return; }
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  });
  streams.get(token)?.end();
  streams.set(token, res);
  clearTimeout(leaveTimers.get(token));
  p.online = true;
  p.offlineAt = null;
  broadcast(s.room);

  req.on('close', () => {
    if (streams.get(token) !== res) return; // đã có kết nối mới thay thế
    streams.delete(token);
    p.online = false;
    p.offlineAt = Date.now();
    broadcast(s.room);
    // Ở phòng chờ, mất kết nối quá 30 giây thì xóa khỏi phòng.
    leaveTimers.set(token, setTimeout(() => {
      if (s.room.phase !== 'lobby') return;
      s.room.removePlayer(p.id);
      sessions.delete(token);
      broadcast(s.room);
    }, 30000));
  });
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 16000) { reject(new Error('Dữ liệu quá lớn.')); req.destroy(); }
    });
    req.on('end', () => {
      try { resolve(JSON.parse(body) || {}); } catch { reject(new Error('Dữ liệu không hợp lệ.')); }
    });
  });
}

const server = http.createServer(async (req, res) => {
  const [route, query] = req.url.split('?');
  if (req.method === 'GET' && route === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    fs.createReadStream(INDEX).pipe(res);
  } else if (req.method === 'GET' && route === '/events') {
    events(req, res, new URLSearchParams(query).get('token'));
  } else if (req.method === 'POST' && (route === '/join' || route === '/cmd')) {
    let status = 200;
    let out;
    try {
      const data = await readJson(req);
      out = route === '/join' ? join(data) : command(data);
    } catch (e) {
      status = 400;
      out = { error: e.message };
    }
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(out));
  } else {
    res.writeHead(404).end();
  }
});

// Chủ phòng mất kết nối quá 30 giây thì chuyển quyền.
setInterval(() => {
  for (const room of rooms.values()) {
    const host = room.get(room.hostId);
    if (host && !host.online && Date.now() - (host.offlineAt || 0) > 30000 && room.passHost()) broadcast(room);
  }
}, 5000);

// Giữ kết nối SSE sống và dọn phòng không còn ai trong 10 phút.
setInterval(() => {
  for (const res of streams.values()) res.write(': ping\n\n');
  for (const [code, room] of rooms) {
    if (room.players.some(p => p.online)) { room.emptySince = Date.now(); continue; }
    if (Date.now() - room.emptySince > 600000) {
      clearTimeout(room.timer);
      for (const p of room.players) sessions.delete(p.token);
      rooms.delete(code);
    }
  }
}, 20000);

server.listen(PORT, () => console.log(`Ma Sói đang chạy tại http://localhost:${PORT}`));
