FROM redis:8

# Run as root to upgrade packages, then drop back to redis user
USER root

# Upgrade installed packages to pull in security fixes
RUN apt-get update \
  && apt-get upgrade -y \
  && rm -rf /var/lib/apt/lists/*

# Return to the default redis user for runtime
USER redis
