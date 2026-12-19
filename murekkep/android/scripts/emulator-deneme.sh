#!/usr/bin/env bash
# APK'yı Android tablet öykünücüsüne kurar, açar ve gerçek kalem (stylus) ve parmak hareketleriyle dener.
# GitHub Actions'taki öykünücü adımında çalışır. Ekran görüntüleri: emulator-ciktilar/
set -euo pipefail
APK="$1"
OUT="emulator-ciktilar"
PKG="tr.murekkep.not"
mkdir -p "$OUT"
# Hata olursa Android sistem kaydının ilgili kısmı yazdırılır (çökme nedenini görmek için).
on_error() {
  echo "===== logcat (son satırlar) ====="
  applog | tail -150
}
# Yalnız bizim uygulamayla ilgili kayıtlar (başka uygulamaların gürültüsü olmadan).
applog() {
  adb logcat -d -v brief Capacitor:V Capacitor/Console:V Capacitor/Plugin:V chromium:V cr_AwContents:V \
    ActivityTaskManager:I ActivityManager:I AndroidRuntime:E DEBUG:V libc:V WindowManager:W '*:S' 2>/dev/null \
    | grep -vE "freezing|unfroze|AppsFilter" || true
}
state() {
  echo "--- durum: pid=$(adb shell pidof $PKG || echo YOK)"
  adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp" | head -3 || true
}
trap on_error ERR
adb logcat -c || true

shot() { adb exec-out screencap -p > "$OUT/$1.png" || true; }
dump() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true; adb exec-out cat /sdcard/ui.xml > "$OUT/ui.xml" 2>/dev/null || true; }
# Ekranda görünen ve metni verilen düzenin ortasını bulur (WebView erişilebilirlik ağacından).
center_of() {
  python3 - "$OUT/ui.xml" "$1" <<'PY'
import re, sys
xml = open(sys.argv[1], encoding='utf-8', errors='ignore').read()
want = sys.argv[2]
for m in re.finditer(r'<node [^>]*>', xml):
    n = m.group(0)
    t = re.search(r' text="([^"]*)"', n); d = re.search(r' content-desc="([^"]*)"', n)
    label = (t.group(1) if t else '') + ' ' + (d.group(1) if d else '')
    if want not in label: continue
    # Yalnız düğmeler (aynı sözcüğü içeren açıklama yazıları değil).
    c = re.search(r' class="([^"]*)"', n)
    if not c or 'Button' not in c.group(1): continue
    b = re.search(r'bounds="\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]"', n)
    x1, y1, x2, y2 = map(int, b.groups())
    if x1 < 0 or x2 <= x1 or y2 <= y1: continue
    print((x1 + x2) // 2, (y1 + y2) // 2); sys.exit(0)
sys.exit(1)
PY
}
wait_for_text() {
  for i in $(seq 1 30); do
    dump
    if center_of "$1" >/dev/null; then return 0; fi
    sleep 2
  done
  echo "Ekranda bulunamadı: $1"; shot "bulunamadi"; labels; return 1
}
# Ekrandaki bütün yazıları ve konumlarını kayda yazar (hata ayıklamak için).
labels() {
  python3 - "$OUT/ui.xml" <<'PY'
import re, sys
xml = open(sys.argv[1], encoding='utf-8', errors='ignore').read()
for m in re.finditer(r'<node [^>]*>', xml):
    n = m.group(0)
    t = re.search(r' text="([^"]*)"', n); d = re.search(r' content-desc="([^"]*)"', n); c = re.search(r' class="([^"]*)"', n)
    b = re.search(r'bounds="([^"]*)"', n)
    if (t and t.group(1)) or (d and d.group(1)):
        print('  ', c.group(1) if c else '', repr(t.group(1) if t else ''), repr(d.group(1) if d else ''), b.group(1) if b else '')
PY
}
notes_json() { adb shell "run-as $PKG sh -c 'cat files/veri/notlar/*.json'" 2>/dev/null || true; }

# Öykünücü yeni açıldı: sistem işleri yatışsın.
adb wait-for-device
until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = "1" ]; do sleep 2; done
sleep 20
adb shell wm size
adb shell wm density
adb install -r "$APK"
echo "İzinler (İNTERNET olmamalı):"
adb shell dumpsys package "$PKG" | grep -i "permission" | tee "$OUT/izinler.txt" || true
if grep -q "android.permission.INTERNET" "$OUT/izinler.txt"; then echo "HATA: uygulama İNTERNET izni istiyor"; exit 1; fi

