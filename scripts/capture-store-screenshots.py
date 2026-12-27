"""Drive the store build on an emulator and save 1080x1920 screenshots to shots/.

Location permission is never granted, and the community screen is never opened,
so no device position or member content is captured.
"""
import glob
import os
import re
import subprocess
import time
import xml.etree.ElementTree as ET

PACKAGE = "com.dlehdrb554.balletmate"
os.makedirs("shots", exist_ok=True)


def adb(*args, check=False, binary=False, timeout=120):
    result = subprocess.run(["adb", *args], capture_output=True, timeout=timeout)
    if check and result.returncode:
        raise SystemExit(result.stderr.decode() + result.stdout.decode())
    return result.stdout if binary else result.stdout.decode(errors="replace")


def sh(command):
    return adb("shell", command)


def dump():
    for _ in range(4):
        if "dumped" in sh("uiautomator dump /sdcard/w.xml 2>&1"):
            text = adb("exec-out", "cat", "/sdcard/w.xml")
            try:
                return text, list(ET.fromstring(text).iter("node"))
            except ET.ParseError:
                pass
        time.sleep(2)
    return "", []


def shot(name):
    with open(f"shots/{name}.png", "wb") as f:
        f.write(adb("exec-out", "screencap", "-p", binary=True))
    text, _ = dump()
    with open(f"shots/{name}.xml", "w") as f:
        f.write(text)
    print("shot", name, flush=True)


def center(node):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
    return (x1 + x2) // 2, (y1 + y2) // 2


def find(pattern):
    _, nodes = dump()
    for node in nodes:
        if re.search(pattern, node.get("text", "")) or re.search(pattern, node.get("content-desc", "")):
            x, y = center(node)
            if 0 < y < 1920:
                return x, y
    return None


def tap(pattern, wait=4, tries=3):
    for _ in range(tries):
        point = find(pattern)
        if point:
            sh(f"input tap {point[0]} {point[1]}")
            time.sleep(wait)
            print("tapped", pattern, point, flush=True)
            return True
        time.sleep(2)
    print("NOT FOUND", pattern, flush=True)
    return False


adb("root")
time.sleep(5)
adb("wait-for-device")
sh("setprop persist.sys.locale ko-KR; setprop ctl.restart zygote")
time.sleep(15)
adb("wait-for-device")
for _ in range(60):
    if sh("getprop sys.boot_completed").strip() == "1" and "package:" in sh("pm path android"):
        break
    time.sleep(2)
sh("wm size 1080x1920; wm density 420; settings put global sysui_demo_allowed 1; settings put global hide_error_dialogs 1")
apks = [p for p in glob.glob("apks/splits/*.apk")]
print(adb("install-multiple", "-r", *apks, check=True, timeout=300))
demo = "am broadcast -a com.android.systemui.demo -e command "
sh(demo + "enter")
sh(demo + "clock -e hhmm 1000")
sh(demo + "battery -e level 100 -e plugged false")
sh(demo + "network -e wifi show -e level 4 -e fully true")
sh(demo + "network -e mobile hide")
sh(demo + "notifications -e visible false")

sh(f"monkey -p {PACKAGE} 1")
time.sleep(35)
shot("01-start")
if tap("^현 지도에서 검색$", 8):
    shot("02-map")
if tap("^(주변 학원|검색 결과)", 3):
    shot("03-list-tap")
sh("input swipe 540 1500 540 700 400")
time.sleep(3)
shot("04-list-raised")
sh("input keyevent BACK")
time.sleep(3)
shot("05-after-back")
if tap("^학원 및 지역 검색$", 3):
    shot("06-search")
    # adb cannot type Hangul, so pick whatever the search screen offers.
    sh("input text 'ballet'")
    time.sleep(5)
    shot("07-search-typed")
sh(f"logcat -d -t 400 > /sdcard/l.txt")
with open("shots/logcat.txt", "w") as f:
    f.write(adb("exec-out", "cat", "/sdcard/l.txt"))
