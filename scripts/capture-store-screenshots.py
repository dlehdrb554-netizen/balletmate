"""Drive the store build on an emulator and save 1080x1920 screenshots to shots/.

Location permission is never granted, and the community screen is never opened,
so no device position or member content is captured.
"""
import glob
import os
import re
import shutil
import subprocess
import time
import xml.etree.ElementTree as ET

PACKAGE = "com.dlehdrb554.balletmate"
shutil.rmtree("shots", ignore_errors=True)
os.makedirs("shots")


def adb(*args, check=False, binary=False, timeout=120):
    result = subprocess.run(["adb", *args], capture_output=True, timeout=timeout)
    if check and result.returncode:
        raise SystemExit(result.stderr.decode() + result.stdout.decode())
    return result.stdout if binary else result.stdout.decode(errors="replace")


def sh(command):
    return adb("shell", command)


def dismiss_rating():
    later = device(text="나중에")
    if later.exists:
        later.click()
        time.sleep(2)


def shot(name):
    dismiss_rating()
    with open(f"shots/{name}.png", "wb") as f:
        f.write(adb("exec-out", "screencap", "-p", binary=True))
    text = device.dump_hierarchy()
    with open(f"shots/{name}.xml", "w") as f:
        f.write(text)
    print("shot", name, flush=True)


def center(node):
    x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds")))
    return (x1 + x2) // 2, (y1 + y2) // 2


def find(pattern):
    try:
        nodes = list(ET.fromstring(device.dump_hierarchy()).iter("node"))
    except ET.ParseError:
        return None
    for node in nodes:
        if re.search(pattern, node.get("text", "")) or re.search(pattern, node.get("content-desc", "")):
            x, y = center(node)
            if 0 < y < 1920:
                return x, y
    return None


def tap(pattern, wait=4, tries=3):
    for _ in range(tries):
        dismiss_rating()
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

import uiautomator2

device = uiautomator2.connect()


def search(text, name):
    if not tap("학원 및 지역 검색", 3):
        return
    field = device(className="android.widget.EditText")
    if field.wait(timeout=10):
        field.set_text(text)
        time.sleep(6)
        shot(f"{name}-typed")
        sh("input keyevent 66")
        time.sleep(10)
        shot(f"{name}-result")


sh(f"monkey -p {PACKAGE} 1")
time.sleep(30)
tap("^현 지도에서 검색$", 10)
time.sleep(25)
shot("01-list")
# Lower the list so the map and its pins fill the screen.
sh("input swipe 540 1280 540 1850 300")
time.sleep(4)
shot("02-map")
search("강남", "03-gangnam")
sh("input swipe 540 1500 540 700 300")
time.sleep(4)
shot("04-raised")
names = []
for node in ET.fromstring(device.dump_hierarchy()).iter("node"):
    label = node.get("content-desc", "")
    if label.endswith(" 선택"):
        names.append(label)
print("rows", names, flush=True)
for index, label in enumerate(names[:4]):
    if not tap("^" + re.escape(label) + "$", 8):
        continue
    shot(f"05-detail-{index}")
    for key, tab in enumerate(["^수강료$", "^시간표$"]):
        if tap(tab, 5, tries=1):
            shot(f"05-detail-{index}-tab-{key}")
    if not tap("학원 목록으로 돌아가기|^목록$", 4, tries=1):
        sh("input keyevent BACK")
        time.sleep(4)
shot("06-back")
for _ in range(2):
    tap("^비교에 추가$", 2)
shot("07-compare-picked")
tap("^지도 보기$|^지도보기$", 4)
if tap("^비교$", 6):
    shot("08-compare")
