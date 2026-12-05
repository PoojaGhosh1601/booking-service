# ---- build stage: install everything, compile TypeScript, drop dev dependencies ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
# first build creates package-lock.json locally; once it is committed switch to: RUN npm ci
RUN npm install --no-audit --no-fund
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# ---- runtime stage: only compiled JS + production dependencies ----
FROM node:22-alpine
ENV NODE_ENV=production PORT=3002
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3002
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=5 \
  CMD node -e "fetch('http://localhost:3002/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
