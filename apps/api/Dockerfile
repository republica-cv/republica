# Imagem de produção da API (ADR-003). Construir a partir da RAIZ do monorepo:
#   docker build -f apps/api/Dockerfile -t republica-api .
# Corre igual no Railway ou num VPS próprio (ADR-002).

FROM node:24-slim AS build
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @republica/api build
# Só as dependências de produção da API (os packages @republica/* já estão no bundle).
RUN pnpm --filter @republica/api deploy --prod /out

FROM node:24-slim AS runtime
ENV NODE_ENV=production \
    APP_ENV=production \
    HOST=0.0.0.0 \
    PORT=4000
WORKDIR /app
COPY --from=build --chown=node:node /out/package.json ./package.json
COPY --from=build --chown=node:node /out/node_modules ./node_modules
COPY --from=build --chown=node:node /repo/apps/api/dist ./dist
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.js"]
