FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001 ANALYSIS_ACCESS_MODE=sandbox

# This backend has no npm dependencies. Copy only runtime code and reference data.
COPY --chown=node:node package.json ./package.json
COPY --chown=node:node src/server.mjs src/analysis.mjs ./src/
COPY --chown=node:node data/foods.json ./data/foods.json

USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "src/server.mjs"]
