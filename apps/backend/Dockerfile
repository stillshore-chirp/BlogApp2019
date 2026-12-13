FROM ruby:4.0.10-slim-bookworm AS deps
RUN apt-get update && apt-get install -y --no-install-recommends build-essential libpq-dev pkg-config ca-certificates && rm -rf /var/lib/apt/lists/*
RUN gem install --no-document bundler:4.1.2
WORKDIR /app
ENV BUNDLE_FROZEN=true
COPY Gemfile Gemfile.lock ./
ARG BUNDLE_WITHOUT=""
RUN bundle install --jobs 3

FROM ruby:4.0.10-slim-bookworm AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends libpq5 libvips42 ca-certificates && rm -rf /var/lib/apt/lists/* && useradd --create-home blog
WORKDIR /app
COPY --from=deps /usr/local/bundle /usr/local/bundle
ARG BUNDLE_WITHOUT=""
ENV BUNDLE_FROZEN=true BUNDLE_WITHOUT=$BUNDLE_WITHOUT VIPS_CONCURRENCY=2
RUN install -d -o blog -g blog /app/tmp /app/log
COPY --chown=blog:blog . .
USER blog
EXPOSE 3001
CMD ["bundle", "exec", "puma", "-C", "config/puma.rb"]

FROM runtime AS verification
USER root
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*
USER blog

FROM runtime AS app
