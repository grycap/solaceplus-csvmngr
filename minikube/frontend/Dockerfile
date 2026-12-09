# Stage 1: Build production static bundle
FROM node:20-alpine AS builder

WORKDIR /app

COPY package.json ./
RUN npm install

COPY . .
RUN printf '/// <reference types="vite/client" />\n' > src/vite-env.d.ts && npm run build

# Stage 2: Serve static assets via Nginx (zero file watchers)
FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html/csv-app

EXPOSE 5173

CMD ["/bin/sh", "-c", "printf 'window.__ENV__ = { VITE_API_URL: \"%s\" };\\n' \"${VITE_API_URL:-/api}\" > /usr/share/nginx/html/csv-app/env-config.js && exec nginx -g 'daemon off;'"]
