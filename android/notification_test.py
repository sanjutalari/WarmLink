"""Verify a real notification in the Android OS after the APK process exits."""
import re
import subprocess
import time
import xml.etree.ElementTree as ET

PACKAGE = "org.warmlink.relief"

def shell(*args):
    return subprocess.run(["adb", "shell", *args], capture_output=True, text=True, timeout=25).stdout.strip()

def tap(label):
    print("Checking", label, flush=True)
    for _ in range(6):
        shell("uiautomator", "dump", "/sdcard/window.xml")
        try:
            root = ET.fromstring(shell("cat", "/sdcard/window.xml"))
        except ET.ParseError:
            time.sleep(1)
            continue
        for n in root.iter("node"):
            if label.lower() in (n.get("text", "").lower(), n.get("content-desc", "").lower()) and n.get("package") == PACKAGE:
                l, t, r, b = map(int,re.findall(r"\d+", n.get("bounds")))
                shell("input", "tap", str((l+r)//2),str((t+b)//2))
                return
        time.sleep(1)
    raise RuntimeError("Control missing: " + label)

def capture(filename):
    with open(filename, "wb") as image:
        subprocess.run(["adb","exec-out","screencap","-p"], stdout=image, timeout=25, check=True)

tap("Switch to dark winter theme")
time.sleep(1)
capture("sign-in.png")
tap("Settings and about")
tap("Check for updates")
for _ in range(10):
    shell("uiautomator", "dump", "/sdcard/update.xml")
    screen = shell("cat", "/sdcard/update.xml")
    if "Installed version " in screen or "Download " in screen and "MB from WarmLink" in screen:
        capture("update-check.png")
        print("Native update lookup completed. No installation requested.", flush=True)
        shell("input", "keyevent", "KEYCODE_BACK")
        break
    if "Update unavailable" in screen:
        capture("update-check.png")
        raise RuntimeError("Could not confirm public update metadata")
    time.sleep(1)
else:
    raise RuntimeError("Timed out while checking for updates")
tap("Android alerts")
time.sleep(1)
capture("alerts-dark.png")
tap("Test in 30 seconds")
time.sleep(3)
before = shell("pidof",PACKAGE)
assert before, "Missing app process before backgrounding"
shell("input","keyevent","KEYCODE_HOME")
time.sleep(4)
for attempt in range(6):
    shell("am","kill","--user","current",PACKAGE)
    time.sleep(1)
    if not shell("pidof",PACKAGE):
        break
else:
    raise RuntimeError("Could not confirm app process exit")
print("Original process exited before the scheduled job", flush=True)
for _ in range(50):
    data = shell("dumpsys","notification","--noredact")
    if any("NotificationRecord(" in l and "pkg="+PACKAGE in l and "tag=test" in l for l in data.splitlines()) and "Closed-app test" in data:
        print("Android notification manager contains the AWS sample after process exit")
        break
    time.sleep(2)
else:
    print([l[:180] for l in data.splitlines() if PACKAGE in l][:8])
    print([l[:180] for l in shell("logcat","-d","-s","WM-WorkerWrapper","WM-SystemJobService").splitlines()][-14:])
    raise RuntimeError("Android alert not observed")
