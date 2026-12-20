(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var SYM = E.SUIT_SYM, SN = E.SUIT_NAME;
var NAMES = ['Du', 'Mia', 'Jonas', 'Lena'];
var M = null, g = null, tok = 0;
var layout = { step: 0, off: 0 };

function later(fn, ms) { var t = tok; setTimeout(function () { if (t === tok) fn(); }, ms); }
function isRed(s) { return s === 'H' || s === 'R'; }
function pos(seat) { return M.n === 3 ? ['b', 'l', 'r'][seat] : ['b', 'l', 't', 'r'][seat]; }
function entOf(seat) { return M.n === 3 ? seat : seat % 2; }
function entCount() { return M.n === 3 ? 3 : 2; }
function entName(e) { return M.n === 3 ? NAMES[e] : (e === 0 ? 'Du & Jonas' : 'Mia & Lena'); }
function declSeats() { return M.n === 3 ? [g.decl] : [g.decl, (g.decl + 2) % 4]; }
function oppSeats() {
  var ds = declSeats(), r = [];
  for (var i = 1; i < M.n; i++) { var s = (g.decl + i) % M.n; if (ds.indexOf(s) < 0) r.push(s); }
  return r;
}
function oppEnts() { var r = []; oppSeats().forEach(function (s) { var e = entOf(s); if (r.indexOf(e) < 0) r.push(e); }); return r; }
function sideFn() { var ds = declSeats(); return function (s) { return ds.indexOf(s) >= 0 ? 1 : 0; }; }
function myHand() { return g.order.map(function (id) { return g.hands[0].filter(function (c) { return c.id === id; })[0]; }).filter(Boolean); }
function resort() { g.order = E.sortHand(g.hands[0], g.trump).map(function (c) { return c.id; }); }

function status(t) { $('status').textContent = t; }
function setActions(list) {
  var a = $('actions'); a.innerHTML = '';
  list.forEach(function (b) {
    var el = document.createElement('button');
    el.className = 'btn' + (b.alt ? ' alt' : '') + (b.suit ? ' suit' + (isRed(b.suit) ? ' red' : '') : '');
    el.innerHTML = b.label; if (b.disabled) el.disabled = true;
    el.addEventListener('click', b.fn); a.appendChild(el);
  });
}
var toastT = null;
function toast(m) { var t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 2400); }
var bubT = {};
function say(seat, txt) {
  var el = seat === 0 ? $('bub0') : document.querySelector('#seat' + seat + ' .bubble');
  if (!el) return; el.textContent = txt; el.classList.add('show');
  clearTimeout(bubT[seat]); bubT[seat] = setTimeout(function () { el.classList.remove('show'); }, 1700);
}

function cardEl(c, small) {
  var d = document.createElement('div');
  d.className = 'card' + (isRed(c.s) ? ' red' : '') + (small ? ' small' : '');
  if (g && g.trump && E.isTrump(c, g.trump)) d.classList.add('trump');
  d.innerHTML = '<span class="tl"><b>' + c.r + '</b><i>' + SYM[c.s] + '</i></span><span class="mid">' + SYM[c.s] + '</span>';
  d.setAttribute('aria-label', SN[c.s] + ' ' + c.r);
  return d;
}

