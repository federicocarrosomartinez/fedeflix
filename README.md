# Fedeflix

Catálogo de cine de dominio público y licencia libre, con aspecto de plataforma de streaming. Uso privado. Sin cuentas, sin claves, sin cookies de seguimiento. «Mi lista» se guarda solo en el dispositivo (localStorage).

Creado por Federico Carroso Martínez · Laboratorio Apps IA.

## Estado real (léelo antes de publicar)
- **Es una demo.** El catálogo (18 títulos) está escrito a mano en `public/index.html` (`CAT`). Las duraciones, fuentes y licencias deben verificarse con cada fuente.
- **El reproductor está simulado.** Muestra una barra de progreso falsa. Aún no se ha conectado a Internet Archive, WikiFlix, Wikimedia Commons ni YouTube.
- Carátulas provisionales (degradados con el título).
- El dominio público varía según el país: cada ficha lo avisa. No es asesoramiento legal.
- **Enlaces a otras webs** (RTVE Play, Pluto TV, YouTube, Tivify, Mediaset Infinity, Rakuten TV, Plex, Atresplayer): elegidos de guías de 2025–2026 y **sin comprobar uno a uno**. Revisar que abren y que siguen siendo gratuitos.
- **Enviar a la tele:** el botón del reproductor abre una guía (Smart View, YouTube, Cast del navegador). Aún no envía nada por sí mismo. Pendiente de probar con la tele Samsung real.
- **Logo:** el aportado por el autor. Se parece a marcas de terceros (tipografía roja condensada tipo Netflix y flecha curva tipo Amazon). Conviene sustituirlo o consultarlo antes de publicar la app abiertamente.

## Estructura
- `public/index.html` — toda la app (HTML + CSS + JS, tema claro/oscuro, móvil y escritorio).
- `public/fonts/` — Inter y Bricolage Grotesque en local (no se carga nada de Google Fonts).
- `public/_headers`, `public/robots.txt` — sin indexar (`noindex`).
- `wrangler.jsonc` — Cloudflare Workers con activos estáticos.

## Despliegue (Cloudflare Workers, plan gratuito)
Conectar el repositorio en Cloudflare (Workers & Pages → Create → Import a repository). Build command: vacío. Deploy command: `npx wrangler deploy`. No necesita variables ni claves.
