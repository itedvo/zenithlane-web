# Self-contained static site: nginx (non-root, port 8080) with the site baked in.
FROM nginxinc/nginx-unprivileged:1.29-alpine

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --chown=nginx:nginx site/ /usr/share/nginx/html/

ARG REVISION=dev
LABEL org.opencontainers.image.title="zenithlane-web" \
      org.opencontainers.image.source="https://github.com/itedvo/zenithlane-web" \
      org.opencontainers.image.revision="${REVISION}"

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
