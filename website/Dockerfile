FROM node:24-bookworm-slim AS packages
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit --ignore-scripts --omit=dev

FROM node:24-bookworm-slim AS builder
WORKDIR /app
ENV ASTRO_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY astro.config.mjs tsconfig.json ./
COPY scripts/ scripts/
COPY src/ src/
COPY public/ public/
ARG SITE_MODE=preview
ARG SITE_URL=http://127.0.0.1:4590
ARG PUBLIC_CF_ANALYTICS_TOKEN=
RUN npm run build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ARG SITE_MODE=preview
ARG SITE_URL=http://127.0.0.1:4590
ARG RELEASE_SHA=local
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4321 SITE_MODE=${SITE_MODE} SITE_URL=${SITE_URL} RELEASE_SHA=${RELEASE_SHA}
LABEL org.opencontainers.image.revision=${RELEASE_SHA}
COPY --from=packages /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src/data/catalog.json ./src/data/catalog.json
COPY --from=builder /app/package.json ./
COPY server/ ./server/
COPY admin/ ./admin/
USER node
EXPOSE 4321
HEALTHCHECK --interval=20s --timeout=5s --start-period=10s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","server/index.mjs"]
