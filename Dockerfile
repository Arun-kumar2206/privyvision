# Stage 1: build the React frontend into plain static files
FROM node:22-slim AS frontend
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Python backend, with the built frontend in ./static
FROM python:3.14-slim

# ffmpeg re-encodes the video; uv manages the Python packages
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir uv

# Hugging Face runs containers as user 1000, so create that user
RUN useradd -m -u 1000 user
USER user
ENV PATH="/home/user/app/.venv/bin:$PATH" \
    PYTHONUNBUFFERED=1
WORKDIR /home/user/app

COPY --chown=user backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-install-project

COPY --chown=user backend/app ./app
COPY --chown=user backend/models ./models
COPY --chown=user --from=frontend /build/dist ./static

EXPOSE 7860
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "7860"]