// ---------- Rendering ----------
function renderScore() {
  var s = $('score'); s.innerHTML = '';
  for (var e = 0; e < entCount(); e++) {
    var d = document.createElement('div'); d.className = 'ent';
    var pts = M.scores[e];
    d.innerHTML = '<div class="en">' + entName(e) + '</div><div class="ep">' + pts + ' <small>/ 12</small></div><div class="bar"><i style="width:' + Math.min(100, pts / 12 * 100) + '%"></i></div><div class="ek">Köpfe: ' + M.koepfe[e] + '</div>';
    s.appendChild(d);
  }
}
function buildSeats() {
  var box = $('seats'); box.innerHTML = '';
  for (var s = 1; s < M.n; s++) {
    var d = document.createElement('div'); d.className = 'seat ' + pos(s); d.id = 'seat' + s;
    d.innerHTML = '<div class="bubble"></div><div class="nm"></div><div class="backs"></div>';
    box.appendChild(d);
  }
}
function renderSeats() {
  for (var s = 1; s < M.n; s++) {
    var d = $('seat' + s); if (!d) continue;
    var tags = '';
    if (g) {
      if (s === g.dealer) tags += '<span class="tag">G</span>';
      if (g.decl === s) tags += '<span class="tag">' + (g.trump ? SYM[g.trump] : '★') + '</span>';
      else if (M.n === 4 && g.decl !== null && declSeats().indexOf(s) >= 0) tags += '<span class="tag">Team</span>';
    }
    d.querySelector('.nm').innerHTML = NAMES[s] + tags;
    d.classList.toggle('turn', !!g && g.phase === 'play' && g.turn === s && g.trick.length < M.n);
    var b = d.querySelector('.backs'); b.innerHTML = '';
    var n = g ? g.hands[s].length : 0;
    for (var i = 0; i < n; i++) { var x = document.createElement('div'); x.className = 'back'; b.appendChild(x); }
  }
  var me = '';
  if (g) {
    if (g.dealer === 0) me += '<span class="tag">G</span>';
    if (g.decl === 0) me += '<span class="tag">' + (g.trump ? SYM[g.trump] : '★') + '</span>';
    else if (M.n === 4 && g.decl !== null && declSeats().indexOf(0) >= 0) me += '<span class="tag">Team</span>';
  }
  $('meNm').innerHTML = 'Du' + me;
  $('me').classList.toggle('turn', !!g && g.phase === 'play' && g.turn === 0 && g.trick.length < M.n);
}
function renderTrick() {
  var t = $('trick'); t.innerHTML = '';
  if (!g) return;
  g.trick.forEach(function (x) {
    var s = document.createElement('div'); s.className = 'slot ' + pos(x.seat) + (g.winSeat === x.seat ? ' win' : '');
    s.appendChild(cardEl(x.card, true)); t.appendChild(s);
  });
}
function renderInfo() {
  var i = $('info'); i.innerHTML = '';
  if (!g) return;
  function pill(t, cls) { var p = document.createElement('span'); p.className = 'pill ' + (cls || ''); p.innerHTML = t; i.appendChild(p); }
  if (g.trump) pill(SYM[g.trump] + ' Trumpf', 'sym');
  if (g.decl !== null && g.bid) pill('Ansage ' + g.bid);
  if (g.knock) pill(g.counter ? 'Klopf + Gegenklopf' : 'Geklopft', 'hot');
  if (g.kontra) pill(g.re ? 'Kontra + Re' : 'Kontra', 'hot');
  if (g.bockGame) pill('Bock ×2', 'hot');
  if (M.bock > 0 && !g.bockGame) pill('Bock folgt: ' + M.bock);
  else if (M.bock > 1 && g.bockGame) pill('noch ' + (M.bock - 1) + ' danach');
}
function renderHand() {
  var el = $('hand'); el.innerHTML = '';
  if (!g) return;
  var hand = myHand(), n = hand.length;
  var W = el.clientWidth || 340, cw = 56;
  var step = n > 1 ? Math.min(cw + 6, (W - cw) / (n - 1)) : 0;
  var off = (W - (step * (n - 1) + cw)) / 2;
  layout = { step: step, off: off, n: n };
  var legal = null;
  if (g.phase === 'play' && g.turn === 0 && g.trick.length < M.n) legal = E.legalCards(g.hands[0], g.trick, g.trump).map(function (c) { return c.id; });
  hand.forEach(function (c, i) {
    var d = cardEl(c); d.style.left = (off + i * step) + 'px'; d.dataset.id = c.id; d.style.zIndex = i + 1;
    d.tabIndex = 0;
    if (g.phase === 'skat' && g.decl === 0 && g.sel.indexOf(c.id) >= 0) d.classList.add('sel');
    if (g.phase === 'play' && g.sel[0] === c.id) d.classList.add('sel');
    if (legal && legal.indexOf(c.id) < 0) d.classList.add('dim');
    if (g.newIds && g.newIds.indexOf(c.id) >= 0) d.classList.add('new');
    attachDrag(d, c.id, i);
    d.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onCardTap(c.id); } });
    el.appendChild(d);
  });
}
function renderAll() { renderScore(); renderSeats(); renderTrick(); renderInfo(); renderHand(); }

