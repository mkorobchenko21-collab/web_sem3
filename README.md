# Kanban Board

A personal Kanban board built for the web development course (variant 11). The client is a static page that mounts Vue 3 from a CDN, so there is no build step or bundler. Cards persist in IndexedDB, and the first load can seed the board from a local Express API.

## Project structure

- `kanban/index.html` — Vue mount point, templates, and CDN script tags.
- `kanban/script.js` — Vue application, task card component, routing, and persistence.
- `kanban/css/style.css` — all styles, mobile-first with breakpoints at 600px and 1024px.
- `server/server.js` — Express server for static files and the local task API.
- `server/data/tasks.json` — task data returned by the API.
- `DESIGN.md` — design rationale and contrast checks.

## Running locally

Install the server dependencies once, then start the server from the repository root:

```bash
cd server && npm install
cd ..
node server/server.js
```

Open `http://localhost:3000`. Use HTTP rather than `file://`, because the client fetches `/api/tasks` on the first run. The API also exposes `GET /api/tasks/:id` and `PATCH /api/tasks/:id`, which persists task updates to `server/data/tasks.json`. Moving a card updates IndexedDB and sends a `PATCH` request to sync with the server, falling back to local IndexedDB persistence if the server is unavailable.

## Security audit

This section records the client-side security review of the course project.

### HTML injection

A search for `innerHTML` finds three assignments in `kanban/script.js`, all inside the commented-out Lab 7 render function, and all assign an empty string to clear a container. The active code does not use `innerHTML`, `insertAdjacentHTML`, `document.write`, or `v-html`.

Task titles are rendered through Vue text interpolation in the task card and detail view, which escapes markup, and the historical DOM renderer used `textContent`. A title such as `<img src=x onerror="alert('XSS')">` is therefore displayed as literal text and does not execute. User input and API data never reach the DOM as HTML.

### Stored data

Earlier versions wrote the full card array to `localStorage` under `kanbanCards` on every load, reload, move, and add, while also storing the same cards in IndexedDB. That was a redundant plaintext copy in a store that never expires and is readable by any script on the page. The fix keeps cards only in IndexedDB (`KanbanDB`, store `cards`). The legacy key is imported once during migration and then removed; only the non-sensitive `kanbanMigrated` flag remains in `localStorage`.

Task titles and column values remain stored as plaintext in IndexedDB, which is unavoidable for a client-only board and is readable by same-origin scripts. Real passwords, authentication tokens, and personal data should not be entered on the board.

### Secrets, supply chain, and HTTPS

The code contains no private keys, passwords, or long-lived tokens. External URLs are limited to the pinned Vue `3.5.48` bundle on unpkg (loaded with a SHA-384 Subresource Integrity hash and `crossorigin="anonymous"`) and Google Fonts; the API path is local. The Express server also sends `X-Content-Type-Options: nosniff` and a `Content-Security-Policy` header on every response.

Development on `http://localhost` is acceptable because browsers treat localhost as a secure context. The final deployment needs HTTPS, which requires a Node host such as Render, Railway, or Fly.io so that the same Express server serves both the app and `/api/tasks`. Static hosts such as GitHub Pages, Netlify, or Vercel cannot run the API; there the board would fall back to the bundled sample cards and show the local tasks unavailable message.
