FROM php:8.3-cli
WORKDIR /app
COPY . /app
EXPOSE 8081
# Render/host inyecta PORT; default 8081 local
CMD ["sh","-c","php -S 0.0.0.0:${PORT:-8081} -t public"]
