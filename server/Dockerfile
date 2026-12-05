# Build from the repository root:  docker build -f server/Dockerfile -t meshimmune-relay .
FROM node:24-alpine
WORKDIR /app
COPY src/core ./src/core
COPY server ./server
ENV PORT=8080
EXPOSE 8080
USER node
CMD ["node", "server/main.ts"]
