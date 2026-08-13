# Dockerfile for Railway deployment - Backend Service
# Updated to Node.js 22 (Supabase requires Node.js 22+)

FROM node:22-alpine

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