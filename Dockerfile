# Tower of Ascent — Production 24/7 Real-Time Multiplayer & Leaderboard Server
# Optimized for ClawCloud Run (Docker + Persistent /data Volume, Node.js 24 built-in SQLite)
FROM node:24-slim

WORKDIR /app

# Install production runtime dependencies only (tsx, ws, three)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy only backend server code and shared gameplay/protocol modules
COPY tsconfig.json ./
COPY server ./server
COPY src ./src

# Persistent volume directory for players.sqlite and leaderboard.json (mounted via Railway / Docker Volume)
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
