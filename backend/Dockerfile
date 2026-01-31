# Backend Auth Service Dockerfile
FROM node:18-bullseye-slim AS builder
WORKDIR /app
# Apply security updates in the builder environment
USER root
RUN apt-get update && apt-get upgrade -y && apt-get install -y openssl build-essential python3-dev && rm -rf /var/lib/apt/lists/*
# Upgrade npm to pick up fixes in npm's bundled packages (tar, glob, cross-spawn)
RUN npm install -g npm@latest --force && npm -v && npm -g ls tar --depth=0 || true && cd /usr/local/lib/node_modules/npm && npm install tar@7.5.7 --no-audit --no-fund && npm -g ls tar --depth=1 || true

COPY package.json package-lock.json* ./
RUN npm ci --production=false --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:18-bullseye-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
# Apply security updates in runtime image
USER root
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package.json ./
# Upgrade npm in runtime too to ensure npm bundled packages are patched
RUN npm install -g npm@latest --force && npm -v && npm -g ls tar --depth=0 || true
# Remove npm from runtime to avoid bundling vulnerable dev tools and nested dependencies in the final image
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx || true
EXPOSE 4000
CMD ["node", "dist/index.js"]
