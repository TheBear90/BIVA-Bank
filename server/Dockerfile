# Contenedor de la app moderna BIVA Bank (SPA + /api serverless reutilizadas).
# Context de build = raíz del repo. No afecta el deploy de Vercel.
FROM node:22-alpine
WORKDIR /app
COPY api ./api
COPY index.html ./index.html
COPY brand ./brand
COPY server ./server
EXPOSE 8080
CMD ["node", "server/server.js"]
