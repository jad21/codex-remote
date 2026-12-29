#!/usr/bin/env bash
set -euo pipefail

# Objetivo: actualizar el bundle Go desde las fuentes locales sin empaquetar dependencias de npm.
repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
source_static="$repo_root/upstream/codex-web/static"
source_custom="$repo_root/src/codex-web"
source_instructions="$repo_root/upstream/codex-web/codex-web-instructions.md"
resource_root="$repo_root/internal/resources"

if [[ ! -d "$source_static" || ! -d "$source_custom" || ! -f "$source_instructions" ]]; then
  printf '%s\n' 'No se encontraron todas las fuentes locales de recursos.' >&2
  exit 1
fi

stage=$(mktemp -d "$resource_root/.embedded.XXXXXX")
backup="$resource_root/.bundle-backup-$$"
cleanup() {
  rm -rf "$stage"
  if [[ -d "$backup" && ! -e "$resource_root/bundle" ]]; then
    mv "$backup" "$resource_root/bundle"
  fi
  rm -rf "$backup"
}
trap cleanup EXIT

mkdir -p "$stage/bundle/static" "$stage/bundle/custom"

# Objetivo: empaquetar solo fuentes rastreadas o no ignoradas, sin leer configuración local.
copy_scope() {
  local scope="$1"
  local destination="$2"
  local strip_components="$3"
  local manifest="$stage/$(basename "$destination").files"
  git -C "$repo_root" ls-files -co --exclude-standard -z -- "$scope" |
    while IFS= read -r -d '' file; do
      [[ -f "$repo_root/$file" || -L "$repo_root/$file" ]] || continue
      local base="${file##*/}"
      case "$base" in .env*) continue ;; esac
      case "/$file/" in */node_modules/*|*/__pycache__/*|*/.git/*|*/.codex-web-data/*|*/.playwright-cli/*) continue ;; esac
      printf '%s\0' "$file"
    done > "$manifest"
  if [[ ! -s "$manifest" ]]; then
    printf 'No hay recursos empaquetables en %s.\n' "$scope" >&2
    return 1
  fi
  tar -C "$repo_root" --null -T "$manifest" -cf - |
    tar -C "$destination" --strip-components="$strip_components" -xf -
}

copy_scope upstream/codex-web/static "$stage/bundle/static" 3
copy_scope src/codex-web "$stage/bundle/custom" 2
cp "$source_instructions" "$stage/bundle/codex-web-instructions.md"

if [[ -d "$resource_root/bundle" ]]; then
  mv "$resource_root/bundle" "$backup"
fi
mv "$stage/bundle" "$resource_root/bundle"
