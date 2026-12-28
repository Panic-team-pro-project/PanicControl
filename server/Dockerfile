# syntax=docker/dockerfile:1
# Server image. Build context: the repository root, because the server depends on ../common.
#     docker build -f server/Dockerfile -t panic-control-server .

# The game bundle served at /sdk/panic-control-sdk.js
FROM node:22-alpine AS sdk-build
WORKDIR /app/sdk
COPY common/ /app/common/
COPY sdk/package.json sdk/package-lock.json ./
RUN npm ci
COPY sdk/ ./
RUN npm run build

FROM node:22-alpine AS build
WORKDIR /app/server
COPY common/ /app/common/
COPY games/ /app/games/
COPY --from=sdk-build /app/sdk/dist/panic-control-sdk.js /app/sdk/dist/panic-control-sdk.js
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/ ./
RUN npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app/server
COPY common/ /app/common/
COPY games/ /app/games/
COPY --from=sdk-build /app/sdk/dist/panic-control-sdk.js /app/sdk/dist/panic-control-sdk.js
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/server/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO /dev/null "http://127.0.0.1:${PORT}/" || exit 1
CMD ["node", "dist/server.mjs"]
