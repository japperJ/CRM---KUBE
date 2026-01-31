# Backend Auth Service Dockerfile
# Build context: repository root (allows access to ../prisma/schema.prisma)
FROM node:18-bullseye-slim AS builder
WORKDIR /app/backend
# Apply security updates in the builder environment
USER root
RUN apt-get update && apt-get upgrade -y && apt-get install -y openssl build-essential python3-dev && rm -rf /var/lib/apt/lists/*
# Upgrade npm to pick up fixes in npm's bundled packages (tar, glob, cross-spawn)
RUN npm install -g npm@latest --force && npm -v && npm -g ls tar --depth=0 || true && cd /usr/local/lib/node_modules/npm && npm install tar@7.5.7 --no-audit --no-fund && npm -g ls tar --depth=1 || true

COPY backend/package.json backend/package-lock.json* ./
RUN npm ci --production=false --no-audit --no-fund
COPY backend/ .
COPY prisma/ ../prisma/
RUN npm run build

FROM node:18-bullseye-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
# Apply security updates in runtime image
USER root
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/backend/node_modules ./backend/node_modules
COPY --from=builder /app/backend/dist ./backend/dist
COPY --from=builder /app/backend/package.json ./backend/
COPY --from=builder /app/prisma/ ./prisma/
# Upgrade npm in runtime too to ensure npm bundled packages are patched
RUN npm install -g npm@latest --force && npm -v && npm -g ls tar --depth=0 || true
# Remove npm from runtime to avoid bundling vulnerable dev tools and nested dependencies in the final image
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx || true
WORKDIR /app/backend
EXPOSE 4000
CMD ["node", "dist/index.js"]
