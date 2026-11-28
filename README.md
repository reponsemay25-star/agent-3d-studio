# Agent 3D Studio

An AI-driven 3D studio: a Hono Worker exposes 124 MCP tools (and a REST API) that let any agent model, colour, light, animate, composite 2D over 3D, render and export real glTF — while a React + three.js client shows the result live.

- **Worker** (`worker/`) — Spaces, projects and versions in D1, assets in R2, MCP server at `/mcp`, REST at `/api/*`, OAuth for MCP clients, headless renderer, whole-studio backup/import.
- **Shared engine** (`shared/`) — one source of truth used by both the browser and the server: scene ops, geometry, text/font engine, 2D layer compositor, glTF export, CPU rasterizer.
- **Client** (`src/`) — the studio UI: WebGL viewport with 2D canvases in front of and behind it, timeline, outliner, inspector, scene/world panels, embed player.

## What it does

- Primitives, custom meshes, booleans, bevels, mirrors, arrays, splines, lathe/extrude, terrain, scatter, GLB/OBJ/STL import.
- PBR materials, procedural textures, HDRI lighting, post effects, particles, simple physics.
- Keyframe animation on position/rotation/scale/colour/opacity/emissive, morphs, rigs and IK, state machines, camera animation.
- **Type**: one 5×7 vector alphabet with weight, italic, width, tracking, outline and shadow, 12 presets, plus custom per-glyph fonts saved per studio.
- **2D**: rect, ellipse, polygon, path, text, image and gradient layers in frame units, animated on the same timeline as the 3D scene, `back` behind the 3D or `front` over it, with fade/wipe/slide/iris/checker transitions.
- Renders: browser stills, server-side stills/GIF, WebM/MP4 capture, GLB/OBJ/STL/USDZ exports, iframe embeds.
- Backup: `GET /api/backup` returns every project, version, asset, font and preference as one JSON file; `POST /api/backup` restores it into a fresh studio.

## Run it

```bash
npm ci
npm run local          # worker on :8787, app on :3000, data in .wrangler/state — no account needed
```

Or in two terminals:

```bash
npm run dev:worker     # wrangler dev --port 8787
npm run dev            # vite --port 3000 (proxies /api and /mcp)
```

Build:

```bash
npm run build          # dist/spa (client) + dist/worker/index.js (worker)
npm run typecheck
```

Tests (run against a local worker, `BASE` overrides the target):

```bash
node scripts/verify-v3.mjs        # core scene tools
node scripts/verify-v4.mjs        # extended tools
node scripts/verify-anim.mjs      # animation
node scripts/verify-projects.mjs  # projects and versions
node scripts/verify-oauth.mjs     # OAuth for MCP clients
node scripts/verify-2d.mjs        # fonts, 2D layers, compositing, transitions
node scripts/verify-backup.mjs    # backup export/import
```

## Hosting

This app is **not** a static site: the MCP server, D1 storage and R2 files run in the Worker. GitHub Pages can only serve the built client, so a Pages deployment shows the landing page but every studio action needs a backend.

- **Free, no account**: run `npm run local` on your own machine.
- **Free, hosted**: deploy the Worker + assets to a Workers-compatible host with a D1 database and an R2 bucket, then point the client at it (see `sites.json` and `wrangler.jsonc`).
- **GitHub**: this repository holds the source; use it for version control, issues and review.

## Layout

```
worker/   API, MCP tools, storage, backup, headless renderer, OAuth
shared/   scene model, ops, geometry, fonts, 2D compositor, glTF, raster
src/      React client (pages, components, three.js engine)
scripts/  local runner, build, tool-name generator, test suites
```

No API keys or secrets are committed; keys are generated per studio at runtime and shown once.
