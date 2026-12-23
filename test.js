const E = require('./src/engine.js');
let fails = 0;
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } }

// Reihenfolge
const T = 'H';
const mk = id => ({ s: id[0], r: id.slice(1), id });
const order = ['KD', 'H7', 'PD', 'HD', 'RD', 'KB', 'PB', 'HB', 'RB', 'HA', 'H10', 'HK', 'H9', 'H8'];
for (let i = 0; i < order.length - 1; i++) ok(E.trumpPower(mk(order[i]), T) > E.trumpPower(mk(order[i + 1]), T), 'Reihenfolge ' + order[i]);
ok(E.trumpPower(mk('K7'), 'K') === 99 && E.trumpPower(mk('KD'), 'K') === 100, 'Kreuz Trumpf Spitze');
ok(!E.isTrump(mk('KA'), 'H') && E.isTrump(mk('K9'), 'K'), 'isTrump');

// Ansage Beispiele
const h1 = ['H7', 'H8', 'H9', 'H10', 'HA', 'KB', 'PB', 'K9', 'P8', 'R7'].map(mk);
ok(E.cnt(h1, 'H') === 7, 'Beispiel 7');
const h2 = ['R7', 'R8', 'R9', 'RA', 'KB', 'PB', 'KD', 'PD', 'H8', 'P7'].map(mk);
ok(E.cnt(h2, 'R') === 8, 'Beispiel 8');

// Wertung
const gr = E.gameResult;
ok(gr({ trump: 'K', declPts: 71, handSize: 10 }).total === 4, 'Kreuz 71');
ok(gr({ trump: 'H', declPts: 80, handSize: 10 }).total === 2, 'Herz 80');
ok(gr({ trump: 'P', declPts: 40, handSize: 10 }).total === 4, 'Pik verloren');
ok(gr({ trump: 'P', declPts: 20, handSize: 10 }).total === 8, 'Pik unter 30');
ok(gr({ trump: 'K', declPts: 80, bock: true, handSize: 10 }).total === 8, 'Bock Kreuz 80');
ok(gr({ trump: 'P', declPts: 95, kontra: true, re: true, handSize: 10 }).total === (2 + 2) * 4, 'Kontra Re');
ok(gr({ trump: 'P', declPts: 120, declTricks: 10, handSize: 10 }).total === 6, 'Alle Stiche Pik 6');
ok(gr({ trump: 'K', declPts: 120, declTricks: 10, handSize: 10 }).allK === true && gr({ trump: 'K', declPts: 120, declTricks: 10, handSize: 10 }).total === 0, 'Alle Stiche Kreuz: Köpfe');
ok(gr({ trump: 'P', knock: true, declTricks: 10, handSize: 10, counter: true, bock: true }).koepfe === 16, 'Klopfen Bock Gegen');
ok(gr({ trump: 'P', knock: true, declTricks: 9, handSize: 10 }).koepfe === 8, 'Klopfen verloren');

// Simulation
function sim(n) {
  const dl = E.deal(n);
  const hs = n === 3 ? 10 : 8;
  dl.hands.forEach(h => ok(h.length === hs, 'Handgroesse'));
  const all = dl.hands.flat().concat(dl.skat);
  ok(new Set(all.map(c => c.id)).size === 32, 'Deck komplett');
  const vh = Math.floor(Math.random() * n);
  const ord = []; for (let i = 0; i < n; i++) ord.push((vh + i) % n);
  const bd = E.bidInit(ord);
  let guard = 0;
  while (!E.bidDone(bd) && guard++ < 200) {
    const w = E.bidWho(bd);
    const a = E.aiBidAction(bd, dl.hands);
    if (a.t === 'bid') ok(a.v <= E.maxCnt(dl.hands[w.seat]) && a.v >= 5, 'nicht luegen');
    E.bidApply(bd, a, dl.hands);
  }
  ok(guard < 200, 'Reizen endet');
  const r = E.bidResult(bd);
  let winner = r.winner, val = r.val;
  if (r.none) {
    if (E.maxCnt(dl.hands[winner]) < 5) return { einpass: true };
    val = 5;
  }
  const hand = dl.hands[winner];
  const Tr = E.aiChooseTrump(hand, val, r.forcedK);
  ok(E.cnt(hand, Tr) >= val, 'Trumpffarbe zaehlt');
  let declExtra = 0;
  if (n === 3) {
    const h12 = hand.concat(dl.skat);
    const d2 = E.aiDiscard(h12, Tr);
    ok(E.discardOk(d2[0], d2[1]) && d2[0].id !== d2[1].id, 'Skat ablegen');
    dl.hands[winner] = h12.filter(c => c !== d2[0] && c !== d2[1]);
    declExtra = E.cardPts(d2[0]) + E.cardPts(d2[1]);
  }
  const side = s => n === 3 ? (s === winner ? 1 : 0) : ((s % 2) === (winner % 2) ? 1 : 0);
  let leader = vh, declPts = declExtra, tricksDecl = 0, total = declExtra;
  for (let t = 0; t < hs; t++) {
    const trick = [];
    for (let i = 0; i < n; i++) {
      const seat = (leader + i) % n;
      const h = dl.hands[seat];
      const legal = E.legalCards(h, trick, Tr);
      ok(legal.length > 0, 'Legal vorhanden');
      const c = E.aiPlay(seat, h, trick, { T: Tr, n, side, handSize: hs });
      ok(legal.some(x => x.id === c.id), 'AI spielt legal');
      dl.hands[seat] = h.filter(x => x.id !== c.id);
      trick.push({ seat, card: c });
    }
    const w = E.trickWinner(trick, Tr);
    const pts = E.trickPts(trick);
    total += pts;
    if (side(w) === 1) { declPts += pts; tricksDecl++; }
    leader = w;
  }
  ok(total === 120, 'Summe 120, war ' + total);
  const res = E.gameResult({ trump: Tr, declPts, handSize: hs });
  return { res, claim: !!bd.claimK, declPts };
}
let games = 0, ein = 0, claims = 0;
for (let n of [3, 4]) {
  let e = 0, g = 0;
  for (let i = 0; i < 4000; i++) { const r = sim(n); g++; if (r.einpass) e++; else if (r.claim) claims++; }
  console.log(n + ' Spieler: ' + g + ' Spiele, eingepasst ' + e + ' (' + Math.round(100 * e / g) + '%)');
}
console.log('Kreuz-Vorrang ausgeloest:', claims);
console.log(fails ? 'FEHLER: ' + fails : 'ALLE TESTS OK');
