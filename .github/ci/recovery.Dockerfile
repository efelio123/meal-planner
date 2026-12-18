# Test-only runner invoked in a disposable PostgreSQL network namespace.
FROM ghcr.io/astral-sh/uv:0.13.0-python3.13-trixie-slim@sha256:40215b626e22e4ff65839863624c4b885b8829b1a66ce895b7be20eca7fabe6d
WORKDIR /app/services/api
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY --chmod=0755 age/ /opt/age/