// ---------- Drag & Tap ----------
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
    if (moved) {
      var ids = g.order.filter(function (x) { return x !== id; }); ids.splice(cur, 0, id); g.order = ids; renderHand();
    } else if (e.type === 'pointerup') onCardTap(id);
  }
  d.addEventListener('pointerup', end); d.addEventListener('pointercancel', end);
}
function relayout(id, ni) {
  var ids = g.order.filter(function (x) { return x !== id; }); ids.splice(ni, 0, id);
  ids.forEach(function (x, idx) {
    if (x === id) return;
    var el = document.querySelector('#hand .card[data-id="' + x + '"]'); if (el) el.style.left = (layout.off + idx * layout.step) + 'px';
  });
}
function onCardTap(id) {
  var card = g.hands[0].filter(function (c) { return c.id === id; })[0]; if (!card) return;
  if (g.phase === 'skat' && g.decl === 0) {
    var k = g.sel.indexOf(id);
    if (k >= 0) g.sel.splice(k, 1); else { if (g.sel.length >= 2) g.sel.shift(); g.sel.push(id); }
    renderHand(); skatButtons(); return;
  }
  if (g.phase === 'play' && g.turn === 0 && g.trick.length < M.n) {
    var legal = E.legalCards(g.hands[0], g.trick, g.trump);
    if (!legal.some(function (c) { return c.id === id; })) { toast(E.illegalReason(g.hands[0], card, g.trick, g.trump)); return; }
    if (g.sel[0] === id) { g.sel = []; playCard(0, card); } else { g.sel = [id]; renderHand(); }
  }
}

// ---------- Match ----------
function newMatch(n) {
  tok++;
  M = { n: n, scores: [], koepfe: [], bock: 0, dealer: E.rnd(n) };
  for (var i = 0; i < entCount(); i++) { M.scores.push(0); M.koepfe.push(0); }
  g = null; buildSeats(); closeModal(); newGame();
}
function newGame() {
  tok++;
  var dl = E.deal(M.n);
  g = {
    phase: 'bid', hands: dl.hands, skat: dl.skat, dealer: M.dealer, vh: (M.dealer + 1) % M.n,
    trump: null, decl: null, bid: 0, kontra: false, re: false, knock: false, counter: false,
    bockGame: M.bock > 0, tricks: [], trick: [], discard: [], sel: [], turn: null, newIds: [], winSeat: null
  };
  g.order = E.sortHand(g.hands[0], null).map(function (c) { return c.id; });
  setActions([]); status('Die Karten werden gemischt und ausgeteilt …');
  renderAll();
  later(startBidding, 1000);
}

