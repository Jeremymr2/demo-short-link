# Build from the repository root: docker build -f apps/api/Dockerfile .
FROM node:24-alpine AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm install --frozen-lockfile --filter "@url-shortener/api..."
RUN pnpm --filter @url-shortener/api build

FROM node:24-alpine
ENV NODE_ENV=production MIGRATIONS_DIR=/app/drizzle
WORKDIR /app
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/packages/shared/drizzle ./drizzle
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
