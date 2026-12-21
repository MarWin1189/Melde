// Testet Raum, Lobby, Chat und Verbindungsabbruch mit einer Pseudo-Verbindung (ohne Internet)
global.setTimeout = ((orig) => (fn, ms) => orig(fn, Math.min(ms || 0, 5)))(global.setTimeout);
const reg = {};
class Conn {
  constructor(peerId, open) { this.peerId = peerId; this.h = {}; this.open = false; this.other = null; }
  on(e, f) { this.h[e] = f; return this; }
  send(m) { const o = this.other; if (!o) return; const c = JSON.parse(JSON.stringify(m)); setImmediate(() => o.h.data && o.h.data(c)); }
  close() { if (!this.open) return; this.open = false; const o = this.other; if (o && o.open) { o.open = false; setImmediate(() => o.h.close && o.h.close()); } setImmediate(() => this.h.close && this.h.close()); }
}
global.Peer = class {
  constructor(id) { this.h = {}; this.id = typeof id === 'string' ? id : 'g' + Math.random().toString(36).slice(2); if (reg[this.id]) { setImmediate(() => this.h.error && this.h.error({ type: 'unavailable-id' })); return; } reg[this.id] = this; setImmediate(() => this.h.open && this.h.open(this.id)); }
  on(e, f) { this.h[e] = f; return this; }
  connect(id) {
    const target = reg[id]; const a = new Conn(id);
    if (!target) { setImmediate(() => this.h.error && this.h.error({ type: 'peer-unavailable' })); return a; }
    const b = new Conn(this.id); a.other = b; b.other = a;
    setImmediate(() => { a.open = b.open = true; target.h.connection && target.h.connection(b); a.h.open && a.h.open(); });
    return a;
  }
  destroy() { delete reg[this.id]; }
};
global.E = require('./src/engine.js'); global.G = require('./src/game.js'); const N = require('./src/net.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const wait = ms => new Promise(r => setImmediate(() => setTimeout(r, ms)));
(async () => {
  const hostMsgs = [], gMsgs = [], gLobby = [], hostLobby = [], chatsH = [], chatsG = [];
  const H = N.createHost({ name: 'Anna', n: 3, cb: { onMsg: m => hostMsgs.push(m), onLobby: l => hostLobby.push(l), onChat: c => chatsH.push(c), onError: e => console.log('ERR', e), onCode: () => {} } });
  H.open(); await wait(30);
  ok(/^[A-Z0-9]{4}$/.test(H.code), 'Code');
  let closed = false;
  const J = N.joinRoom(H.code, 'Ben', { onLobby: l => gLobby.push(l), onMsg: m => gMsgs.push(m), onChat: c => chatsG.push(c), onError: e => console.log('JERR', e), onClosed: () => { closed = true; } });
  await wait(60);
  const l = gLobby[gLobby.length - 1];
  ok(l && l.you === 1 && l.seats[1].name === 'Ben' && l.seats[1].kind === 'guest' && l.seats[2].kind === 'cpu', 'Gast sitzt auf Platz 2');
  ok(H.humanCount() === 2, 'zwei Menschen');
  // Namensgleichheit
  const J2 = N.joinRoom(H.code, 'Ben', { onLobby: () => {}, onMsg: () => {}, onChat: () => {}, onError: e => console.log('J2ERR', e), onClosed: () => {} });
  await wait(60);
  ok(H.seats[2].name === 'Ben 2' && H.humanCount() === 3, 'Doppelname wird unterschieden');
  // voller Raum
  let rej = ''; N.joinRoom(H.code, 'Cy', { onLobby: () => {}, onMsg: () => {}, onChat: () => {}, onError: e => { rej = e; }, onClosed: () => {} });
  await wait(60); ok(/voll/.test(rej), 'Raum voll abgewiesen: ' + rej);
  // Chat
  J.chatSend('Hallo zusammen'); await wait(30);
  ok(chatsH.some(c => c.txt === 'Hallo zusammen' && c.name === 'Ben') && chatsG.some(c => c.txt === 'Hallo zusammen'), 'Chat kommt bei allen an');
  H.chatSend('Hi Ben'); await wait(30); ok(chatsG.some(c => c.txt === 'Hi Ben' && c.seat === 0), 'Chat vom Gastgeber');
  // Start, jeder sieht nur seine Hand
  H.start(); await wait(300);
  const hv = hostMsgs.filter(m => m.t === 'state').pop(), gv = gMsgs.filter(m => m.t === 'state').pop();
  ok(hv && gv && hv.v.you === 0 && gv.v.you === 1, 'Sichten pro Sitz');
  ok(JSON.stringify(gv.v).indexOf(hv.v.hand[0].id) < 0 || gv.v.hand.some(c => c.id === hv.v.hand[0].id) === false, 'Gast sieht Host-Karten nicht');
  ok(gv.v.names.join() === 'Anna,Ben,Ben 2', 'Namen: ' + gv.v.names.join());
  // Gast spielt einen Zug (falls dran) und Abbruch -> Computer übernimmt
  J2.leave(); await wait(60);
  ok(H.seats[2].kind === 'cpu', 'Sitz wird Computer nach Verlassen');
  ok(chatsH.some(c => c.sys && /verlassen/.test(c.txt)), 'Systemnachricht');
  H.destroy(); await wait(60); ok(closed, 'Gast bemerkt Ende');
  console.log(fails ? 'NET FEHLER ' + fails : 'NET-TESTS OK'); process.exit(fails ? 1 : 0);
})();