// ---------- Reizen ----------
function startBidding() {
  var ord = []; for (var i = 0; i < M.n; i++) ord.push((g.vh + i) % M.n);
  g.bd = E.bidInit(ord); bidLoop();
}
function bestSuits(h) { var m = E.maxCnt(h); return E.SUITS.filter(function (s) { return E.cnt(h, s) === m; }).map(function (s) { return SYM[s]; }).join(' '); }
function bidLoop() {
  var bd = g.bd;
  if (E.bidDone(bd)) return bidFinished();
  var w = E.bidWho(bd);
  if (w.seat === 0) return humanBid(w);
  setActions([]);
  status(w.role === 'sager' ? NAMES[w.seat] + ' reizt …' : NAMES[w.seat] + ' überlegt …');
  later(function () { doBid(E.aiBidAction(bd, g.hands)); }, 900);
}
function doBid(a) {
  var bd = g.bd, n0 = bd.log.length;
  E.bidApply(bd, a, g.hands);
  bd.log.slice(n0).forEach(function (l) { say(l.seat, l.txt); });
  setActions([]);
  later(bidLoop, 700);
}
function humanBid(w) {
  var bd = g.bd, m = E.maxCnt(g.hands[0]), acts = [];
  var info = 'Deine höchste mögliche Ansage: ' + m + (m >= 5 ? ' (' + bestSuits(g.hands[0]) + ')' : '') + '.';
  if (w.role === 'sager') {
    var lead = bd.cur >= 5 ? NAMES[bd.hearer] + ' geht bei ' + bd.cur + ' mit. ' : (bd.hearer === g.vh && bd.ord.indexOf(0) === 1 ? '' : '');
    status(lead + 'Du bist mit Reizen dran. ' + info + (m < 5 ? ' Du hast nicht genug zum Reizen (ab 5).' : ''));
    for (var v = Math.max(5, bd.cur + 1); v <= m; v++) (function (v) { acts.push({ label: String(v), fn: function () { doBid({ t: 'bid', v: v }); } }); })(v);
    if (E.canClaimK(bd, g.hands)) acts.push({ label: 'Kreuz melden', alt: true, fn: function () { doBid({ t: 'claimK' }); } });
    acts.push({ label: 'Weg', alt: true, fn: function () { doBid({ t: 'pass' }); } });
  } else {
    status(NAMES[bd.ord[bd.k]] + ' sagt ' + bd.cur + '. Gehst du mit? ' + info);
    acts.push({ label: 'Ja, ' + bd.cur, disabled: m < bd.cur, fn: function () { doBid({ t: 'ja' }); } });
    acts.push({ label: 'Weg', alt: true, fn: function () { doBid({ t: 'pass' }); } });
  }
  setActions(acts);
}
function bidFinished() {
  var r = E.bidResult(g.bd);
  if (r.none) {
    var vh = r.winner, m = E.maxCnt(g.hands[vh]);
    if (m < 5) return einpassen();
    if (vh === 0) {
      status('Niemand hat gereizt. Als Vorhand darfst du mit 5 spielen.');
      setActions([{ label: 'Mit 5 spielen', fn: function () { wonBid(0, 5, false); } }, { label: 'Einpassen', alt: true, fn: einpassen }]);
      return;
    }
    return wonBid(vh, 5, false);
  }
  wonBid(r.winner, r.val, r.forcedK);
}
function einpassen() {
  setActions([]); status('Alle haben gepasst. Es wird eingepasst und neu gegeben.');
  M.dealer = (M.dealer + 1) % M.n; later(newGame, 2200);
}
function wonBid(decl, val, forcedK) {
  g.decl = decl; g.bid = val; g.forcedK = forcedK; g.phase = 'trump';
  renderAll();
  if (decl === 0) {
    status('Du spielst mit Ansage ' + val + '. Welche Farbe ist Trumpf?' + (forcedK ? ' (Kreuz, wegen Vorrang)' : ''));
    var ch = E.trumpChoices(g.hands[0], val, forcedK);
    setActions(ch.map(function (s) { return { label: SYM[s] + ' ' + SN[s] + ' (' + E.cnt(g.hands[0], s) + ')', suit: s, alt: true, fn: function () { setTrump(s); } }; }));
  } else {
    setActions([]); status(NAMES[decl] + ' hat das Reizen gewonnen (' + val + ') und wählt den Trumpf …');
    var T = E.aiChooseTrump(g.hands[decl], val, forcedK);
    say(decl, SYM[T] + ' ' + SN[T]);
    later(function () { setTrump(T); }, 1500);
  }
}
function setTrump(T) {
  g.trump = T; resort(); renderAll();
  if (M.n === 3) skatPhase(); else knockPhase();
}

