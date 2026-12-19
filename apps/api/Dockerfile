FROM node:22-bookworm-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:/opt/tadka-venv/bin:$PATH

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        ffmpeg \
        libgl1 \
        libglib2.0-0 \
        libgomp1 \
        python3 \
        python3-pip \
        python3-venv \
    && rm -rf /var/lib/apt/lists/* \
    && corepack enable \
    && useradd --create-home --uid 10001 tadka

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/ai-service/requirements.txt apps/ai-service/requirements.txt
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/db/package.json packages/db/package.json

RUN corepack pnpm install --frozen-lockfile --filter @tadka/api...

COPY apps/api apps/api
COPY apps/ai-service apps/ai-service
COPY packages/contracts packages/contracts
COPY packages/db packages/db

RUN python3 -m venv /opt/tadka-venv \
    && /opt/tadka-venv/bin/pip install --no-cache-dir --upgrade pip \
    && /opt/tadka-venv/bin/pip install --no-cache-dir -r apps/ai-service/requirements.txt \
    && chown -R tadka:tadka /app /opt/tadka-venv

ENV PORT=3001 \
    ASSISTANT_PYTHON=/opt/tadka-venv/bin/python

EXPOSE 3001
USER 10001

CMD ["./apps/api/node_modules/.bin/tsx", "apps/api/src/server.ts"]
