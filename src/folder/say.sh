cd "$(dirname "$0")/.." || exit 1

for claim in notes/*/working; do
  note=${claim%working}
  [ -e "$claim" ] && break
done

if [ ! -e "$claim" ] || [ -e "${note}done" ] || [ -e "${note}inactive" ]; then
  echo "No to-do is being worked on. If you were working on one, the person marked it as done or deleted it: stop, put back anything half finished and don't create its folder again. Then run 'sh .studio/listen'."
  exit 0
fi

if [ -n "$*" ]; then printf '%s\n' "$*" > "$claim"; else touch "$claim"; fi

heard=$(cat .studio/heard)
newest=$heard
for message in $(ls "$note" | grep -E '^[0-9]+-you\.md$' | sort -n); do
  number=${message%%-*}
  [ "$number" -gt "$heard" ] && [ -s "$note$message" ] || continue
  view="${message%-you.md}.0-view.json"
  [ -e "$note$view" ] && echo "--- $view" && cat "$note$view"
  echo "--- $message"
  cat "$note$message"
  newest=$number
done

if [ "$newest" = "$heard" ]; then
  echo "The person wrote nothing new. Go on."
  exit 0
fi

echo "$newest" > .studio/heard
echo "---"
echo "The person wrote this while you worked, and it counts more than what they wrote before. Change course right away, without finishing what it cancels. Your answer is now $note$((newest + 1))-ai.md."