// ---------- Skat ----------
function skatPhase() {
  g.phase = 'skat';
  if (g.decl === 0) {
    g.newIds = g.skat.map(function (c) { return c.id; });
    g.hands[0] = g.hands[0].concat(g.skat); resort(); g.sel = [];
    renderAll();
    status('Du hast den Skat aufgenommen. Wähle zwei Karten zum Ablegen. Nicht erlaubt: zwei Zehner, zwei Asse oder Zehner plus Ass.');
    skatButtons();
  } else {
    setActions([]); status(NAMES[g.decl] + ' nimmt den Skat auf und legt zwei Karten ab …');
    var h12 = g.hands[g.decl].concat(g.skat);
    var d = E.aiDiscard(h12, g.trump);
    g.hands[g.decl] = h12.filter(function (c) { return c !== d[0] && c !== d[1]; });
    g.discard = d; renderSeats();
    later(knockPhase, 1600);
  }
}
function skatButtons() {
  var sel = g.sel.map(function (id) { return g.hands[0].filter(function (c) { return c.id === id; })[0]; });
  var okSel = sel.length === 2 && E.discardOk(sel[0], sel[1]);
  setActions([{
    label: 'Ablegen', disabled: !okSel, fn: function () {
      g.discard = sel;
      g.hands[0] = g.hands[0].filter(function (c) { return g.sel.indexOf(c.id) < 0; });
      g.order = g.order.filter(function (id) { return g.sel.indexOf(id) < 0; });
      g.sel = []; g.newIds = []; renderAll(); knockPhase();
    }
  }]);
  if (sel.length === 2 && !okSel) toast('Das darf man nicht ablegen: zwei volle Karten (10 oder Ass).');
}

// ---------- Klopfen, Kontra, Re ----------
function knockPhase() {
  g.phase = 'knock'; g.newIds = []; renderAll();
  if (g.decl === 0) {
    status('Möchtest du klopfen? Dann musst du alle Stiche machen. Es zählen nur Köpfe.');
    setActions([{ label: 'Klopfen', fn: function () { g.knock = true; say(0, 'Klopf!'); renderInfo(); counterPhase(0); } },
      { label: 'Nicht klopfen', alt: true, fn: kontraPhase }]);
  } else {
    setActions([]); status(NAMES[g.decl] + ' überlegt …');
    later(function () {
      if (E.knockWorthy(g.hands[g.decl], g.trump)) { g.knock = true; say(g.decl, 'Klopf!'); renderInfo(); later(function () { counterPhase(0); }, 900); }
      else kontraPhase();
    }, 900);
  }
}
function counterPhase(i) {
  var opp = oppSeats();
  if (i >= opp.length) return startPlay();
  var o = opp[i];
  if (o === 0) {
    status(NAMES[g.decl] + ' hat geklopft und will alle Stiche machen. Gegenklopfen, wenn du mindestens einen Stich bekommst (Köpfe verdoppeln sich).');
    setActions([{ label: 'Gegenklopfen', fn: function () { g.counter = true; say(0, 'Gegenklopf!'); renderInfo(); later(startPlay, 800); } },
      { label: 'Nein', alt: true, fn: function () { counterPhase(i + 1); } }]);
  } else {
    setActions([]); status(NAMES[o] + ' überlegt …');
    later(function () {
      if (E.counterWorthy(g.hands[o])) { g.counter = true; say(o, 'Gegenklopf!'); renderInfo(); later(startPlay, 1000); }
      else counterPhase(i + 1);
    }, 800);
  }
}
function kontraPhase() { g.phase = 'kontra'; askKontra(0); }
function askKontra(i) {
  var opp = oppSeats();
  if (i >= opp.length) return startPlay();
  var o = opp[i];
  if (o === 0) {
    status('Kontra? Die Punkte dieses Spiels werden dann verdoppelt.');
    setActions([{ label: 'Kontra', fn: function () { gotKontra(); } }, { label: 'Kein Kontra', alt: true, fn: function () { askKontra(i + 1); } }]);
  } else {
    setActions([]); status(NAMES[o] + ' überlegt …');
    later(function () {
      if (E.kontraWorthy(g.hands[o], g.trump)) { say(o, 'Kontra!'); gotKontra(); } else askKontra(i + 1);
    }, 800);
  }
}
function gotKontra() {
  g.kontra = true; if (!$('bub0').classList.contains('show')) {} renderInfo();
  if (g.decl === 0) {
    status('Kontra! Willst du mit Re antworten? Das verdoppelt noch einmal.');
    setActions([{ label: 'Re', fn: function () { g.re = true; say(0, 'Re!'); renderInfo(); later(startPlay, 900); } }, { label: 'Kein Re', alt: true, fn: startPlay }]);
  } else {
    setActions([]); status('Kontra! ' + NAMES[g.decl] + ' überlegt …');
    later(function () {
      if (E.reWorthy(g.hands[g.decl], g.trump)) { g.re = true; say(g.decl, 'Re!'); renderInfo(); later(startPlay, 1000); } else startPlay();
    }, 1000);
  }
}

