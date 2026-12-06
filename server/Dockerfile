# Build from the repository root:  docker build -f server/Dockerfile -t meshimmune-relay .
# Run locked down:
#   docker run -d -p 8080:8080 --read-only --cap-drop ALL --security-opt no-new-privileges \
#     --memory 512m --pids-limit 100 meshimmune-relay
FROM node:24-alpine
WORKDIR /app
COPY src/core ./src/core
COPY src/i18n ./src/i18n
COPY src/ui/format.ts ./src/ui/format.ts
COPY server ./server
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/health || exit 1
CMD ["node", "server/main.ts"]
