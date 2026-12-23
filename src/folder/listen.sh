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
    echo "Do what the last message asks. The person may write more while you work, so run 'ls $note' before every change and once more before you answer. A newer you-message counts more than the older ones: read it and change course right away, without finishing what it cancels. A 'done' file, or a folder that is gone, means it isn't needed anymore: stop, put back anything half finished and run this script again."
    id=${note#notes/}
    echo "The person doesn't see your chat. Your answer in this folder is the only way to reach them, also with a question. When they should choose between options they can see in the model, build those as a decision that belongs to this to-do: decide('Name', { ... }, { todo: '${id%/}' })."
    echo "Answer everything they wrote in one file, numbered one after the last message you read. That is $note$((${last%%-*} + 1))-ai.md if nothing new came in. Then run this script again."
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
