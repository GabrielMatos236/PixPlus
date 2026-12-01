FROM node:22-alpine

WORKDIR /app
ARG NODE_ENV=production

COPY package.json package-lock.json ./
RUN if [ "$NODE_ENV" = "development" ]; then npm ci; else npm ci --omit=dev; fi

COPY migrations ./migrations
COPY src ./src

USER node
EXPOSE 3000

CMD ["sh", "-c", "npx node-pg-migrate up --no-verbose && exec node src/server.js"]