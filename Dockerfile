FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY server/ server/
COPY src/games/ src/games/
USER node
EXPOSE 3001
CMD ["node","server/index.mjs"]
