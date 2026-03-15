FROM node:24-alpine3.22 AS builder
# install deps
WORKDIR /build
COPY package*.json tsconfig.json /build/
RUN npm ci
COPY src src/
# build app
RUN npx tsc
# copy assets
RUN cp -r src/assets dist/assets

FROM node:24-alpine3.22 AS runtime
LABEL maintainer="Derek Garcia <dgarcia2@hawaii.edu>"
LABEL version=1.0.0
LABEL name=spiffy
ENV NODE_ENV=PROD
# install deps
WORKDIR /app
COPY package*.json /app/
RUN npm ci --ignore=dev
COPY --from=builder /build/dist/ dist/
# create user
RUN adduser -H -D spiffy
USER spiffy
# launch bot
ENTRYPOINT ["node", "dist/index.js"]