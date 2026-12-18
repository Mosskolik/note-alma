# Samsung Notes - özellik listesi
Kaynaklar (Samsung'un resmi destek sayfaları; sayfalar bu ortamdan açılamadığı için arama sonuçlarındaki özetlerden okundu):
- https://www.samsung.com/us/support/answer/ANS10001384/ (Samsung Notes özellikleri ve ayarları)
- https://www.samsung.com/us/support/answer/ANS10004548 (Not ve PDF'leri klasörlerle düzenleme)
- https://www.samsung.com/us/support/answer/ANS10001469/ (Samsung bilgisayarda Samsung Notes)
- https://www.samsung.com/us/support/answer/ANS10003634 (S Pen ile el yazısı: silgi, seçim, şekiller)
- https://www.samsung.com/us/support/answer/ANS00087285/ (PDF içe ve dışa aktarma; PDF, Word, PowerPoint, resim, metin olarak paylaşma)
- https://www.samsung.com/us/support/answer/ANS00077061 (Sık sorulanlar: arka plan, kilit)
- https://en.wikipedia.org/wiki/Samsung_Notes (Windows sürümü, Microsoft Store)

Orijinalin platformu: birkaçı (Android telefon/tablet ve Windows; Windows sürümü Microsoft Store'dan)
Bizim uygulamamız: **Mürekkep Not** - Windows `.exe` (Electron). İnternet ve hesap gerektirmez, veriler bilgisayarda kalır, arayüz Türkçe.

| # | Özellik | Nasıl çalışıyor (tek cümle) | Öncelik | Durum |
|---|---------|-----------------------------|---------|-------|
| 1 | Basınca duyarlı kalem | Kalem (ya da fare) ile sayfaya yazılır; kalemin bastırma gücü çizginin kalınlığını değiştirir. | çekirdek | bitti (01: basınç 0.05→1 çizgide kalın uç ince uçtan ~5 kat fazla boya; 10: gerçek fareyle çizim) |
| 2 | Fosforlu kalem | Yarı saydam, kalın çizgiyle yazının üstünü boyar. | çekirdek | bitti (02: fosforlu çizgi saydamlığı ölçüldü, ~91/255) |
| 3 | Silgi | Dokunduğu çizgiyi bütünüyle siler (çizgi silgisi) ya da yalnız dokunduğu kısmı siler (alan silgisi). | çekirdek | bitti (02: çizgi silgisi bütün çizgiyi sildi, alan silgisi çizgiyi ikiye böldü; 10: fareyle hızlı silme; kalemin silgi ucu da siler) |
| 4 | Seçim aracı (kement) | Çizilen alanın içindeki yazıları/resimleri seçer; seçim taşınır, köşesinden boyutlandırılır, rengi değiştirilir, silinir. | çekirdek | bitti (03: kementle 2 çizgi seçildi, taşındı, köşeden 2 kat büyütüldü, maviye boyandı, çoğaltıldı, Delete ile silindi; 10: fareyle kement ve sürükleme; 05: resim sürüklendi) |
| 5 | Geri al / yinele | Son değişiklikler düğmeyle ya da Ctrl+Z / Ctrl+Y ile geri alınır ve yinelenir. | çekirdek | bitti (02: düğmeler, Ctrl+Z, Ctrl+Y; çizim, silme, metin, şablon ve sayfa değişiklikleri geri alındı ve yinelendi) |
| 6 | Klavyeyle biçimli metin | Kalın, italik, altı çizili, üstü çizili, boyut, renk, vurgu, madde ve numaralı liste. | çekirdek | bitti (04: kalın, italik, altı çizili, renk, boyut, madde ve numaralı liste HTML'de doğrulandı; zararlı yapıştırma temizlendi) |
| 7 | Yapılacaklar listesi | Metin içinde işaret kutulu liste; kutuya tıklayınca işaretlenir ve üstü çizilir. | çekirdek | bitti (04: kutuya tıklayınca işaretlendi, üstü çizildi, kapatıp açınca durdu) |
| 8 | Resim ekleme | Bilgisayardan resim seçilip sayfaya konur; seçim aracıyla taşınır ve boyutlandırılır. | çekirdek | bitti (05: dosya seçildi, ekler klasörüne kopyalandı, ekranda yüklendi, seçim aracıyla taşındı; 08: dışa aktarmada görünüyor) |
| 9 | PDF açıp üzerine yazma | PDF dosyası yeni bir not olarak açılır; her sayfasının üstüne kalemle yazılır, metin eklenir. | çekirdek | bitti (05: 2 sayfalık PDF yeni not olarak açıldı, sayfa çizildi (piksel kontrolü), 2. sayfaya kalemle yazıldı, kapatıp açınca durdu) |
| 10 | Ses kaydı ekleme | Mikrofondan ses kaydedilip nota eklenir; not içinde dinlenir, silinir. | çekirdek | bitti (05: sahte mikrofonla 1,5 sn kayıt, 16 KB webm dosyası, not içinde çalınabiliyor; ad değiştirme ve silme düğmeleri var) |
| 11 | Sayfa şablonları | Çizgili, kareli, noktalı ve boş sayfa arasında seçim. | çekirdek | bitti (06: dört şablonun her biri ayrı çizildi, piksel sayılarıyla ayırt edildi, ekran görüntüsü alındı) |
| 12 | Çok sayfalı notlar | Nota sayfa eklenir, sayfa silinir; sayfalar alt alta kaydırılır. | çekirdek | bitti (06: sayfa eklendi, boş sayfa silindi, dolu sayfa onay sordu, kapatıp açınca 2 sayfa durdu) |
| 13 | Yakınlaştırma | %50 - %300 arası yakınlaştırma; düğmelerle ya da Ctrl + fare tekerleğiyle. | çekirdek | bitti (06: düğmeler, Ctrl + tekerlek, %50 ve %300 sınırları; yakınken çizilen çizgi doğru yere düştü) |
| 14 | Klasörler | Klasör oluşturma, adını değiştirme, silme, notu klasöre taşıma, klasöre göre listeleme. | çekirdek | bitti (07: oluşturma, ad değiştirme, nota klasör seçme, klasöre göre listeleme, klasör içinde yeni not, silince notların korunması) |
| 15 | Etiketler | Nota etiket eklenir/çıkarılır; kenar çubuğunda etikete tıklayınca o etiketli notlar listelenir. | çekirdek | bitti (07: etiket ekleme/çıkarma, kenar çubuğunda etiket listesi ve etikete göre listeleme) |
| 16 | Favoriler | Yıldızla notu favoriye alma, Favoriler listesi. | çekirdek | bitti (07: yıldızla favori, Favoriler listesi ve sayacı) |
| 17 | Arama | Başlık, metin ve etiketlerde arama. | çekirdek | bitti (07: başlıkta, metinde, etikette, klasör adında; büyük/küçük harf ve Türkçe harf duyarsız) |
| 18 | Sıralama | Son değiştirilen, oluşturulma tarihi ya da başlığa göre sıralama. | çekirdek | bitti (07: son değiştirilen, oluşturulma, başlık (Türkçe alfabe) sıraları; ayar hatırlanıyor) |
| 19 | Çöp kutusu ve geri getirme | Silinen not çöp kutusuna gider, geri getirilir ya da onayla kalıcı silinir; 30 gün sonra kendiliğinden silinir (tahmin: Samsung'da da 30 gün). | çekirdek | bitti (07: çöpe taşıma, çöpte salt okunur görüntüleme, geri getirme, onaylı kalıcı silme, çöpü boşaltma; 30 günden eski notların silinmesi ayrı testte) |
| 20 | Otomatik kayıt | Her değişiklik kısa süre içinde kendiliğinden diske yazılır; kapatırken bekleyen değişiklikler kaydedilir. | çekirdek | bitti (01: yazıp 500 ms beklemeden kapatınca bile not duruyor; her test kapatıp açınca veriyi kontrol ediyor) |
| 21 | PDF olarak dışa aktarma | Notun bütün sayfaları (yazı, çizim, resim, şablon) PDF dosyasına yazılır. | çekirdek | bitti (08: 2 sayfalı not PDF'e yazıldı, dosya %PDF ile başlıyor, pdf-lib ile 2 sayfa okundu) |
| 22 | Resim olarak dışa aktarma | Notun sayfaları alt alta tek bir PNG resmine yazılır. | çekirdek | bitti (08: PNG'de metin, kalem çizgisi, resim ve fosforlu kalem görünüyor; boş bölge boş) |
| 23 | Yedek alma ve geri yükleme | Bütün notlar, klasörler ve ekler tek bir yedek dosyasına yazılır; geri yüklerken mevcut notlar silinmez, yedektekiler eklenir. | çekirdek | bitti (09: yedek dosyası alındı, boş veri klasörüne geri yüklendi; not, klasör, etiket ve resim geri geldi; ikinci yükleme üzerine yazmadı, kopya ekledi; bozuk dosyada anlaşılır hata) |
| 24 | Koyu tema | Açık/koyu tema düğmesi; seçim hatırlanır. | çekirdek | bitti (09: koyu tema açıldı, siyah mürekkep açık renkte gösterildi, kapatıp açınca hatırlandı) |
| 25 | Türkçe arayüz, internet ve hesap yok | Bütün yazılar Türkçe; program internete bağlanmaz, hesap istemez. | çekirdek | bitti (09: dış adrese istek engelli; sayfa Node'a erişemiyor; arayüzde İngilizce yazı kalmadı; 01: yazım denetimi sözlüğü indirmesi kapatıldı) |
| 26 | Samsung hesabıyla bulut eşitleme | Notlar Samsung Cloud ile eşitlenir. | sonraya | yapılamaz (kullanıcı internet ve hesap istemiyor; yerine yedek dosyası var) |
| 27 | Galaxy AI (Note Assist, özet, el yazısını metne çevirme) | Yapay zekayla özetleme ve düzenleme. | sonraya | yapılamaz (Samsung'un özel yapay zeka modeli ve internet gerektirir) |
| 28 | Word / PowerPoint olarak dışa aktarma | Notu .docx / .pptx olarak paylaşma. | sonraya | istenmedi (PDF ve resim yeterli görüldü) |
| 29 | Not kilitleme | Notu şifreyle kilitleme (Samsung'da hesap gerektirir). | sonraya | istenmedi |
| 30 | Ortak düzenleme | Notu başkalarıyla birlikte düzenleme. | sonraya | yapılamaz (sunucu ve hesap gerektirir) |

Öncelik: çekirdek (bu olmadan o uygulama olmaz) / ek (kullanıcının istediği) / ikincil / sonraya
Durum: yapılacak / yapılıyor / bitti (nasıl denendi) / yapılamaz (neden)

Ek özellik istenmedi.

Testler `kaynak/testler/` içinde (01-10 numaralı dosyalar); "01:" gibi numaralar hangi testte denendiğini gösterir.
Ayrıca `testler/paket-acilis.js` derlenmiş programı açıp not yazar, kapatır, yeniden açar.
Bütün testler hem Linux'ta (bulut) hem gerçek Windows'ta (GitHub Actions, windows-latest) 14/14 geçti;
Windows'ta derlenen program ve tek dosyalık `.exe` de açılıp denendi.
