#!/usr/bin/env bash
# Menü müziği: her Pixabay parçasından en çok 100 saniyelik, eşit yükseklikte bir kesit. tools/cut_music.sh <ham kayıt klasörü>
# Ham kayıtlar Pixabay lisansı gereği depoya konmaz.
set -euo pipefail
out="$(dirname "$0")/../sounds/music"; mkdir -p "$out"; i=0
for name in mfcc-retro-arcade-game-music-297305 monume-game-streaming-636275 kulakovka-game-show-618590 maksymmalko-roblox-minecraft-fortnite-video-game-music-358426 lnplusmusic-game-gaming-music-644130 maksymmalko-game-game-music-581017 kulishov-game-game-music-645595; do
  i=$((i + 1)); d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$1/$name.mp3")
  len=$(awk "BEGIN{print ($d > 100) ? 100 : $d}"); end=$(awk "BEGIN{print $len-3}")
  ffmpeg -v error -y -t "$len" -i "$1/$name.mp3" -af "loudnorm=I=-18:TP=-2,afade=t=in:d=0.4,afade=t=out:st=$end:d=3" -ar 44100 -ac 2 -c:a libmp3lame -b:a 80k -map_metadata -1 -vn "$out/m$i.mp3" &
done; wait
