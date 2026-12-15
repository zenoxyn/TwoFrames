<h1 align="center">TwoFrames ♡</h1>

<p align="center">
  <strong>Miles-Apart Virtual Photobooth</strong>
</p>
<p align="center">
  Two cameras, two places, one cute little photobooth. Pose together in real time and save your custom keepsake strip.
</p>
<p align="center">
  <a href="https://twoframes-photo.vercel.app/"><img src="https://img.shields.io/badge/Live_Demo-FF8FAB?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" /></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" /></a>
  <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" /></a>
  <a href="https://vite.dev/"><img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" /></a>
</p>

<p align="center">
  <img src="src/assets/images/cute_pastel_photobooth_hero_1796902128071.jpg" alt="TwoFrames — cute pastel photobooth hero" width="720" />
</p>

---

## About

TwoFrames is a cute virtual photobooth for partners and friends in different places. Two people join a shared session from different devices, pose together in real time over webcam, capture 50:50 split-frame snapshots turn by turn, and craft a collectible photo strip to download.

- 📸 **Split-frame sessions** — each frame is filled left/right in turns, so both of you end up side by side in every shot
- 🔄 **Real-time shared booth** — countdown poses, shutter sounds, live reactions, and progress hearts synced between both devices
- 🎨 **Live co-design studio** — layouts, filters, paper themes, and stickers edited together in real time, then exported in HD
- 🔒 **Private by design** — per-session tokens (hashed at rest), shareable invite links, sessions expire automatically after 24 hours

---

## 🚀 Live Demo

**Try it here:** [https://twoframes-photo.vercel.app/](https://twoframes-photo.vercel.app/)

1. Create a session and copy your invite link (or booth code).
2. Send it to your partner — they join from their own device.
3. Take turns posing, then design and download your strip together.

---

## ✨ Features

- 📸 **Split-frame capture** — webcam with mirror toggle, photo upload, or a built-in studio portrait fallback
- ⏱️ **Countdown & shutter sounds** — 3-second poses with cute sound effects
- 💌 **Live reactions** — send emotes mid-session and watch them pop on your partner's screen
- 🗂️ **4 strip layouts** — Classic 4-Frame, 6-Frame Strip, 2×2 Collage, and Couple Timeline
- 🎨 **Filters, themes & patterns** — paper colors and frame patterns for every vibe
- ⭐ **Stickers & captions** — one-tap sticker templates, draggable stickers, custom headers, handwritten-style captions
- 🔁 **Per-side retakes** — re-shoot your own half of any frame, from the studio or the strip editor
- 💾 **HD export** — download the finished strip as PNG or JPEG
- 📱 **Mobile-first interface** — dedicated small-screen layouts with sticky action bars, compact controls, and a horizontal strip rail — not a squeezed desktop layout

---

## 🛠️ Tech Stack

### Frontend & UI

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Lucide](https://img.shields.io/badge/Lucide-F56565?style=for-the-badge&logo=lucide&logoColor=white)

### Backend, Data & Hosting

![Vercel Functions](https://img.shields.io/badge/Vercel%20Functions-000000?style=for-the-badge&logo=vercel&logoColor=white)
![Upstash Redis](https://img.shields.io/badge/Upstash%20Redis-DC382D?style=for-the-badge&logo=redis&logoColor=white)
![Vercel Blob](https://img.shields.io/badge/Vercel%20Blob-000000?style=for-the-badge&logo=vercel&logoColor=white)

### Tools

![Bun](https://img.shields.io/badge/Bun-000000?style=for-the-badge&logo=bun&logoColor=white)
![Git](https://img.shields.io/badge/Git-F05032?style=for-the-badge&logo=git&logoColor=white)
![GitHub](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white)

---

## ⚙️ Getting Started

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

---

## 📜 Scripts

| Command             | Description                                                                 |
| ------------------- | --------------------------------------------------------------------------- |
| `bun run dev`       | Full-stack local development via `vercel dev`                               |
| `bun run dev:ui`    | Frontend only via Vite (API calls unavailable)                              |
| `bun run build`     | Type-check (`tsc --noEmit`), then build the frontend into `dist/`          |
| `bun run preview`   | Preview the production build locally via Vite                               |
| `bun run typecheck` | Type-check the project with `tsc --noEmit` (`bun run lint` is an alias)     |
| `bun run test`      | Run the unit tests (`src/**/*.test.ts`)                                     |
| `bun run clean`     | Remove `dist/`                                                              |

---

## 🔐 Environment Variables

There is deliberately no `.env.example` file; the defaults and local fallback described above are documented here instead. In production these variables are injected by Vercel when the stores below are linked — they are not set by hand.

| Variable                   | Source                                                                           |
| -------------------------- | -------------------------------------------------------------------------------- |
| `UPSTASH_REDIS_REST_URL`   | Auto-provisioned when an Upstash Redis store is linked from the Vercel dashboard |
| `UPSTASH_REDIS_REST_TOKEN` | Auto-provisioned when an Upstash Redis store is linked from the Vercel dashboard |
| `BLOB_READ_WRITE_TOKEN`    | Auto-provisioned when a Blob store is linked from the Vercel dashboard           |

---

## 🚀 Deployment

1. Push the repo and import it in Vercel (framework preset: Vite, build command: `bun run build`, output directory: `dist`, auto-detected).
2. In the project's Storage tab, create an Upstash Redis store and link it to the project so its environment variables are injected (required). Also create and link a Blob store (recommended; without it photos are stored inline in Redis and polling payloads get heavier).
3. Redeploy so the linked storage credentials are picked up.

After adding a custom domain: `og:image` and canonical absolute URLs are still TODO. `index.html` uses root-relative paths (such as `/og-image.jpg`), so social previews need absolute URLs once the domain is known.

---

## 🗂️ Project Structure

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

---

## 🏗️ Architecture Notes

- **Turn-based sync:** clients poll session state every 1s instead of holding persistent connections. The experience is turn-based, so short polling latency is acceptable and there are no sockets to maintain.
- **Session storage:** state lives in Redis with a 24h TTL; sessions expire automatically.
- **Photo storage:** photos are stored in Vercel Blob and referenced by URL when a Blob store is linked; otherwise they fall back to inline data URLs in Redis (capped at 2MB decoded per photo).
- **Auth:** each participant session uses a per-session bearer token, hashed at rest.

---

## 📄 License

No license has been attached yet — all rights reserved. The source is public for reference; please ask before reusing it.
