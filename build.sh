#!/bin/bash
# SCRLAJ Android build (Hale Irwin). Output: scrlaj/build/scrlaj.apk, copied to releases/scrlaj-<VER>.apk
# Pipeline: assemble web -> aapt2 compile/link -> javac (release 8) -> d8 -> zip -> zipalign -> apksigner
set -euo pipefail
cd "$(dirname "$0")"
HERE=$PWD; ROOT=$(cd .. && pwd)
AJ=$ROOT/tools/platform/android-34/android.jar; R8=$ROOT/tools/r8.jar
B=$HERE/build; VER=${VER:-8.1}
for t in aapt2 javac java zipalign apksigner zip; do command -v $t >/dev/null || { echo "missing $t (apt-get install -y openjdk-21-jdk-headless aapt apksigner zipalign zip)"; exit 1; }; done
rm -rf "$B"; mkdir -p "$B/assets" "$B/classes" "$B/dex"
python3 web/assemble.py
cp web/index.html "$B/assets/index.html"
aapt2 compile --dir android/res -o "$B/res.zip"
aapt2 link -I "$AJ" --manifest android/AndroidManifest.xml -A "$B/assets" --min-sdk-version 24 --target-sdk-version 34 \
  --version-code 27 --version-name $VER -o "$B/unsigned.apk" "$B/res.zip"
javac -nowarn --release 8 -encoding UTF-8 -classpath "$AJ" -d "$B/classes" $(find android/src -name '*.java') 2>&1 | grep -v "^warning: \[options\]\|^1 warning\|^Note:" || true
[ -f "$B/classes/my/hale/scrlaj/MainActivity.class" ] || { echo "javac failed"; exit 1; }
java -cp "$R8" com.android.tools.r8.D8 --release --min-api 24 --lib "$AJ" --output "$B/dex" $(find "$B/classes" -name '*.class')
(cd "$B/dex" && zip -q "$B/unsigned.apk" classes.dex)
zipalign -f -p 4 "$B/unsigned.apk" "$B/aligned.apk"
KS=${KS:-$ROOT/keys/scrlaj.keystore}; KP=${KP:-$(cat "$ROOT/keys/scrlaj.pass")}
apksigner sign --ks "$KS" --ks-key-alias scrlaj --ks-pass "pass:$KP" --key-pass "pass:$KP" --out "$B/scrlaj.apk" "$B/aligned.apk"
apksigner verify "$B/scrlaj.apk"
rm -f "$B/unsigned.apk" "$B/aligned.apk" "$B/res.zip"
mkdir -p "$ROOT/releases"; cp "$B/scrlaj.apk" "$ROOT/releases/scrlaj-$VER.apk"
ls -la "$B/scrlaj.apk"
