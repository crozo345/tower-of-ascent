# Multiplayer hosting

Deploy the project source (including `src/game`, not just `dist-crazygames`) as a single long-running Node 24 service. Install with `npm ci` and start with `npm run server`. Set `PORT`, `LEADERBOARD_SECRET`, `CORS_ORIGIN` (actual game iframe origin), and `TOWER_DATA` pointing to a writable persistent volume for SQLite. Persist `server/data` separately for the existing race records. Allow WebSocket upgrades on `/world` and HTTPS for `/api/*`. Do not serve the data directory as static content.

Set `VITE_WORLD_URL=wss://YOUR_HOST/world` and `VITE_LEADERBOARD_API_URL=https://YOUR_HOST` in the client build environment before `npm run build:crazygames`. Upload the contents of `dist-crazygames` to the portal. Test in the portal preview with two different browser profiles. Without an API or world URL the production build has solo play only.

The current instance hosts one shared room capped at 20 connections. Guest inventory is keyed by browser and server URL. Clearing browser storage loses the link. Do not distribute traffic across replicas without room routing and shared storage. CrazyGames account linking, room invites and instant multiplayer are pending. See https://docs.crazygames.com/requirements/multiplayer/.
