#!/usr/bin/env bash
# Export the Win11Store XenForo add-on owned by this repository.
set -euo pipefail

repo_root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
source_dir="$repo_root/addon/Win11Store/"
destination_dir="${ADDON_DEST:-/web/public_html/src/addons/Win11Store/}"

if [[ ! -d "$source_dir" ]]; then
  printf 'Missing add-on source: %s\n' "$source_dir" >&2
  exit 1
fi

case "$destination_dir" in
  /web/public_html/src/addons/Win11Store/|/web/public_html/src/addons/Win11Store) ;;
  *) printf 'Refusing unexpected add-on destination: %s\n' "$destination_dir" >&2; exit 1 ;;
esac

stage_dir="$(mktemp -d)"
trap 'rm -rf -- "$stage_dir"' EXIT
rsync -a --exclude='.git' "$source_dir" "$stage_dir/"

# Storefront deploys rewrite the hashed asset names in the deployed controller,
# not in this repository. Carry them over, or this export would point the live
# store back at whichever bundle the repository copy last named.
live_controller="${destination_dir%/}/Pub/Controller/Store.php"
staged_controller="$stage_dir/Pub/Controller/Store.php"
if [[ -f "$live_controller" ]]; then
  for kind in css js; do
    line="^([[:space:]]*'$kind'[[:space:]]*=>[[:space:]]*'/js/Win11Store/)(index-[A-Za-z0-9_-]+\\.$kind)'"
    asset="$(sed -nE "s|$line.*|\\2|p" "$live_controller")"
    if [[ ! "$asset" =~ ^index-[A-Za-z0-9_-]+\.$kind$ ]]; then
      printf 'Cannot read the deployed %s asset name from %s\n' "$kind" "$live_controller" >&2
      exit 1
    fi
    sed -i -E "s|$line|\\1$asset'|" "$staged_controller"
    if ! grep -qF "'/js/Win11Store/$asset'" "$staged_controller"; then
      printf 'Cannot carry over %s: unexpected asset line in %s\n' "$asset" "$source_dir" >&2
      exit 1
    fi
  done

  # XenForo hashes files with carriage returns stripped.
  hash="$(tr -d '\r' < "$staged_controller" | sha256sum | cut -d' ' -f1)"
  sed -i -E "s|(/Pub/Controller/Store\.php\": \")[0-9a-f]{64}|\\1$hash|" "$stage_dir/hashes.json"
fi

mkdir -p "$destination_dir"
# --checksum: carried-over names keep the file size, so size and mtime are not enough.
# No -o/-g: directories keep the web user's ownership.
rsync -rlpt --checksum --delete "$stage_dir/" "$destination_dir"
printf 'Exported Win11Store XenForo add-on to %s\n' "$destination_dir"
