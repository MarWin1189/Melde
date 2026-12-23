(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var SYM = E.SUIT_SYM, SN = E.SUIT_NAME;
var S = { mode: 'none', H: null, J: null, v: null, lobby: null, sel: [], order: [], pk: '', sound: true, chat: [], unread: 0, multi: false, name: '', sent: false, preEnd: 0, lobbyOpen: false, chatOpen: false };
var layout = { step: 0, off: 0, n: 0 };

function store(k, val) { try { if (val === undefined) return localStorage.getItem(k); localStorage.setItem(k, val); } catch (e) {} return null; }
function isRed(s) { return s === 'H' || s === 'R'; }
function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function V() { return S.v; }
function send(a) { if (S.mode === 'host') S.H.act(a); else if (S.mode === 'guest') S.J.act(a); }

// ---------- Ton ----------
var AC = null, wavUrl = null, pool = [], poolI = 0;
function audio() {
  try {
    if (!AC) { var C = window.AudioContext || window.webkitAudioContext; if (C) AC = new C(); }
    if (AC && AC.state !== 'running') AC.resume();
  } catch (e) {}
  return AC;
}
// Ersatz: ein kurzes Klack als WAV, falls Web Audio nicht läuft
function makeWav() {
  var sr = 22050, len = Math.floor(sr * 0.12), buf = new ArrayBuffer(44 + len * 2), dv = new DataView(buf);
  function str(o, s) { for (var i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); }
  str(0, 'RIFF'); dv.setUint32(4, 36 + len * 2, true); str(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); str(36, 'data'); dv.setUint32(40, len * 2, true);
  for (var i = 0; i < len; i++) {
    var e = Math.pow(1 - i / len, 3), th = Math.sin(2 * Math.PI * (110 + 60 * (1 - i / len)) * i / sr) * 0.5;
    var s = ((Math.random() * 2 - 1) * 0.7 + th) * e; dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 30000, true);
  }
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
function slapAudioTag() {
  try {
    if (!wavUrl) { wavUrl = makeWav(); for (var i = 0; i < 4; i++) pool.push(new Audio(wavUrl)); }
    var a = pool[poolI++ % pool.length]; a.currentTime = 0; var p = a.play(); if (p && p.catch) p.catch(function () {});
  } catch (e) {}
}
function slapWebAudio(ac) {
  var t = ac.currentTime, len = Math.floor(ac.sampleRate * 0.09), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  var src = ac.createBufferSource(); src.buffer = buf;
  var bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 0.8;
  var g = ac.createGain(); g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  src.connect(bp); bp.connect(g); g.connect(ac.destination); src.start(t);
  var o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.06);
  var g2 = ac.createGain(); g2.gain.setValueAtTime(0.4, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
  o.connect(g2); g2.connect(ac.destination); o.start(t); o.stop(t + 0.1);
}
function slap() {
  if (!S.sound) return;
  var ac = audio();
  try {
    if (ac && ac.state === 'running') { slapWebAudio(ac); return; }
    if (ac && ac.resume) { ac.resume().then(function () { if (ac.state === 'running') slapWebAudio(ac); else slapAudioTag(); }, slapAudioTag); return; }
  } catch (e) {}
  slapAudioTag();
}
// Bei jeder Berührung wieder freischalten (Web Audio mit stillem Puffer, Audio-Tags einmalig), damit der Ton nicht verstummt
var tagsUnlocked = false;
function unlockSound() {
  if (!S.sound) return;
  var ac = audio();
  try {
    if (ac) { var b = ac.createBuffer(1, 1, 22050), s = ac.createBufferSource(); s.buffer = b; s.connect(ac.destination); s.start(0); }
  } catch (e) {}
  if (!tagsUnlocked) {
    tagsUnlocked = true;
    try {
      if (!wavUrl) { wavUrl = makeWav(); for (var i = 0; i < 4; i++) pool.push(new Audio(wavUrl)); }
      pool.forEach(function (a) { a.volume = 0; var p = a.play(); if (p && p.then) p.then(function () { a.pause(); a.currentTime = 0; a.volume = 1; }, function () { a.volume = 1; tagsUnlocked = false; }); });
    } catch (e) {}
  }
}
['pointerdown', 'touchstart', 'touchend', 'keydown', 'click'].forEach(function (ev) { document.addEventListener(ev, unlockSound, true); });
document.addEventListener('visibilitychange', function () { if (!document.hidden && S.sound) { audio(); tagsUnlocked = false; } });

// ---------- Hilfen ----------
var toastT = null;
function toast(m) { var t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 2600); }
var bubT = {};
function bubble(seat, txt) {
  var v = V(); if (!v) return;
  var el = seat === v.you ? $('bub0') : document.querySelector('#seat' + seat + ' .bubble');
  if (v.phase === 'bid') { S.bids = S.bids || {}; S.bids[seat] = txt; }
  if (!el) return; el.textContent = txt; el.classList.add('show');
  clearTimeout(bubT[seat]);
  if (v.phase !== 'bid') bubT[seat] = setTimeout(function () { el.classList.remove('show'); }, 1800);
}
function posOf(seat) {
  var v = V(), rel = (seat - v.you + v.n) % v.n;
  if (rel === 0) return 'b';
  return v.n === 3 ? (rel === 1 ? 'l' : 'r') : ['', 'l', 't', 'r'][rel];
}
function sideOf(seat) { var v = V(); return v.n === 3 ? seat === v.decl : seat % 2 === v.decl % 2; }
function entName(v, e) { return v.n === 3 ? v.names[e] : v.names[e] + ' & ' + v.names[e + 2]; }
function myEnt(v) { return v.n === 3 ? v.you : v.you % 2; }

