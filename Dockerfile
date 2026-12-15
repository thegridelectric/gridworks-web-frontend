# syntax=docker/dockerfile:1
#
# The web frontend's dev server as one image. CI publishes it as
# ghcr.io/thegridelectric/web-frontend-dev:<YYYYMMDD>__<short sha>
# (image.yml); a local build takes the same tag with a __dirty suffix
# (README "The image").
#
# The image holds the source with its locked node modules and runs vite's
# dev server on 5173, on every interface, so a browser outside the
# container reaches it. Vite proxies /api to the API at localhost:8000
# (vite.config.ts), which is the API in the same pod. Build-time settings
# are VITE_ environment variables read when the server starts; no .env is
# baked in. The built bundle is not in this image: `web-frontend` is the
# name for that one when it exists.
#
#     docker run -e VITE_HOUSE_WEATHER_BUNDLES='{...}' -p 5173:5173 <image>

FROM node:22-bookworm-slim
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci && npm cache clean --force
COPY --chown=node:node index.html favicon.ico tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts ./
COPY --chown=node:node src/ src/
EXPOSE 5173
ENTRYPOINT ["node_modules/.bin/vite"]
CMD ["--host", "0.0.0.0", "--port", "5173", "--strictPort"]
