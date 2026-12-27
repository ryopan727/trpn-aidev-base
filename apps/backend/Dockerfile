FROM ghcr.io/astral-sh/uv:0.13.7 AS uv
FROM python:3.15.2-slim AS base
# Apply Debian security updates to the affected packages in both final stages.
RUN apt-get update -o APT::Update::Error-Mode=any \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends --only-upgrade \
        libc-bin libc6 libssl3t64 libzstd1 login.defs openssl openssl-provider-legacy passwd \
    && rm -r /var/lib/apt/lists/*
ENV PYTHONUNBUFFERED=1
WORKDIR /app

FROM base AS build
COPY --from=uv /uv /uvx /bin/
ENV UV_LINK_MODE=copy
COPY pyproject.toml uv.lock .python-version ./

FROM build AS dependencies
RUN uv sync --locked --no-dev

FROM base AS runtime
# The API only needs the locked venv. Remove pip and its bundled bootstrap copy.
RUN python -m pip uninstall --yes pip \
    && rm -r /usr/local/lib/python3.15/ensurepip
COPY --from=dependencies /app/.venv /app/.venv
COPY app ./app
USER 10001:10001
CMD ["/app/.venv/bin/uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload", "--no-access-log"]

FROM build AS test
RUN uv sync --locked
COPY app ./app
COPY tests ./tests
CMD ["uv", "run", "--locked", "pytest"]