// ---------- Spielen ----------
function startPlay() {
  g.phase = 'play'; g.turn = g.vh; g.trick = []; g.sel = []; renderAll(); setActions([]);
  playLoop();
}
function ctx() { return { T: g.trump, n: M.n, side: sideFn(), handSize: g.hands[0].length + 0 }; }
function playLoop() {
  if (g.trick.length === M.n) return resolveTrick();
  var seat = g.turn; renderSeats(); renderHand();
  if (seat === 0) { status('Du bist dran. Tippe eine Karte an und tippe sie noch einmal zum Ausspielen.'); return; }
  status(NAMES[seat] + ' ist dran …');
  later(function () { playCard(seat, E.aiPlay(seat, g.hands[seat], g.trick, ctx())); }, 800);
}
function playCard(seat, c) {
  g.hands[seat] = g.hands[seat].filter(function (x) { return x.id !== c.id; });
  if (seat === 0) g.order = g.order.filter(function (id) { return id !== c.id; });
  g.trick.push({ seat: seat, card: c }); g.sel = []; g.turn = (seat + 1) % M.n;
  renderTrick(); renderSeats(); renderHand();
  if (g.trick.length === M.n) { status('…'); later(resolveTrick, 600); } else playLoop();
}
function resolveTrick() {
  var w = E.trickWinner(g.trick, g.trump);
  g.winSeat = w; renderTrick();
  g.tricks.push({ winner: w, cards: g.trick.slice() });
  status((w === 0 ? 'Du machst' : NAMES[w] + ' macht') + ' den Stich.');
  later(function () {
    g.trick = []; g.winSeat = null; g.turn = w; renderTrick();
    if (g.hands.every(function (h) { return h.length === 0; })) endGame(); else playLoop();
  }, 1300);
}