function cardEl(c, small) {
  var d = document.createElement('div');
  d.className = 'card' + (isRed(c.s) ? ' red' : '') + (small ? ' small' : '');
  var v = V(); if (v && v.trump && E.isTrump(c, v.trump)) d.classList.add('trump');
  d.innerHTML = '<span class="tl"><b>' + c.r + '</b><i>' + SYM[c.s] + '</i></span><span class="mid">' + SYM[c.s] + '</span>';
  d.setAttribute('aria-label', SN[c.s] + ' ' + c.r);
  return d;
}

// ---------- Anzeige ----------
function renderScore() {
  var v = V(), s = $('score'); s.innerHTML = '';
  for (var e = 0; e < v.scores.length; e++) {
    var mine = e === myEnt(v);
    var d = document.createElement('div'); d.className = 'ent' + (mine ? ' mine' : '');
    d.innerHTML = '<div class="en">' + esc(entName(v, e)) + '</div><div class="ep">' + v.scores[e] + ' <small>/ 12</small></div><div class="bar"><i style="width:' + Math.min(100, v.scores[e] / 12 * 100) + '%"></i></div><div class="ek">Köpfe: ' + v.koepfe[e] + '</div>';
    s.appendChild(d);
  }
}
function declTag(v, s) {
  var t = '';
  if (s === v.dealer) t += '<span class="tag">G</span>';
  if (v.decl !== null) {
    if (s === v.decl) t += '<span class="tag decl">★ ' + (v.bid || '') + (v.trump ? ' ' + SYM[v.trump] : '') + '</span>';
    else if (v.n === 4 && sideOf(s)) t += '<span class="tag">Team</span>';
  }
  return t;
}
function renderSeats() {
  var v = V(), box = $('seats'); box.innerHTML = '';
  $('table').classList.toggle('four', v.n === 4);
  for (var s = 0; s < v.n; s++) {
    if (s === v.you) continue;
    var d = document.createElement('div');
    d.className = 'seat ' + posOf(s) + (v.phase === 'play' && v.turn === s && v.trick.length < v.n ? ' turn' : '') + (v.decl === s ? ' decl' : ''); d.id = 'seat' + s;
    d.innerHTML = '<div class="bubble"></div><div class="nm"><span class="t">' + esc(v.names[s]) + '</span>' + declTag(v, s) + '</div><div class="backs"></div>';
    var b = d.querySelector('.backs');
    for (var i = 0; i < v.counts[s]; i++) { var x = document.createElement('div'); x.className = 'back'; b.appendChild(x); }
    box.appendChild(d);
  }
  var me = $('me');
  $('meNm').innerHTML = '<span class="t">' + esc(v.names[v.you]) + ' (du)</span>' + declTag(v, v.you);
  me.classList.toggle('turn', v.phase === 'play' && v.turn === v.you && v.trick.length < v.n);
  me.classList.toggle('decl', v.decl === v.you);
}
function renderDeclBar() {
  var v = V(), b = $('declbar');
  if (v.decl === null || v.phase === 'bid' || v.phase === 'end') { b.className = ''; b.innerHTML = ''; return; }
  var tr = v.trump ? ' <span class="big' + (isRed(v.trump) ? ' red' : '') + '">' + SYM[v.trump] + '</span>' : '';
  var mate = v.n === 4 ? ' mit ' + esc(v.names[(v.decl + 2) % 4]) : '';
  b.className = 'on';
  b.innerHTML = '★ ' + esc(v.names[v.decl]) + ' meldet <span class="big">' + v.bid + '</span>' + tr + mate;
}
function renderQuick() {
  var v = V(), q = $('qa'); q.innerHTML = '';
  if (v.decl === null || v.phase === 'end' || v.phase === 'bid' || v.phase === 'trump') return;
  function mk(label, on, hot, a) {
    var b = document.createElement('button'); b.className = 'qb' + (hot ? ' hot' : ''); b.textContent = label; b.disabled = !on;
    b.addEventListener('click', function () { send({ t: a }); }); q.appendChild(b);
  }
  if (v.you === v.decl) { mk(v.knock ? 'Geklopft' : 'Klopfen', v.can.knock, v.knock, 'knock'); mk(v.re ? 'Re gesagt' : 'Re', v.can.re, v.re, 're'); }
  else if (!sideOf(v.you)) { mk(v.kontra ? 'Kontra gesagt' : 'Kontra', v.can.kontra, v.kontra, 'kontra'); if (v.knock) mk(v.counter ? 'Gegengeklopft' : 'Gegenklopfen', v.can.counter, v.counter, 'counter'); }
}
function renderTrick() {
  var v = V(), t = $('trick'); t.innerHTML = '';
  v.trick.forEach(function (x) {
    var s = document.createElement('div'); s.className = 'slot ' + posOf(x.seat) + (v.winSeat === x.seat ? ' win' : '');
    s.appendChild(cardEl(x.card, true)); t.appendChild(s);
  });
}
function renderInfo() {
  var v = V(), i = $('info'); i.innerHTML = '';
  function pill(t, cls) { var p = document.createElement('span'); p.className = 'pill ' + (cls || ''); p.innerHTML = t; i.appendChild(p); }
  if (v.knock) pill(v.counter ? 'Klopf + Gegenklopf' : 'Geklopft', 'hot');
  if (v.kontra) pill(v.re ? 'Kontra + Re' : 'Kontra', 'hot');
  if (v.bockGame) pill('Bock ×2', 'hot');
  if (v.bock > 0 && !v.bockGame) pill('Bock folgt: ' + v.bock);
  else if (v.bock > 0 && v.bockGame) pill('noch ' + v.bock + ' Bock');
}
function renderHand() {
  var v = V(), el = $('hand'); el.innerHTML = '';
  var byId = {}; v.hand.forEach(function (c) { byId[c.id] = c; });
  var hand = S.order.map(function (id) { return byId[id]; }).filter(Boolean), n = hand.length;
  var W = el.clientWidth || 340, cw = 76;
  var step = n > 1 ? Math.min(cw + 6, (W - cw) / (n - 1)) : 0;
  var off = (W - (step * (n - 1) + cw)) / 2;
  layout = { step: step, off: off, n: n };
  var p = v.prompt;
  hand.forEach(function (c, i) {
    var d = cardEl(c); d.style.left = (off + i * step) + 'px'; d.dataset.id = c.id; d.style.zIndex = i + 1; d.tabIndex = 0;
    if (S.sel.indexOf(c.id) >= 0) d.classList.add('sel');
    if (v.newIds && v.newIds.indexOf(c.id) >= 0) d.classList.add('new');
    attachDrag(d, c.id, i);
    d.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onCardTap(c.id); } });
    el.appendChild(d);
  });
}
function setActions(list) {
  var a = $('actions'); a.innerHTML = '';
  list.forEach(function (b) {
    var el = document.createElement('button');
    el.className = 'btn' + (b.alt ? ' alt' : '') + (b.suit ? ' suit' + (isRed(b.suit) ? ' red' : '') : '');
    el.innerHTML = b.label; if (b.disabled) el.disabled = true; if (b.id) el.id = b.id;
    el.addEventListener('click', b.fn); a.appendChild(el);
  });
}
function selCards() { var v = V(); return S.sel.map(function (id) { return v.hand.filter(function (c) { return c.id === id; })[0]; }).filter(Boolean); }
function renderActions() {
  var v = V(), p = v.prompt, acts = [];
  if (v.phase === 'end') return setActions([]);
  if (v.phase === 'pre') {
    if (!v.ready) acts.push({ id: 'bGo', label: 'Los geht’s', fn: function () { send({ t: 'ready' }); } });
    else acts.push({ label: 'Warte auf die anderen …', alt: true, disabled: true, fn: function () {} });
    return setActions(acts);
  }
  if (!p) return setActions([]);
  switch (p.type) {
    case 'bidSager':
      p.opts.forEach(function (x) { acts.push({ label: String(x), fn: function () { send({ t: 'bid', v: x }); } }); });
      if (p.canClaimK) acts.push({ label: 'Kreuz melden', alt: true, fn: function () { send({ t: 'claimK' }); } });
      acts.push({ label: 'Weg', alt: true, fn: function () { send({ t: 'pass' }); } }); break;
    case 'bidHearer':
      acts.push({ label: 'Ja, ' + p.cur, disabled: p.max < p.cur, fn: function () { send({ t: 'ja' }); } });
      acts.push({ label: 'Weg', alt: true, fn: function () { send({ t: 'pass' }); } }); break;
    case 'vhPlay':
      acts.push({ label: 'Mit 5 spielen', fn: function () { send({ t: 'play5' }); } });
      acts.push({ label: 'Einpassen', alt: true, fn: function () { send({ t: 'einpassen' }); } }); break;
    case 'trump':
      p.choices.forEach(function (c) { acts.push({ label: SYM[c.s] + ' ' + SN[c.s] + ' (' + c.c + ')', suit: c.s, alt: true, fn: function () { send({ t: 'trump', s: c.s }); } }); }); break;
    case 'swapGive':
      if (!p.forced) {
        acts.push({ label: 'Trumpf abgeben', fn: function () { send({ t: 'swapGive', id: p.ids[0] }); } });
        acts.push({ label: 'Behalten', alt: true, fn: function () { send({ t: 'swapSkip' }); } });
      } else acts.push({ label: 'Abgeben', disabled: S.sel.length !== 1, fn: function () { send({ t: 'swapGive', id: S.sel[0] }); } });
      break;
    case 'swapReturn':
      acts.push({ label: 'Verdeckt zurückgeben', disabled: S.sel.length !== 1, fn: function () { send({ t: 'swapReturn', id: S.sel[0] }); } }); break;
    case 'discard': {
      var sc = selCards(), okSel = sc.length === 2 && E.discardOk(sc[0], sc[1]) && E.discardTrumpOk(v.hand, sc, v.trump);
      acts.push({ label: 'Ablegen', disabled: !okSel, fn: function () { send({ t: 'discard', ids: S.sel.slice() }); } });
      if (sc.length === 2 && !okSel) toast(E.discardOk(sc[0], sc[1]) ? 'Du darfst nicht 10 Trümpfe behalten.' : 'Das darf man nicht ablegen: zwei volle Karten (10 oder Ass).');
      break;
    }
  }
  setActions(acts);
}
function renderStatus() { $('status').textContent = V().msg || ''; }

