#!/bin/bash
# pi_dima переехал в общий репозиторий rthw/pi_home (профиль dima). Эта команда осталась рабочей:
#   bash -c "$(curl -fsSL https://raw.githubusercontent.com/rthw/pi_dima/main/install.sh)"
# — она запускает установщик pi_home для профиля dima. Повторный запуск = обновление (записи и ключ не трогаются).
set -euo pipefail
URL="${PI_HOME_INSTALL_URL:-https://raw.githubusercontent.com/rthw/pi_home/${PI_HOME_REF:-main}/install.sh}"
script="$(curl -fsSL "$URL")" || { echo "Не получилось скачать установщик ($URL) — проверьте интернет и повторите." >&2; exit 1; }
exec bash -c "$script" pi_home dima
