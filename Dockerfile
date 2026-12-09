# Mi Drive — imagen mínima: Node + los archivos del proyecto. Sin build, sin npm install.
FROM node:24-alpine

WORKDIR /app
COPY --chown=root:root server.js scanner.js ./
COPY --chown=root:root public ./public

# El código es de root y solo lectura para el proceso; los datos, del usuario node (1000).
RUN mkdir -p library annotations quarantine estado \
 && chown node:node library annotations quarantine estado \
 && chmod 700 quarantine

ENV PORT=8090 NODE_ENV=production
EXPOSE 8090
USER node

# Heap de V8 acotado: el servidor trabaja en streaming y no necesita más.
CMD ["node", "--max-old-space-size=64", "--max-semi-space-size=2", "server.js"]
