FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN groupadd --system sikelurah && useradd --system --gid sikelurah --home /app sikelurah
COPY --from=dependencies /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY src ./src
COPY public ./public
COPY database ./database
COPY scripts ./scripts
COPY docs ./docs
COPY README.md ./
RUN mkdir -p storage-private/uploads storage-private/drafts storage-private/complaints storage-private/final \
  && chown -R sikelurah:sikelurah /app/storage-private
USER sikelurah
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/server.js"]
