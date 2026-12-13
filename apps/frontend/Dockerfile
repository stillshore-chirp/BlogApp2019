FROM node:26.15.0-bookworm-slim AS dependencies
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund

FROM dependencies AS checks
COPY . .
CMD ["sh","-c","npm run typecheck && npm run lint && npm run format && npm test && npm audit"]

FROM dependencies AS browser
RUN npx --no-install playwright install --with-deps --only-shell chromium && apt-get update && apt-get install -y --no-install-recommends fonts-noto-cjk && rm -rf /var/lib/apt/lists/*
COPY playwright.config.ts ./
COPY e2e ./e2e
CMD ["npm","run","e2e"]

FROM dependencies AS build
COPY next.config.ts tsconfig.json ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM node:26.15.0-bookworm-slim AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node","server.js"]
