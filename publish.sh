#!/usr/bin/env bash
# Публикация репозитория на GitHub.
# Вариант 1: gh auth login  →  ./publish.sh <имя-репозитория>
# Вариант 2: GITHUB_TOKEN=xxx ./publish.sh <имя-репозитория> <ваш-логин>
set -e
cd "$(dirname "$0")"

NAME="${1:-tsar-gory-olympiad}"
USER="${2:-}"

if ! command -v gh > /dev/null; then
  echo "нет gh. Установите: sudo pacman -S github-cli"
  exit 1
fi

if [ -n "$GITHUB_TOKEN" ]; then
  echo "$GITHUB_TOKEN" | gh auth login --with-token
fi

if ! gh auth status > /dev/null 2>&1; then
  echo "нужно войти: gh auth login"
  exit 1
fi

if [ -n "$USER" ]; then
  gh repo create "$USER/$NAME" --private --source=. --remote=origin --push
else
  gh repo create "$NAME" --private --source=. --remote=origin --push
fi

echo
echo "готово: $(gh repo view --json url -q .url)"
