import assert from 'node:assert/strict';
import worker, { limpiaHtml, minutos, licencia, normaliza, terminos, buscaIA, VERSION } from '../src/worker.js';
import { doc, respuesta, mockIA } from './fixtures.mjs';

let n = 0;
async function t(nombre, fn) {
  try { await fn(); n++; console.log('ok  ' + nombre); } catch (e) { console.error('FALLA ' + nombre + '\n', e); process.exitCode = 1; }
}
const ASSETS = { fetch: async (r) => new Response('estatico ' + new URL(r.url).pathname) };
const get = (path) => worker.fetch(new Request('https://x.test' + path), { ASSETS }, { waitUntil() {} });

await t('limpiaHtml quita etiquetas y entidades', () => {
  assert.equal(limpiaHtml('<p>Hola <b>mundo</b> &amp; más<br/>fin</p>'), 'Hola mundo & más fin');
  assert.equal(limpiaHtml(['a', 'b']), 'a b');
  assert.equal(limpiaHtml(null), '');
  assert.ok(limpiaHtml('x '.repeat(500), 100).length <= 101);
});
await t('minutos: hh:mm:ss, mm:ss, segundos, basura', () => {
  assert.equal(minutos('1:32:10'), 92);
  assert.equal(minutos('45:30'), 46);
  assert.equal(minutos('5400'), 90);
  assert.equal(minutos(['0:08:14']), 8);
  assert.equal(minutos('abc'), null);
  assert.equal(minutos(''), null);
  assert.equal(minutos(undefined), null);
});
await t('licencia', () => {
  assert.equal(licencia('http://creativecommons.org/publicdomain/mark/1.0/'), 'pd');
  assert.equal(licencia('https://creativecommons.org/licenses/by/4.0/'), 'cc');
  assert.equal(licencia(''), '');
  assert.equal(licencia(undefined), '');
});
await t('normaliza: campos, arrays, año por fecha, identificador inválido', () => {
  const x = normaliza(doc(3));
  assert.equal(x.id, 'pelicula_3'); assert.equal(x.y, 1923); assert.equal(x.m, 92);
  assert.equal(x.d, 'Sinopsis 3 & más texto'); assert.equal(x.c, 'Director 3'); assert.equal(x.lic, 'pd');
  assert.equal(normaliza({ identifier: 'a', title: 'T', date: '1931-05-01T00:00:00Z' }).y, 1931);
  assert.equal(normaliza({ identifier: 'a b<script>', title: 'T' }), null);
  assert.equal(normaliza({ identifier: 'ok', title: '' }), null);
  assert.equal(normaliza({ identifier: 'ok', title: 'T', year: '9999' }).y, null);
});
await t('terminos: elimina caracteres de Lucene', () => {
  assert.equal(terminos('Nosferatu"(1922)* OR :x'), 'Nosferatu 1922 OR x');
  assert.equal(terminos('Café  del   mar'), 'Cafe del mar');
  assert.equal(terminos('a'.repeat(200)).length, 80);
});
await t('buscaIA: URL con filtros, orden y campos', async () => {
  const llamadas = mockIA(() => respuesta([doc(1)], 50));
  const r = await buscaIA({ genero: 'terror', pag: 2, n: 12 });
  assert.equal(r.total, 50); assert.equal(r.items.length, 1);
  const u = new URL(llamadas[0]);
  assert.match(u.searchParams.get('q'), /mediatype:movies/);
  assert.match(u.searchParams.get('q'), /subject:\(horror\)/);
  assert.equal(u.searchParams.get('output'), 'json');
  assert.equal(u.searchParams.get('rows'), '12'); assert.equal(u.searchParams.get('page'), '2');
  assert.deepEqual(u.searchParams.getAll('sort[]'), ['downloads desc']);
  assert.ok(u.searchParams.getAll('fl[]').includes('identifier'));
});
await t('buscaIA: con texto usa relevancia y comodín', async () => {
  const llamadas = mockIA(() => respuesta([]));
  await buscaIA({ q: 'nosfer' });
  const u = new URL(llamadas[0]);
  assert.match(u.searchParams.get('q'), /title:\(nosfer\*\)/);
  assert.equal(u.searchParams.getAll('sort[]').length, 0);
});
await t('/api/inicio: filas con datos, oculta las vacías', async () => {
  mockIA((q) => (q.includes('horror') ? respuesta([]) : respuesta([doc(1), doc(2), doc(3), doc(4)], 99)));
  const res = await get('/api/inicio'); assert.equal(res.status, 200);
  const j = await res.json();
  assert.ok(j.filas.length >= 5); assert.ok(!j.filas.find((f) => f.id === 'terror'));
  assert.equal(j.filas[0].id, 'populares'); assert.equal(j.filas[0].items[0].id, 'pelicula_1');
});
await t('/api/inicio: si todo falla devuelve 502 con mensaje', async () => {
  mockIA(() => new Response('boom', { status: 503 }));
  const res = await get('/api/inicio'); assert.equal(res.status, 502);
  assert.match((await res.json()).error, /503/);
});
await t('/api/inicio: una fila falla y el resto sigue', async () => {
  mockIA((q) => (q.includes('western') ? new Response('x', { status: 500 }) : respuesta([doc(1), doc(2), doc(3)])));
  const j = await (await get('/api/inicio')).json();
  assert.ok(!j.filas.find((f) => f.id === 'western')); assert.ok(j.filas.find((f) => f.id === 'populares'));
});
await t('/api/buscar: valida género, página y tamaño', async () => {
  const llamadas = mockIA(() => respuesta([doc(1)], 7));
  assert.equal((await get('/api/buscar?gen=inventado')).status, 400);
  const res = await get('/api/buscar?gen=mudo&pag=999&n=9999'); assert.equal(res.status, 200);
  const u = new URL(llamadas.at(-1)); assert.equal(u.searchParams.get('page'), '50'); assert.equal(u.searchParams.get('rows'), '48');
  const j = await res.json(); assert.equal(j.total, 7); assert.equal(j.items.length, 1);
});
await t('/api/buscar: texto con caracteres peligrosos no rompe la consulta', async () => {
  const llamadas = mockIA(() => respuesta([]));
  const res = await get('/api/buscar?q=' + encodeURIComponent('a" OR collection:(* ) ) (')); assert.equal(res.status, 200);
  const q = new URL(llamadas.at(-1)).searchParams.get('q');
  assert.ok(!/collection:\(\*/.test(q));
});
await t('/api/buscar: error de Internet Archive -> 502', async () => {
  mockIA(() => { throw new Error('red caída'); });
  const res = await get('/api/buscar?q=x'); assert.equal(res.status, 502);
  assert.match((await res.json()).error, /red caída/);
});
await t('/api/buscar: respuesta no JSON -> 502', async () => {
  mockIA(() => new Response('<html>', { status: 200 }));
  assert.equal((await get('/api/buscar')).status, 502);
});
await t('/api/buscar: formato inesperado -> 502', async () => {
  mockIA(() => ({ hola: 1 }));
  assert.equal((await get('/api/buscar')).status, 502);
});
await t('/api/salud: versión y todoOk', async () => {
  mockIA(() => respuesta([doc(1)], 10));
  const j = await (await get('/api/salud')).json();
  assert.equal(j.version, VERSION); assert.equal(j.todoOk, true); assert.equal(j.busqueda.consulta, 'nosferatu');
  mockIA(() => new Response('x', { status: 500 }));
  assert.equal((await (await get('/api/salud')).json()).todoOk, false);
});
await t('rutas: método, 404 y estáticos', async () => {
  assert.equal((await worker.fetch(new Request('https://x.test/api/inicio', { method: 'POST' }), { ASSETS })).status, 405);
  assert.equal((await get('/api/nada')).status, 404);
  assert.equal(await (await get('/index.html')).text(), 'estatico /index.html');
});
console.log(`\n${n} pruebas correctas`);

await t('En español: exige licencia declarada y no usa las colecciones', async () => {
  const ll = mockIA((q) => respuesta([doc(1), doc(2), doc(3)]));
  const r = await buscaIA({ genero: 'espanol' });
  assert.equal(r.items.length, 3);
  const q = decodeURIComponent(ll[0]).replace(/\+/g, ' ');
  assert.ok(q.includes('language:(Spanish'), q);
  assert.ok(q.includes('licenseurl:*'), q);
  assert.ok(!q.includes('collection:(feature_films'), q);
});
await t('En español: si no hay nada con licencia, cae a colecciones de cine libre filtradas por idioma', async () => {
  const ll = mockIA((q) => (q.includes('licenseurl:*') ? respuesta([], 0) : respuesta([doc(4), doc(5), doc(6)])));
  const r = await buscaIA({ genero: 'espanol' });
  assert.equal(ll.length, 2);
  assert.equal(r.items.length, 3);
  assert.ok(decodeURIComponent(ll[1]).includes('collection:(feature_films'));
  assert.ok(!decodeURIComponent(ll[1]).includes('licenseurl:*'));
});
console.log(n + ' pruebas correctas (con español)');
