FROM node:24.22.3-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; npm ci --no-audit --fetch-retries=1 && npm run build && cp -r .next/static .next/standalone/.next/ && cp migration.sql .next/standalone/ && mkdir -p .next/standalone/scripts .next/standalone/data && cp scripts/storage.mjs .next/standalone/scripts/
FROM node:24.22.3-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/scripts/reset-password.mjs ./scripts/reset-password.mjs
COPY --from=build --chown=node:node /app/lib/password.ts ./lib/password.ts
USER node
HEALTHCHECK --interval=30s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3000/api?health').then(r=>{if(!r.ok)process.exit(1)})"
CMD ["node","server.js"]
