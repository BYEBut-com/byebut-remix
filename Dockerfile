# Dockerfile for Backend Service (Node.js) deployment on Railway

FROM node:22-alpine

WORKDIR /app

# Install wget for health check
RUN apk add --no-cache wget

# Copy package files + workspace packages (npm links @byebut/pricing from here)
COPY package*.json package-lock.json ./
COPY packages ./packages/

# Install production dependencies only (devDeps have unresolvable peer conflicts)
RUN npm install --omit=dev --legacy-peer-deps

# Install build dependencies for native modules (better-sqlite3 node-gyp)
RUN apk add --no-cache \
    python3 \
    make \
    g++ \
    postgresql-client

# Copy server files
COPY server ./server/

# Server is a nested package with its own deps (uuid, bull, passport, etc.)
RUN cd server && npm install --omit=dev --legacy-peer-deps

# Verify copy worked
RUN ls -la server/services/

# Expose port
EXPOSE 3102

# Health check
HEALTHCHECK --interval=30s --timeout=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3102/health || exit 1

# Start server
CMD ["node", "--import", "tsx", "server/index.ts"]