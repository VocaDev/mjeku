FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server server
COPY sql sql
COPY scripts scripts
COPY web web
USER node
ENV HOST=0.0.0.0 DATA_DIR=/tmp/mjeku
EXPOSE 3000
CMD ["node","server/main.js"]