function syncOrder(prev, v) {
  var ids = v.hand.map(function (c) { return c.id; });
  var added = ids.some(function (id) { return S.order.indexOf(id) < 0; });
  if (!prev || prev.gameNo !== v.gameNo || added || (prev.trump !== v.trump)) S.order = E.sortHand(v.hand, v.trump).map(function (c) { return c.id; });
  else S.order = S.order.filter(function (id) { return ids.indexOf(id) >= 0; });
}
function renderAll() { renderScore(); renderSeats(); renderDeclBar(); renderQuick(); renderTrick(); renderInfo(); renderHand(); renderStatus(); renderActions(); }

function onState(v) {
  var prev = S.v; S.v = v; S.sent = false;
  var gameChanged = !prev || prev.gameNo !== v.gameNo;
  syncOrder(prev, v);
  var pk = (v.prompt ? v.prompt.type : '') + v.gameNo;
  if (pk !== S.pk) { S.sel = []; S.pk = pk; }
  S.sel = S.sel.filter(function (id) { return v.hand.some(function (c) { return c.id === id; }); });
  if (v.trick.length > (gameChanged ? 0 : prev.trick.length) && v.trick.length > 0 && !(S.slapAt && Date.now() - S.slapAt < 700)) slap();
  if (v.preLeft) S.preEnd = Date.now() + v.preLeft;
  closeModalIfGame(v);
  renderAll();
  if (v.phase !== 'bid') { S.bids = {}; $('bub0').classList.remove('show'); }
  else Object.keys(S.bids || {}).forEach(function (k) { bubble(+k, S.bids[k]); });
  (v.events || []).forEach(function (e) { bubble(e.seat, e.txt); });
  if (v.phase === 'end' && v.result) showResult(v);
}
function closeModalIfGame() { if (S.lobbyOpen) { S.lobbyOpen = false; closeModal(); } }
setInterval(function () {
  var v = V(); if (!v || v.phase !== 'pre' || v.ready) return;
  var b = $('bGo'); if (!b) return;
  var s = Math.max(0, Math.ceil((S.preEnd - Date.now()) / 1000));
  b.textContent = 'Los geht’s (' + s + ')';
}, 500);

