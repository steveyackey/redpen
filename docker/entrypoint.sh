#!/busybox/sh
# Files redpen writes belong to whoever owns the mounted site. In rootless Docker and Podman the
# owner shows up as root here, which outside is the person who started the container.
set -eu
case "${1-}" in
  # CI systems start a shell through the entrypoint.
  sh | bash | /bin/* | /busybox/*) exec "$@" ;;
esac
if [ "$(id -u)" = 0 ]; then
  owner=$(stat -c %u:%g .)
  [ "$owner" = 0:0 ] || exec chpst -u "$owner" redpen "$@"
fi
exec redpen "$@"
