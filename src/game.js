(function (root) {
'use strict';
var E = root.E || (typeof require !== 'undefined' ? require('./engine.js') : null);
var SYM = E.SUIT_SYM;
var PRE_MS = 12000;

function lbl(c) { return SYM[c.s] + c.r; }

// Spielablauf auf der Seite des Gastgebers. Jeder Mensch bekommt seine eigene Sicht (view).
// cfg: { n, names[], human[], send(seat, msg) }
function createGame(cfg) {
  var n = cfg.n;
  var M = { n: n, names: cfg.names.slice(), human: cfg.human.slice(), scores: [], koepfe: [], bock: 0, dealer: E.rnd(n) };
  var ec = n === 3 ? 3 : 2;
  for (var i = 0; i < ec; i++) { M.scores.push(0); M.koepfe.push(0); }
  var g = null, pending = null, tok = 0, gameNo = 0, evs = [], msg = { all: '', per: {} };

  function later(fn, ms) { var t = tok; setTimeout(function () { if (t === tok) fn(); }, ms); }
  function entOf(s) { return n === 3 ? s : s % 2; }
  function entName(e) { return n === 3 ? M.names[e] : M.names[e] + ' & ' + M.names[e + 2]; }
  function declSeats() { return n === 3 ? [g.decl] : [g.decl, (g.decl + 2) % 4]; }
  function isDeclSide(s) { return declSeats().indexOf(s) >= 0; }
  function oppSeats() {
    var ds = declSeats(), r = [];
    for (var k = 1; k < n; k++) { var s = (g.decl + k) % n; if (ds.indexOf(s) < 0) r.push(s); }
    return r;
  }
  function oppEnts() { var r = []; oppSeats().forEach(function (s) { var e = entOf(s); if (r.indexOf(e) < 0) r.push(e); }); return r; }
  function sideFn() { var ds = declSeats(); return function (s) { return ds.indexOf(s) >= 0 ? 1 : 0; }; }
  function say(seat, txt) { evs.push({ seat: seat, txt: txt }); }
  function setMsg(all, per) { msg = { all: all, per: per || {} }; }
  function partnerOf(s) {
    if (n === 4) return (s + 2) % 4;
    var o = oppSeats(); return o[0] === s ? o[1] : o[0];
  }
  function humans() { var r = []; for (var s = 0; s < n; s++) if (M.human[s]) r.push(s); return r; }

  function open() { return g && (g.phase === 'pre' || (g.phase === 'play' && g.played === 0)); }
  function can(seat) {
    var o = open(), d = seat === g.decl, side = g.decl !== null && isDeclSide(seat);
    return {
      knock: !!(o && d && !g.knock && !g.kontra),
      counter: !!(o && g.decl !== null && !side && g.knock && !g.counter),
      kontra: !!(o && g.decl !== null && !side && !g.kontra && !g.knock),
      re: !!(o && d && g.kontra && !g.re)
    };
  }

  function lastTrickInfo() {
    var done = g.tricks.slice();
    if (g.trick.length === n && g.winSeat !== null) done.pop();
    var t = done[done.length - 1];
    return t ? { cards: t.cards, winner: t.winner } : null;
  }

  function view(seat) {
    var p = pending && pending.seat === seat ? pending.prompt : null;
    return {
      gameNo: gameNo, n: n, you: seat, names: M.names, human: M.human,
      scores: M.scores, koepfe: M.koepfe, bock: M.bock,
      dealer: g.dealer, vh: g.vh, phase: g.phase, decl: g.decl, bid: g.bid, trump: g.trump,
      kontra: g.kontra, re: g.re, knock: g.knock, counter: g.counter, bockGame: g.bockGame,
      hand: g.hands[seat], counts: g.hands.map(function (h) { return h.length; }),
      trick: g.trick, winSeat: g.winSeat, turn: g.turn,
      prompt: p, msg: msg.per[seat] || msg.all,
      newIds: g.newIdsSeat === seat ? g.newIds : [],
      result: g.phase === 'end' ? g.result : null,
      lastTrick: lastTrickInfo(),
      can: g.decl !== null ? can(seat) : { knock: false, counter: false, kontra: false, re: false },
      ready: !!(g.ready && g.ready[seat]), preLeft: g.phase === 'pre' ? Math.max(0, g.preUntil - Date.now()) : 0,
      events: evs
    };
  }
  function broadcast() {
    if (!g) return;
    for (var s = 0; s < n; s++) if (M.human[s]) cfg.send(s, { t: 'state', v: view(s) });
    evs = [];
  }
  function ask(seat, prompt, onAction, aiFn) {
    if (M.human[seat]) { pending = { seat: seat, prompt: prompt, onAction: onAction, aiFn: aiFn }; broadcast(); }
    else { pending = null; broadcast(); later(aiFn, 900); }
  }

  function act(seat, a) {
    if (!a || !g) return;
    if (a.t === 'next') { if (g.phase === 'end' && g.waitNext) { g.waitNext = false; newGame(); } return; }
    if (a.t === 'ready') { if (g.phase === 'pre') { g.ready[seat] = true; checkReady(); } return; }
    if (a.t === 'knock' || a.t === 'counter' || a.t === 'kontra' || a.t === 're') {
      var c = can(seat);
      if (!c[a.t]) { cfg.send(seat, { t: 'toast', m: 'Das geht jetzt nicht mehr.' }); return; }
      if (a.t === 'knock') doKnock(seat); else if (a.t === 'counter') doCounter(seat); else if (a.t === 'kontra') doKontra(seat); else doRe(seat);
      return;
    }
    if (!pending || pending.seat !== seat) return;
    var p = pending; pending = null;
    var r = p.onAction(a);
    if (r === false || typeof r === 'string') {
      pending = p;
      if (typeof r === 'string') cfg.send(seat, { t: 'toast', m: r });
    }
  }
  function setHuman(seat, flag) {
    M.human[seat] = flag;
    if (!flag) {
      say(seat, 'Computer');
      if (pending && pending.seat === seat) { var p = pending; pending = null; later(p.aiFn, 800); }
      if (g) { if (g.phase === 'pre') checkReady(); broadcast(); }
    }
  }

  // ---------- Spiel ----------
  function newGame() {
    tok++; gameNo++;
    var dl = E.deal(n);
    g = {
      phase: 'bid', hands: dl.hands, skat: dl.skat, dealer: M.dealer, vh: (M.dealer + 1) % n,
      trump: null, decl: null, bid: 0, kontra: false, re: false, knock: false, counter: false,
      bockGame: M.bock > 0, tricks: [], trick: [], discard: [], turn: null, winSeat: null, newIds: [], newIdsSeat: null,
      result: null, waitNext: false, played: 0, ready: {}, preUntil: 0
    };
    pending = null;
    setMsg('Die Karten werden gemischt und ausgeteilt …'); broadcast();
    later(startBidding, 1000);
  }

  // ---------- Reizen ----------
  function startBidding() {
    var ord = []; for (var k = 0; k < n; k++) ord.push((g.vh + k) % n);
    g.bd = E.bidInit(ord); bidLoop();
  }
  function bestSuits(h) { var m = E.maxCnt(h); return E.SUITS.filter(function (s) { return E.cnt(h, s) === m; }).map(function (s) { return SYM[s]; }).join(' '); }
  function bidLoop() {
    var bd = g.bd;
    if (E.bidDone(bd)) return bidFinished();
    var w = E.bidWho(bd), seat = w.seat, h = g.hands[seat], m = E.maxCnt(h);
    var limit = n === 3 ? 10 : 8;
    var aiFn = function () { doBid(E.aiBidAction(bd, g.hands)); };
    var generic = '';
    if (!M.human[seat]) { setMsg(generic); return ask(seat, null, null, aiFn); }
    var info = '';
    var prompt, text, opts = [];
    if (w.role === 'sager') {
      for (var v = Math.max(5, bd.cur + 1); v <= limit; v++) opts.push(v);
      prompt = { type: 'bidSager', opts: opts, canClaimK: E.canClaimK(bd, g.hands), cur: bd.cur, max: limit };
      text = (bd.cur >= 5 ? M.names[bd.hearer] + ' geht bei ' + bd.cur + ' mit. ' : '') + 'Dein Gebot:';
    } else {
      prompt = { type: 'bidHearer', cur: bd.cur, max: limit };
      text = 'Gehst du bei ' + bd.cur + ' mit?';
    }
    var per = {}; per[seat] = text; setMsg(generic, per);
    ask(seat, prompt, function (a) {
      if (w.role === 'sager') {
        if (a.t === 'bid' && opts.indexOf(a.v) >= 0) { doBid(a); return true; }
        if (a.t === 'claimK' && prompt.canClaimK) { doBid(a); return true; }
        if (a.t === 'pass') { doBid(a); return true; }
      } else {
        if (a.t === 'ja' && limit >= bd.cur) { doBid(a); return true; }
        if (a.t === 'pass') { doBid(a); return true; }
      }
      return false;
    }, aiFn);
  }
  function doBid(a) {
    var bd = g.bd, n0 = bd.log.length;
    E.bidApply(bd, a, g.hands);
    bd.log.slice(n0).forEach(function (l) { say(l.seat, l.txt); });
    pending = null; broadcast();
    later(bidLoop, 700);
  }
  function bidFinished() {
    var r = E.bidResult(g.bd);
    if (r.none) {
      var vh = r.winner, m = E.maxCnt(g.hands[vh]);
      if (m < 5) return einpassen();
      if (M.human[vh]) {
        var per = {}; per[vh] = 'Niemand hat gereizt. Als Vorhand darfst du mit 5 spielen.';
        setMsg(M.names[vh] + ' überlegt …', per);
        return ask(vh, { type: 'vhPlay' }, function (a) {
          if (a.t === 'play5') { wonBid(vh, 5, false); return true; }
          if (a.t === 'einpassen') { einpassen(); return true; }
          return false;
        }, function () { wonBid(vh, 5, false); });
      }
      return wonBid(vh, 5, false);
    }
    wonBid(r.winner, r.val, r.forcedK);
  }
  function einpassen() {
    pending = null; setMsg('Alle haben gepasst. Es wird eingepasst und neu gegeben.'); broadcast();
    M.dealer = (M.dealer + 1) % n; later(newGame, 2200);
  }
  function wonBid(decl, val, forcedK) {
    g.decl = decl; g.bid = val; g.forcedK = forcedK; g.phase = 'trump';
    var h = g.hands[decl];
    var aiFn = function () {
      var T = E.aiChooseTrump(h, val, forcedK);
      say(decl, SYM[T] + ' ' + E.SUIT_NAME[T]); broadcast();
      later(function () { setTrump(T); }, 1500);
    };
    var generic = M.names[decl] + ' hat das Reizen gewonnen (' + val + ') und wählt den Trumpf …';
    if (!M.human[decl]) { setMsg(generic); return ask(decl, null, null, aiFn); }
    var choices = forcedK ? ['K'] : E.SUITS.slice();
        var per = {}; per[decl] = 'Du spielst mit Ansage ' + val + '. Welche Farbe ist Trumpf?' + (forcedK ? ' (Kreuz, wegen Vorrang)' : '');
    setMsg(generic, per);
    ask(decl, { type: 'trump', choices: choices.map(function (s) { return { s: s, c: E.cnt(h, s) }; }) }, function (a) {
      if (a.t === 'trump' && choices.indexOf(a.s) >= 0) { setTrump(a.s); return true; }
      return false;
    }, aiFn);
  }
  function setTrump(T) {
    g.trump = T; pending = null; broadcast();
    swapPhase();
  }

  // ---------- Trumpf an Partner abgeben ----------
  function swapPhase() {
    g.phase = 'swap';
    var queue = [];
    if (n === 3) queue = oppSeats(); else for (var k = 0; k < 4; k++) queue.push((g.vh + k) % 4);
    var idx = 0;
    function next() {
      if (idx >= queue.length) return afterSwap();
      var s = queue[idx++], h = g.hands[s], t = E.trumpCount(h, g.trump);
      if (t === h.length) return doGive(s, true);
      if (t === 1) return doGive(s, false);
      next();
    }
    function doGive(s, forced) {
      var p = partnerOf(s), h = g.hands[s], per = {};
      var tr = h.filter(function (c) { return E.isTrump(c, g.trump); });
      var generic = M.names[s] + ' prüft, ob ein Trumpf an ' + M.names[p] + ' geht …';
      per[s] = forced
        ? 'Du hast ' + h.length + ' Trümpfe. Das ist zu viel: Gib einen Trumpf an deinen Partner ' + M.names[p] + ' ab.'
        : 'Du hast nur einen Trumpf. Du darfst ihn an deinen Partner ' + M.names[p] + ' geben, musst ihn aber den Gegnern zeigen.';
      setMsg(generic, per);
      var aiFn = function () {
        if (forced) return finishGive(s, p, E.aiSwapGive(h, g.trump), true);
        var c = tr[0];
        if (c.id !== 'KD' && !(c.r === '7' && c.s === g.trump) && E.rnd(10) < 6) return finishGive(s, p, c, false);
        next();
      };
      ask(s, { type: 'swapGive', forced: forced, ids: tr.map(function (c) { return c.id; }) }, function (a) {
        if (a.t === 'swapSkip' && !forced) { next(); return true; }
        if (a.t !== 'swapGive') return false;
        var c = tr.filter(function (x) { return x.id === a.id; })[0];
        if (!c) return false;
        finishGive(s, p, c, forced); return true;
      }, aiFn);
    }
    function finishGive(s, p, card, forced) {
      pending = null;
      g.hands[s] = g.hands[s].filter(function (c) { return c.id !== card.id; });
      g.hands[p] = g.hands[p].concat([card]);
      g.newIds = [card.id]; g.newIdsSeat = p;
      var per = {};
      if (!forced) {
        say(s, 'Trumpf ' + lbl(card));
        setMsg(M.names[s] + ' gibt ' + M.names[p] + ' den einzelnen Trumpf ' + lbl(card) + ' (offen gezeigt). ' + M.names[p] + ' gibt verdeckt eine Karte zurück.');
        per[p] = M.names[s] + ' gibt dir den einzelnen Trumpf ' + lbl(card) + '. Gib verdeckt eine Karte zurück.';
      } else {
        setMsg(M.names[s] + ' hat zu viele Trümpfe und gibt eine Karte an ' + M.names[p] + ' ab. ' + M.names[p] + ' gibt verdeckt eine Karte zurück.');
        per[p] = M.names[s] + ' hat zu viele Trümpfe und gibt dir eine Karte. Gib verdeckt eine Nicht-Trumpf-Karte zurück.';
      }
      msg.per = per;
      // Hätte der Partner danach nur Trümpfe, muss er einen Trumpf zurückgeben
      var mustTrump = E.trumpCount(g.hands[p], g.trump) >= g.hands[p].length - 1;
      if (mustTrump) per[p] += ' Du hättest sonst nur Trümpfe auf der Hand, gib deshalb einen Trumpf zurück.';
      var aiFn = function () { finishReturn(s, p, mustTrump ? E.aiSwapGive(g.hands[p], g.trump) : E.aiSwapReturn(g.hands[p], g.trump, forced), forced); };
      ask(p, { type: 'swapReturn', nonTrump: forced && !mustTrump, mustTrump: mustTrump }, function (a) {
        if (a.t !== 'swapReturn') return false;
        var c = g.hands[p].filter(function (x) { return x.id === a.id; })[0];
        if (!c) return false;
        if (mustTrump && !E.isTrump(c, g.trump)) return 'Du darfst nicht alle Karten als Trumpf behalten: gib einen Trumpf zurück.';
        if (forced && E.isTrump(c, g.trump) && g.hands[p].some(function (x) { return !E.isTrump(x, g.trump); })) return 'Gib eine Karte zurück, die kein Trumpf ist.';
        finishReturn(s, p, c, forced); return true;
      }, aiFn);
    }
    function finishReturn(s, p, c, forced) {
      pending = null;
      g.hands[p] = g.hands[p].filter(function (x) { return x.id !== c.id; });
      g.hands[s] = g.hands[s].concat([c]);
      g.newIds = [c.id]; g.newIdsSeat = s;
      var per = {}; per[s] = M.names[p] + ' hat dir verdeckt eine Karte zurückgegeben.';
      setMsg(M.names[p] + ' hat verdeckt eine Karte zurückgegeben.', per);
      broadcast();
      later(function () { g.newIds = []; g.newIdsSeat = null; next(); }, 1300);
    }
    next();
  }
  function afterSwap() {
    g.newIds = []; g.newIdsSeat = null; pending = null;
    if (n === 3) skatPhase(); else { g.haveCount = E.cnt(g.hands[g.decl], g.trump); g.bluffFail = g.haveCount < g.bid; prePhase(); }
  }

  // ---------- Skat ----------
  function skatPhase() {
    g.phase = 'skat';
    var d = g.decl;
    g.hands[d] = g.hands[d].concat(g.skat);
    var hand12 = g.hands[d].slice();
    g.haveCount = E.cnt(hand12, g.trump);
    g.bluffFail = g.haveCount < g.bid;
    var doDiscard = function (cards) {
      g.discard = cards;
      g.hands[d] = g.hands[d].filter(function (c) { return cards.indexOf(c) < 0; });
      g.newIds = []; g.newIdsSeat = null;
      prePhase();
    };
    var aiFn = function () { doDiscard(E.aiDiscard(g.hands[d], g.trump)); };
    var generic = M.names[d] + ' nimmt die Drückerkarten auf und legt zwei Karten ab …';
    if (!M.human[d]) { setMsg(generic); return ask(d, null, null, function () { later(aiFn, 700); }); }
    g.newIds = g.skat.map(function (c) { return c.id; }); g.newIdsSeat = d;
    var need = E.discardTrumpNeed(hand12, g.trump), per = {};
    per[d] = 'Du hast die Drückerkarten aufgenommen.' + (g.bluffFail ? ' Achtung: Du hast nur ' + g.haveCount + ' statt der angesagten ' + g.bid + '. Das Spiel ist damit verloren, du kannst es aber zu Ende spielen.' : '') + ' Wähle zwei Karten zum Ablegen. Nicht erlaubt: zwei Zehner, zwei Asse oder Zehner plus Ass.' +
      (need > 0 ? ' Du darfst nicht 10 Trümpfe behalten, lege mindestens ' + need + (need === 1 ? ' Trumpf' : ' Trümpfe') + ' ab.' : '');
    setMsg(generic, per);
    ask(d, { type: 'discard', needTrump: need }, function (a) {
      if (a.t !== 'discard' || !a.ids || a.ids.length !== 2 || a.ids[0] === a.ids[1]) return false;
      var cards = a.ids.map(function (id) { return g.hands[d].filter(function (c) { return c.id === id; })[0]; });
      if (!cards[0] || !cards[1]) return false;
      if (!E.discardOk(cards[0], cards[1])) return 'Das darf man nicht ablegen: zwei volle Karten (10 oder Ass).';
      if (!E.discardTrumpOk(hand12, cards, g.trump)) return 'Du darfst nicht 10 Trümpfe behalten. Lege mindestens ' + need + (need === 1 ? ' Trumpf' : ' Trümpfe') + ' ab.';
      doDiscard(cards); return true;
    }, aiFn);
  }

  // ---------- Klopfen, Kontra, Re (freiwillig per Knopf) ----------
  function prePhase() {
    g.phase = 'pre'; g.newIds = []; g.newIdsSeat = null; g.preUntil = Date.now() + PRE_MS; g.ready = {};
    pending = null;
    var per = {}, d = g.decl;
    for (var s = 0; s < n; s++) if (M.human[s]) {
      per[s] = s === d ? 'Dein Spiel steht. Du kannst jetzt klopfen oder gleich loslegen.'
        : (isDeclSide(s) ? 'Gleich geht es los. Du spielst mit ' + M.names[d] + '.' : 'Gleich geht es los. Du kannst Kontra sagen.');
    }
    setMsg('Letzte Chance für Klopfen, Kontra und Re …', per);
    broadcast();
    later(function () { if (g.phase === 'pre') startPlay(); }, PRE_MS);
    // Computer entscheiden von sich aus
    later(function () {
      if (g.phase !== 'pre') return;
      if (!M.human[d] && can(d).knock && E.knockWorthy(g.hands[d], g.trump)) doKnock(d);
    }, 1500);
    later(function () {
      if (g.phase !== 'pre') return;
      oppSeats().forEach(function (o) {
        if (M.human[o]) return;
        if (g.knock) { if (can(o).counter && E.counterWorthy(g.hands[o])) doCounter(o); }
        else if (can(o).kontra && E.kontraWorthy(g.hands[o], g.trump)) doKontra(o);
      });
    }, 2600);
    later(checkReady, 400);
  }
  function checkReady() {
    if (!g || g.phase !== 'pre') return;
    var hs = humans();
    if (hs.length && hs.every(function (s) { return g.ready[s]; })) { later(function () { if (g.phase === 'pre') startPlay(); }, 600); }
    else broadcast();
  }
  function doKnock(seat) {
    g.knock = true; say(seat, 'Klopf!');
    setMsg(M.names[seat] + ' klopft und will alle Stiche machen!'); broadcast();
    oppSeats().forEach(function (o, i) {
      if (M.human[o]) return;
      later(function () { if (open() && can(o).counter && E.counterWorthy(g.hands[o])) doCounter(o); }, 1100 + i * 700);
    });
  }
  function doCounter(seat) {
    g.counter = true; say(seat, 'Gegenklopf!');
    setMsg(M.names[seat] + ' klopft dagegen: die Köpfe verdoppeln sich.'); broadcast();
  }
  function doKontra(seat) {
    g.kontra = true; say(seat, 'Kontra!');
    setMsg(M.names[seat] + ' sagt Kontra!'); broadcast();
    var d = g.decl;
    if (!M.human[d]) later(function () { if (open() && can(d).re && E.reWorthy(g.hands[d], g.trump)) doRe(d); }, 1200);
  }
  function doRe(seat) {
    g.re = true; say(seat, 'Re!');
    setMsg(M.names[seat] + ' antwortet mit Re!'); broadcast();
  }

  // ---------- Spielen ----------
  function startPlay() {
    g.phase = 'play'; g.turn = g.vh; g.trick = []; pending = null; playLoop();
  }
  function ctx() {
    var seen = []; g.tricks.forEach(function (t) { t.cards.forEach(function (x) { seen.push(x.card); }); });
    return { T: g.trump, n: n, side: sideFn(), handSize: 0, seen: seen, knock: !!g.knock };
  }
  function playLoop() {
    if (g.trick.length === n) return resolveTrick();
    var seat = g.turn, per = {};
    per[seat] = 'Du bist dran. Tippe eine Karte an, um sie auszuspielen.';
    setMsg(M.names[seat] + ' ist dran …', per);
    ask(seat, { type: 'play' }, function (a) {
      if (a.t !== 'play') return false;
      var card = g.hands[seat].filter(function (c) { return c.id === a.id; })[0];
      if (!card) return false;
      var legal = E.legalCards(g.hands[seat], g.trick, g.trump);
      if (!legal.some(function (c) { return c.id === card.id; })) return 'Diese Karte darfst du jetzt nicht spielen.';
      playCard(seat, card); return true;
    }, function () { playCard(seat, E.aiPlay(seat, g.hands[seat], g.trick, ctx())); });
  }
  function playCard(seat, c) {
    g.hands[seat] = g.hands[seat].filter(function (x) { return x.id !== c.id; });
    g.trick.push({ seat: seat, card: c }); g.turn = (seat + 1) % n; pending = null; g.played++;
    if (g.trick.length === n) { setMsg('…'); broadcast(); later(resolveTrick, 600); }
    else playLoop();
  }
  function resolveTrick() {
    var w = E.trickWinner(g.trick, g.trump);
    g.winSeat = w; g.tricks.push({ winner: w, cards: g.trick.slice() });
    var knockBroken = g.knock && !isDeclSide(w);
    setMsg(M.names[w] + ' macht den Stich.' + (knockBroken ? ' Das Klopfspiel ist verloren.' : '')); broadcast();
    later(function () {
      g.trick = []; g.winSeat = null; g.turn = w;
      if (knockBroken || g.hands.every(function (h) { return h.length === 0; })) endGame(); else playLoop();
    }, 1300);
  }

  // ---------- Wertung ----------
  function isTeam(name) { return name.indexOf(' & ') >= 0; }
  function vb(name, one, team) { return isTeam(name) ? team : one; }
  function endGame() {
    g.phase = 'end'; pending = null;
    var ds = declSeats(), declPts = 0, declTricks = 0, handSize = n === 3 ? 10 : 8;
    g.discard.forEach(function (c) { declPts += E.cardPts(c); });
    g.tricks.forEach(function (t) { if (ds.indexOf(t.winner) >= 0) { declTricks++; declPts += E.trickPts(t.cards); } });
    var bf = !!g.bluffFail;
    var res = E.gameResult({ trump: g.trump, declPts: bf ? Math.min(declPts, 60) : declPts, kontra: g.kontra, re: g.re, bock: g.bockGame, knock: g.knock, counter: g.counter, declTricks: bf ? 0 : declTricks, handSize: handSize });
    var dEnt = entOf(g.decl), dName = entName(dEnt), lines = [], title, opp = oppEnts();
    var oppNames = opp.map(entName).join(' und ');
    if (bf) lines.push('Angesagt waren ' + g.bid + ', vorhanden waren nur ' + g.haveCount + ' Trümpfe. Das Spiel gilt als verloren.');
    if (res.type === 'knock') {
      if (res.ok) {
        opp.forEach(function (e) { M.koepfe[e] += res.koepfe; });
        title = dName + ' ' + vb(dName, 'schafft', 'schaffen') + ' alle Stiche';
        lines.push(oppNames + ' ' + (opp.length > 1 || isTeam(oppNames) ? 'bekommen' : 'bekommt') + ' je ' + res.koepfe + ' Köpfe.');
      } else {
        M.koepfe[dEnt] += res.koepfe;
        title = dName + ' ' + vb(dName, 'verliert', 'verlieren') + ' das Klopfspiel';
        lines.push(dName + ' ' + vb(dName, 'bekommt', 'bekommen') + ' ' + res.koepfe + ' Köpfe.');
      }
      lines.push(res.ok ? 'Alle ' + handSize + ' Stiche gemacht. Es zählen nur Köpfe, keine Punkte.' : (bf ? 'Die Ansage wurde nicht erfüllt. Es zählen nur Köpfe, keine Punkte.' : 'Ein Gegner hat einen Stich gemacht, das Spiel war sofort zu Ende. Es zählen nur Köpfe, keine Punkte.'));
      if (res.mult > 1) lines.push('Verdoppelt durch ' + [g.counter ? 'Gegenklopfen' : '', g.bockGame ? 'Bock' : ''].filter(Boolean).join(' und ') + '.');
    } else {
      title = dName + ' ' + (res.win ? vb(dName, 'gewinnt', 'gewinnen') : vb(dName, 'verliert', 'verlieren')) + ' mit ' + SYM[g.trump];
      lines.push('Augen: Ansager ' + declPts + ', Gegner ' + (120 - declPts) + '.');
      var how = res.win ? 'Grundwert ' + res.base : 'Verlust zählt doppelt' + (declPts < 30 ? ', unter 30 Augen nochmal doppelt' : '') + ': ' + res.base;
      var ml = [g.kontra ? 'Kontra' : '', g.re ? 'Re' : '', g.bockGame ? 'Bock' : ''].filter(Boolean).join(', ');
      lines.push(how + (res.mult > 1 ? ', ×' + res.mult + ' (' + ml + ')' : '') + '.');
      if (res.allK) { opp.forEach(function (e) { M.koepfe[e] += res.oppKoepfe; }); lines.push('Alle Stiche mit Kreuz: Keine Punkte. ' + oppNames + ' ' + (opp.length > 1 || isTeam(oppNames) ? 'bekommen' : 'bekommt') + ' je ' + res.oppKoepfe + (res.oppKoepfe === 1 ? ' Kopf.' : ' Köpfe.')); }
      else if (res.all) { M.scores[dEnt] += res.total; lines.push('Alle Stiche gemacht: ' + res.total + ' Punkte' + (res.mult > 1 ? ' (6 × ' + res.mult + ')' : '') + ' für ' + dName + '.'); }
      else if (res.win) { M.scores[dEnt] += res.total; lines.push(dName + ' ' + vb(dName, 'bekommt', 'bekommen') + ' ' + res.total + ' Punkte.'); }
      else { opp.forEach(function (e) { M.scores[e] += res.total; }); lines.push(oppNames + ' ' + (opp.length > 1 ? 'bekommen je ' : (isTeam(oppNames) ? 'bekommen ' : 'bekommt ')) + res.total + ' Punkte.'); }
    }
    if (g.bockGame) M.bock--;
    if (g.kontra && g.re) { var add = n === 3 ? 3 : 4; M.bock += add; lines.push('Kontra und Re: Es folgen ' + add + ' Bockspiele.'); }
    var winners = [], partie = [];
    for (var e = 0; e < ec; e++) if (M.scores[e] >= 12) winners.push(e);
    if (winners.length) {
      var losers = [], mult = winners.length;
      for (var e2 = 0; e2 < ec; e2++) if (winners.indexOf(e2) < 0) {
        var sc = M.scores[e2], kp = (sc === 0 ? 4 : sc < 7 ? 2 : 1) * mult;
        M.koepfe[e2] += kp;
        var ln = entName(e2);
        losers.push(ln + ' ' + (isTeam(ln) ? 'bekommen ' : 'bekommt ') + kp + (kp === 1 ? ' Kopf' : ' Köpfe') + ' (' + sc + (sc === 1 ? ' Punkt' : ' Punkte') + (mult > 1 ? ', ' + mult + ' Gewinner' : '') + ')');
      }
      partie.push('Partie gewonnen: ' + winners.map(entName).join(' und '));
      losers.forEach(function (l) { partie.push(l + '.'); });
      partie.push('Alle fangen wieder bei 0 an.');
      for (var e3 = 0; e3 < ec; e3++) M.scores[e3] = 0;
    }
    M.dealer = (M.dealer + 1) % n;
    g.result = { title: title, lines: lines, partie: partie };
    g.waitNext = true; setMsg('Spiel zu Ende.'); broadcast();
  }

  return {
    start: newGame, act: act, setHuman: setHuman, destroy: function () { tok++; pending = null; },
    state: function () { return { M: M, g: g, pending: pending }; }
  };
}

var G = { createGame: createGame, PRE_MS: PRE_MS };
if (typeof module !== 'undefined' && module.exports) module.exports = G; else root.G = G;
})(typeof window !== 'undefined' ? window : this);
