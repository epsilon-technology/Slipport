# syntax=docker/dockerfile:1
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY packages/protocol/package.json packages/protocol/
COPY apps/cloud/package.json apps/cloud/
COPY apps/cli/package.json apps/cli/

RUN npm install

COPY packages/ packages/
COPY apps/ apps/

RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/protocol/package.json ./packages/protocol/
COPY --from=builder /app/packages/protocol/dist ./packages/protocol/dist
COPY --from=builder /app/apps/cloud/package.json ./apps/cloud/
COPY --from=builder /app/apps/cloud/dist ./apps/cloud/dist
COPY --from=builder /app/apps/cloud/assets ./apps/cloud/assets

EXPOSE 3000
CMD ["node", "apps/cloud/dist/index.js"]
