FROM node:22-alpine
WORKDIR /app
COPY package.json server.js ./
COPY public ./public
RUN mkdir /data && chown node:node /data
ENV DATA_DIR=/data PORT=3000
USER node
CMD ["node", "server.js"]
