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

# Security: Create non-root user
RUN groupadd -r authapp && useradd -r -g authapp authapp

# Apply security updates in runtime image
USER root
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*

# Copy prisma directory before setting WORKDIR to backend
COPY --from=builder --chown=authapp:authapp /app/prisma ./prisma/
WORKDIR /app/backend
COPY --from=builder --chown=authapp:authapp /app/backend/node_modules ./node_modules
COPY --from=builder --chown=authapp:authapp /app/backend/dist ./dist
COPY --from=builder --chown=authapp:authapp /app/backend/package.json ./

# Upgrade npm in runtime too to ensure npm bundled packages are patched
RUN npm install -g npm@latest --force && npm -v && npm -g ls tar --depth=0 || true && cd /usr/local/lib/node_modules/npm && npm install tar@7.5.7 --no-audit --no-fund && npm -g ls tar --depth=1 || true

# Security: Switch to non-root user
USER authapp

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:4000/healthz', res => process.exit(res.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"

EXPOSE 4000
CMD ["node", "dist/index.js"]
