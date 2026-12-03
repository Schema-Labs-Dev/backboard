# ── Stage 1: Install all dependencies ──────────────────────────
FROM oven/bun:1.3.5-slim AS deps
WORKDIR /app

COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

# ── Stage 2: Build (Vite client bundle + typecheck) ──────────────────
FROM deps AS build
WORKDIR /app

# The client reads VITE_* at build time. On Railway, service variables reach
# the build only as declared build args, so each one the client uses is listed.
ARG VITE_APP_URL
ARG VITE_PLATFORM_ADMIN_EMAILS
ARG VITE_ALLOW_PUBLIC_ACCESS
ARG VITE_OAUTH_GOOGLE_ENABLED
ARG VITE_OAUTH_GITHUB_ENABLED
ARG VITE_HEALTH_CHECK_ENABLED
ARG VITE_DESIGN_SYSTEM_ENABLED
ARG VITE_MAX_ATTACHMENT_SIZE_MB
ARG VITE_SENTRY_CLIENT_ENABLED
ARG VITE_SENTRY_CLIENT_DSN
ARG VITE_SENTRY_ENV
ARG VITE_SENTRY_RELEASE
ARG VITE_SENTRY_REPLAY_ENABLED

COPY . .
RUN bun run build:client

# ── Stage 3: Production runtime (minimal image) ────────────────
FROM oven/bun:1.3.5-slim AS production
WORKDIR /app

# Security: non-root user
RUN groupadd --system app && useradd --system --gid app --no-create-home app

# Copy only what production needs
COPY --from=build /app/node_modules  ./node_modules
COPY --from=build /app/package.json  ./package.json
COPY --from=build /app/server        ./server
COPY --from=build /app/tsconfig.json ./tsconfig.json
COPY --from=build /app/db            ./db
COPY --from=build /app/dist          ./dist
# No .env in the image: settings come from the host's environment at runtime
# (Railway service variables), and the repo is public.
COPY entrypoint.sh                   /entrypoint.sh
RUN chmod +x /entrypoint.sh

USER app

ARG PORT=3000
ENV PORT=$PORT
EXPOSE $PORT

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD bun -e "const r = await fetch('http://localhost:' + process.env.PORT + '/health'); process.exit(r.ok ? 0 : 1)"

ENTRYPOINT ["/entrypoint.sh"]
CMD ["bun", "run", "start"]
