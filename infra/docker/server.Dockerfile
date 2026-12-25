# One image for the API, the photo worker and the database migrations. Build from the project folder:
#   docker build -f infra/docker/server.Dockerfile -t iron-azi/server .
FROM node:24-alpine AS deps
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app/server
COPY --from=deps /app/server/node_modules ./node_modules
COPY server/package.json ./
COPY server/src ./src
COPY server/migrations ./migrations
# The page and the server share web/js/core, and with SERVE_WEB=1 the API also hands out the page.
COPY web ../web
USER node
EXPOSE 3000 9090
CMD ["node", "src/api.js"]
