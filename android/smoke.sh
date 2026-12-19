#!/usr/bin/env bash
set -euo pipefail
trap 'adb exec-out screencap -p > launch.png || true; adb logcat -b crash -d | tee crash.txt || true' EXIT
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb logcat -c
adb shell monkey -p org.warmlink.relief -c android.intent.category.LAUNCHER 1
for i in {1..24}; do
  sleep 2
  if adb logcat -b crash -d | grep -q 'Process: org.warmlink.relief'; then exit 1; fi
  adb shell uiautomator dump /sdcard/window.xml >/dev/null || continue
  adb exec-out cat /sdcard/window.xml > current.xml
  if grep -qiE 'Welcome back|Join the team' current.xml; then
    echo 'WarmLink sign-in screen is visible'
    exit 0
  fi
done
adb shell dumpsys activity activities | grep 'mResumedActivity' || true
grep -oE 'text="[^"]+"' current.xml | head -20 || true
exit 1
