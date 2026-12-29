"""Capture the map sheet at its lowest step on several screen/navigation/font setups.

Temporary check. Location permission is never granted and the community screen is never opened.
"""
import glob
import os
import subprocess
import sys
import time

PACKAGE = "com.dlehdrb554.balletmate"
os.makedirs("shots", exist_ok=True)
# name, width, height, density, navigation overlay, font scale
SETUPS = [
    ("a-s24-gesture-1.0", 1080, 2340, 450, "gestural", 1.0),
    ("b-s24-3button-1.0", 1080, 2340, 450, "threebutton", 1.0),
    ("c-s24-3button-1.3", 1080, 2340, 450, "threebutton", 1.3),
    ("d-small-3button-1.15", 720, 1600, 320, "threebutton", 1.15),
    ("e-short-gesture-1.0", 1080, 1920, 420, "gestural", 1.0),
]


def adb(*args, binary=False, timeout=300):
    out = subprocess.run(["adb", *args], capture_output=True, timeout=timeout)
    return out.stdout if binary else (out.stdout + out.stderr).decode(errors="replace")


def sh(command):
    return adb("shell", command)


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
sh("settings put global hide_error_dialogs 1")
print(adb("install", "-r", *glob.glob("apks/splits/**/*.apk", recursive=True)))

import uiautomator2

device = uiautomator2.connect()


def dismiss():
    later = device(text="나중에")
    if later.exists:
        later.click()
        time.sleep(2)


def shot(name):
    dismiss()
    with open(f"shots/{name}.png", "wb") as f:
        f.write(adb("exec-out", "screencap", "-p", binary=True))
    with open(f"shots/{name}.xml", "w") as f:
        f.write(device.dump_hierarchy())
    print("shot", name, flush=True)


def tap(wait, **selector):
    for _ in range(3):
        dismiss()
        item = device(**selector)
        if item.wait(timeout=6):
            item[0].click()
            time.sleep(wait)
            return True
    print("NOT FOUND", selector, flush=True)
    return False


def lower(width, height, start):
    sh(f"input swipe {width // 2} {int(height * start)} {width // 2} {int(height * 0.96)} 350")
    time.sleep(4)


def run(name, width, height, density, nav, font):
    sh(f"am force-stop {PACKAGE}")
    sh(f"wm size {width}x{height}; wm density {density}; settings put system font_scale {font}")
    print(sh(f"cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.{nav}"))
    time.sleep(8)
    sh(f"monkey -p {PACKAGE} 1")
    device(description="학원 및 지역 검색").wait(timeout=60)
    time.sleep(5)  # splash and first map load
    shot(f"{name}-1-start")
    if not tap(3, description="학원 및 지역 검색"):
        return
    field = device(className="android.widget.EditText")
    if field.wait(timeout=10):
        field.set_text("강남")
        time.sleep(5)
        sh("input keyevent 66")
        device(textStartsWith="검색 결과").wait(timeout=30)
        time.sleep(4)  # sheet animation
    shot(f"{name}-2-results")
    tap(4, description="지도 보기")
    shot(f"{name}-3-list-lowest")
    sheet = device(textStartsWith="검색 결과")
    if sheet.exists:
        x, y = sheet[0].center()
        sh(f"input swipe {x} {y} {x} {int(height * 0.45)} 350")
        time.sleep(4)
    tap(2, descriptionStartsWith="찜하기")
    if tap(9, descriptionMatches=".+ 선택$"):
        shot(f"{name}-4-detail-middle")
        # Drag the handle at the top edge of the sheet down to the lowest step.
        close = device(description="학원 상세정보 닫기")
        top = close[0].info["bounds"]["top"] / height if close.exists else 0.55
        lower(width, height, max(0.3, top - 0.015))
        shot(f"{name}-5-detail-lowest")
        if close.exists:
            y = close[0].center()[1]
            sh(f"input swipe {width // 3} {y} {width // 3} {int(height * 0.5)} 350")
            time.sleep(4)
            shot(f"{name}-5b-detail-raised-again")
        tap(4, description="학원 상세정보 닫기")
    if tap(6, description="저장") and tap(9, descriptionMatches=".+ 선택$"):
        shot(f"{name}-6-saved-detail")


for setup in [s for s in SETUPS if s[0].startswith(sys.argv[1] + "-")]:
    try:
        run(*setup)
    except Exception as error:  # keep the other setups going
        print("FAILED", setup[0], error, flush=True)
