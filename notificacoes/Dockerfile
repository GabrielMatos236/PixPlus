# imagem do node 22 na versao alpine, q é bem pequena (imagem menor = build e deploy mais rapido)
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

# copia as dependencias primeiro pq se so o codigo mudar o docker reaproveita essa camada
# do cache e o build fica mt mais rapido
COPY package.json package-lock.json ./
# npm ci instala exatamente oq ta no package-lock, e o --omit=dev deixa de fora as libs de teste
RUN npm ci --omit=dev

COPY migrations ./migrations
COPY src ./src

# n roda como root dentro do container, se alguem invadir o servico tem menos poder la dentro
USER node
EXPOSE 3000

# aplica as migrations pendentes e sobe o servico
# o "exec" faz o node receber direto o sinal de parada do docker (o desligamento educado do server.js)
CMD ["sh", "-c", "npx node-pg-migrate up --no-verbose && exec node src/server.js"]