// ---------- Wertung ----------
function verb(name, v) { return name === 'Du' ? v.you : (name.indexOf('&') >= 0 ? v.team : v.he); }
function endGame() {
  g.phase = 'end'; setActions([]); renderAll();
  var ds = declSeats(), declPts = 0, declTricks = 0, handSize = g.tricks.length;
  g.discard.forEach(function (c) { declPts += E.cardPts(c); });
  g.tricks.forEach(function (t) { if (ds.indexOf(t.winner) >= 0) { declTricks++; declPts += E.trickPts(t.cards); } });
  var res = E.gameResult({ trump: g.trump, declPts: declPts, kontra: g.kontra, re: g.re, bock: g.bockGame, knock: g.knock, counter: g.counter, declTricks: declTricks, handSize: handSize });
  var dEnt = entOf(g.decl), dName = entName(dEnt), lines = [], title;
  var opp = oppEnts();
  if (res.type === 'knock') {
    if (res.ok) { opp.forEach(function (e) { M.koepfe[e] += res.koepfe; }); title = dName + ' ' + verb(dName, { you: 'schaffst', he: 'schafft', team: 'schaffen' }) + ' alle Stiche';
      lines.push('Gegner bekommen ' + res.koepfe + ' Köpfe: ' + opp.map(entName).join(' und ') + '.'); }
    else { M.koepfe[dEnt] += res.koepfe; title = dName + ' ' + verb(dName, { you: 'verlierst', he: 'verliert', team: 'verlieren' }) + ' das Klopfspiel';
      lines.push(dName + ' ' + verb(dName, { you: 'bekommst', he: 'bekommt', team: 'bekommen' }) + ' ' + res.koepfe + ' Köpfe.'); }
    lines.push('Stiche des Ansagers: ' + declTricks + ' von ' + handSize + '. Es zählen nur Köpfe, keine Punkte.');
    if (res.mult > 1) lines.push('Verdoppelt durch ' + [g.counter ? 'Gegenklopfen' : '', g.bockGame ? 'Bock' : ''].filter(Boolean).join(' und ') + '.');
  } else {
    title = dName + ' ' + (res.win ? verb(dName, { you: 'gewinnst', he: 'gewinnt', team: 'gewinnen' }) : verb(dName, { you: 'verlierst', he: 'verliert', team: 'verlieren' })) + ' mit ' + SYM[g.trump];
    lines.push('Augen: Ansager ' + declPts + ', Gegner ' + (120 - declPts) + '.');
    var how = res.win ? 'Grundwert ' + res.base : 'Verlust zählt doppelt' + (declPts < 30 ? ', unter 30 Augen nochmal doppelt' : '') + ': ' + res.base;
    lines.push(how + (res.mult > 1 ? ', ×' + res.mult + ' (' + [g.kontra ? 'Kontra' : '', g.re ? 'Re' : '', g.bockGame ? 'Bock' : ''].filter(Boolean).join(', ') + ')' : '') + '.');
    if (res.win) { M.scores[dEnt] += res.total; lines.push(dName + ' ' + verb(dName, { you: 'bekommst', he: 'bekommt', team: 'bekommen' }) + ' ' + res.total + ' Punkte.'); }
    else { opp.forEach(function (e) { M.scores[e] += res.total; }); lines.push(opp.map(entName).join(' und ') + ' bekommen je ' + res.total + ' Punkte.'); }
  }
  if (g.bockGame) M.bock--;
  if (g.kontra && g.re) { var add = M.n === 3 ? 3 : 4; M.bock += add; lines.push('Kontra und Re: Es folgen ' + add + ' Bockspiele.'); }
  // Partie zu Ende?
  var winners = [];
  for (var e = 0; e < entCount(); e++) if (M.scores[e] >= 12) winners.push(e);
  var partie = '';
  if (winners.length) {
    var losers = [];
    for (var e2 = 0; e2 < entCount(); e2++) if (winners.indexOf(e2) < 0) { M.koepfe[e2] += 1; losers.push(entName(e2)); }
    partie = '<div class="res"><b>Partie gewonnen: ' + winners.map(entName).join(' und ') + '</b>' + (losers.length ? '<span>' + losers.join(' und ') + ' ' + (losers.length > 1 || losers[0].indexOf('&') >= 0 ? 'bekommen' : (losers[0] === 'Du' ? 'bekommst' : 'bekommt')) + ' einen Kopf.</span>' : '') + '<span>Alle fangen wieder bei 0 an.</span></div>';
    for (var e3 = 0; e3 < entCount(); e3++) M.scores[e3] = 0;
  }
  M.dealer = (M.dealer + 1) % M.n;
  renderScore();
  showModal('<h2>' + title + '</h2><div class="res">' + lines.map(function (l) { return '<span>' + l + '</span>'; }).join('') + '</div>' + partie +
    '<div class="row"><button class="btn" id="mNext">Nächstes Spiel</button></div>');
  $('mNext').addEventListener('click', function () { closeModal(); newGame(); });
}