adb shell am start -W -n "$PKG/.MainActivity"
wait_for_text "Yeni not"
shot "1-acilis"
state

echo "Açılış ekranındaki yazılar:"; labels | head -60
# Uygulama tam hazır olmadan gelen dokunuş boşa gidebilir: not açılana kadar en çok 3 kez dokunulur.
for try in 1 2 3; do
  sleep 3
  dump
  if center_of "Kalem" >/dev/null; then break; fi
  if ! read X Y < <(center_of "Yeni not"); then break; fi
  echo "Yeni not düğmesine dokunuluyor ($try. deneme): $X $Y"
  adb shell input tap "$X" "$Y"
  sleep 3
  dump
  if center_of "Kalem" >/dev/null; then break; fi
done
shot "1b-yeni-not"
state
echo "Yeni not açıldıktan sonra ekrandaki yazılar:"; labels | head -80
wait_for_text "Kalem"
read X Y < <(center_of "Kalem")
adb shell input tap "$X" "$Y"
sleep 1

read W H < <(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1 | tr 'x' ' ')
# Ekran yatay mı dikey mi: düzenleyici sağ tarafta, sayfanın ortasına yaz.
CX=$(( W * 62 / 100 )); CY=$(( H * 50 / 100 ))
echo "Kalemle yazılıyor ($CX,$CY) ..."
adb shell input stylus swipe $((CX - 300)) $CY $((CX + 300)) $((CY + 40)) 600
sleep 0.5
adb shell input stylus swipe $((CX - 300)) $((CY + 120)) $((CX + 200)) $((CY + 200)) 600
sleep 1.5
shot "2-kalemle-yazildi"
echo "Parmakla kaydırılıyor (çizgi çizmemeli) ..."
adb shell input touchscreen swipe $CX $((CY + 250)) $CX $((CY - 150)) 400
sleep 2
shot "3-parmakla-kaydirildi"

notes_json > "$OUT/notlar-1.json"
python3 - "$OUT/notlar-1.json" <<'PY'
import json, sys
raw = open(sys.argv[1], encoding='utf-8').read().strip()
assert raw, 'not dosyası bulunamadı (kayıt yapılmadı)'
dec = json.JSONDecoder(); notes = []; i = 0
while i < len(raw):
    o, j = dec.raw_decode(raw, i); notes.append(o); i = j
    while i < len(raw) and raw[i].isspace(): i += 1
strokes = [s for n in notes for p in n['pages'] for s in p['strokes']]
print('not sayısı:', len(notes), 'çizgi sayısı:', len(strokes))
assert len(strokes) == 2, f'kalemle 2 çizgi beklenirdi (parmak çizmemeli), bulunan: {len(strokes)}'
for s in strokes:
    xs = [p[0] for p in s['points']]
    print('  çizgi:', len(s['points']), 'nokta, genişlik', round(max(xs) - min(xs)), 'sayfa birimi, basınçlar', sorted(set(p[2] for p in s['points'])))
    # Öykünücü yavaş olduğundan adb az ara nokta gönderebilir; çizginin sayfa boyunca uzaması yeterli.
    assert len(s['points']) >= 2 and max(xs) - min(xs) > 150, 'kalem çizgisi kısa kaldı'
print('BAŞARILI: kalem yazdı, parmak yazmadı, not kaydedildi')
PY

echo "Uygulama kapatılıp yeniden açılıyor ..."
adb shell am force-stop "$PKG"
sleep 1
adb shell am start -W -n "$PKG/.MainActivity"
wait_for_text "Başlıksız not"
sleep 2
shot "4-yeniden-acilis"
notes_json > "$OUT/notlar-2.json"
cmp -s "$OUT/notlar-1.json" "$OUT/notlar-2.json" && echo "BAŞARILI: not yeniden açılışta duruyor"

# Dikey ekran
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1
sleep 3
shot "5-dikey"
adb shell settings put system user_rotation 0
# Android geri tuşu uygulamayı çökertmemeli.
adb shell input keyevent KEYCODE_BACK
sleep 1
adb shell pidof "$PKG" >/dev/null || adb shell am start -W -n "$PKG/.MainActivity" >/dev/null
adb logcat -d | grep -iE "chromium|Capacitor|AndroidRuntime" | tail -200 > "$OUT/logcat.txt" || true
if grep -q "FATAL EXCEPTION" "$OUT/logcat.txt"; then echo "HATA: uygulama çöktü"; exit 1; fi
echo "Öykünücü denemesi tamam."
