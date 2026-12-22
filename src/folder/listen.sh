cd "$(dirname "$0")/.." || exit 1
limit=${1:-0}
waited=0
mkdir -p notes
rm -f notes/*/working
echo $$ > .studio/listening

messages() {
  ls "$1" 2>/dev/null | grep -E '^[0-9]+-(you|ai)\.md$' | sort -n
}

while :; do
  if [ "$(cat .studio/listening 2>/dev/null)" != "$$" ]; then
    echo "Another listener has started in this project, so this one stopped. Don't start it again."
    exit 0
  fi

  for note in notes/*/; do
    [ -e "${note}inactive" ] && continue
    [ -e "${note}done" ] && continue

    last=$(messages "$note" | tail -1)
    case "$last" in *-you.md) ;; *) continue ;; esac
    [ -s "$note$last" ] || continue

    touch "${note}working"
    echo "The person is waiting for an answer in $note"
    [ -e "${note}pin.json" ] && echo "--- pin.json" && cat "${note}pin.json"
    for message in $(messages "$note"); do
      echo "--- $message"
      cat "$note$message"
    done
    echo "---"
    echo "Do what the last message asks. Then write your answer to $note$((${last%%-*} + 1))-ai.md and run this script again."
    exit 0
  done

  if [ "$limit" -gt 0 ] && [ "$waited" -ge "$limit" ]; then
    echo "Nothing new yet. Run this script again to keep listening."
    exit 0
  fi

  [ $((waited % 5)) -eq 0 ] && touch .studio/listening
  waited=$((waited + 1))
  sleep 1
done
