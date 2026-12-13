FROM ruby:4.0.10-slim-bookworm@sha256:5ac6b9f959a3356af5fc4f6a80a30106d99fd51785633f8a365be73cbe84e199 AS deps
RUN apt-get update && apt-get install -y --no-install-recommends build-essential libpq-dev pkg-config ca-certificates && rm -rf /var/lib/apt/lists/*
RUN gem install --no-document bundler:4.1.2
WORKDIR /app
ENV BUNDLE_FROZEN=true
COPY Gemfile Gemfile.lock ./
ARG BUNDLE_WITHOUT=""
RUN bundle install --jobs 3

FROM ruby:4.0.10-slim-bookworm@sha256:5ac6b9f959a3356af5fc4f6a80a30106d99fd51785633f8a365be73cbe84e199 AS runtime
ARG PATCH_DATE
RUN apt-get -o APT::Update::Error-Mode=any update \
    && DEBIAN_FRONTEND=noninteractive apt-get -y --no-install-recommends upgrade \
    && apt-get install -y --no-install-recommends libpq5 libvips42 ca-certificates \
    && apt-get -s dist-upgrade > /tmp/plan && ! grep -q '^Inst ' /tmp/plan \
    && rm -rf /var/lib/apt/lists/* /tmp/plan && useradd --uid 1000 --create-home blog
WORKDIR /app
COPY --from=deps /usr/local/bundle /usr/local/bundle
ARG BUNDLE_WITHOUT=""
ENV RUBOCOP_CACHE_ROOT=/tmp/rubocop BUNDLE_FROZEN=true BUNDLE_WITHOUT=$BUNDLE_WITHOUT VIPS_CONCURRENCY=2
RUN install -d -o blog -g blog /app/tmp /app/log
COPY . .
USER blog
EXPOSE 3001
CMD ["bundle", "exec", "puma", "-C", "config/puma.rb"]

FROM runtime AS verification
USER root
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*
USER blog

FROM runtime AS app
