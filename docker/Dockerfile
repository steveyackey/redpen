# The release binaries on a small base with glibc, CA certificates and BusyBox. Built by
# .github/workflows/docker.yml from a directory with amd64/redpen and arm64/redpen in it.
FROM gcr.io/distroless/cc-debian13:debug@sha256:83d77aa79d94f59196cd465202a399b02b8ddd3b8353153b11c07915accac78e
ARG TARGETARCH
COPY entrypoint.sh /usr/local/bin/redpen-entrypoint
COPY ${TARGETARCH}/redpen /usr/local/bin/redpen
# The container has its own loopback address, so `serve` and `edit` listen on all of them.
ENV REDPEN_DOCKER=1
EXPOSE 8080
WORKDIR /site
ENTRYPOINT ["redpen-entrypoint"]
CMD ["help"]