// ---------- Dialoge ----------
function showModal(html) { $('modal').innerHTML = html; $('overlay').hidden = false; }
function closeModal() { $('overlay').hidden = true; }
function startScreen() {
  showModal('<div class="suits">♣ ♠ <span class="r">♥ ♦</span></div><h2>Melde</h2><p>Das Kartenspiel mit Skatkarten. Reize mit der Zahl deiner Trümpfe, spiele Stiche und sammle 12 Punkte. Mit wie vielen Spielern möchtest du spielen?</p>' +
    '<div class="row"><button class="btn" id="m3">3 Spieler</button><button class="btn" id="m4">4 Spieler</button></div>' +
    '<div class="row"><button class="btn alt" id="mR">Regeln lesen</button></div>');
  $('m3').addEventListener('click', function () { newMatch(3); });
  $('m4').addEventListener('click', function () { newMatch(4); });
  $('mR').addEventListener('click', function () { rules(true); });
}
function rules(fromStart) {
  showModal('<h2>Regeln</h2>' +
    '<h3>Karten</h3><ul><li>32 Skatkarten. 3 Spieler: je 10 Karten und 2 im Skat. 4 Spieler: je 8 Karten, zwei feste Teams (Partner sitzen gegenüber).</li>' +
    '<li>Trumpf von hoch nach niedrig: Kreuz-Dame, die 7 der Trumpffarbe (Spitze), Pik-, Herz-, Karo-Dame, Kreuz-, Pik-, Herz-, Karo-Bube, dann Ass, 10, König, 9, 8 der Trumpffarbe.</li>' +
    '<li>Augen: Ass 11, 10 = 10, König 4, Dame 3, Bube 2, insgesamt 120. Zum Gewinnen braucht man 61.</li></ul>' +
    '<h3>Reizen</h3><ul><li>Angesagt wird die Zahl der Trümpfe: die meiste Karten einer Farbe (mit der 7, ohne Damen und Buben) plus alle Damen und Buben. Ab 5, immer höher, nie mehr als man hat.</li>' +
    '<li>Ablauf wie beim Skat. Bei Gleichstand hat Kreuz Vorrang, sonst der Vorhand. Wer gewinnt, sagt die Trumpffarbe an.</li>' +
    '<li>Alle gepasst: eingepasst und neu gegeben.</li></ul>' +
    '<h3>Skat</h3><ul><li>Der Ansager nimmt die 2 Karten auf und legt 2 ab. Nicht erlaubt: zwei 10er, zwei Asse oder 10 plus Ass.</li></ul>' +
    '<h3>Spiel</h3><ul><li>Die Vorhand spielt aus. Bedienen ist Pflicht, sonst mit Trumpf stechen, sonst frei abwerfen.</li></ul>' +
    '<h3>Punkte</h3><ul><li>Karo, Herz, Pik: 2 Punkte, Kreuz: 4. Über 90 Augen +2, alle 120 +4.</li>' +
    '<li>Verloren: Gegner bekommen das Doppelte, unter 30 Augen nochmal das Doppelte.</li>' +
    '<li>Wer 12 Punkte hat, gewinnt die Partie. Die anderen bekommen einen Kopf, dann geht es bei 0 weiter.</li></ul>' +
    '<h3>Kontra, Re, Klopfen, Bock</h3><ul><li>Kontra (nur Gegner) ×2, Re (nur Ansager) ×4.</li>' +
    '<li>Klopfen: Der Ansager muss alle Stiche machen. Gelingt es, bekommen die Gegner 4 Köpfe, sonst er 8. Gegenklopfen verdoppelt. Es zählen nur Köpfe.</li>' +
    '<li>Nach Kontra und Re folgen 3 (bei 3 Spielern) oder 4 (bei 4 Spielern) Bockspiele, in denen alles doppelt zählt.</li></ul>' +
    '<div class="row"><button class="btn" id="mClose">' + (fromStart ? 'Zurück' : 'Schließen') + '</button></div>');
  $('mClose').addEventListener('click', function () { if (fromStart) startScreen(); else closeModal(); });
}

$('bRules').addEventListener('click', function () { rules(false); });
$('bNew').addEventListener('click', function () {
  showModal('<h2>Neu starten?</h2><p>Punkte und Köpfe gehen verloren.</p><div class="row"><button class="btn" id="mY">Neu starten</button><button class="btn alt" id="mN">Weiterspielen</button></div>');
  $('mY').addEventListener('click', function () { tok++; M = null; g = null; $('seats').innerHTML = ''; $('trick').innerHTML = ''; $('hand').innerHTML = ''; $('info').innerHTML = ''; $('score').innerHTML = ''; setActions([]); status(''); startScreen(); });
  $('mN').addEventListener('click', closeModal);
});
$('bSort').addEventListener('click', function () { if (g) { resort(); renderHand(); } });
window.addEventListener('resize', function () { if (g) renderHand(); });

status('');
startScreen();
})();
