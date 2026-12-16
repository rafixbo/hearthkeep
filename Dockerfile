FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY public ./public
ENV NODE_ENV=production PORT=4173 HOST=0.0.0.0 DATA_FILE=/data/hearthkeep.json
VOLUME ["/data"]
EXPOSE 4173
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:4173/api/health || exit 1
USER node
CMD ["node", "src/cli.js", "serve"]
