FROM node:24-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
ARG VITE_HANKO_API_URL
ARG VITE_APP_VERSION
ENV VITE_HANKO_API_URL=$VITE_HANKO_API_URL
ENV VITE_APP_VERSION=$VITE_APP_VERSION
RUN npm run build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/package.json /app/package-lock.json /app/.npmrc ./
RUN npm ci --omit=dev
COPY --from=builder /app/build ./build
ENV PORT=3000
ENV HOST=0.0.0.0
EXPOSE 3000
USER node
CMD ["node", "build"]
