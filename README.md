# Tower of Ascent — برج الصعود (Commercial HTML5 3D Web Obby)

A commercial-grade 3D browser Obby game inspired by *Tower of Hell*, built with **Three.js + React 19 + TypeScript + Vite**, with multi-platform publishing builds for **Standalone Web**, **CrazyGames (SDK v3)**, and **Poki (SDK v2)**, plus a verified **Anti-Cheat Global Leaderboard Backend**.

لعبة **3D Obby** احترافية قابلة للعب مباشرة عبر المتصفح على الكمبيوتر والهواتف المحمولة دون تثبيت، مزوّدة ببيئة PBR متقنة، برج من 10 طوابق متدرجة الصعوبة، نظام عملات ذهبية ثلاثية الأبعاد، نقاط حفظ ثلاثية الأبعاد، ساحة تتويج **GLOBAL TOP 3 – HALL OF FAME**، وخادم متصدرين محمي ضد التلاعب، مع نسخ بناء منفصلة لمنصات الويب و**CrazyGames** و**Poki**.

---

## Key Features | الميزات الرئيسية

- **Commercial Stylized 3D Environment & Calibrated Lighting:**
  - Procedural PBR architectural tile albedo/bump maps, brushed metal surfaces, and `RoomEnvironment` PMREM reflections.
  - Balanced ACES Filmic lighting (`exposure 0.94`, soft sky/ground hemisphere bounce, warm directional shadows, clear vertical shaft visibility).
  - Vertical Floor Visibility Culling (LOD) rendering active surrounding floors during gameplay for smooth mobile FPS.
- **Expanded 10-Floor Progressive Tower (`R = 20u`, `320u` Total Height, Target 9–10 min Run):**
  1. **Floor 1 — Cyan Awakening:** Wide stepping platforms & starter ladder to teach jump timing.
  2. **Floor 2 — Emerald Beams:** Balance beams, suspended pipes, and mid-floor transitions.
  3. **Floor 3 — Amber Shuttles:** Horizontally moving shuttle decks with true physics carry.
  4. **Floor 4 — Cobalt Spheres:** Ascending floating spheres & curved radial pathways.
  5. **Floor 5 — Rose Laser Grid:** Precision walkways intersecting rotating/sweeping laser beams.
  6. **Floor 6 — Violet Turntables:** Rotating discs and intersecting platforms with angular carry.
  7. **Floor 7 — Crimson Pillars:** Vertical stepped pillars demanding controlled jump distance.
  8. **Floor 8 — Mint Mirage:** Timed blinking platforms with clear visual warning cues.
  9. **Floor 9 — Sunset Sweepers:** Zig-zagging courses and sweeping hazard bars combining prior mechanics.
  10. **Floor 10 — Obsidian Gauntlet:** Grand finale combining moving, blinking, rotating, and laser obstacles leading to the Victory Sanctuary Hall (`Y = 320u`).
- **Playable Articulated 3D Characters (Leo & Maya) with 6 Animation States:**
  - **Idle**, **Slow Walk**, **Athletic Sprint** (forward lean, bent-elbow arm pump, high knees, hip roll), **Jump Takeoff & Ascent** (stretch + alternating knee drive), **Freefall Descent** (speed-scaled arm balance flail & leg pedal), **Impact-Scaled Landing Squash**, plus **Ladder Climbing**.
- **3D Checkpoint Pads:**
  - Chamfered white/silver & cobalt-blue 3D checkpoint pads with a split glowing cyan neon ring (`Inactive` cool cyan → `Activated` emerald-aqua + expanding wave + chime + `CHECKPOINT ACTIVATED` banner), preserving run timer.
- **3D Golden Coins & Persistent Wallet:**
  - Metallic 3D golden coins with 24 notched rim ridges and a clean raised 5-point star on both faces. Continuous spin/float, burst VFX + chime, duplicate-collection guard per run, and persistent extensible `WalletState` in `localStorage`.
