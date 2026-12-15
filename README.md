# TwoFrames

![TwoFrames — cute pastel photobooth hero](src/assets/images/cute_pastel_photobooth_hero_1796902128071.jpg)

> **A little photo date, even miles apart ♡**

TwoFrames is a cute virtual photobooth for partners and friends in different places. Two people join a shared session from different devices, pose together in real time over webcam, capture 50:50 split-frame snapshots turn by turn, and craft a collectible photo strip to download.

**[Live Demo](https://twoframes-photo.vercel.app/)** · [How It Works](#how-it-works) · [Getting Started](#getting-started)

## Features

- **Split-frame photo sessions** — each frame is filled left/right in turns, so both of you end up side by side in every shot
- **Real-time shared booth** — countdown poses, shutter sounds, live reactions, and progress hearts synced between both devices
- **Flexible captures** — webcam (with mirror toggle), photo upload, or a built-in studio portrait fallback
- **Live co-design studio** — choose from 4 strip layouts (Classic 4-Frame, 6-Frame Strip, 2×2 Collage, Couple Timeline), plus filters, paper themes, and frame patterns, all synced live between partners
- **Stickers & captions** — one-tap sticker templates, draggable stickers, custom headers, and handwritten-style captions
- **Retakes** — re-shoot your own half of any frame, from the studio or straight from the strip editor
- **HD export** — download your finished strip as PNG or JPEG
- **Mobile-first interface** — dedicated small-screen layouts with sticky action bars, compact controls, and a horizontal strip rail, instead of a squeezed desktop layout
- **Private by design** — per-session bearer tokens (hashed at rest), shareable invite links, sessions expire automatically after 24 hours

## How It Works

1. **Create or join a session** — open a booth, get an 8-character code or invite link, and send it to your partner.
2. **Pose together** — pick your frame count and turn order in the waiting room, then take turns filling each side of every split frame (3-second countdown included).
3. **Design your strip** — switch layouts, themes, filters, and stickers together in real time, then export your keepsake in HD.

## Tech Stack

| Layer     | Technology                                                                 |
| --------- | -------------------------------------------------------------------------- |
| Frontend  | [React 19](https://react.dev) + [TypeScript](https://www.typescriptlang.org) + [Vite](https://vite.dev) |
| Styling   | [Tailwind CSS v4](https://tailwindcss.com)                                 |
| Icons     | [Lucide](https://lucide.dev)                                               |
| API       | Vercel Functions (`api/`)                                                  |
| State     | [Upstash Redis](https://upstash.com) (24h TTL per session)                 |
| Photos    | [Vercel Blob](https://vercel.com/storage/blob) storage                     |
| Hosting   | [Vercel](https://vercel.com)                                               |
| Tooling   | [Bun](https://bun.sh)                                                      |

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) 1.4.4 (used for install, dev, and scripts)
- [Vercel CLI](https://vercel.com/docs/cli) via `bunx vercel` (for full-stack local development and project linking)

### Install

```sh
bun install
```

### Run locally

```sh
bun run dev
```

Runs `vercel dev` for the full stack (frontend plus API functions). Without linked Upstash environment variables it falls back to an in-memory store (dev-only); without a linked Blob store, photos are stored inline as data URLs in any environment.

To use real Upstash/Blob environment variables locally, link the project first:

```sh
bunx vercel link
```

> Frontend-only mode: `bun run dev:ui` runs Vite without the API (API calls unavailable in this mode).

## Scripts

| Command              | Description                                                        |
| -------------------- | ------------------------------------------------------------------ |
| `bun run dev`        | Full-stack local development via `vercel dev`                      |
| `bun run dev:ui`     | Frontend only via Vite (API calls unavailable)                     |
| `bun run build`      | Type-check (`tsc --noEmit`), then build the frontend into `dist/` |
| `bun run preview`    | Preview the production build locally via Vite                      |
| `bun run typecheck`  | Type-check the project with `tsc --noEmit` (`bun run lint` is an alias) |
| `bun run test`       | Run the unit tests (`src/**/*.test.ts`)                            |
| `bun run clean`      | Remove `dist/`                                                     |

## Environment Variables

There is deliberately no `.env.example` file; the defaults and local fallback described above are documented here instead. In production these variables are injected by Vercel when the stores below are linked — they are not set by hand.

| Variable                  | Source                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------ |
| `UPSTASH_REDIS_REST_URL`  | Auto-provisioned when an Upstash Redis store is linked from the Vercel dashboard           |
| `UPSTASH_REDIS_REST_TOKEN`| Auto-provisioned when an Upstash Redis store is linked from the Vercel dashboard           |
| `BLOB_READ_WRITE_TOKEN`   | Auto-provisioned when a Blob store is linked from the Vercel dashboard                     |

## Deployment

1. Push the repo and import it in Vercel (framework preset: Vite, build command: `bun run build`, output directory: `dist`, auto-detected).
2. In the project's Storage tab, create an Upstash Redis store and link it to the project so its environment variables are injected (required). Also create and link a Blob store (recommended; without it photos are stored inline in Redis and polling payloads get heavier).
3. Redeploy so the linked storage credentials are picked up.

After adding a custom domain: `og:image` and canonical absolute URLs are still TODO. `index.html` uses root-relative paths (such as `/og-image.jpg`), so social previews need absolute URLs once the domain is known.

## Project Structure

```
index.html                  HTML entry point
api/                        Vercel Functions (session API)
vercel.json                 Vercel configuration (function durations)
src/
  main.tsx                  React bootstrap
  App.tsx                   Session phase orchestration (entry → waiting → studio → strip)
  components/               UI components (entry screen, header, studio, strip customizer, reactions, …)
  hooks/                    React hooks (photobooth session client)
  shared/                   Types shared between client and API
  utils/                    Session logic, strip rendering, sound effects (+ tests)
  assets/images/            Hero and sample portrait images
public/                     Static files served as-is (favicon, og-image, icons, manifest)
vite.config.ts              Vite + Tailwind + React configuration
```

## Architecture Notes

- **Turn-based sync:** clients poll session state every 1s instead of holding persistent connections. The experience is turn-based, so short polling latency is acceptable and there are no sockets to maintain.
- **Session storage:** state lives in Redis with a 24h TTL; sessions expire automatically.
- **Photo storage:** photos are stored in Vercel Blob and referenced by URL when a Blob store is linked; otherwise they fall back to inline data URLs in Redis (capped at 2MB decoded per photo).
- **Auth:** each participant session uses a per-session bearer token, hashed at rest.

## License

No license has been attached yet — all rights reserved. The source is public for reference; please ask before reusing it.
