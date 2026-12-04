#!/bin/sh
set -eu
cd "$(dirname "$0")"
umask 077
destination=${1:?Uso: ./backup.sh /ruta/de/copias}
mkdir -p "$destination"
destination=$(cd "$destination" && pwd -P)
for data in library annotations; do
 root=$(cd "$data" && pwd -P)
 case "$destination/" in
   "$root/"*) printf '%s\n' 'La copia debe quedar fuera de los datos montados.' >&2; exit 2 ;;
 esac
done
work=$(mktemp -d "$destination/.drive-pdf.XXXXXXXX")
restart=0
cleanup() {
 if [ "$restart" = 1 ]; then docker compose start mi-drive >&2 || return 1; fi
 rmdir "$work" 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
stamp=$(date -u +%Y%m%dT%H%M%SZ)
if [ -n "$(docker compose ps --status running -q mi-drive)" ]; then
 restart=1
 docker compose stop mi-drive >&2
fi
tar -czf "$work/drive-pdf.tar.gz" -- library annotations
if [ "$restart" = 1 ]; then
 docker compose start mi-drive >&2
 restart=0
fi
gzip -t "$work/drive-pdf.tar.gz"
(cd "$work"; sha256sum drive-pdf.tar.gz > SHA256SUMS)
published="$destination/drive-pdf-$stamp-${work##*.}"
mv -T -- "$work" "$published"
printf '%s\n' "$published"
