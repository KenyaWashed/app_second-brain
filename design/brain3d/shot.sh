#!/usr/bin/env bash
# Usage: bash shot.sh a e e+   -> shots/a.png shots/e.png shots/e-dense.png
# "x+" renders style x with ?dense=1, "x@120" turns the camera 120 degrees (e2 only). Headless Chrome, software WebGL. Shots run side by side, each with
# its own throwaway profile on D:. DSF=2 gives a sharper image, BUDGET is virtual time in ms.
cd "$(dirname "$0")"
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
shot() {
  local s="${1%+}" q out; q="s=$s"; out="$s"
  if [ "$1" != "$s" ]; then q="s=$s&dense=1"; out="$s-dense"; fi
  if [[ "$s" == *@* ]]; then q="s=${s%@*}&az=${s#*@}"; out="${s%@*}-az${s#*@}"; fi
  "$CHROME" --headless=new --disable-gpu-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader \
    --user-data-dir="D:\\kenyawashed\\app_secondbrain\\design\\.chrome-profile-$out" --hide-scrollbars --enable-logging=stderr --v=0 \
    --window-size=1600,1000 --force-device-scale-factor="${DSF:-1}" --virtual-time-budget="${BUDGET:-1200}" \
    --screenshot="D:\\kenyawashed\\app_secondbrain\\design\\brain3d\\shots\\$out.png" "http://127.0.0.1:8790/index.html?$q" 2>&1 \
    | grep CONSOLE | grep -v "GPU stall\|Clock" 
  ls -la "shots/$out.png" 2>/dev/null | awk '{print $5, $NF}'
  rm -rf "../.chrome-profile-$out"
}
for arg in "$@"; do shot "$arg" & done
wait
