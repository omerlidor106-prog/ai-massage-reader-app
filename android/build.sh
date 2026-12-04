#!/usr/bin/env bash
# Builds the Android app's install file: download/message-reader.apk (served by the site).
#
# No Android Studio needed. Tools (Ubuntu packages): aapt, dalvik-exchange, zipalign,
# apksigner, zip, and Java 17+. Plus:
#   PLATFORM_JAR   Android 14's definitions: org.robolectric:android-all:14-robolectric-10818077
#                  from Maven Central (Google's own SDK download is blocked in Claude's cloud).
#   KEYSTORE       the app's signing key, and KEYSTORE_PASS its password. Every version must be
#                  signed with the SAME key, or Android refuses to install it over the old one.
#                  The key is kept in the owner's private storage repository
#                  (my-claude-repository-, folder android-signing/message-reader).
#
# The version number comes from Bridge.VERSION (raise it for every new install file).

set -euo pipefail
cd "$(dirname "$0")"
: "${PLATFORM_JAR:?set PLATFORM_JAR to the android-all jar}"
: "${KEYSTORE:?set KEYSTORE to the signing key file}"
: "${KEYSTORE_PASS:?set KEYSTORE_PASS}"

VC=$(grep -oE 'static final int VERSION = [0-9]+' src/io/github/omerlidor106/reader/Bridge.java | grep -oE '[0-9]+$')
OUT=../download/message-reader.apk

rm -rf build
mkdir -p build/gen build/classes ../download

# 1. Resources and the app description → a first, code-less package (+ R.java).
aapt package -f -m -J build/gen -M AndroidManifest.xml -S res -I "$PLATFORM_JAR" \
  --min-sdk-version 26 --target-sdk-version 34 \
  --version-code "$VC" --version-name "1.$VC" \
  -F build/app.unsigned.apk

# 2. Java → class files (Java 8 language level: no lambdas, Android can't run them from dx).
javac --release 8 -nowarn -Xlint:-options -encoding UTF-8 -classpath "$PLATFORM_JAR" \
  -d build/classes $(find src build/gen -name '*.java')

# 3. Class files → Android's format, added to the package.
dalvik-exchange --dex --min-sdk-version=26 --output=build/classes.dex build/classes
(cd build && zip -q -j app.unsigned.apk classes.dex)

# 4. Align and sign.
zipalign -f -p 4 build/app.unsigned.apk build/app.aligned.apk
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS --out "$OUT" build/app.aligned.apk
apksigner verify "$OUT"
rm -f "$OUT.idsig"
echo "Built $OUT (version $VC)"
