# Queue-driven transcoder worker (Cloud Run / generic container).
# Runs scripts/worker.mjs, which polls transcode_jobs and transcodes to R2.
FROM node:20-slim

WORKDIR /app

# ffmpeg is bundled via ffmpeg-static/ffprobe-static at install time; install
# the OS ffmpeg as a fallback for any tooling that shells out to `ffmpeg`.
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm install --omit=dev

COPY scripts ./scripts

# .env.local with R2 + Supabase service-role creds must be provided (volume
# mount, secret manager, or env substitution — never baked into the image).
ENV POLL_MS=5000

CMD ["node", "scripts/worker.mjs"]