// Servidor de pruebas: sirve public/ y ejecuta el Worker con Internet Archive SIMULADO.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import worker from '../src/worker.js';
import { doc, respuesta } from './fixtures.mjs';

const PUB = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../public');
const modo = process.env.IA_MODO || 'ok'; // ok | caido
const TITULOS = ['Nosferatu prueba','Viaje de prueba','La casa de prueba','El gabinete de prueba','Noche de prueba','El chico de prueba','Sherlock de prueba','Charada de prueba','Plan de prueba','El fantasma de prueba','Carnaval de prueba','Hombre de prueba','Nanook de prueba','Gertie de prueba','Vapor de prueba','Jekyll de prueba','Haxan de prueba','Ciudad de prueba','Luna de prueba','Tren de prueba','Sombra de prueba','Isla de prueba','Puerto de prueba','Faro de prueba'];
while (TITULOS.length < 40) TITULOS.push('Extra ' + TITULOS.length + ' de prueba');
globalThis.fetch = async (input) => {
  const url = new URL(String(input));
  if (modo === 'caido') return new Response('caído', { status: 503 });
  const q = url.searchParams.get('q') || '';
  const page = parseInt(url.searchParams.get('page'), 10) || 1;
  const rows = parseInt(url.searchParams.get('rows'), 10) || 20;
  let todos = TITULOS.map((t, i) => doc(i + 1, { title: t, identifier: 'prueba_' + (i + 1) }));
  const m = q.match(/title:\(([^)]*)\)/);
  if (m) { const w = m[1].split(' AND ')[0].replace('*', '').toLowerCase(); todos = todos.filter((d) => d.title.toLowerCase().includes(w)); }
  else if (q.includes('western')) todos = [];
  else if (q.includes('horror')) todos = todos.slice(0, 9);
  const ini = (page - 1) * rows;
  return new Response(JSON.stringify(respuesta(todos.slice(ini, ini + rows), todos.length)), { status: 200 });
};
const TIPOS = { '.html': 'text/html', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain', '.jsonc': 'text/plain', '.webmanifest': 'application/manifest+json', '.js': 'text/javascript' };
const ASSETS = { fetch: async (r) => {
  let p = new URL(r.url).pathname; if (p === '/') p = '/index.html';
  const f = path.join(PUB, p);
  if (!f.startsWith(PUB) || !fs.existsSync(f)) return new Response('no', { status: 404 });
  return new Response(fs.readFileSync(f), { headers: { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' } });
} };
http.createServer(async (req, res) => {
  const r = await worker.fetch(new Request('http://127.0.0.1:' + process.env.PORT + req.url), { ASSETS }, { waitUntil() {} });
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
}).listen(process.env.PORT);