// ---------- Karten ziehen und tippen ----------
function attachDrag(d, id, i) {
  var sx = 0, active = false, moved = false, cur = i;
  d.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return; active = true; moved = false; sx = e.clientX; cur = i;
    try { d.setPointerCapture(e.pointerId); } catch (x) {}
  });
  d.addEventListener('pointermove', function (e) {
    if (!active) return;
    var dx = e.clientX - sx;
    if (!moved && Math.abs(dx) > 10) { moved = true; d.classList.add('drag'); }
    if (moved) {
      d.style.transform = 'translateX(' + dx + 'px)';
      var ni = Math.max(0, Math.min(layout.n - 1, Math.round(i + dx / (layout.step || 1))));
      if (ni !== cur) { cur = ni; relayout(id, ni); }
    }
  });
  function end(e) {
    if (!active) return; active = false;
    if (moved) { var ids = S.order.filter(function (x) { return x !== id; }); ids.splice(cur, 0, id); S.order = ids; renderHand(); }
    else if (e.type === 'pointerup') onCardTap(id);
  }
  d.addEventListener('pointerup', end); d.addEventListener('pointercancel', end);
}
function relayout(id, ni) {
  var ids = S.order.filter(function (x) { return x !== id; }); ids.splice(ni, 0, id);
  ids.forEach(function (x, idx) {
    if (x === id) return;
    var el = document.querySelector('#hand .card[data-id="' + x + '"]'); if (el) el.style.left = (layout.off + idx * layout.step) + 'px';
  });
}
function onCardTap(id) {
  var v = V(); if (!v) return;
  var card = v.hand.filter(function (c) { return c.id === id; })[0]; if (!card) return;
  var p = v.prompt;
  if (!p) return;
  if (p.type === 'play') {
    if (S.sent) return;
    var legal = E.legalCards(v.hand, v.trick, v.trump);
    if (!legal.some(function (c) { return c.id === id; })) { toast('Diese Karte darfst du jetzt nicht spielen.'); return; }
    S.sent = true; S.slapAt = Date.now(); slap(); send({ t: 'play', id: id }); return;
  }
  if (p.type === 'discard') {
    var k = S.sel.indexOf(id);
    if (k >= 0) S.sel.splice(k, 1); else { if (S.sel.length >= 2) S.sel.shift(); S.sel.push(id); }
    renderHand(); renderActions(); return;
  }
  if (p.type === 'swapGive' && p.forced) {
    if (p.ids.indexOf(id) < 0) { toast('Wähle einen Trumpf aus.'); return; }
    S.sel = S.sel[0] === id ? [] : [id]; renderHand(); renderActions(); return;
  }
  if (p.type === 'swapReturn') {
    if (p.mustTrump && !E.isTrump(card, v.trump)) { toast('Gib einen Trumpf zurück, sonst hättest du nur Trümpfe.'); return; }
    if (p.nonTrump && E.isTrump(card, v.trump) && v.hand.some(function (c) { return !E.isTrump(c, v.trump); })) { toast('Gib eine Karte zurück, die kein Trumpf ist.'); return; }
    S.sel = S.sel[0] === id ? [] : [id]; renderHand(); renderActions();
  }
}

