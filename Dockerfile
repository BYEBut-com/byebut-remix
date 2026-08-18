# Dockerfile for Backend Service (Node.js) deployment on Railway

FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY server/package*.json ./server/

# Install dependencies
RUN npm ci --only=production

# Copy server files
COPY server ./server

# Build stage
FROM node:20-alpine

WORKDIR /app

# Copy dependencies and server files from builder
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/server ./server
COPY package*.json ./

# Expose port
EXPOSE 3002

# Health check
HEALTHCHECK --interval=30s --timeout=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3002/health || exit 1

# Start server
CMD ["node", "--import", "tsx", "server/index.ts"]