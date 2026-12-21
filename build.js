// Baut aus src/ die eigenständige Datei index.html
const fs = require('fs');
const path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');

const template = read('template.html');
const split = template.indexOf('<div id="app">');
if (split < 0) throw new Error('template.html: <div id="app"> nicht gefunden');
const head = template.slice(0, split);
const body = template.slice(split);

const page = '<!doctype html>\n<html lang="de">\n<head>\n<meta charset="utf-8">\n' +
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n' +
  '<style>body{margin:0}:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}</style>\n' +
  '<script src="https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js"></script>\n' +
  head + '</head>\n<body>\n' + body + '</body>\n</html>\n';

const out = page
  .replace('/*ENGINE*/', () => read('engine.js'))
  .replace('/*GAME*/', () => read('game.js'))
  .replace('/*NET*/', () => read('net.js'))
  .replace('/*UI*/', () => read('ui.js'));
fs.writeFileSync(path.join(__dirname, 'index.html'), out);
console.log('index.html gebaut (' + out.length + ' Zeichen)');

if (process.argv.includes('--artifact')) {
  const art = head.replace(/<title>[\s\S]*?<\/title>/, '<title>Melde</title>') ;
  let o = '<script src="https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js"></script>\n' + art + body;
  o = o.replace('/*ENGINE*/', () => read('engine.js')).replace('/*GAME*/', () => read('game.js')).replace('/*NET*/', () => read('net.js')).replace('/*UI*/', () => read('ui.js'));
  fs.writeFileSync(process.argv[process.argv.indexOf('--artifact') + 1], o);
  console.log('Artifact-Seite geschrieben');
}
