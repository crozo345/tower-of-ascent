# Tower of Ascent — Production Full-Stack Game + 24/7 Real-Time Multiplayer Server
# Stage 1: Build optimized production WebGL frontend (dist/)
FROM node:24-slim AS builder

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src
RUN npm run build

# Stage 2: Lightweight production runtime (Node.js 24 built-in SQLite + static dist/ + WS multiplayer)
FROM node:24-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY tsconfig.json ./
COPY server ./server
COPY src ./src
COPY --from=builder /app/dist ./dist

# Persistent volume directory for players.sqlite and leaderboard.json (mounted via Railway Volume)
RUN mkdir -p /data

ENV NODE_ENV=production \
    PORT=8787 \
    TOWER_DATA=/data \
    TOWER_BOTS=1 \
    CORS_ORIGIN=*

EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["./node_modules/.bin/tsx", "server/index.ts"]
