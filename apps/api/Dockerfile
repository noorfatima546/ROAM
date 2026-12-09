# ROAM API — production image (Render / local docker build).
#
# This image builds the TypeScript API only. It deliberately does NOT run
# `prisma generate` or `prisma db push` at image build time: the Prisma
# engine download can fail in restricted environments, and the database
# steps belong to the deploy pipeline (see render.yaml and
# apps/api/start-prod.sh, which run prisma generate at build time and
# db push / seed at container start against the production Postgres
# schema — Render Free does not support preDeployCommand). With
# DATABASE_URL unset the built image runs on the local JSON store
# (dev.db.json), so a plain local `docker build` still works for
# smoke-testing.

FROM node:20-alpine

WORKDIR /app

# Install dependencies first (better layer caching). All deps are installed
# because the build needs typescript + the prisma CLI (devDependencies).
COPY package.json ./
RUN npm install

# Prisma schema files (needed if generate/push is run in this image later).
COPY prisma ./prisma

# App source, then build.
COPY src ./src
COPY tsconfig.json ./
RUN npm run build

EXPOSE 4000

CMD ["node", "dist/index.js"]
