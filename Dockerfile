# Dockerfile for Railway deployment - Backend Service
# Simplified for direct TypeScript execution with tsx

FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies (including tsx for TypeScript execution)
RUN npm ci

# Copy source code
COPY . .

# Expose port
EXPOSE 3002

# Health check
HEALTHCHECK --interval=30s --timeout=10s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3002/health', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})"

# Start server with tsx for TypeScript execution
CMD ["node", "--import", "tsx", "server/index.ts"]