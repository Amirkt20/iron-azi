# The page and the load balancer in front of the API. Build from the project folder:
#   docker build -f infra/docker/web.Dockerfile -t iron-azi/web .
FROM nginxinc/nginx-unprivileged:stable-alpine
USER root
COPY web /srv/web
# Text files are compressed once, here, instead of on every request.
RUN rm -f /srv/web/package.json /etc/nginx/conf.d/default.conf \
 && find /srv/web -type f \( -name '*.js' -o -name '*.css' -o -name '*.json' -o -name '*.html' -o -name '*.webmanifest' \) -size +1k -exec gzip -9 -k {} +
COPY infra/docker/nginx.conf.template /etc/nginx/templates/default.conf.template
USER 101
# NGINX_LOCAL_RESOLVERS is filled from /etc/resolv.conf by the image's start script.
ENV NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 API_HOST=api API_PORT=3000 API_RATE=50r/s
EXPOSE 8080
