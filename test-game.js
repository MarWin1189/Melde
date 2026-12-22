// Testet den Gastgeber-Ablauf mit simulierten Menschen (Zeitverzoegerungen entfernt)
global.setTimeout = function (fn) { return setImmediate(fn); };
const E = require('./src/engine.js');
global.E = E;
const G = require('./src/game.js');
let fails = 0;
const stats = { pre: 0, checked: 0, free12: false };
function ok(c, m) { if (!c) { fails++; console.log('FAIL', m); } }

function runOne(n, humanFlags, wantGames) {
  return new Promise(resolve => {
    const names = ['A', 'B', 'C', 'D'].slice(0, n);
    let game, done = 0, last = {};
    const views = {};
    function respond(seat, v) {
      const p = v.prompt; if (!p) return;
      const send = a => setImmediate(() => game.act(seat, a));
      const h = v.hand;
      switch (p.type) {
        case 'bidSager': return send(p.opts.length ? { t: 'bid', v: Math.random() < 0.5 ? p.opts[0] : p.opts[p.opts.length - 1] } : (p.canClaimK ? { t: 'claimK' } : { t: 'pass' }));
        case 'bidHearer': return send(p.max >= p.cur ? { t: 'ja' } : { t: 'pass' });
        case 'vhPlay': return send({ t: 'play5' });
        case 'trump': return send({ t: 'trump', s: p.choices[0].s });
        case 'discard': {
          // erst eine ungueltige Auswahl probieren (zwei Asse/10er falls moeglich), dann gueltige
          const full = h.filter(c => c.r === 'A' || c.r === '10');
          if (full.length >= 2 && !v._triedBad) { v._triedBad = true; game.act(seat, { t: 'discard', ids: [full[0].id, full[1].id] }); }
          const d = E.aiDiscard(h, v.trump);
          return send({ t: 'discard', ids: [d[0].id, d[1].id] });
        }
        case 'swapGive': {
          if (!p.forced && Math.random() < 0.5) return send({ t: 'swapSkip' });
          return send({ t: 'swapGive', id: p.ids[0] });
        }
        case 'swapReturn': {
          if (p.mustTrump) { stats.must = (stats.must || 0) + 1; return send({ t: 'swapReturn', id: h.find(c => E.isTrump(c, v.trump)).id }); }
          if (p.nonTrump) {
            const tr = h.filter(c => E.isTrump(c, v.trump));
            if (tr.length && !v._tryTr) { v._tryTr = true; game.act(seat, { t: 'swapReturn', id: tr[0].id }); }
            return send({ t: 'swapReturn', id: (h.find(c => !E.isTrump(c, v.trump)) || h[0]).id });
          }
          return send({ t: 'swapReturn', id: h[Math.floor(Math.random() * h.length)].id });
        }
        case 'play': {
          // erst manchmal eine illegale Karte probieren
          const legal = E.legalCards(h, v.trick, v.trump);
          const illegal = h.filter(c => !legal.some(l => l.id === c.id));
          if (illegal.length && !v._tryIll) { v._tryIll = true; game.act(seat, { t: 'play', id: illegal[0].id }); }
          return send({ t: 'play', id: legal[Math.floor(Math.random() * legal.length)].id });
        }
      }
    }
    let toasts = 0;
    game = G.createGame({
      n, names, human: humanFlags.slice(),
      send(seat, m) {
        if (m.t === 'toast') { toasts++; return; }
        global.__last = Date.now(); const v = m.v; views[seat] = v;
        ok(v.you === seat, 'Sicht gehoert dem Sitz');
        ok(v.hand.length === v.counts[seat], 'Handgroesse stimmt');
        // Sicht darf fremde Haende nicht enthalten
        ok(!('hands' in v), 'keine Fremdhaende');
        if (v.phase === 'end' && v.result && last[seat] !== v.gameNo) {
          if (/sofort zu Ende/.test(v.result.lines.join(' '))) stats.frueh = (stats.frueh || 0) + 1;
          if (/vorhanden waren nur/.test(v.result.lines.join(' '))) { stats.bluff = (stats.bluff || 0) + 1; ok(/verlier/.test(v.result.title), 'Nicht erfüllte Ansage = verloren: ' + v.result.title); }
          last[seat] = v.gameNo;
          if (seat === Math.min(...humanFlags.map((f, i) => f ? i : 9))) {
            done++;
            if (done >= wantGames) { game.destroy(); return resolve({ toasts }); }
            setImmediate(() => game.act(seat, { t: 'next' }));
          }
          return;
        }
        if (v.phase === 'pre' && !v.ready) {
          stats.pre++;
          if (v.can.knock && Math.random() < 0.2) game.act(seat, { t: 'knock' });
          else if (v.can.kontra && Math.random() < 0.3) game.act(seat, { t: 'kontra' });
          else if (v.can.counter && Math.random() < 0.5) game.act(seat, { t: 'counter' });
          else if (v.can.re && Math.random() < 0.5) game.act(seat, { t: 're' });
          setImmediate(() => game.act(seat, { t: 'ready' }));
        }
        if (v.phase === 'play' && v.trick.length === 0 && v.hand.length === (n === 3 ? 10 : 8) && !v._chk) {
          const t = E.trumpCount(v.hand, v.trump), alone = n === 3 && v.decl === seat;
          if (!alone) ok(t < v.hand.length, 'Partner-Spieler hat nicht alle Trümpfe');
          else ok(t <= 9 || stats.free12, 'Alleinspieler maximal 9 Trümpfe');
          stats.checked++;
        }
        if (v.prompt) respond(seat, v);
      }
    });
    let lastMsg = Date.now();
    const _send = game; 
    game.start();
    const wd = setInterval(() => { const st = game.state(); if (Date.now() - (global.__last || 0) > 4000) { console.log('STALL', n, humanFlags.join(','), 'phase', st.g.phase, 'pending', st.pending && st.pending.seat, st.pending && st.pending.prompt && st.pending.prompt.type, 'decl', st.g.decl, 'turn', st.g.turn); process.exit(2); } }, 1000);
  });
}