// ---------- Dialoge ----------
function showModal(html) { $('modal').innerHTML = html; $('overlay').hidden = false; }
function closeModal() { $('overlay').hidden = true; }
function showResult(v) {
  var r = v.result;
  var html = '<h2>' + esc(r.title) + '</h2><div class="res">' + r.lines.map(function (l) { return '<span>' + esc(l) + '</span>'; }).join('') + '</div>';
  if (r.partie.length) html += '<div class="res"><b>' + esc(r.partie[0]) + '</b>' + r.partie.slice(1).map(function (l) { return '<span>' + esc(l) + '</span>'; }).join('') + '</div>';
  html += '<div class="row"><button class="btn" id="mNext">Nächstes Spiel</button></div>';
  showModal(html);
  $('mNext').addEventListener('click', function () { closeModal(); send({ t: 'next' }); });
}
function getName() { var el = $('nameIn'); var n = el ? el.value.trim() : ''; if (n) { S.name = n; store('melde-name', n); } return S.name || 'Spieler'; }
function startScreen(code) {
  S.name = S.name || store('melde-name') || '';
  showModal('<div class="suits">♣ ♠ <span class="r">♥ ♦</span></div><h2>Melde</h2>' +
    '<label for="nameIn">Dein Name</label><input type="text" id="nameIn" maxlength="14" placeholder="Name" value="' + esc(S.name) + '" autocomplete="off">' +
    '<h3>Allein gegen den Computer</h3><div class="row"><button class="btn" id="s3">3 Spieler</button><button class="btn" id="s4">4 Spieler</button></div>' +
    '<h3>Mit Freunden spielen</h3><div class="row"><button class="btn alt" id="mFriends">Raum eröffnen oder beitreten</button></div>' +
    '<div class="row"><button class="btn alt" id="mR">Regeln lesen</button></div>');
  $('s3').addEventListener('click', function () { startSolo(3); });
  $('s4').addEventListener('click', function () { startSolo(4); });
  $('mFriends').addEventListener('click', function () { friendsScreen(''); });
  $('mR').addEventListener('click', function () { rules(true); });
}
function friendsScreen(code, err) {
  showModal('<h2>Mit Freunden spielen</h2><p>Einer eröffnet einen Raum und schickt den Code. Freie Plätze übernimmt der Computer.</p>' +
    (err ? '<div class="res"><b>' + esc(err) + '</b></div>' : '') +
    '<label for="nameIn">Dein Name</label><input type="text" id="nameIn" maxlength="14" placeholder="Name" value="' + esc(S.name) + '" autocomplete="off">' +
    '<h3>Raum eröffnen</h3><div class="row"><button class="btn" id="h3">3 Spieler</button><button class="btn" id="h4">4 Spieler</button></div>' +
    '<h3>Raum beitreten</h3><input type="text" id="codeIn" maxlength="4" placeholder="Code (4 Zeichen)" value="' + esc(code || '') + '" autocomplete="off" style="text-transform:uppercase">' +
    '<div class="row"><button class="btn" id="mJoin">Beitreten</button></div>' +
    '<div class="row"><button class="btn alt" id="mBack">Zurück</button></div>');
  $('h3').addEventListener('click', function () { hostRoom(3); });
  $('h4').addEventListener('click', function () { hostRoom(4); });
  $('mJoin').addEventListener('click', function () { joinRoom($('codeIn').value); });
  $('mBack').addEventListener('click', function () { startScreen(); });
}
function teardown() {
  try { if (S.H) S.H.destroy(); } catch (e) {} try { if (S.J) S.J.leave(); } catch (e) {}
  S.mode = 'none'; S.H = null; S.J = null; S.v = null; S.lobby = null; S.multi = false; S.chat = []; S.unread = 0; S.lobbyOpen = false;
  $('chat').hidden = true;
  $('seats').innerHTML = ''; $('trick').innerHTML = ''; $('hand').innerHTML = ''; $('info').innerHTML = ''; $('score').innerHTML = ''; $('qa').innerHTML = ''; $('declbar').className = ''; $('declbar').innerHTML = '';
  setActions([]); $('status').textContent = ''; $('meNm').textContent = 'Du';
}
function hostCallbacks() {
  return {
    onMsg: function (m) { if (m.t === 'state') onState(m.v); else if (m.t === 'toast') toast(m.m); },
    onLobby: function (l) { S.lobby = l; if (S.lobbyOpen) lobbyScreen(); },
    onChat: addChat,
    onError: function (m) { teardown(); friendsScreen('', m); },
    onCode: function () { if (S.lobbyOpen) lobbyScreen(); }
  };
}
function startSolo(n) {
  var name = getName(); teardown(); S.mode = 'host';
  S.H = N.createHost({ name: name, n: n, offline: true, cb: hostCallbacks() });
  S.H.open(); closeModal(); S.H.start();
}
function hostRoom(n) {
  var name = getName(); teardown(); S.mode = 'host'; S.multi = true;
  S.H = N.createHost({ name: name, n: n, offline: false, cb: hostCallbacks() });
  S.lobbyOpen = true; showModal('<h2>Raum wird eröffnet …</h2><p>Einen Moment.</p>');
  S.H.open();
}
function joinRoom(code) {
  var name = getName(); code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 4) { friendsScreen(code, 'Der Code hat 4 Zeichen.'); return; }
  teardown(); S.mode = 'guest'; S.multi = true;
  showModal('<h2>Verbinde mit Raum ' + esc(code) + ' …</h2><p>Einen Moment.</p>');
  S.J = N.joinRoom(code, name, {
    onLobby: function (l) { S.lobby = l; if (!S.v) { S.lobbyOpen = true; lobbyScreen(); } else if (S.lobbyOpen) lobbyScreen(); $('bChat').hidden = false; },
    onMsg: function (m) { if (m.t === 'state') onState(m.v); else if (m.t === 'toast') toast(m.m); },
    onChat: addChat,
    onError: function (m) { teardown(); friendsScreen(code, m); },
    onClosed: function () { teardown(); showModal('<h2>Verbindung getrennt</h2><p>Die Verbindung zum Gastgeber wurde beendet.</p><div class="row"><button class="btn" id="mOk">Zum Start</button></div>'); $('mOk').addEventListener('click', function () { startScreen(); }); }
  });
}
function lobbyScreen() {
  var l = S.lobby; if (!l) return;
  var isHost = S.mode === 'host';
  var rows = l.seats.map(function (s, i) {
    var team = l.n === 4 ? 'Team ' + (i % 2 === 0 ? 'A' : 'B') : 'Sitz ' + (i + 1);
    var who = s.kind === 'cpu' ? '<small>Computer</small>' : (i === l.you ? '<small>du</small>' : '<small>online</small>');
    return '<div class="seatrow"><span><b>' + esc(s.name) + '</b> ' + who + '</span><small>' + team + '</small></div>';
  }).join('');
  var link = '';
  try { link = location.origin + location.pathname + '?raum=' + l.code; } catch (e) {}
  var html = '<h2>' + (isHost ? 'Dein Raum' : 'Raum ' + esc(l.code)) + '</h2>';
  if (isHost) {
    html += '<p>Schicke diesen Code an deine Mitspieler:</p><div class="code">' + esc(l.code || '····') + '</div>' +
      '<div class="row"><button class="btn alt" id="mCopy">Link kopieren</button></div>';
  }
  html += rows;
  if (l.n === 4) html += '<p class="note">Bei 4 Spielern sitzen die Partner gegenüber: Team A ist Sitz 1 und 3, Team B ist Sitz 2 und 4.</p>';
  if (isHost) {
    html += '<div class="row"><button class="btn alt" id="mN3"' + (l.n === 3 ? ' disabled' : '') + '>3 Spieler</button><button class="btn alt" id="mN4"' + (l.n === 4 ? ' disabled' : '') + '>4 Spieler</button></div>' +
      '<p class="note">Freie Plätze übernimmt der Computer. Du kannst jederzeit starten.</p>' +
      '<div class="row"><button class="btn" id="mStart">Spiel starten</button><button class="btn alt" id="mCancel">Abbrechen</button></div>';
  } else html += '<p class="note">Warte, bis der Gastgeber das Spiel startet.</p><div class="row"><button class="btn alt" id="mCancel">Verlassen</button></div>';
  showModal(html);
  S.lobbyOpen = true;
  if (isHost) {
    $('bChat').hidden = false;
    var c = $('mCopy'); if (c) c.addEventListener('click', function () {
      var txt = link || l.code; try { navigator.clipboard.writeText(txt).then(function () { toast('Link kopiert'); }, function () { toast('Code: ' + l.code); }); } catch (e) { toast('Code: ' + l.code); }
    });
    $('mN3').addEventListener('click', function () { if (!S.H.setN(3)) toast('Dafür sind zu viele Spieler im Raum.'); });
    $('mN4').addEventListener('click', function () { S.H.setN(4); });
    $('mStart').addEventListener('click', function () { S.lobbyOpen = false; closeModal(); S.H.start(); });
  }
  $('mCancel').addEventListener('click', function () { teardown(); startScreen(); });
}
function guide() {
  showModal('<h2>Kurzanleitung</h2>' +
    '<h3>Worum geht es?</h3><p>Du reizt mit der Zahl deiner Trümpfe, spielst Stiche und sammelst Punkte. Wer 12 Punkte hat, gewinnt die Partie, der Verlierer bekommt Köpfe.</p>' +
    '<h3>Die Trümpfe</h3><ul><li>Alle Damen und Buben sind immer Trumpf, dazu die Karten der Trumpffarbe.</li>' +
    '<li>Die Kreuz-Dame schlägt alles. Danach kommt die 7 der Trumpffarbe, die Spitze.</li></ul>' +
    '<h3>Ablauf in 5 Schritten</h3><ol>' +
    '<li><b>Zählen:</b> Deine Trümpfe sind die meisten Karten einer Farbe plus alle Damen und Buben.</li>' +
    '<li><b>Reizen:</b> Sag ab 5 die Zahl deiner Trümpfe an. Wer höher geht, spielt. Du darfst auch mehr ansagen, als du hast, das ist dein Risiko.</li>' +
    '<li><b>Trumpf wählen:</b> Der Gewinner sagt die Trumpffarbe an. Bei 3 Spielern nimmt er die zwei Drückerkarten und legt zwei Karten ab.</li>' +
    '<li><b>Stiche spielen:</b> Farbe bedienen. Wer nicht bedienen kann, muss stechen. Wer auch keinen Trumpf hat, wirft ab.</li>' +
    '<li><b>Zählen:</b> Der Ansager braucht 61 von 120 Augen.</li></ol>' +
    '<h3>Beispiel</h3><p>Du hast Kreuz-Dame, Herz-Dame, Pik-Bube, Karo-Bube sowie Herz-Ass, Herz-10 und Herz-7. Das sind 7 Trümpfe. Du sagst 7. Mia passt, du gewinnst und sagst Herz an. Du nimmst die Drückerkarten, legst zwei schwache Karten ab und spielst aus. Am Ende hast du 71 Augen. Du gewinnst mit Herz und bekommst 2 Punkte.</p>' +
    '<h3>Wertung kurz</h3><ul><li>Karo, Herz, Pik zählen 2 Punkte, Kreuz zählt 4. Über 90 Augen gibt es 2 extra. Verlieren kostet doppelt.</li>' +
    '<li>Kontra, Re, Klopfen und Bockspiele sind Extras für später. Du findest sie unter „Regeln“.</li></ul>' +
    '<div class="row"><button class="btn" id="mClose">Verstanden</button></div>');
  $('mClose').addEventListener('click', closeModal);
}
function rules(fromStart) {
  showModal('<h2>Regeln</h2>' +
    '<h3>Karten</h3><ul><li>32 Spielkarten. 3 Spieler: je 10 Karten und 2 Drückerkarten. 4 Spieler: je 8 Karten, zwei feste Teams (Partner sitzen gegenüber).</li>' +
    '<li>Trumpf von hoch nach niedrig: Kreuz-Dame, die 7 der Trumpffarbe (Spitze), Pik-, Herz-, Karo-Dame, Kreuz-, Pik-, Herz-, Karo-Bube, dann Ass, 10, König, 9, 8 der Trumpffarbe.</li>' +
    '<li>Augen: Ass 11, 10 = 10, König 4, Dame 3, Bube 2, insgesamt 120. Zum Gewinnen braucht man 61.</li></ul>' +
    '<h3>Reizen</h3><ul><li>Angesagt wird die Zahl der Trümpfe: die meisten Karten einer Farbe (mit der 7, ohne Damen und Buben) plus alle Damen und Buben. Ab 5, immer höher.</li>' +
    '<li>Du darfst bis zur Kartenzahl reizen (3 Spieler: bis 10, 4 Spieler: bis 8), auch wenn du weniger hast. Das ist dein Risiko. Hast du am Ende (bei 3 Spielern nach dem Aufnehmen der Drückerkarten) weniger Trümpfe als angesagt, ist das Spiel verloren.</li>' +
    '<li>Es wird reihum gereizt: Wer eine Zahl sagt, wird vom anderen mit „Ja“ gehalten oder ist weg. Bei Gleichstand hat Kreuz Vorrang, sonst der Vorhand. Wer gewinnt, sagt die Trumpffarbe an.</li>' +
    '<li>Alle gepasst: eingepasst und neu gegeben.</li></ul>' +
    '<h3>Zu viele Trümpfe</h3><ul><li>Man darf nicht alle Karten als Trumpf haben (10 bei 3 Spielern, 8 bei 4 Spielern). Wer mit Partner spielt, gibt dann einen Trumpf an ihn ab und bekommt verdeckt eine Karte zurück.</li>' +
    '<li>Wer allein spielt und nach den Drückerkarten 10 Trümpfe hätte, muss so ablegen, dass nur 9 bleiben. Hat er inklusive Drückerkarten 12, spielt er mit 10.</li>' +
    '<li>Wer mit Partner spielt und nur einen Trumpf hat, darf ihn dem Partner geben. Der Trumpf wird den Gegnern gezeigt, der Partner gibt verdeckt eine Karte zurück.</li></ul>' +
    '<h3>Drückerkarten und Spiel</h3><ul><li>3 Spieler: Der Ansager nimmt die 2 Karten auf und legt 2 ab. Nicht erlaubt: zwei 10er, zwei Asse oder 10 plus Ass.</li>' +
    '<li>Die Vorhand spielt aus. Bedienen ist Pflicht, sonst mit Trumpf stechen, sonst frei abwerfen. Tippe eine Karte einmal an, um sie auszuspielen.</li></ul>' +
    '<h3>Punkte</h3><ul><li>Karo, Herz, Pik: 2 Punkte, Kreuz: 4. Über 90 Augen +2. Alle Stiche gemacht: 6 Punkte. Mit Kreuz gibt es dafür keine Punkte, stattdessen bekommt jeder Gegner einen Kopf.</li>' +
    '<li>Verloren: Gegner bekommen das Doppelte, unter 30 Augen nochmal das Doppelte.</li>' +
    '<li>Wer 12 Punkte hat, gewinnt die Partie. Der Verlierer bekommt Köpfe: 4 bei 0 Punkten, 2 bei 1 bis 6 Punkten, 1 bei 7 oder mehr. Erreichen zwei Spieler gleichzeitig 12, bekommt der Verlierer die Köpfe von beiden (doppelt). Danach geht es bei 0 weiter.</li></ul>' +
    '<h3>Kontra, Re, Klopfen, Bock</h3><ul><li>Die Knöpfe oben links am Tisch gelten bis zur ersten ausgespielten Karte. Kontra (nur Gegner) ×2, Re (nur Ansager) ×4.</li>' +
    '<li>Klopfen: Der Ansager muss alle Stiche machen. Gelingt es, bekommen die Gegner 4 Köpfe, sonst er 8. Gegenklopfen verdoppelt. Es zählen nur Köpfe.</li>' +
    '<li>Nach Kontra und Re folgen 3 (bei 3 Spielern) oder 4 (bei 4 Spielern) Bockspiele, in denen alles doppelt zählt.</li></ul>' +
    '<div class="row"><button class="btn" id="mClose">' + (fromStart ? 'Zurück' : 'Schließen') + '</button></div>');
  $('mClose').addEventListener('click', function () { if (fromStart) startScreen(); else closeModal(); });
}

