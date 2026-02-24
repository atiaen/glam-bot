# server/Dockerfile
# CHANGED: Added wget via apk so the docker-compose healthcheck can run.
# Alpine doesn't include wget by default — without it the healthcheck
# command fails immediately and the container is marked unhealthy even
# though the server itself is running perfectly.

FROM node:20-alpine

# wget is needed for the healthcheck in docker-compose.yml
RUN apk add --no-cache wget

WORKDIR /server

COPY package.json ./
RUN npm install

COPY index.js ./

EXPOSE 8081

CMD ["node", "index.js"]
