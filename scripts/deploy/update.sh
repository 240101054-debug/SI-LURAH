#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
node scripts/deploy/check-production.js .env.production
./scripts/deploy/backup.sh
docker compose -f docker-compose.prod.yml build app
docker compose -f docker-compose.prod.yml up -d db
docker compose -f docker-compose.prod.yml run --rm app npm run db:setup
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml ps
echo "Update selesai. Periksa https://\${SIKELURAH_DOMAIN}/health dari browser."
