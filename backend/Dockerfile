# syntax=docker/dockerfile:1
# ---- build: compile TypeScript ----
FROM node:24-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund --fetch-retries=5 --fetch-retry-maxtimeout=120000
COPY tsconfig.json tsconfig.build.json prisma.config.ts ./
COPY src ./src
RUN npx prisma generate && npm run build

# ---- runtime: production deps + generated Prisma client + compiled JS ----
FROM node:24-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --no-audit --no-fund --fetch-retries=5 --fetch-retry-maxtimeout=120000
# schema + migrations are needed at runtime for `prisma migrate deploy`
COPY prisma.config.ts ./
COPY src/models/schema.prisma ./src/models/schema.prisma
COPY src/migrations ./src/migrations
RUN npx prisma generate
COPY --from=build /app/dist ./dist
# uploaded room photos; production mounts a named volume here
ENV UPLOAD_DIR=/app/uploads
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
EXPOSE 4000
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/server.js"]
