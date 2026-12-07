#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "Penggunaan: $0 backups/sikelurah-db-YYYYMMDD-HHMMSS.sql.gz backups/sikelurah-storage-YYYYMMDD-HHMMSS.tar.gz" >&2
  exit 1
fi

cd "$(dirname "$0")/../.."
set -a
# shellcheck disable=SC1091
source .env.production
set +a

echo "Restore akan menimpa database dan storage aktif."
read -r -p "Ketik RESTORE untuk melanjutkan: " confirmation
if [ "${confirmation}" != "RESTORE" ]; then
  echo "Dibatalkan."
  exit 1
fi

gzip -dc "$1" | docker compose -f docker-compose.prod.yml exec -T db \
  mysql -u"${DB_USER}" -p"${DB_PASSWORD}" "${DB_NAME}"

docker compose -f docker-compose.prod.yml exec -T app \
  sh -c 'rm -rf /app/storage-private/* && tar -xzf - -C /app' < "$2"

docker compose -f docker-compose.prod.yml restart app
echo "Restore selesai. Periksa /health dan login dashboard."
