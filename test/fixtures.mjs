// Respuestas de ejemplo con la forma documentada de advancedsearch.php (output=json).
// Son transcripciones propias para las pruebas, no capturas reales.
export function doc(i, extra = {}) {
  return {
    identifier: `pelicula_${i}`,
    title: `Película de prueba ${i}`,
    year: String(1920 + i),
    description: `<p>Sinopsis <b>${i}</b> &amp; más<br/>texto</p>`,
    creator: ['Director ' + i],
    downloads: 1000 - i,
    runtime: i % 2 ? '1:32:10' : '45:30',
    licenseurl: i % 3 === 0 ? 'http://creativecommons.org/publicdomain/mark/1.0/' : '',
    ...extra,
  };
}
export function respuesta(docs, total) {
  return { responseHeader: { status: 0 }, response: { numFound: total ?? docs.length, start: 0, docs } };
}
export function mockIA(handler) {
  const llamadas = [];
  globalThis.fetch = async (input) => {
    const url = String(input);
    llamadas.push(url);
    if (!url.startsWith('https://archive.org/advancedsearch.php')) throw new Error('URL inesperada ' + url);
    const q = new URL(url).searchParams.get('q');
    const r = handler(q, new URL(url));
    if (r instanceof Response) return r;
    return new Response(JSON.stringify(r), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return llamadas;
}