(async () => {
  const cases = [
    [3, [true, true, true]], [3, [true, false, false]], [3, [true, true, false]],
    [4, [true, true, true, true]], [4, [true, false, false, false]], [4, [true, false, true, false]]
  ];
  for (const [n, h] of cases) {
    const r = await runOne(n, h, 60);
    console.log(n + ' Spieler, Menschen ' + h.map(x => x ? 'M' : 'C').join('') + ': 40 Spiele ok, abgelehnte Zuege ' + r.toasts);
  }
  console.log('Klopfspiele früh beendet:', stats.frueh || 0, ' Trumpf-Rückgabe erzwungen:', stats.must || 0, ' nicht erfüllte Ansagen:', stats.bluff || 0);
  console.log('Pre-Phasen:', stats.pre, ' geprüfte Spielstarts:', stats.checked);
  // gezielte Regeltests
  const T = 'H', mk = id => ({ s: id[0], r: id.slice(1), id });
  const h12 = ['KD', 'PD', 'HD', 'RD', 'KB', 'PB', 'HB', 'RB', 'HA', 'H10', 'HK', 'P7'].map(mk);
  
  ok(E.trumpCount(h12, T) === 11 && E.discardTrumpNeed(h12, T) === 2, 'need 2 bei 11');
  const d = E.aiDiscard(h12, T);
  ok(d.length === 2 && E.discardTrumpOk(h12, d, T), 'AI legt genug Trümpfe ab');
  const h12b = ['KD', 'PD', 'HD', 'RD', 'KB', 'PB', 'HB', 'RB', 'HA', 'H10', 'HK', 'H9'].map(mk);
  ok(E.trumpCount(h12b, T) === 12 && E.discardTrumpNeed(h12b, T) === 0, '12 Trümpfe: mit 10 spielen erlaubt');
  const h12c = ['KD', 'PD', 'HD', 'RD', 'KB', 'PB', 'HB', 'RB', 'HA', 'H10', 'KA', 'P7'].map(mk);
  ok(E.trumpCount(h12c, T) === 10 && E.discardTrumpNeed(h12c, T) === 1, '10 Trümpfe: einen ablegen');
  console.log(fails ? 'FEHLER: ' + fails : 'MEHRSPIELER-TESTS OK');
  process.exit(fails ? 1 : 0);
})();
