# Multi-stage build for React frontend with Vite
# Stage 1: Build the React app
# Stage 2: Serve with nginx

# =============================================================================
# STAGE 1: Builder
# =============================================================================
FROM node:18-bullseye-slim AS builder

WORKDIR /app

# Security: Update system packages
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*

# Copy package files
COPY package*.json ./

# Install dependencies (fail on error)
RUN npm ci --silent

# Copy source code
COPY . .

# Build-time environment variables
ENV VITE_API_URL=/api
ENV VITE_AUTH_URL=/auth
ENV NODE_ENV=production

# Build the React app
RUN npm run build

# =============================================================================
# STAGE 2: Runner (nginx)
# =============================================================================
FROM nginx:alpine AS runner

# Security: Update nginx alpine packages
RUN apk update && apk upgrade --no-cache

# Copy built app from builder
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Security: Use non-root user where possible (nginx user)
# Note: nginx in alpine runs as nginx user by default for main process

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --quiet --tries=1 --spider http://localhost/ || exit 1

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
