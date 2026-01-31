# Multi-stage build for optimized production image
# Stage 1: Dependencies - Install only production dependencies
# Stage 2: Builder - Compile TypeScript and generate Prisma client
# Stage 3: Runner - Minimal production image

# =============================================================================
# STAGE 1: Dependencies
# =============================================================================
FROM node:18-bullseye-slim AS dependencies

WORKDIR /app

# Security: Update system packages
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*

# Copy package files
COPY package*.json ./

# Install dependencies (production + dev for build)
RUN npm ci --only=production --silent && \
    npm ci --silent

# =============================================================================
# STAGE 2: Builder
# =============================================================================
FROM node:18-bullseye-slim AS builder

WORKDIR /app

# Copy dependencies from previous stage
COPY --from=dependencies /app/node_modules ./node_modules

# Copy source code
COPY . .

# Generate Prisma client (needed for TypeScript compilation)
RUN npx prisma generate

# Build TypeScript
RUN npm run build

# =============================================================================
# STAGE 3: Runner (Production)
# =============================================================================
FROM node:18-bullseye-slim AS runner

WORKDIR /app

# Security: Create non-root user
RUN groupadd -r nodeapp && useradd -r -g nodeapp nodeapp

# Security: Update system packages
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*

# Set production environment
ENV NODE_ENV=production

# Copy only necessary files from builder
COPY --from=builder --chown=nodeapp:nodeapp /app/dist ./dist
COPY --from=builder --chown=nodeapp:nodeapp /app/node_modules ./node_modules
COPY --from=builder --chown=nodeapp:nodeapp /app/prisma ./prisma
COPY --chown=nodeapp:nodeapp package.json ./

# Security: Switch to non-root user
USER nodeapp

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:3000/healthz', res => process.exit(res.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"

EXPOSE 3000

CMD ["node", "dist/server.js"]
