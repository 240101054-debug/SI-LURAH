#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
set -a
# shellcheck disable=SC1091
source .env.production
set +a

mkdir -p backups
stamp="$(date +%Y%m%d-%H%M%S)"
db_file="backups/sikelurah-db-${stamp}.sql.gz"
storage_file="backups/sikelurah-storage-${stamp}.tar.gz"

docker compose -f docker-compose.prod.yml exec -T db \
  mysqldump -u"${DB_USER}" -p"${DB_PASSWORD}" \
  --single-transaction --routines --triggers "${DB_NAME}" | gzip > "${db_file}"

docker compose -f docker-compose.prod.yml exec -T app \
  tar -czf - -C /app storage-private > "${storage_file}"

sha256sum "${db_file}" "${storage_file}" > "backups/sikelurah-${stamp}.sha256"
echo "Backup selesai:"
echo "- ${db_file}"
echo "- ${storage_file}"
echo "Simpan salinan terenkripsi di lokasi lain. ENCRYPTION_KEY harus dibackup terpisah dan aman."
