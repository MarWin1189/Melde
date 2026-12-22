(function (root) {
'use strict';

var SUITS = ['K', 'P', 'H', 'R'];
var SUIT_NAME = { K: 'Kreuz', P: 'Pik', H: 'Herz', R: 'Karo' };
var SUIT_SYM = { K: '\u2663', P: '\u2660', H: '\u2665', R: '\u2666' };
var RANKS = ['7', '8', '9', '10', 'B', 'D', 'K', 'A'];
var PTS = { 'A': 11, '10': 10, 'K': 4, 'D': 3, 'B': 2, '9': 0, '8': 0, '7': 0 };
var SUIT_POW = { 'A': 6, '10': 5, 'K': 4, '9': 3, '8': 2, '7': 1 };
var DAME_POW = { K: 100, P: 98, H: 97, R: 96 };
var BUBE_POW = { K: 95, P: 94, H: 93, R: 92 };
var TR_SUIT_POW = { 'A': 91, '10': 90, 'K': 89, '9': 88, '8': 87 };

function cardPts(c) { return PTS[c.r]; }

function mkDeck() {
  var d = [];
  SUITS.forEach(function (s) { RANKS.forEach(function (r) { d.push({ s: s, r: r, id: s + r }); }); });
  return d;
}

function rnd(n) {
  var c = (typeof crypto !== 'undefined' && crypto.getRandomValues) ? crypto : (root.crypto && root.crypto.getRandomValues ? root.crypto : null);
  if (!c && typeof require !== 'undefined') { try { c = require('crypto').webcrypto; } catch (e) {} }
  if (!c) return Math.floor(Math.random() * n);
  var a = new Uint32Array(1);
  var lim = Math.floor(4294967296 / n) * n;
  var x;
  do { c.getRandomValues(a); x = a[0]; } while (x >= lim);
  return x % n;
}

function shuffle(arr) {
  for (var i = arr.length - 1; i > 0; i--) {
    var j = rnd(i + 1);
    var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

// ---- Trumpf ----
function trumpPower(c, T) {
  if (c.r === 'D') return DAME_POW[c.s];
  if (c.r === '7' && c.s === T) return 99;
  if (c.r === 'B') return BUBE_POW[c.s];
  if (c.s === T) return TR_SUIT_POW[c.r];
  return -1;
}
function isTrump(c, T) { return trumpPower(c, T) >= 0; }

function sortHand(h, T) {
  function key(c) {
    if (T) { var p = trumpPower(c, T); if (p >= 0) return 10000 + p; }
    else {
      if (c.r === 'D') return 10000 + 10 + (4 - SUITS.indexOf(c.s));
      if (c.r === 'B') return 10000 + (4 - SUITS.indexOf(c.s));
    }
    return (4 - SUITS.indexOf(c.s)) * 100 + SUIT_POW[c.r];
  }
  return h.slice().sort(function (a, b) { return key(b) - key(a); });
}

// ---- Reizen ----
function cnt(h, s) {
  var n = 0;
  h.forEach(function (c) { if (c.r === 'D' || c.r === 'B') n++; else if (c.s === s) n++; });
  return n;
}
function maxCnt(h) { return Math.max.apply(null, SUITS.map(function (s) { return cnt(h, s); })); }

function deal(n) {
  var d = shuffle(mkDeck());
  var hands = []; for (var i = 0; i < n; i++) hands.push([]);
  var skat = [], p = 0, k;
  function give(per) { for (var s = 0; s < n; s++) for (k = 0; k < per; k++) hands[s].push(d[p++]); }
  if (n === 3) {
    give(3); skat.push(d[p++]); skat.push(d[p++]); give(3); give(4);
  } else {
    give(3); give(3); give(2);
  }
  return { hands: hands, skat: skat };
}

function bidInit(ord) {
  return { ord: ord.slice(), hearer: ord[0], k: 1, cur: 4, stage: 'sager', lastBidder: null, claimK: null, log: [] };
}
function bidWho(bd) {
  if (bd.k >= bd.ord.length) return null;
  return bd.stage === 'sager' ? { seat: bd.ord[bd.k], role: 'sager' } : { seat: bd.hearer, role: 'hearer' };
}
function canClaimK(bd, hands) {
  var w = bidWho(bd);
  if (!w || w.role !== 'sager') return false;
  var S = w.seat;
  return bd.lastBidder === S && bd.cur >= 5 && maxCnt(hands[S]) === bd.cur && cnt(hands[S], 'K') === bd.cur;
}
function bidApply(bd, a, hands) {
  var w = bidWho(bd); if (!w) return;
  var S = bd.ord[bd.k], H = bd.hearer;
  if (bd.stage === 'sager') {
    if (a.t === 'bid') {
      bd.cur = a.v; bd.lastBidder = S; bd.stage = 'hearer';
      bd.log.push({ seat: S, txt: String(a.v) });
    } else if (a.t === 'claimK') {
      var hMax = maxCnt(hands[H]);
      if (hMax === bd.cur && cnt(hands[H], 'K') < bd.cur) {
        bd.log.push({ seat: S, txt: 'Kreuz!' });
        bd.claimK = { seat: S, val: bd.cur };
        bd.hearer = S;
      } else {
        bd.log.push({ seat: S, txt: 'Kreuz!' });
        bd.log.push({ seat: H, txt: 'Vorrang', note: true });
      }
      bd.k++; bd.stage = 'sager'; bd.lastBidder = null;
    } else {
      bd.log.push({ seat: S, txt: 'weg' });
      bd.k++; bd.stage = 'sager'; bd.lastBidder = null;
    }
  } else {
    if (a.t === 'ja') {
      bd.log.push({ seat: H, txt: 'ja' });
      bd.stage = 'sager';
    } else {
      bd.log.push({ seat: H, txt: 'weg' });
      bd.hearer = S; bd.k++; bd.stage = 'sager'; bd.lastBidder = null;
    }
  }
}
function bidDone(bd) { return bd.k >= bd.ord.length; }
function bidResult(bd) {
  var win = bd.hearer, val = bd.cur;
  var none = val < 5;
  var forcedK = !!(bd.claimK && bd.claimK.seat === win && bd.claimK.val === val);
  return { winner: win, val: val, none: none, forcedK: forcedK };
}
function aiBidAction(bd, hands) {
  var w = bidWho(bd); var m = maxCnt(hands[w.seat]);
  if (w.role === 'sager') {
    var next = Math.max(5, bd.cur + 1);
    if (m >= next) return { t: 'bid', v: next };
    if (canClaimK(bd, hands)) return { t: 'claimK' };
    return { t: 'pass' };
  }
  return m >= bd.cur ? { t: 'ja' } : { t: 'pass' };
}

function aiChooseTrump(hand, val, forcedK) {
  if (forcedK) return 'K';
  var best = null, bs = -1;
  SUITS.forEach(function (s) {
    var c = cnt(hand, s); if (c < val) return;
    var sc = c * 10;
    hand.forEach(function (x) {
      if (x.s === s && x.r !== 'D' && x.r !== 'B') {
        if (x.r === '7') sc += 6; if (x.r === 'A') sc += 3; if (x.r === '10') sc += 2;
      }
    });
    if (sc > bs) { bs = sc; best = s; }
  });
  return best || SUITS.slice().sort(function (a, b) { return cnt(hand, b) - cnt(hand, a); })[0];
}
function trumpChoices(hand, val, forcedK) {
  if (forcedK) return ['K'];
  var r = SUITS.filter(function (s) { return cnt(hand, s) >= val; });
  return r.length ? r : [SUITS.slice().sort(function (a, b) { return cnt(hand, b) - cnt(hand, a); })[0]];
}

// ---- Skat ----
function discardOk(a, b) {
  var full = function (c) { return c.r === 'A' || c.r === '10'; };
  return !(full(a) && full(b));
}
// Trumpfgrenze: Wer allein spielt, darf nach dem Ablegen nicht 10 Trümpfe behalten (nur 9),
// außer er hat inklusive Drückerkarten 12 Trümpfe, dann muss er mit 10 spielen.
function trumpCount(h, T) { return h.filter(function (c) { return isTrump(c, T); }).length; }
function discardTrumpNeed(hand12, T) {
  var t = trumpCount(hand12, T);
  if (t >= 12) return 0;
  return Math.max(0, Math.min(2, t - 9));
}
function discardTrumpOk(hand12, cards, T) {
  var d = cards.filter(function (c) { return isTrump(c, T); }).length;
  return d >= discardTrumpNeed(hand12, T);
}
function aiDiscard(hand, T) {
  var asc = hand.slice().sort(function (a, b) { return cardCost(a, T) - cardCost(b, T); });
  var need = discardTrumpNeed(hand, T);
  var tr = asc.filter(function (c) { return isTrump(c, T); }), nt = asc.filter(function (c) { return !isTrump(c, T); });
  var pick = tr.slice(0, need);
  var rest = nt.concat(tr.slice(need));
  for (var i = 0; i < rest.length && pick.length < 2; i++) {
    if (pick.length === 1 && !discardOk(pick[0], rest[i])) continue;
    pick.push(rest[i]);
  }
  return pick;
}
function aiSwapGive(hand, T) {
  var tr = hand.filter(function (c) { return isTrump(c, T); }).sort(function (a, b) { return trumpPower(a, T) - trumpPower(b, T); });
  return tr[0];
}
function aiSwapReturn(hand, T, nonTrumpOnly) {
  var nt = hand.filter(function (c) { return !isTrump(c, T); });
  var pool = nt.length ? nt : hand;
  return pool.slice().sort(function (a, b) { return PTS[b.r] - PTS[a.r] || cardCost(b, T) - cardCost(a, T); })[0];
}
function aiDiscardOld(hand, T) {
  var arr = hand.slice().sort(function (a, b) {
    var sa = isTrump(a, T) ? 1000 + trumpPower(a, T) : SUIT_POW[a.r];
    var sb = isTrump(b, T) ? 1000 + trumpPower(b, T) : SUIT_POW[b.r];
    return sa - sb;
  });
  var a = arr[0], b = arr[1];
  for (var i = 1; i < arr.length; i++) { if (discardOk(a, arr[i])) { b = arr[i]; break; } }
  return [a, b];
}

// ---- Spielen ----
function legalCards(hand, trick, T) {
  if (!trick.length) return hand.slice();
  var led = trick[0].card;
  if (isTrump(led, T)) {
    var tr = hand.filter(function (c) { return isTrump(c, T); });
    return tr.length ? tr : hand.slice();
  }
  var fol = hand.filter(function (c) { return !isTrump(c, T) && c.s === led.s; });
  if (fol.length) return fol;
  var tr2 = hand.filter(function (c) { return isTrump(c, T); });
  return tr2.length ? tr2 : hand.slice();
}
function illegalReason(hand, card, trick, T) {
  if (!trick.length) return '';
  var led = trick[0].card;
  if (isTrump(led, T)) return 'Trumpf wurde gespielt, du musst Trumpf zugeben.';
  var fol = hand.some(function (c) { return !isTrump(c, T) && c.s === led.s; });
  if (fol) return 'Du musst ' + SUIT_NAME[led.s] + ' bedienen.';
  return 'Du kannst nicht bedienen und musst deshalb mit Trumpf stechen.';
}
function trickWinner(tr, T) {
  var best = null;
  var anyT = tr.some(function (x) { return isTrump(x.card, T); });
  if (anyT) {
    tr.forEach(function (x) { var p = trumpPower(x.card, T); if (p >= 0 && (!best || p > best.p)) best = { x: x, p: p }; });
  } else {
    var ls = tr[0].card.s;
    tr.forEach(function (x) { if (x.card.s === ls) { var p = SUIT_POW[x.card.r]; if (!best || p > best.p) best = { x: x, p: p }; } });
  }
  return best.x.seat;
}
function trickPts(tr) { return tr.reduce(function (a, x) { return a + PTS[x.card.r]; }, 0); }

function cardCost(c, T) {
  var p = trumpPower(c, T);
  return p >= 0 ? 100 + p : SUIT_POW[c.r];
}

// ctx: { T, n, side: function(seat)->0/1 (1 = Alleinspieler/Ansagerseite), handSize }
function aiPlay(seat, hand, trick, ctx) {
  var T = ctx.T;
  var legal = legalCards(hand, trick, T);
  if (legal.length === 1) return legal[0];
  var mySide = ctx.side(seat);
  var byCost = function (a, b) { return cardCost(a, T) - cardCost(b, T); };
  if (!trick.length) {
    var trumps = hand.filter(function (c) { return isTrump(c, T); });
    if (mySide === 1) {
      if (trumps.length >= Math.ceil(hand.length / 2)) {
        return trumps.sort(function (a, b) { return trumpPower(b, T) - trumpPower(a, T); })[0];
      }
      var aces = hand.filter(function (c) { return !isTrump(c, T) && c.r === 'A'; });
      if (aces.length) return aces[0];
      var nt = hand.filter(function (c) { return !isTrump(c, T); }).sort(byCost);
      return nt.length ? nt[0] : legal.sort(byCost)[0];
    }
    var nt2 = hand.filter(function (c) { return !isTrump(c, T); });
    var aces2 = nt2.filter(function (c) { return c.r === 'A'; });
    if (aces2.length) return aces2[0];
    if (nt2.length) return nt2.sort(function (a, b) { return PTS[a.r] - PTS[b.r] || byCost(a, b); })[0];
    return legal.sort(byCost)[0];
  }
  var curWin = trickWinner(trick, T);
  var partnerWin = ctx.side(curWin) === mySide && curWin !== seat;
  var last = trick.length === ctx.n - 1;
  var win = legal.filter(function (c) {
    return trickWinner(trick.concat([{ seat: seat, card: c }]), T) === seat;
  });
  if (partnerWin) {
    if (last) {
      return legal.slice().sort(function (a, b) { return PTS[b.r] - PTS[a.r] || byCost(a, b); })[0];
    }
    var lowp = legal.slice().sort(function (a, b) { return PTS[a.r] - PTS[b.r] || byCost(a, b); });
    return lowp[0];
  }
  if (win.length) {
    var tp = trickPts(trick);
    var cheapest = win.slice().sort(byCost)[0];
    var costly = isTrump(cheapest, T) && trumpPower(cheapest, T) >= 95;
    if (tp >= 4 || mySide === 1 || !costly || last) return cheapest;
  }
  return legal.slice().sort(function (a, b) { return PTS[a.r] - PTS[b.r] || byCost(a, b); })[0];
}

// ---- Klopfen / Kontra / Re (Computer) ----
function hasKD(h) { return h.some(function (c) { return c.id === 'KD'; }); }
function has7T(h, T) { return h.some(function (c) { return c.r === '7' && c.s === T; }); }
function trumpCount(h, T) { return h.filter(function (c) { return isTrump(c, T); }).length; }
function knockWorthy(h, T) { return hasKD(h) && has7T(h, T) && trumpCount(h, T) >= h.length - 2; }
function counterWorthy(h) { return hasKD(h); }
function kontraWorthy(h, T) { return hasKD(h) && trumpCount(h, T) >= 4; }
function reWorthy(h, T) { return hasKD(h) && trumpCount(h, T) >= h.length - 3; }

// ---- Wertung ----
function gameResult(o) {
  var base = o.trump === 'K' ? 4 : 2;
  if (o.knock) {
    var m = (o.counter ? 2 : 1) * (o.bock ? 2 : 1);
    var ok = o.declTricks === o.handSize;
    return { type: 'knock', ok: ok, koepfe: (ok ? 4 : 8) * m, mult: m };
  }
  var km = o.kontra ? (o.re ? 4 : 2) : 1;
  var mult = km * (o.bock ? 2 : 1);
  var d = o.declPts;
  if (d >= 61) {
    var v = base; if (d >= 91) v += 2; if (d === 120) v += 4;
    return { type: 'normal', win: true, base: v, mult: mult, total: v * mult, km: km };
  }
  var v2 = base * 2; if (d < 30) v2 *= 2;
  return { type: 'normal', win: false, base: v2, mult: mult, total: v2 * mult, km: km };
}

var E = {
  SUITS: SUITS, SUIT_NAME: SUIT_NAME, SUIT_SYM: SUIT_SYM, RANKS: RANKS, PTS: PTS, SUIT_POW: SUIT_POW,
  cardPts: cardPts, mkDeck: mkDeck, rnd: rnd, shuffle: shuffle, trumpPower: trumpPower, isTrump: isTrump,
  sortHand: sortHand, cnt: cnt, maxCnt: maxCnt, deal: deal, bidInit: bidInit, bidWho: bidWho, canClaimK: canClaimK,
  bidApply: bidApply, bidDone: bidDone, bidResult: bidResult, aiBidAction: aiBidAction, aiChooseTrump: aiChooseTrump,
  trumpChoices: trumpChoices, discardOk: discardOk, aiDiscard: aiDiscard, legalCards: legalCards,
  illegalReason: illegalReason, trickWinner: trickWinner, trickPts: trickPts, aiPlay: aiPlay,
  hasKD: hasKD, knockWorthy: knockWorthy, counterWorthy: counterWorthy, kontraWorthy: kontraWorthy,
  reWorthy: reWorthy, gameResult: gameResult, trumpCount: trumpCount, discardTrumpNeed: discardTrumpNeed,
  discardTrumpOk: discardTrumpOk, aiSwapGive: aiSwapGive, aiSwapReturn: aiSwapReturn, cardCost: cardCost
};
if (typeof module !== 'undefined' && module.exports) module.exports = E; else root.E = E;
})(typeof window !== 'undefined' ? window : this);
