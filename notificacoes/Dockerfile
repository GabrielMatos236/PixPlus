FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY migrations ./migrations
COPY src ./src

USER node
EXPOSE 3000

CMD ["sh", "-c", "npx node-pg-migrate up --no-verbose && exec node src/server.js"]