// ---------- Chat ----------
function addChat(m) {
  S.chat.push(m); if (S.chat.length > 80) S.chat.shift();
  var mine = S.v ? m.seat === S.v.you : (S.lobby ? m.seat === S.lobby.you : false);
  if (!S.chatOpen && !m.sys && !mine) { S.unread++; updBadge(); }
  if (S.chatOpen) renderChat();
}
function updBadge() { var b = $('chatBadge'); b.hidden = !S.unread; b.textContent = S.unread; }
function renderChat() {
  var log = $('chatlog'), me = S.v ? S.v.you : (S.lobby ? S.lobby.you : 0);
  if (!S.multi) { log.innerHTML = '<div class="cm sys">Der Chat funktioniert in einem Raum mit Freunden. Eröffne über „Mit Freunden spielen“ einen Raum oder tritt einem bei.</div>'; return; }
  log.innerHTML = S.chat.map(function (m) {
    if (m.sys) return '<div class="cm sys">' + esc(m.txt) + '</div>';
    var mine = m.seat === me;
    return '<div class="cm' + (mine ? ' me' : '') + '">' + (mine ? '' : '<b>' + esc(m.name) + '</b>') + esc(m.txt) + '</div>';
  }).join('');
  log.scrollTop = log.scrollHeight;
}
function chatSend(txt) {
  txt = String(txt || '').trim(); if (!txt) return;
  if (!S.multi) { toast('Der Chat gilt nur in einem Raum mit Freunden.'); return; }
  if (S.mode === 'host') S.H.chatSend(txt); else if (S.mode === 'guest') S.J.chatSend(txt);
}
$('bChat').addEventListener('click', function () { S.chatOpen = true; S.unread = 0; updBadge(); $('chat').hidden = false; renderChat(); });
$('chatClose').addEventListener('click', function () { S.chatOpen = false; $('chat').hidden = true; });
$('chatSend').addEventListener('click', function () { chatSend($('chatin').value); $('chatin').value = ''; });
$('chatin').addEventListener('keydown', function (e) { if (e.key === 'Enter') { chatSend($('chatin').value); $('chatin').value = ''; } });
['Gut gespielt!', 'Moment bitte', 'Kontra?', 'Mist!'].forEach(function (t) {
  var b = document.createElement('button'); b.className = 'chip'; b.textContent = t; b.addEventListener('click', function () { chatSend(t); }); $('chatq').appendChild(b);
});

