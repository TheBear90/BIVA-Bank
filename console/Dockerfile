FROM node:22-alpine
WORKDIR /app
COPY engine.js server.js ./
COPY public ./public
EXPOSE 8083
CMD ["node","server.js"]
