#!/usr/bin/env bash
# Pixabay kayıtlarından oyunun kısa, işlenmiş seslerini keser: tools/cut_sounds.sh <ham kayıt klasörü>
# Ham kayıtlar Pixabay lisansı gereği depoya konmaz.
set -euo pipefail
src="$1"; out="$(dirname "$0")/../sounds"
enc=(-ac 1 -ar 44100 -c:a libmp3lame -q:a 4 -map_metadata -1)
one() { ffmpeg -v error -y -ss "$2" -t "$3" -i "$src/$1.mp3" -af "$4" "${enc[@]}" "$out/$5.mp3"; }
# Döngü: son 1 sn başla kaynaştırılır, sonuna ilk 0,4 sn eklenir (oyun 0,1 sn'den döner)
loop() {
  local len=$3
  ffmpeg -v error -y -ss "$2" -t "$(awk "BEGIN{print $len+1}")" -i "$src/$1.mp3" -filter_complex \
    "[0:a]aformat=channel_layouts=mono,$4,asplit=3[a][b][c];[a]atrim=0:1,afade=t=in:d=1:curve=qsin[head];[b]atrim=$len:$(awk "BEGIN{print $len+1}"),asetpts=PTS-STARTPTS,afade=t=out:d=1:curve=qsin[tail];[head][tail]amix=2:normalize=0[mix];[c]atrim=1:$len,asetpts=PTS-STARTPTS[body];[mix][body]concat=n=2:v=0:a=1,asplit[x][y];[y]atrim=0:0.4[again];[x][again]concat=n=2:v=0:a=1,$6" "${enc[@]}" "$out/$5.mp3"
}
one freesound_community-tram-bell-29757 1.49 0.95 "highpass=f=250,afade=t=out:st=0.6:d=0.35,volume=12dB,alimiter=limit=0.8" bell
one freesound_community-rattley-tram-doors-30714 0.25 1.5 "highpass=f=90,afade=t=in:d=0.08,afade=t=out:st=1:d=0.5,volume=9dB,alimiter=limit=0.8" door_open
one freesound_community-rattley-tram-doors-30714 2.4 1.4 "highpass=f=90,afade=t=in:d=0.1,afade=t=out:st=0.9:d=0.5,volume=9dB,alimiter=limit=0.8" door_close
loop freesound_community-tram-cornering-23879 22.8 4.4 "highpass=f=900" squeal "volume=16dB,alimiter=limit=0.7"
loop freesound_community-tram-inside-01-59670 68 16 "highpass=f=45" ride "volume=10dB,alimiter=limit=0.8"
one freesound_community-tram-sound_brakes-49352 65 3.6 "highpass=f=500,afade=t=in:d=0.5,afade=t=out:st=2.6:d=1,volume=16dB,alimiter=limit=0.7" brake
# Sokak: sakin cadde ve kalabalık merkez. Tramvay: hızlı gidiş, duran aracın uğultusu, yanından geçen araç
loop tanweraman-4-min-traffic-sound-296824 12 18 "highpass=f=60" city "volume=2dB,alimiter=limit=0.8"
loop storegraphic-traffic-in-city-309236 1 14 "highpass=f=60" city_busy "volume=-3dB,alimiter=limit=0.8"
loop freesound_community-tram-inside-02-54896 9.5 8.5 "highpass=f=45" ride_fast "volume=8dB,alimiter=limit=0.8"
loop freesound_community-021773_10-tram-ambient-66187 7 18 "highpass=f=45" idle "volume=8dB,alimiter=limit=0.8"
one freesound_community-tram-82184 0.1 6.5 "highpass=f=60,afade=t=in:d=0.4,afade=t=out:st=4.5:d=2,volume=16dB,alimiter=limit=0.8" pass
