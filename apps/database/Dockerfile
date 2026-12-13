FROM postgres:19.0-bookworm@sha256:f8b826440669ad283328d2ac8326682539eddd91867904ad5abf4ec19269d241
# Leave PostgreSQL itself on the pinned upstream release.
ARG PATCH_DATE
RUN set -eu; opts="-o Dir::Etc::sourcelist=/etc/apt/sources.list.d/debian.sources -o Dir::Etc::sourceparts=-"; \
    test -f /etc/apt/sources.list.d/debian.sources; \
    apt-get $opts -o APT::Update::Error-Mode=any update; \
    DEBIAN_FRONTEND=noninteractive apt-get $opts -y --no-install-recommends upgrade; \
    apt-get $opts -s dist-upgrade > /tmp/plan; \
    if grep -q '^Inst ' /tmp/plan; then exit 1; fi; \
    rm -rf /var/lib/apt/lists/* /tmp/plan
