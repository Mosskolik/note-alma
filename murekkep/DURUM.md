Tarih: 2026-12-19
Ortam: bulut (Linux). Windows denemesi GitHub Actions'taki gerçek Windows makinesinde; Android denemesi GitHub Actions'ta
  Android 14 "Pixel Tablet" öykünücüsünde (bulut makinesinden Android SDK indirilemiyor: dl.google.com kapalı).
Biten:
  - Windows: OZELLIKLER.md'deki 25 çekirdek özellik; 14 test Linux'ta ve Windows'ta 14/14 geçti; derlenen .exe açılıp denendi.
  - Android tablet (kullanıcının yeni isteği: Xiaomi tablet + Smart Pen): OZELLIKLER.md 31-38 bitti.
    * android/testler/: 8 tablet testi (Chromium, 1280x800 ve 800x1280 dokunmatik ekran, eski WebView taklidi) 8/8 geçti.
    * GitHub Actions: APK derlendi; öykünücüye kuruldu; İNTERNET izni yok; açıldı; "Yeni not"a dokunuldu;
      adb ile gerçek kalem (stylus) hareketi 2 çizgi çizdi, parmak hareketi çizgi çizmedi; not diske kaydedildi;
      uygulama kapatılıp açılınca not duruyordu.
  - Öykünücü iki gerçek hata buldu ve düzeltildi: eski WebView'de (Chrome 113) uygulama kodu hiç çalışmıyordu
    ("Iterator is not defined" — pdf.js legacy sürümü ve eksik özellik tamamlamaları eklendi); parmakla kaydırmadan
    sonraki "savurma" ilk karede geri kayabiliyordu.
  - APK bulut makinesinde de derlendi (kişisel "note-alma" ortamında dl.google.com izniyle) ve kullanıcıya dosya olarak
    gönderildi: dagitim/MurekkepNot-1.0.0.apk (5,7 MB, imza doğrulandı, İNTERNET izni yok).
  - Kullanıcı isteği: kalınlık paneli (sayı ile değer, ön izleme, hazır değerler) eklendi — OZELLIKLER.md 39.
    Testler: Windows 15/15, tablet 11/11 geçti. APK sürüm 1.1.1 (dagitim/MurekkepNot-1.1.1.apk), 1.0 ile aynı imza:
    üstüne kurulunca notlar silinmez.
  - 1.1.1: kalemin kalktığı nokta da çizgiye eklenir (yavaş cihazda son hareketler gelmese de çizgi kısa kalmaz;
    öykünücüde bir kez görülen kısa çizginin önlemi). Testi: android/testler/03 son test.
Yarım kalan: Gerçek Xiaomi tablette ve Smart Pen ile denenmedi.
Sıradaki adım: kullanıcı APK'yı tablete kurup Smart Pen ile denesin; sorun olursa ne olduğunu yazsın.
Nasıl açılır:
  - Windows: GitHub > Actions > "Windows exe (Mürekkep Not)" > son başarılı çalışma > Artifacts > MurekkepNot-Windows
    (yerel kopya: dagitim/MurekkepNot-1.0.0-portable.exe).
  - Android: GitHub > Actions > "Android apk (Mürekkep Not)" > son başarılı çalışma > Artifacts > MurekkepNot-Android
    (zip içinde MurekkepNot-1.0.0.apk). Kurulum adımları BENIOKU.md'de.
Nasıl derlenir: Windows: cd kaynak && npm ci && npm run dist | Android: cd android && npm ci && npm run apk (JDK 21 + Android SDK)
Nasıl test edilir: cd kaynak && xvfb-run -a npm test | cd android && npm test | öykünücü: android/scripts/emulator-deneme.sh
