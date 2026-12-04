# Build from the repository root: docker build -f apps/worker/Dockerfile .
FROM node:24-alpine AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared packages/shared
COPY apps/worker apps/worker
RUN pnpm install --frozen-lockfile --filter "@url-shortener/worker..."
RUN pnpm --filter @url-shortener/worker build

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /repo/apps/worker/dist ./dist
USER node
CMD ["node", "dist/main.js"]
