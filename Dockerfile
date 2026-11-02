# Works on Render, Railway, Fly.io, Google Cloud Run, any VPS: docker build -t arbitrage-finder . && docker run -p 3000:3000 --env-file .env arbitrage-finder
FROM node:20-slim
WORKDIR /app
COPY package.json package-lock.json* bun.lock* ./
RUN npm install --no-audit --no-fund
COPY . .
# VITE_* values are baked into the website at build time: pass them with --build-arg if you use them.
ARG VITE_API_BASE_URL
ARG VITE_ADSENSE_CLIENT
ARG VITE_ADSENSE_SLOT
RUN npm run build
ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000
CMD ["npm", "start"]
