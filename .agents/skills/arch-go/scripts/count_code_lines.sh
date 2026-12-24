#!/usr/bin/env bash
set -euo pipefail

# Objetivo: contar líneas efectivas de código Go sin contar comentarios,
# espacios ni archivos de prueba.

readonly SOURCE_ROOT="${1:-.}"
readonly LINE_LIMIT="${2:-300}"

usage() {
    printf 'Uso: %s [directorio-go] [limite]\n' "${0##*/}" >&2
}

if [[ ! -d "$SOURCE_ROOT" ]]; then
    printf 'ERROR: no existe el directorio Go: %s\n' "$SOURCE_ROOT" >&2
    usage
    exit 2
fi

if [[ ! "$LINE_LIMIT" =~ ^[0-9]+$ ]]; then
    printf 'ERROR: el límite debe ser un entero no negativo: %s\n' "$LINE_LIMIT" >&2
    usage
    exit 2
fi

count_effective_lines() {
    local file="$1"

    awk '
        # Objetivo: reconocer comentarios Go sin tratar sus marcadores dentro
        # de strings, runas o raw strings como comentarios.
        function quoted_char_end(line, position, quote,    cursor, escaped, char) {
            escaped = 0
            for (cursor = position + 1; cursor <= length(line); cursor++) {
                char = substr(line, cursor, 1)
                if (escaped) {
                    escaped = 0
                } else if (char == "\\") {
                    escaped = 1
                } else if (char == quote) {
                    return cursor
                }
            }
            return 0
        }

        {
            line_has_code = 0
            cursor = 1

            while (cursor <= length($0)) {
                char = substr($0, cursor, 1)

                if (raw_active) {
                    line_has_code = 1
                    closing = index(substr($0, cursor), "`")
                    if (!closing) {
                        cursor = length($0) + 1
                    } else {
                        cursor += closing - 1 + 1
                        raw_active = 0
                    }
                    continue
                }

                if (block_active) {
                    closing = index(substr($0, cursor), "*/")
                    if (!closing) {
                        cursor = length($0) + 1
                    } else {
                        cursor += closing - 1 + 2
                        block_active = 0
                    }
                    continue
                }

                if (char == "`") {
                    line_has_code = 1
                    raw_active = 1
                    cursor++
                    continue
                }

                if (substr($0, cursor, 2) == "//") {
                    break
                }
                if (substr($0, cursor, 2) == "/*") {
                    block_active = 1
                    cursor += 2
                    continue
                }
                if (char == "\"" || char == "\047") {
                    line_has_code = 1
                    quoted_end = quoted_char_end($0, cursor, char)
                    cursor = quoted_end ? quoted_end + 1 : length($0) + 1
                    continue
                }
                if (char !~ /[[:space:]]/) {
                    line_has_code = 1
                }
                cursor++
            }

            if (line_has_code) {
                effective_lines++
            }
        }

        END {
            print effective_lines + 0
        }
    ' "$file"
}

scanned_files=0
violations=0

while IFS= read -r -d '' file; do
    case "$file" in
        */tests/*|*/testdata/*|*_test.go)
            continue
            ;;
    esac

    effective_lines="$(count_effective_lines "$file")"
    scanned_files=$((scanned_files + 1))
    printf '%s: %s líneas efectivas\n' "$file" "$effective_lines"

    if (( effective_lines > LINE_LIMIT )); then
        printf 'ERROR: %s supera el límite de %s líneas efectivas\n' "$file" "$LINE_LIMIT" >&2
        violations=$((violations + 1))
    fi
done < <(find "$SOURCE_ROOT" -type f -name '*.go' -print0 | sort -z)

if (( violations > 0 )); then
    printf 'FALLO: %s archivo(s) supera(n) el límite; se revisaron %s archivo(s).\n' \
        "$violations" "$scanned_files" >&2
    exit 1
fi

printf 'OK: se revisaron %s archivo(s) de código base Go.\n' "$scanned_files"
