#!/bin/bash
# Compiles voice-engine and checks it end to end with synthesised Turkish speech, sent at the pace of a microphone.
# Needs macOS 26+, ffmpeg, the "Yelda" system voice, and the tr-TR dictation model and translation.
set -euo pipefail

dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
engine="$dir/voice-engine"
swiftc -O -target "$(uname -m)-apple-macos26.0" "$(dirname "$0")/main.swift" -o "$engine"

fail() { echo "FAIL: $1"; shift; cat "$@"; exit 1; }
has() { grep -q "$1" "$2" || fail "expected $1" "$2"; }

"$engine" status --locale tr-TR > "$dir/status"
has '"installed":true' "$dir/status"

say -v Yelda -o "$dir/speech.aiff" "Giriş sayfasındaki hatayı bul. [[slnc 2500]] Sonra testleri çalıştır."
ffmpeg -loglevel error -i "$dir/speech.aiff" -ar 16000 -ac 1 -f s16le "$dir/speech.pcm"

# Speech: partials arrive while audio is still being sent, and the pause splits it into two finals.
{ ffmpeg -loglevel error -re -f s16le -ar 16000 -ac 1 -i "$dir/speech.pcm" -f s16le -; cp "$dir/out" "$dir/before-eof"; } |
  "$engine" stream --locale tr-TR > "$dir/out"
has '"type":"partial"' "$dir/before-eof"
has '"type":"final"' "$dir/before-eof"
[ "$(grep -c '"type":"final"' "$dir/out")" -ge 2 ] || fail "expected two finals" "$dir/out"
has 'Giriş sayfasındaki' "$dir/out"
has 'testleri çalıştır' "$dir/out"
tail -1 "$dir/out" | grep -q '"type":"done"' || fail "expected done last" "$dir/out"

# A name from --phrases is recognised where the engine alone hears something else.
say -v Yelda -o "$dir/name.aiff" "Verileri Supabase içine kaydet."
ffmpeg -loglevel error -i "$dir/name.aiff" -ar 16000 -ac 1 -f s16le "$dir/name.pcm"
"$engine" stream --locale tr-TR < "$dir/name.pcm" > "$dir/unhinted"
! grep -q '"Verileri Supabase.*"final"' "$dir/unhinted" || fail "the engine knows the name already, pick another" "$dir/unhinted"
"$engine" stream --locale tr-TR --phrases $'commit\nSupabase' < "$dir/name.pcm" > "$dir/hinted"
has '"Verileri Supabase.*"final"' "$dir/hinted"

# What another engine recognised comes back translated, in the same order.
printf '%s\n' '{"type":"ready"}' '{"type":"final","text":"Testleri çalıştır."}' '{"type":"done"}' |
  "$engine" translate --locale tr-TR > "$dir/translated"
has '"translation":"[^"]*tests' "$dir/translated"
tail -1 "$dir/translated" | grep -q '"type":"done"' || fail "expected done last" "$dir/translated"

# A muted microphone and an empty stream produce no text.
for blocks in 4 0; do
  dd if=/dev/zero bs=32000 count="$blocks" 2> /dev/null | "$engine" stream --locale tr-TR > "$dir/silent"
  ! grep -q '"text"' "$dir/silent" || fail "expected no text from $blocks s of silence" "$dir/silent"
  has '"type":"done"' "$dir/silent"
done

# Unsupported languages are refused with a message and exit code 1.
! "$engine" stream --locale xx-YY < /dev/null > "$dir/error" || fail "expected exit code 1" "$dir/error"
has '"type":"error"' "$dir/error"

echo "PASS"
cat "$dir/out"
