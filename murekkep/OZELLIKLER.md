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
| 1 | Basınca duyarlı kalem | Kalem (ya da fare) ile sayfaya yazılır; kalemin bastırma gücü çizginin kalınlığını değiştirir. | çekirdek | yapılacak |
| 2 | Fosforlu kalem | Yarı saydam, kalın çizgiyle yazının üstünü boyar. | çekirdek | yapılacak |
| 3 | Silgi | Dokunduğu çizgiyi bütünüyle siler (çizgi silgisi) ya da yalnız dokunduğu kısmı siler (alan silgisi). | çekirdek | yapılacak |
| 4 | Seçim aracı (kement) | Çizilen alanın içindeki yazıları/resimleri seçer; seçim taşınır, köşesinden boyutlandırılır, rengi değiştirilir, silinir. | çekirdek | yapılacak |
| 5 | Geri al / yinele | Son değişiklikler düğmeyle ya da Ctrl+Z / Ctrl+Y ile geri alınır ve yinelenir. | çekirdek | yapılacak |
| 6 | Klavyeyle biçimli metin | Kalın, italik, altı çizili, üstü çizili, boyut, renk, vurgu, madde ve numaralı liste. | çekirdek | yapılacak |
| 7 | Yapılacaklar listesi | Metin içinde işaret kutulu liste; kutuya tıklayınca işaretlenir ve üstü çizilir. | çekirdek | yapılacak |
| 8 | Resim ekleme | Bilgisayardan resim seçilip sayfaya konur; seçim aracıyla taşınır ve boyutlandırılır. | çekirdek | yapılacak |
| 9 | PDF açıp üzerine yazma | PDF dosyası yeni bir not olarak açılır; her sayfasının üstüne kalemle yazılır, metin eklenir. | çekirdek | yapılacak |
| 10 | Ses kaydı ekleme | Mikrofondan ses kaydedilip nota eklenir; not içinde dinlenir, silinir. | çekirdek | yapılacak |
| 11 | Sayfa şablonları | Çizgili, kareli, noktalı ve boş sayfa arasında seçim. | çekirdek | yapılacak |
| 12 | Çok sayfalı notlar | Nota sayfa eklenir, sayfa silinir; sayfalar alt alta kaydırılır. | çekirdek | yapılacak |
| 13 | Yakınlaştırma | %50 - %300 arası yakınlaştırma; düğmelerle ya da Ctrl + fare tekerleğiyle. | çekirdek | yapılacak |
| 14 | Klasörler | Klasör oluşturma, adını değiştirme, silme, notu klasöre taşıma, klasöre göre listeleme. | çekirdek | yapılacak |
| 15 | Etiketler | Nota etiket eklenir/çıkarılır; kenar çubuğunda etikete tıklayınca o etiketli notlar listelenir. | çekirdek | yapılacak |
| 16 | Favoriler | Yıldızla notu favoriye alma, Favoriler listesi. | çekirdek | yapılacak |
| 17 | Arama | Başlık, metin ve etiketlerde arama. | çekirdek | yapılacak |
| 18 | Sıralama | Son değiştirilen, oluşturulma tarihi ya da başlığa göre sıralama. | çekirdek | yapılacak |
| 19 | Çöp kutusu ve geri getirme | Silinen not çöp kutusuna gider, geri getirilir ya da onayla kalıcı silinir; 30 gün sonra kendiliğinden silinir (tahmin: Samsung'da da 30 gün). | çekirdek | yapılacak |
| 20 | Otomatik kayıt | Her değişiklik kısa süre içinde kendiliğinden diske yazılır; kapatırken bekleyen değişiklikler kaydedilir. | çekirdek | yapılacak |
| 21 | PDF olarak dışa aktarma | Notun bütün sayfaları (yazı, çizim, resim, şablon) PDF dosyasına yazılır. | çekirdek | yapılacak |
| 22 | Resim olarak dışa aktarma | Notun sayfaları alt alta tek bir PNG resmine yazılır. | çekirdek | yapılacak |
| 23 | Yedek alma ve geri yükleme | Bütün notlar, klasörler ve ekler tek bir yedek dosyasına yazılır; geri yüklerken mevcut notlar silinmez, yedektekiler eklenir. | çekirdek | yapılacak |
| 24 | Koyu tema | Açık/koyu tema düğmesi; seçim hatırlanır. | çekirdek | yapılacak |
| 25 | Türkçe arayüz, internet ve hesap yok | Bütün yazılar Türkçe; program internete bağlanmaz, hesap istemez. | çekirdek | yapılacak |
| 26 | Samsung hesabıyla bulut eşitleme | Notlar Samsung Cloud ile eşitlenir. | sonraya | yapılamaz (kullanıcı internet ve hesap istemiyor; yerine yedek dosyası var) |
| 27 | Galaxy AI (Note Assist, özet, el yazısını metne çevirme) | Yapay zekayla özetleme ve düzenleme. | sonraya | yapılamaz (Samsung'un özel yapay zeka modeli ve internet gerektirir) |
| 28 | Word / PowerPoint olarak dışa aktarma | Notu .docx / .pptx olarak paylaşma. | sonraya | istenmedi (PDF ve resim yeterli görüldü) |
| 29 | Not kilitleme | Notu şifreyle kilitleme (Samsung'da hesap gerektirir). | sonraya | istenmedi |
| 30 | Ortak düzenleme | Notu başkalarıyla birlikte düzenleme. | sonraya | yapılamaz (sunucu ve hesap gerektirir) |

Öncelik: çekirdek (bu olmadan o uygulama olmaz) / ek (kullanıcının istediği) / ikincil / sonraya
Durum: yapılacak / yapılıyor / bitti (nasıl denendi) / yapılamaz (neden)

Ek özellik istenmedi.
