FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY common/package.json common/
COPY engine/package.json engine/
COPY tienlen/package.json tienlen/
COPY protocol/package.json protocol/
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci
COPY common common
COPY engine engine
COPY tienlen tienlen
COPY protocol protocol
COPY server server
COPY web web
RUN npm run build && npm prune --omit=dev

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/common common
COPY --from=build /app/engine engine
COPY --from=build /app/tienlen tienlen
COPY --from=build /app/protocol protocol
COPY --from=build /app/server server
COPY --from=build /app/web/dist web/dist
USER node
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
CMD ["node", "server/src/main.ts"]