- **3D Lobby `GLOBAL TOP 3 – HALL OF FAME` & Anti-Cheat Leaderboard Backend:**
  - Three tiered metallic podiums (Gold #1 tallest with floating golden crown, Silver #2, Bronze #3) displaying live 3D champion avatars, nicknames, ranks, and best times (`MM:SS.mmm`).
  - Node.js TypeScript backend (`server/`) issuing HMAC-SHA256 signed `runId` tokens, validating sequential floors (`1..10`), enforcing server-side elapsed bounds, rejecting duplicate replays, and storing sanitized aliases (no PII). Includes `server/schema.sql` for Supabase Postgres production deployment.
  - Graceful offline fallback (never blocks gameplay; honestly displays offline/empty status with zero fake entries).
- **Separated Platform SDK Adapters (`src/platforms/`):**
  - Strictly isolated `StandaloneAdapter`, `CrazyGamesAdapter` (SDK v3), and `PokiAdapter` (SDK v2), selected at build time via `VITE_PLATFORM`.
  - Runs 100% cleanly in Development Mode without any platform account.
- **Controls, Camera & Responsive UI:**
  - **Desktop:** `WASD`/Arrows move, `Shift` sprint, `Space` jump, Mouse drag or Pointer Lock (`L`) orbit, Mouse Wheel zoom (smoothly into **First-Person POV**!), `R` reset camera, `Backspace` checkpoint respawn, `Esc` pause.
  - **Mobile (Portrait & Landscape):** Multi-touch virtual Joystick, large Jump & Sprint buttons, dedicated camera touch zone, 1st/3rd person toggle, and Fullscreen toggle.
  - **Default Language:** English (`en`) with instant in-game toggle to Arabic (`ar`).

---

## Local Development | التشغيل محلياً

### Prerequisites
- Node.js 22+ (native TypeScript execution for `npm run server`; Node 18+ for frontend build) & npm 9+

### 1. Install Dependencies
```bash
npm install
```

### 2. Start the Frontend Dev Server
```bash
npm run dev
```
Open `http://localhost:5173`. (Uses `--host` by default so phones on the same Wi-Fi can connect via the `Network` URL.)

### 3. Start the Local Verified Leaderboard API (Optional for Online Global Top 3)
In a second terminal:
```bash
npm run server
```
Starts the anti-cheat leaderboard API on `http://localhost:8787`. The Vite dev build connects to `http://localhost:8787` automatically; if stopped, the game seamlessly falls back to local storage.

---

## Automated Tests | الاختبارات التلقائية

Runs physics, collision, full 320u 10-floor 3D overlap/headroom/reachability audit, backend anti-cheat verification, and platform SDK adapter tests:

```bash
npm test
```

---

## Multi-Platform Production Builds | نسخ الإنتاج للنشر

All production builds use **relative paths (`base: './'`)** for iframe/ZIP compatibility and output to isolated directories:

```bash
# 1. Standalone Web (Vercel / Netlify / Cloudflare Pages / Static Host) -> dist/
npm run build

# 2. CrazyGames HTML5 Package (injects CrazyGames SDK v3 only) -> dist-crazygames/
npm run build:crazygames

# 3. Poki HTML5 Package (injects Poki SDK v2 only, strips external fonts) -> dist-poki/
npm run build:poki
```

### Environment Variables for Live Production Publishing

| Variable | Where | Purpose |
| --- | --- | --- |
| `VITE_LEADERBOARD_API_URL` | Frontend build (Standalone / CrazyGames) | Public HTTPS URL of your deployed `server/` API (e.g. `https://api.yourdomain.com`). |
| `VITE_POKI_APPROVED_API_URL` | Frontend build (Poki only) | Set ONLY if Poki approves an external leaderboard domain; leave unset to remain 100% Poki network-compliant. |
| `LEADERBOARD_SECRET` | Backend `server/` | Strong random secret used to HMAC-SHA256 sign `runId` tokens. **Never put in frontend `.env`.** |
| `PORT` / `CORS_ORIGIN` | Backend `server/` | Listening port (default `8787`) and allowed frontend origin(s). |

For persistent cloud Postgres storage on **Supabase**, apply [`server/schema.sql`](./server/schema.sql) to your Supabase database.

---

## Project Structure | هيكل المشروع

```text
server/
├── __tests__/leaderboard.test.ts  # Anti-cheat run verification & dedupe tests
├── index.ts                       # Node HTTP API (/api/health, /api/leaderboard, /api/runs/*)
├── verifier.ts                    # HMAC-SHA256 runId signer & sequential floor validator
├── store.ts                       # Local JSON persistence adapter
└── schema.sql                     # Production Supabase Postgres table + RLS policy
src/
├── components/                    # LoadingScreen, StartScreen, HUD, TouchControls, Modals
├── game/
│   ├── assets/                    # MaterialLibrary (PBR/IBL), CoinAsset, CheckpointAsset, PlatformKit
│   ├── floors/                    # Progressive 10-floor definitions & tier builders (320u)
│   ├── __tests__/                 # 12 physics, collision, overlap & headroom audit tests
│   ├── AudioManager.ts            # Procedural Web Audio SFX + background synth music
│   ├── CameraController.ts        # 3rd/1st-Person smooth camera + cinematic menu orbit
│   ├── CharacterMesh.ts           # Leo & Maya 3D rigs + Walk/Sprint/Jump/Fall/Climb animations
│   ├── GameEngine.ts              # 120Hz physics loop, calibrated lighting, LOD culling
│   ├── HallOfFameBuilder.ts       # 3D Lobby Global Top 3 podiums & live avatars
│   ├── InputManager.ts            # Desktop keyboard/mouse + Mobile multi-touch
│   ├── ParticleSystem.ts          # Pooled GPU particles
│   ├── Physics.ts                 # Analytic Capsule vs OBB/Sphere/Cylinder/Tower solver
│   ├── PlayerController.ts        # Movement, coyote time, jump buffer, ladders, checkpoints
│   ├── TowerBuilder.ts            # Full 320u 10-floor shaft, obstacles, coins, checkpoints
│   └── constants.ts               # Physics tuning & 10-floor palettes
├── platforms/                     # Isolated Standalone, CrazyGames v3 & Poki v2 SDK adapters
├── services/                      # LeaderboardService (run sessions + offline fallback)
├── storage/                       # Persistent settings, wallet coins & local records
├── i18n/                          # English (default) & Arabic translations
├── styles/                        # Responsive Desktop + Mobile Portrait/Landscape CSS
└── types/                         # TypeScript interfaces
```
