// Fedeflix · Worker de Cloudflare
// Catálogo en vivo desde la API pública de Internet Archive (sin claves).
// No guarda nada del usuario. Si Internet Archive falla, responde 502 y la app lo dice (nunca inventa datos).

export const VERSION = '2026-12-13-b';
const IA = 'https://archive.org';
const TIMEOUT_MS = 8000;

// Colecciones de cine de Internet Archive donde buscamos.
const COLECCIONES = 'feature_films OR silent_films OR SciFi_Horror OR film_noir OR Comedy_Films OR animationandcartoons';
const BASE = `mediatype:movies AND collection:(${COLECCIONES})`;

const ESP = '(language:(Spanish OR spa OR es OR Español OR Castellano) OR subject:(Spain OR España OR "cine español" OR "cine mudo español"))';

// Géneros: clave -> consulta Lucene adicional.
export const GENEROS = {
  populares: { titulo: 'Lo más visto', q: '' },
  terror: { titulo: 'Terror clásico', q: 'subject:(horror)' },
  comedia: { titulo: 'Comedias', q: '(subject:(comedy) OR collection:Comedy_Films)' },
  scifi: { titulo: 'Ciencia ficción', q: '(subject:("science fiction") OR subject:("sci-fi") OR collection:SciFi_Horror)' },
  negro: { titulo: 'Cine negro', q: '(subject:("film noir") OR collection:film_noir)' },
  mudo: { titulo: 'Cine mudo', q: 'collection:silent_films' },
  western: { titulo: 'Westerns', q: 'subject:(western)' },
  animacion: { titulo: 'Animación', q: 'collection:animationandcartoons' },
  documental: { titulo: 'Documentales', q: 'subject:(documentary)' },
  // En español: busca en todo el cine de Internet Archive, pero SOLO títulos con licencia declarada
  // (dominio público / Creative Commons), porque mucho cine en español subido por usuarios sí tiene derechos.
  // Si esa consulta no devuelve nada, usa las colecciones de cine libre filtrando por idioma.
  espanol: { titulo: 'En español', sinBase: true, q: `${ESP} AND licenseurl:*`, alt: `${BASE} AND ${ESP}` },
};
const FILAS_INICIO = ['populares', 'espanol', 'terror', 'comedia', 'scifi', 'negro', 'mudo', 'western', 'animacion', 'documental'];
const CAMPOS = ['identifier', 'title', 'year', 'date', 'description', 'creator', 'downloads', 'runtime', 'licenseurl'];

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };
function json(obj, status = 200, cache = 300) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...JSON_HEADERS, 'cache-control': status === 200 ? `public, max-age=${cache}` : 'no-store' },
  });
}

// ---------- utilidades ----------
export function limpiaHtml(s, max = 700) {
  if (s == null) return '';
  if (Array.isArray(s)) s = s.join(' ');
  let t = String(s)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length > max) t = t.slice(0, max).replace(/\s+\S*$/, '') + '…';
  return t;
}
const uno = (v) => (Array.isArray(v) ? v[0] : v);

export function minutos(rt) {
  rt = uno(rt);
  if (rt == null || rt === '') return null;
  const s = String(rt).trim();
  if (s.includes(':')) {
    const p = s.split(':').map(Number);
    if (p.some((n) => !Number.isFinite(n))) return null;
    let seg = 0;
    if (p.length === 3) seg = p[0] * 3600 + p[1] * 60 + p[2];
    else if (p.length === 2) seg = p[0] * 60 + p[1];
    else return null;
    return seg > 0 ? Math.max(1, Math.round(seg / 60)) : null;
  }
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.max(1, Math.round(n / 60)); // número suelto: segundos
}

export function licencia(url) {
  const u = String(uno(url) || '').toLowerCase();
  if (!u) return '';
  if (u.includes('publicdomain')) return 'pd';
  if (u.includes('creativecommons')) return 'cc';
  return '';
}

export function normaliza(d) {
  const id = uno(d.identifier);
  if (!id || !/^[A-Za-z0-9._-]+$/.test(id)) return null;
  const titulo = limpiaHtml(uno(d.title), 140);
  if (!titulo) return null;
  let y = parseInt(uno(d.year), 10);
  if (!y) y = parseInt(String(uno(d.date) || '').slice(0, 4), 10);
  return {
    id,
    t: titulo,
    y: y >= 1880 && y <= 2100 ? y : null,
    m: minutos(d.runtime),
    d: limpiaHtml(d.description),
    c: limpiaHtml(uno(d.creator), 120),
    dl: Number(uno(d.downloads)) || 0,
    lic: licencia(d.licenseurl),
  };
}

// Quita caracteres especiales de Lucene de lo que escribe el usuario.
export function terminos(q) {
  return String(q || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9À-ɏ\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}
function consultaTexto(q) {
  const ts = terminos(q).split(' ').filter(Boolean).slice(0, 6);
  if (!ts.length) return '';
  const partes = ts.map((t, i) => (i === ts.length - 1 && t.length >= 3 ? `${t}*` : t));
  const t = partes.join(' AND ');
  return `(title:(${t}) OR creator:(${t}) OR subject:(${t}))`;
}

async function conTiempo(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { signal: ctl.signal, headers: { accept: 'application/json', 'user-agent': 'Fedeflix/1.0 (+uso privado)' } });
  } finally {
    clearTimeout(timer);
  }
}

