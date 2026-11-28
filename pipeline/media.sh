#!/bin/bash
# usage: pipeline/media.sh <id>: puts out/<id>/video.mp4, cover.jpg and post.json on the "media" branch (served by
# GitHub Pages, so Instagram and Threads can fetch the video by URL). Keeps the newest 9 slot videos and only the latest test video.
set -e
id=$1; src="$PWD/out/$id"
work=$(mktemp -d)
if git ls-remote --exit-code --heads origin media >/dev/null 2>&1; then
  git clone -q --depth 1 --branch media "$(git remote get-url origin)" "$work"
else
  git init -q "$work"; git -C "$work" checkout -q -b media
  git -C "$work" remote add origin "$(git remote get-url origin)"
fi
# on GitHub, actions/checkout keeps its login in the checkout's own git config; the new folder needs it to push
hdr=$(git config --get http.https://github.com/.extraheader || true)
cd "$work"
[ -n "$hdr" ] && git config http.https://github.com/.extraheader "$hdr"
git config user.name kutty-bot; git config user.email 41898282+github-actions[bot]@users.noreply.github.com
touch .nojekyll
cp "$src/video.mp4" "$id.mp4"; cp "$src/cover.jpg" "$id.jpg"; cp "$src/post.json" "$id.post.json"
# a test video stays only until the next video arrives; slot videos (YYYY-MM-DD-HHMM, so the names sort by date) keep
# the newest 9, three days of slots (test ids sort after dates, so one shared list once dropped real slots first)
for f in test-*.mp4; do [ -e "$f" ] || continue; b=${f%.mp4}; [ "$b" = "$id" ] || rm -f "$b.mp4" "$b.jpg" "$b.post.json"; done
ls -1 [0-9]*.mp4 2>/dev/null | sort | head -n -9 | while read f; do b=${f%.mp4}; rm -f "$b.mp4" "$b.jpg" "$b.post.json"; done
git add -A && git commit -qm "media: $id" && git push -q origin media
