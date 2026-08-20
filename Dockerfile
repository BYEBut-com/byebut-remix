# Dockerfile for Backend Service (Node.js) deployment on Railway

FROM node:22-alpine

WORKDIR /app

# Install wget for health check
RUN apk add --no-cache wget

# Copy package files
COPY package*.json package-lock.json ./

# Install all dependencies (include tsx for runtime)
RUN npm install

# Copy server files
COPY server ./server/

# Verify copy worked
RUN ls -la server/services/

# Expose port
EXPOSE 3002

# Health check
HEALTHCHECK --interval=30s --timeout=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3002/health || exit 1

# Start server
CMD ["node", "--import", "tsx", "server/index.ts"]