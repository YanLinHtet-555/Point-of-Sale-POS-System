# ── Stage 1: build the React app ──────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .
RUN npm run build

# ── Stage 2: serve with nginx ──────────────────────────────────
FROM nginx:alpine

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf.template /etc/nginx/templates/nginx.conf.template

# BACKEND_URL is injected at container start via environment variable.
# envsubst replaces only ${BACKEND_URL}, leaving nginx variables ($uri, $host) untouched.
ENV BACKEND_URL=http://backend:8001

CMD ["/bin/sh", "-c", \
  "envsubst '${BACKEND_URL}' < /etc/nginx/templates/nginx.conf.template \
   > /etc/nginx/conf.d/default.conf && nginx -g 'daemon off;'"]

EXPOSE 80
