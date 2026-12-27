#!/usr/bin/env bash
# Objetivo: exportar asignaciones simples de .env al proceso hijo sin ejecutar ni imprimir su contenido.
set -euo pipefail
set +x

if (( $# < 2 )); then
  printf '%s\n' 'usage: export-dotenv.sh FILE COMMAND [ARG...]' >&2
  exit 2
fi

dotenv_file=$1
shift
if [[ -f "$dotenv_file" ]]; then
  while IFS= read -r line || [[ -n "$line" ]]; do
    line=${line%$'\r'}
    line="${line#"${line%%[![:space:]]*}"}"
    [[ -z "$line" || "$line" == \#* ]] && continue
    if [[ "$line" == export\ * ]]; then line=${line#export }; fi
    [[ "$line" == *=* ]] || { printf '%s\n' 'invalid .env assignment' >&2; exit 2; }

    name=${line%%=*}
    value=${line#*=}
    name="${name%"${name##*[![:space:]]}"}"
    value="${value#"${value%%[![:space:]]*}"}"
    [[ "$name" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || { printf '%s\n' 'invalid .env variable name' >&2; exit 2; }

    if [[ ${#value} -ge 2 ]]; then
      first=${value:0:1}
      last=${value: -1}
      if [[ ( "$first" == '"' && "$last" == '"' ) || ( "$first" == "'" && "$last" == "'" ) ]]; then
        value=${value:1:${#value}-2}
      fi
    fi
    export "$name=$value"
  done < "$dotenv_file"
fi

exec "$@"
