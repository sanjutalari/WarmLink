#!/usr/bin/env bash
set -euo pipefail
# Bound individual commands so an offline emulator cannot hang the job.
adb() { timeout 25s "$(type -P adb)" "$@"; }
trap 'adb exec-out screencap -p > launch.png || true; adb logcat -b crash -d | tee crash.txt || true' EXIT
# Exercise the same release APK as the signing artifact with an ephemeral CI key.
signer=$(find "$ANDROID_HOME/build-tools" -name apksigner | sort -V | tail -1)
keytool -genkeypair -keystore "$RUNNER_TEMP/emulator.p12" -alias emulator -keyalg RSA -keysize 2048 \
  -validity 1 -dname "CN=Disposable Emulator" -storepass android -keypass android
"$signer" sign --ks "$RUNNER_TEMP/emulator.p12" --ks-pass pass:android --out smoke.apk WarmLink-unsigned.apk
adb install --no-incremental -r smoke.apk
adb shell wm size 720x1280
adb shell wm density 300
adb shell pm grant org.warmlink.relief android.permission.POST_NOTIFICATIONS
# Fresh Android images sometimes boot before the emulator has a default network.
for attempt in {1..30}; do
  if adb shell dumpsys connectivity | grep 'NET_CAPABILITY_VALIDATED\|&VALIDATED' >/dev/null; then break; fi
  sleep 2
done
sleep 20
adb logcat -c
timeout 130 adb logcat -v brief ActivityManager:I AndroidRuntime:E chromium:W WebViewFactory:I ActivityTaskManager:I libc:E "*:S" > boot-log.txt 2>&1 &
adb shell am start -W -n org.warmlink.relief/.MainActivity
sleep 4
adb exec-out screencap -p > launch-start.png || true
for i in {1..24}; do
  sleep 2
  echo "Checking sign-in screen ($i)"
  adb get-state || exit 1
  if adb logcat -b crash -d | grep -q 'Process: org.warmlink.relief'; then exit 1; fi
  adb shell uiautomator dump /sdcard/window.xml >/dev/null || continue
  adb exec-out cat /sdcard/window.xml > current.xml
  # A cold emulator can show a system dialog for its home screen. Never dismiss a WarmLink error.
  if grep -q "Pixel Launcher isn't responding" current.xml; then
    python3 - <<'PY'
import re, subprocess, xml.etree.ElementTree as ET
button = ET.parse("current.xml").find(".//node[@text='Wait']")
if button is not None and button.get("package") == "android":
    x, y, r, b = map(int, re.findall(r"\d+",button.get("bounds")))
    subprocess.run(["adb","shell","input","tap",str((x+r)//2),str((y+b)//2)],check=True)
PY
    continue
  fi
  if grep -q 'net::ERR_INTERNET_DISCONNECTED' current.xml && (( i % 4 == 0 )); then
    adb shell am start -S -W -n org.warmlink.relief/.MainActivity
    continue
  fi
  if grep -qi 'Welcome back' current.xml && grep -qi 'Sign in' current.xml; then
    echo 'WarmLink sign-in screen is visible'
    grep -q 'package="org.warmlink.relief"' current.xml
    python3 android/notification_test.py
    exit 0
  fi
done
adb shell dumpsys activity activities | grep 'mResumedActivity' || true
adb logcat -d -s chromium:E | tail -10 || true
grep -oE 'text="[^"]+"' current.xml | head -20 || true
exit 1
