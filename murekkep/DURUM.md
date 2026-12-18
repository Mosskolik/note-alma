Tarih: 2026-12-18
Ortam: bulut (Linux; Windows denemesi GitHub Actions'taki gerçek Windows makinesinde)
Biten: OZELLIKLER.md'deki 25 çekirdek özelliğin hepsi "bitti"; her biri kaynak/testler/ içindeki Playwright testleriyle
  programı gerçekten açıp kullanarak denendi (14 test, Linux'ta ve Windows'ta 14/14 geçti).
  - Kapatıp açınca not duruyor: 01 numaralı test (ve 05-09'un hepsi) programı kapatıp yeniden açıp kontrol ediyor.
  - Derlenmiş program: testler/paket-acilis.js Windows'ta "Murekkep Not.exe"yi açıp not yazdı, kapattı, yeniden açtı: BAŞARILI.
  - Tek dosyalık .exe Windows'ta başlatıldı, "Mürekkep Not" penceresi açıldı.
Yarım kalan: yok. Çekirdek olmayan (istenmeyen) Samsung özellikleri OZELLIKLER.md'de 26-30 numarada, nedenleriyle.
Sıradaki adım: kullanıcı .exe'yi kendi Windows bilgisayarında açıp denesin; istek olursa yeni özellik (ör. not kilitleme).
Nasıl açılır: dagitim/MurekkepNot-1.0.0-portable.exe (bulut makinesinde, git'e eklenmez) ya da GitHub'da
  Actions > "Windows exe (Mürekkep Not)" > son başarılı çalışma > Artifacts > MurekkepNot-Windows (zip içinde .exe).
Nasıl derlenir: cd kaynak && npm ci && npm run dist   (Linux'ta ikon gömmek için Wine gerekir; yoksa ikon gömülmez)
Nasıl test edilir: cd kaynak && npm test   (Linux'ta: xvfb-run -a npm test)