// ---------- Kopfleiste ----------
function snd() { $('bSound').textContent = S.sound ? 'Ton an' : 'Ton aus'; }
S.sound = store('melde-sound') !== 'off'; snd();
$('bSound').addEventListener('click', function () { S.sound = !S.sound; store('melde-sound', S.sound ? 'on' : 'off'); snd(); if (S.sound) { audio(); slap(); } });
$('bRules').addEventListener('click', function () { rules(false); });
$('bGuide').addEventListener('click', guide);
$('bNew').addEventListener('click', function () {
  showModal('<h2>Neu starten?</h2><p>Das Spiel wird beendet' + (S.multi ? ' und du verlässt den Raum' : '') + '. Punkte und Köpfe gehen verloren.</p><div class="row"><button class="btn" id="mY">Neu starten</button><button class="btn alt" id="mN">Weiterspielen</button></div>');
  $('mY').addEventListener('click', function () { teardown(); startScreen(); });
  $('mN').addEventListener('click', function () { closeModal(); if (S.v && S.v.phase === 'end' && S.v.result) showResult(S.v); else if (S.lobbyOpen) lobbyScreen(); });
});
$('bLast').addEventListener('click', function () {
  var v = V(); if (!v || !v.lastTrick) { toast('Es gab noch keinen Stich.'); return; }
  var lt = v.lastTrick;
  showModal('<h2>Letzter Stich</h2><div class="lt">' + lt.cards.map(function (x) {
    return '<div class="ltc' + (x.seat === lt.winner ? ' win' : '') + '"><span class="ltn">' + (x.seat === lt.winner ? '★ ' : '') + esc(v.names[x.seat]) + '</span><span class="ltcard" data-i="' + x.card.id + '"></span></div>';
  }).join('') + '</div><p class="note">' + esc(v.names[lt.winner]) + ' hat den Stich gemacht.</p><div class="row"><button class="btn" id="mClose">Schließen</button></div>');
  lt.cards.forEach(function (x) { var h = document.querySelector('.ltcard[data-i="' + x.card.id + '"]'); if (h) h.appendChild(cardEl(x.card)); });
  $('mClose').addEventListener('click', function () { closeModal(); if (v.phase === 'end' && S.v && S.v.result) showResult(S.v); });
});
$('bSort').addEventListener('click', function () { var v = V(); if (v) { S.order = E.sortHand(v.hand, v.trump).map(function (c) { return c.id; }); renderHand(); } });
window.addEventListener('resize', function () { if (V()) renderHand(); });


