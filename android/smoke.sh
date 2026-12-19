#!/usr/bin/env bash
set -euo pipefail
trap 'adb exec-out screencap -p > launch.png || true; adb logcat -b crash -d | tee crash.txt || true' EXIT
# Only on the disposable CI emulator. Avoid Chrome's first-run account screen.
adb shell am set-debug-app --persistent com.android.chrome
adb shell "echo 'chrome --no-first-run --disable-fre --no-default-browser-check' > /data/local/tmp/chrome-command-line"
adb shell am force-stop com.android.chrome
# Exercise the same release APK as the signing artifact with an ephemeral CI key.
signer=$(find "$ANDROID_HOME/build-tools" -name apksigner | sort -V | tail -1)
keytool -genkeypair -keystore "$RUNNER_TEMP/emulator.p12" -alias emulator -keyalg RSA -keysize 2048 \
  -validity 1 -dname "CN=Disposable Emulator" -storepass android -keypass android
"$signer" sign --ks "$RUNNER_TEMP/emulator.p12" --ks-pass pass:android --out smoke.apk WarmLink-unsigned.apk
adb install -r smoke.apk
adb logcat -c
adb shell monkey -p org.warmlink.relief -c android.intent.category.LAUNCHER 1
for i in {1..24}; do
  sleep 2
  if adb logcat -b crash -d | grep -q 'Process: org.warmlink.relief'; then exit 1; fi
  adb shell uiautomator dump /sdcard/window.xml >/dev/null || continue
  adb exec-out cat /sdcard/window.xml > current.xml
  if grep -qi 'Welcome back' current.xml && grep -qi 'Sign in' current.xml; then
    echo 'WarmLink sign-in screen is visible'
    exit 0
  fi
done
adb shell dumpsys activity activities | grep 'mResumedActivity' || true
grep -oE 'text="[^"]+"' current.xml | head -20 || true
exit 1
