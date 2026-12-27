FROM node:22-alpine AS base

WORKDIR /app

# Install production dependencies first for better layer caching
COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci --omit=dev && npx prisma generate

# Copy application source
COPY src ./src/

# Create runtime directories
RUN mkdir -p logs uploads

ENV NODE_ENV=production
ENV PORT=5000

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:5000/api/v1/health || exit 1

CMD ["sh", "-c", "npx prisma db push && node src/server.js"]
