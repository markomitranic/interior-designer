cd "$(dirname "$0")/.." || exit 1
request=.studio/check.request
status=.studio/status.json
limit=${1:-60}
waited=0

: > "$request"

while [ -e "$request" ]; do
  if [ "$waited" -ge "$limit" ]; then
    echo "Nobody has looked at your last save for $limit seconds. Either no tab has this project open, or the model takes long to build: then run this again. Without a tab, finish the work and tell the person that you haven't seen the result."
    exit 2
  fi
  waited=$((waited + 1))
  sleep 1
done

sed -e '/^  "alwaysRemade"/,$d' "$status"
grep -q '^  "ok": true' "$status"
