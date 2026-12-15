# TwoFrames

TwoFrames is a cute virtual photobooth for partners and friends in different places. Two people join a shared session from different places, pose together in real time over webcam, capture split-frame snapshots, and craft a collectible photo strip to download.

## Architecture

- **Frontend:** Vite + React single-page app, deployed on Vercel.
- **API:** Vercel Functions under `api/`.
- **Session state:** Upstash Redis, with a 24h TTL per session.
- **Photos:** uploaded to Vercel Blob and referenced by URL.
- **Realtime:** clients poll session state every 1s. Synchronization is turn-based, so short polling latency is acceptable.
- **Auth:** each participant session uses a per-session bearer token, hashed at rest.

## Prerequisites

- [Bun](https://bun.sh) 1.4.4 (used for install, dev, and scripts)
- Vercel CLI via `bunx vercel` (for full-stack local development and project linking)

## Install

```sh
bun install
```

## Local development

```sh
bun run dev
```

Runs `vercel dev` for the full stack (frontend plus API functions). Without linked Upstash environment variables it falls back to an in-memory store (dev-only); without a linked Blob store, photos are stored inline as dataURLs in any environment.

```sh
bun run dev:ui
```

Runs Vite only. API calls are unavailable in this mode.

To use real Upstash/Blob environment variables locally, link the project first:

```sh
bunx vercel link
```

## Commands

| Command | Description |
|---|---|
| `bun run dev` | Full-stack local development via `vercel dev` |
| `bun run dev:ui` | Frontend only via Vite (API calls unavailable) |
| `bun run build` | Type-check (`tsc --noEmit`), then build the frontend into `dist/` |
| `bun run preview` | Preview the production build locally via Vite |
| `bun run typecheck` | Type-check the project with `tsc --noEmit` (`bun run lint` is an alias) |
| `bun run test` | Run the unit tests (`src/**/*.test.ts`) |
| `bun run clean` | Remove `dist/` |

## Environment variables

There is deliberately no `.env.example` file; the defaults and local fallback described above are documented here instead. In production these variables are injected by Vercel when the stores below are linked — they are not set by hand.

| Variable | Source |
|---|---|
| `UPSTASH_REDIS_REST_URL` | Auto-provisioned when an Upstash Redis store is linked from the Vercel dashboard |
| `UPSTASH_REDIS_REST_TOKEN` | Auto-provisioned when an Upstash Redis store is linked from the Vercel dashboard |
| `BLOB_READ_WRITE_TOKEN` | Auto-provisioned when a Blob store is linked from the Vercel dashboard |

## Deploy to Vercel

1. Push the repo and import it in Vercel (framework preset: Vite, build command: `bun run build`, output directory: `dist`, auto-detected).
2. In the project's Storage tab, create an Upstash Redis store and link it to the project so its environment variables are injected (required). Also create and link a Blob store (recommended; without it photos are stored inline in Redis and polling payloads get heavier).
3. Redeploy so the linked storage credentials are picked up.

After adding a custom domain: `og:image` and canonical absolute URLs are still TODO. `index.html` uses root-relative paths (such as `/og-image.jpg`), so social previews need absolute URLs once the domain is known.

## Production notes

- Session state lives in Redis with a 24h TTL; sessions expire automatically.
- Realtime updates rely on 1s polling of session state. The experience is turn-based, so there are no persistent connections to maintain.
- Photos are stored in Vercel Blob and referenced by URL when a Blob store is linked; otherwise they fall back to inline dataURLs in Redis (capped at 2MB decoded per photo).

## Project structure

```
index.html              HTML entry point
api/                    Vercel Functions (session API)
vercel.json             Vercel configuration (function durations)
src/
  main.tsx              React bootstrap
  components/           UI components (entry screen, studio, strip customizer, ...)
  hooks/                React hooks (photobooth session client)
  shared/               Types shared between client and API
  utils/                Session logic, strip rendering, sound effects (+ tests)
  assets/images/        Hero and sample portrait images
public/                 Static files served as-is (favicon, og-image, icons, manifest)
vite.config.ts          Vite + Tailwind + React configuration
```
