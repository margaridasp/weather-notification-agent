#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$SCRIPT_DIR/../.env.local"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing environment file: $ENV_FILE" >&2
  exit 1
fi

set -a
source "$ENV_FILE"
set +a

: "${OPEN_METEO_LATITUDE:?OPEN_METEO_LATITUDE must be set in .env.local}"
: "${OPEN_METEO_LONGITUDE:?OPEN_METEO_LONGITUDE must be set in .env.local}"

curl --fail --silent --show-error -G "https://api.open-meteo.com/v1/forecast" \
  --data-urlencode "latitude=$OPEN_METEO_LATITUDE" \
  --data-urlencode "longitude=$OPEN_METEO_LONGITUDE" \
  --data-urlencode "hourly=relative_humidity_2m,direct_normal_irradiance,precipitation_probability" \
  --data-urlencode "daily=sunrise,sunset" \
  --data-urlencode "forecast_days=16" \
  --data-urlencode "timezone=Europe/Lisbon"