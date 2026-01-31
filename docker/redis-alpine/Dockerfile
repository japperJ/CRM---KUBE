FROM redis:8-alpine

# Run as root to upgrade packages, then drop back to redis user
USER root

# Upgrade installed packages to pull in security fixes
RUN apk update \
  && apk upgrade --no-cache \
  && rm -rf /var/cache/apk/*

# Return to default redis user
USER redis
