(function (root) {
'use strict';
var G = root.G || (typeof require !== 'undefined' ? require('./game.js') : null);
var PREFIX = 'melde-';
var CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
var CPU_NAMES = ['Mia', 'Jonas', 'Lena', 'Tom'];

function mkCode() {
  var s = '';
  for (var i = 0; i < 4; i++) s += CODE_CHARS.charAt(Math.floor(Math.random() * CODE_CHARS.length));
  return s;
}
function cleanName(n, fb) { n = String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14); return n || fb; }
function getPeer() { return root.Peer || (typeof globalThis !== 'undefined' ? globalThis.Peer : null); }
function peerOK() { return typeof getPeer() === 'function'; }

// Gastgeber: hält das Spiel, jeder Mitspieler bekommt nur seine eigene Sicht.
// opts: { name, n, offline, cb: { onLobby, onMsg, onChat, onError, onCode } }
function createHost(opts) {
  var cb = opts.cb || {};
  var H = { n: opts.n || 3, seats: [], code: null, started: false, game: null, chat: [], conns: {}, peer: null };
  H.seats.push({ name: cleanName(opts.name, 'Du'), kind: 'host' });
  function fill() {
    while (H.seats.length < H.n) H.seats.push({ name: '', kind: 'cpu' });
    H.seats.length = H.n;
    var used = H.seats.filter(function (s) { return s.kind !== 'cpu'; }).map(function (s) { return s.name.toLowerCase(); });
    var i = 0;
    H.seats.forEach(function (s) {
      if (s.kind === 'cpu') {
        while (used.indexOf(CPU_NAMES[i].toLowerCase()) >= 0) i++;
        s.name = CPU_NAMES[i]; used.push(CPU_NAMES[i].toLowerCase()); i++;
      }
    });
  }
  fill();
  function guestsCount() { return H.seats.filter(function (s) { return s.kind === 'guest'; }).length; }
  function lobbyFor(seat) {
    return { t: 'lobby', n: H.n, code: H.code, you: seat, started: H.started, seats: H.seats.map(function (s) { return { name: s.name, kind: s.kind }; }) };
  }
  function sendTo(seat, m) {
    if (seat === 0) { if (cb.onMsg) cb.onMsg(m); return; }
    var c = H.conns[seat]; if (c && c.open) { try { c.send(m); } catch (e) {} }
  }
  function broadcastLobby() {
    for (var s = 0; s < H.n; s++) if (H.seats[s].kind !== 'cpu') {
      var m = lobbyFor(s);
      if (s === 0) { if (cb.onLobby) cb.onLobby(m); } else sendTo(s, m);
    }
  }
  function addChat(seat, txt, sys) {
    txt = String(txt || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200);
    if (!txt) return;
    var m = { t: 'chat', m: { seat: seat, name: seat >= 0 ? H.seats[seat].name : '', txt: txt, sys: !!sys, ts: Date.now() } };
    H.chat.push(m.m); if (H.chat.length > 60) H.chat.shift();
    for (var s = 0; s < H.n; s++) if (H.seats[s].kind !== 'cpu') {
      if (s === 0) { if (cb.onChat) cb.onChat(m.m); } else sendTo(s, m);
    }
  }
  function onConn(conn) {
    var seat = -1;
    conn.on('data', function (d) {
      if (!d || typeof d !== 'object') return;
      if (d.t === 'hello' && seat < 0) {
        if (H.started) { try { conn.send({ t: 'rejected', why: 'Das Spiel hat schon begonnen.' }); } catch (e) {} setTimeout(function () { conn.close(); }, 300); return; }
        var free = -1;
        for (var i = 1; i < H.n; i++) if (H.seats[i].kind === 'cpu') { free = i; break; }
        if (free < 0) { try { conn.send({ t: 'rejected', why: 'Der Raum ist voll.' }); } catch (e) {} setTimeout(function () { conn.close(); }, 300); return; }
        seat = free;
        var nm = cleanName(d.name, 'Gast');
        var taken = H.seats.map(function (s) { return s.name.toLowerCase(); });
        if (taken.indexOf(nm.toLowerCase()) >= 0) nm = nm + ' 2';
        H.seats[seat] = { name: nm, kind: 'guest' }; H.conns[seat] = conn; fill();
        broadcastLobby();
        addChat(-1, nm + ' ist dem Raum beigetreten.', true);
      } else if (seat > 0) {
        if (d.t === 'act' && H.game) H.game.act(seat, d.a);
        else if (d.t === 'chat') addChat(seat, d.txt, false);
      }
    });
    conn.on('close', function () {
      if (seat < 1 || H.conns[seat] !== conn) return;
      var nm = H.seats[seat].name;
      delete H.conns[seat];
      H.seats[seat] = { name: '', kind: 'cpu' }; fill();
      if (H.started && H.game) {
        H.seats[seat].name = nm; // Name bleibt, der Computer übernimmt
        H.game.setHuman(seat, false);
        addChat(-1, nm + ' hat den Raum verlassen. Der Computer übernimmt.', true);
      } else { broadcastLobby(); addChat(-1, nm + ' hat den Raum verlassen.', true); }
    });
  }
  H.open = function () {
    if (opts.offline) { if (cb.onCode) cb.onCode(null); broadcastLobby(); return; }
    if (!peerOK()) { if (cb.onError) cb.onError('Mehrspieler ist hier nicht verfügbar (die Verbindungsbibliothek konnte nicht geladen werden).'); return; }
    var tries = 0;
    function tryOpen() {
      H.code = mkCode();
      var peer = new (getPeer())(PREFIX + H.code, { debug: 0 });
      H.peer = peer;
      peer.on('open', function () { if (cb.onCode) cb.onCode(H.code); broadcastLobby(); });
      peer.on('connection', onConn);
      peer.on('error', function (e) {
        if (e && e.type === 'unavailable-id' && tries++ < 5) { try { peer.destroy(); } catch (x) {} tryOpen(); return; }
        if (cb.onError) cb.onError('Verbindung fehlgeschlagen' + (e && e.type ? ' (' + e.type + ')' : '') + '. Mehrspieler braucht Internet und läuft nur auf der GitHub-Seite, nicht in der Vorschau.');
      });
      peer.on('disconnected', function () { try { peer.reconnect(); } catch (e) {} });
    }
    tryOpen();
  };
  H.setN = function (n) {
    if (H.started) return false;
    var humans = H.seats.filter(function (s) { return s.kind !== 'cpu'; }).length;
    if (humans > n) return false;
    var keep = H.seats.filter(function (s) { return s.kind !== 'cpu'; });
    var newConns = {}, oldSeats = H.seats;
    H.n = n; H.seats = keep; fill();
    keep.forEach(function (s, i) { if (s.kind === 'guest') { for (var k in H.conns) if (oldSeats[k] === s) newConns[i] = H.conns[k]; } });
    H.conns = newConns; broadcastLobby(); return true;
  };
  H.start = function () {
    if (H.started) return;
    H.started = true; fill();
    var names = H.seats.map(function (s) { return s.name; });
    var human = H.seats.map(function (s) { return s.kind !== 'cpu'; });
    H.game = G.createGame({ n: H.n, names: names, human: human, send: sendTo });
    broadcastLobby();
    H.game.start();
  };
  H.act = function (a) { if (H.game) H.game.act(0, a); };
  H.chatSend = function (txt) { addChat(0, txt, false); };
  H.humanCount = function () { return H.seats.filter(function (s) { return s.kind !== 'cpu'; }).length; };
  H.destroy = function () {
    if (H.game) H.game.destroy();
    try { for (var k in H.conns) H.conns[k].close(); } catch (e) {}
    try { if (H.peer) H.peer.destroy(); } catch (e) {}
  };
  return H;
}

// Mitspieler: verbindet sich mit dem Raumcode
function joinRoom(code, name, cb) {
  var J = { peer: null, conn: null };
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!peerOK()) { setTimeout(function () { cb.onError('Mehrspieler ist hier nicht verfügbar (die Verbindungsbibliothek konnte nicht geladen werden).'); }, 0); return J; }
  var opened = false;
  var timer = setTimeout(function () { if (!opened) cb.onError('Keine Verbindung zum Raum ' + code + '. Prüfe den Code und ob der Gastgeber den Raum offen hat.'); }, 15000);
  var peer = new (getPeer())({ debug: 0 });
  J.peer = peer;
  peer.on('error', function (e) {
    clearTimeout(timer);
    cb.onError(e && e.type === 'peer-unavailable' ? 'Den Raum ' + code + ' gibt es nicht (mehr).' : 'Verbindung fehlgeschlagen' + (e && e.type ? ' (' + e.type + ')' : '') + '.');
  });
  peer.on('open', function () {
    var conn = peer.connect(PREFIX + code, { reliable: true });
    J.conn = conn;
    conn.on('open', function () { opened = true; clearTimeout(timer); conn.send({ t: 'hello', name: name }); });
    conn.on('data', function (m) {
      if (!m || typeof m !== 'object') return;
      if (m.t === 'lobby') cb.onLobby(m);
      else if (m.t === 'chat') cb.onChat(m.m);
      else if (m.t === 'rejected') { cb.onError(m.why || 'Beitritt nicht möglich.'); J.leave(); }
      else cb.onMsg(m);
    });
    conn.on('close', function () { if (opened && cb.onClosed) cb.onClosed(); });
  });
  J.act = function (a) { if (J.conn && J.conn.open) J.conn.send({ t: 'act', a: a }); };
  J.chatSend = function (txt) { if (J.conn && J.conn.open) J.conn.send({ t: 'chat', txt: txt }); };
  J.leave = function () { try { if (J.conn) J.conn.close(); } catch (e) {} try { peer.destroy(); } catch (e) {} };
  return J;
}

var N = { createHost: createHost, joinRoom: joinRoom, peerOK: peerOK };
if (typeof module !== 'undefined' && module.exports) module.exports = N; else root.N = N;
})(typeof window !== 'undefined' ? window : this);
