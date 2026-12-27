FROM postgres:19.0-bookworm@sha256:4883da92f5782327992f60b6ce96c4f20040c73bad8486cf8c40f9ed4c0b578b
# Leave PostgreSQL itself on the pinned upstream release.
ARG PATCH_DATE
RUN set -eu; opts="-o Dir::Etc::sourcelist=/etc/apt/sources.list.d/debian.sources -o Dir::Etc::sourceparts=-"; \
    test -f /etc/apt/sources.list.d/debian.sources; \
    apt-get $opts -o APT::Update::Error-Mode=any update; \
    DEBIAN_FRONTEND=noninteractive apt-get $opts -y --no-install-recommends upgrade; \
    apt-get $opts -s dist-upgrade > /tmp/plan; \
    if grep -q '^Inst ' /tmp/plan; then exit 1; fi; \
    rm -rf /var/lib/apt/lists/* /tmp/plan
