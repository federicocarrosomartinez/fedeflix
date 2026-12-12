# Fedeflix

App privada de cine de dominio público y licencia libre (Laboratorio Apps IA · Federico Carroso Martínez).

- Catálogo en vivo desde Internet Archive (sin claves ni registro) a través de un Worker de Cloudflare (`src/worker.js`).
- Reproductor: el embed oficial de archive.org. Fedeflix no aloja ningún vídeo.
- "Otras webs": enlaces a servicios oficiales gratuitos (RTVE Play, Pluto TV, YouTube, etc.).
- Mi lista y "Vistas hace poco" se guardan solo en el dispositivo. Sin cookies de seguimiento.

## Despliegue
Cloudflare Workers con build vacío y `npx wrangler deploy`. Tras desplegar, abrir `/api/salud`: debe mostrar `todoOk: true` y el total de cada fila.

## Estado de verificación
Probado con respuestas **simuladas** de Internet Archive (17 tests + navegador, escritorio/móvil, claro/oscuro, fallo de la fuente). La conexión real con archive.org NO se pudo probar desde el entorno de desarrollo: comprobar `/api/salud` y `/api/inicio` tras el primer despliegue.

## Pendientes
- El logo recuerda en estilo a marcas conocidas: valorar uno propio antes de publicarlo abierto.
- Comprobar los enlaces de "Otras webs" y el estado de dominio público de cada título en tu país. No es asesoramiento legal.
- Enviar a la tele: solo guía (Smart View / Cast); depende del modelo de tele.
