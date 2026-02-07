# Build stage
FROM node:20-alpine AS builder

RUN corepack enable && corepack prepare pnpm@9.0.0 --activate

WORKDIR /app

# Copy workspace files
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/lmtp/package.json ./apps/lmtp/

# Install dependencies
RUN pnpm install --frozen-lockfile

# Copy source
COPY tsconfig.base.json ./
COPY packages/shared ./packages/shared
COPY apps/lmtp ./apps/lmtp

# Build shared package
RUN pnpm --filter @mailer-lite/shared run build

# Build LMTP
RUN pnpm --filter @mailer-lite/lmtp run build

# Production stage
FROM node:20-alpine AS runner

RUN corepack enable && corepack prepare pnpm@9.0.0 --activate

WORKDIR /app

# Copy built assets
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/apps/lmtp/dist ./apps/lmtp/dist
COPY --from=builder /app/apps/lmtp/package.json ./apps/lmtp/
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/pnpm-workspace.yaml ./
COPY --from=builder /app/package.json ./

ENV NODE_ENV=production

EXPOSE 2525

WORKDIR /app/apps/lmtp

CMD ["node", "dist/index.js"]