// ---------- Zurück-Taste: in der installierten App nachfragen, statt sofort zu schließen ----------
(function () {
  var standalone = false;
  try { standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; } catch (e) {}
  if (!standalone || !window.history || !history.pushState) return;
  var leaving = false;
  function trap() { try { history.pushState({ melde: 1 }, '', location.href); } catch (e) {} }
  try { history.replaceState({ melde: 0 }, '', location.href); } catch (e) {}
  trap();
  function ask() {
    if (document.getElementById('exitOv')) return;
    var o = document.createElement('div'); o.id = 'exitOv';
    o.style.cssText = 'position:fixed;inset:0;background:rgba(12,7,3,.74);display:flex;align-items:center;justify-content:center;padding:16px;z-index:300';
    o.innerHTML = '<div class="modal" style="background:var(--bg,#f1e8da);color:var(--fg,#241a10);border-radius:16px;padding:20px;max-width:340px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,.5)"><h2 style="margin:0 0 6px">App schließen?</h2><p style="margin:0 0 14px">Möchtest du die App wirklich schließen? Ein laufendes Spiel geht dabei verloren.</p><div class="row" style="display:flex;gap:8px"><button class="btn" id="exNo">Weiterspielen</button><button class="btn alt" id="exYes">Schließen</button></div></div>';
    document.body.appendChild(o);
    document.getElementById('exNo').addEventListener('click', function () { o.remove(); });
    document.getElementById('exYes').addEventListener('click', function () {
      leaving = true; o.remove();
      try { window.close(); } catch (e) {}
      try { history.go(-1); setTimeout(function () { history.back(); }, 80); } catch (e) {}
    });
  }
  window.addEventListener('popstate', function () {
    if (leaving) return;
    trap();
    var ex = document.getElementById('exitOv');
    if (ex) { ex.remove(); return; }
    ask();
  });
})();
var code = '';
try { var m = /[?&]raum=([A-Za-z0-9]{4})/.exec(location.search); if (m) code = m[1].toUpperCase(); } catch (e) {}
S.name = store('melde-name') || '';
if (code) friendsScreen(code); else startScreen();
})();