export async function buscaIA({ genero = '', q = '', pag = 1, n = 24 }) {
  const g = GENEROS[genero];
  const txt = consultaTexto(q);
  const base = g && g.sinBase ? 'mediatype:movies' : BASE;
  const r = await consulta([base, g && g.q, txt], txt, n, pag);
  if (r.total === 0 && g && g.alt) return consulta([g.alt, txt], txt, n, pag);
  return r;
}

async function consulta(partes, txt, n, pag) {
  partes = partes.filter(Boolean);
  const p = new URLSearchParams();
  p.set('q', partes.join(' AND '));
  CAMPOS.forEach((c) => p.append('fl[]', c));
  p.set('rows', String(n));
  p.set('page', String(pag));
  p.set('output', 'json');
  if (!txt) p.append('sort[]', 'downloads desc');
  const r = await conTiempo(`${IA}/advancedsearch.php?${p.toString()}`);
  if (!r.ok) throw new Error(`Internet Archive respondió ${r.status}`);
  let data;
  try { data = await r.json(); } catch { throw new Error('Internet Archive devolvió una respuesta que no es JSON'); }
  const resp = data && data.response;
  if (!resp || !Array.isArray(resp.docs)) throw new Error('Formato inesperado de Internet Archive');
  return { total: Number(resp.numFound) || 0, items: resp.docs.map(normaliza).filter(Boolean) };
}

// ---------- caché de borde ----------
async function cacheado(request, ctx, fn, segundos) {
  const c = typeof caches !== 'undefined' ? caches.default : null;
  if (c) {
    const hit = await c.match(request);
    if (hit) return hit;
  }
  const res = await fn();
  if (c && res.status === 200) {
    const copia = new Response(res.clone().body, res);
    copia.headers.set('cache-control', `public, max-age=${segundos}`);
    const tarea = c.put(request, copia);
    if (ctx && ctx.waitUntil) ctx.waitUntil(tarea); else await tarea;
  }
  return res;
}

// ---------- rutas ----------
async function inicio() {
  const filas = await Promise.all(
    FILAS_INICIO.map(async (k) => {
      try {
        const r = await buscaIA({ genero: k, n: 20 });
        return { id: k, titulo: GENEROS[k].titulo, items: r.items };
      } catch (e) {
        return { id: k, titulo: GENEROS[k].titulo, items: [], error: String(e.message || e) };
      }
    })
  );
  const buenas = filas.filter((f) => f.items.length >= 3);
  if (!buenas.length) {
    const msg = (filas.find((f) => f.error) || {}).error || 'Sin resultados';
    return json({ error: msg }, 502);
  }
  return json({ filas: buenas, hora: new Date().toISOString() }, 200, 1800);
}

async function buscar(url) {
  const genero = url.searchParams.get('gen') || '';
  const q = url.searchParams.get('q') || '';
  const pag = Math.min(50, Math.max(1, parseInt(url.searchParams.get('pag'), 10) || 1));
  const n = Math.min(48, Math.max(6, parseInt(url.searchParams.get('n'), 10) || 24));
  if (genero && !GENEROS[genero]) return json({ error: 'Género desconocido' }, 400);
  try {
    const r = await buscaIA({ genero, q, pag, n });
    return json({ total: r.total, pag, items: r.items }, 200, q ? 300 : 1800);
  } catch (e) {
    return json({ error: String(e.message || e) }, 502);
  }
}

async function salud() {
  const filas = [];
  for (const k of ['populares', ...FILAS_INICIO.slice(1)]) {
    try {
      const r = await buscaIA({ genero: k, n: 3 });
      filas.push({ fila: k, total: r.total, ejemplo: r.items[0] ? r.items[0].t : null, ok: r.items.length > 0 });
    } catch (e) {
      filas.push({ fila: k, ok: false, error: String(e.message || e) });
    }
  }
  let busqueda = null;
  try {
    const r = await buscaIA({ q: 'nosferatu', n: 3 });
    busqueda = { consulta: 'nosferatu', total: r.total, primero: r.items[0] ? r.items[0].t : null };
  } catch (e) {
    busqueda = { consulta: 'nosferatu', error: String(e.message || e) };
  }
  return json({
    version: VERSION,
    todoOk: filas.some((f) => f.ok) && !!busqueda && !busqueda.error,
    internet_archive: filas,
    busqueda,
    nota: 'Las filas con total 0 se ocultan solas en la app.',
  }, 200, 0);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      if (request.method !== 'GET') return json({ error: 'Método no permitido' }, 405);
      if (url.pathname === '/api/salud') return salud();
      if (url.pathname === '/api/inicio') return cacheado(request, ctx, inicio, 1800);
      if (url.pathname === '/api/buscar') return cacheado(request, ctx, () => buscar(url), 600);
      return json({ error: 'No encontrado' }, 404);
    }
    return env.ASSETS.fetch(request);
  },
};
