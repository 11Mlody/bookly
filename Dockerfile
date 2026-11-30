# Build the React client
FROM node:24-alpine AS client-build
WORKDIR /app/client
COPY client/package.json client/package-lock.json* ./
RUN npm install --no-audit --no-fund
COPY client/ ./
RUN npm run build

# Build the Hono server
FROM node:24-alpine AS server-build
WORKDIR /app
COPY server/package.json server/package-lock.json* ./
RUN npm install --no-audit --no-fund
COPY server/tsconfig.json ./
COPY server/src ./src
RUN npm run build

# Production image: server serves API + built client
FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=server-build /app/dist ./dist
COPY --from=server-build /app/node_modules ./node_modules
COPY --from=server-build /app/package.json ./package.json
COPY --from=client-build /app/client/dist ./client-dist
EXPOSE 3000
CMD ["node", "dist/index.js"]
