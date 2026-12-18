# Mürekkep Not

Kalemle el yazısı, klavyeyle metin, resim, PDF ve ses kaydını tek notta toplayan Windows not uygulaması.
Samsung Notes'un yaptığı işi örnek alır; adı, logosu, renkleri ve görünüşü kendisinindir.
**İnternete bağlanmaz, hesap istemez; bütün notlar bilgisayarınızda kalır.**

## Nasıl açılır
- `MurekkepNot-1.0.0-portable.exe` dosyasına çift tıklayın. Kurulum gerekmez; dosyayı istediğiniz klasöre koyabilirsiniz.
- Program imzasız olduğu için Windows ilk açılışta **"Windows bilgisayarınızı korudu"** uyarısı verebilir.
  **"Ek bilgi"** yazısına, sonra **"Yine de çalıştır"** düğmesine basın. Bu uyarı bir kez çıkar.
- Tek dosyalık program her açılışta kendini geçici klasöre açar; bu yüzden ilk açılış birkaç saniye sürebilir.

## Nasıl kullanılır
**Not oluşturma:** Sol üstteki **＋ Yeni not** (ya da Ctrl+N). Başlığı en üste yazın.

**Araçlar** (not açıkken üstteki çubuk; parantezde klavye kısayolu):
| Araç | Ne yapar |
|---|---|
| **Aa Metin** (T) | Klavyeyle yazma. Açılan ikinci çubukta: Kalın, İtalik, Altı çizili, Üstü çizili, yazı boyutu, yazı rengi, vurgu rengi, madde ve numaralı liste, **☑ Yapılacak** listesi, biçimi temizle. Yapılacaklar listesinde kutuya tıklayınca madde işaretlenir ve üstü çizilir. |
| **✎ Kalem** (P) | El yazısı. Basınca duyarlı kalemle (dokunmatik kalem / çizim tableti) bastırdıkça çizgi kalınlaşır. Renk ve kalınlık seçilebilir. |
| **▬ Fosforlu** (H) | Yarı saydam vurgulama kalemi. |
| **⌫ Silgi** (E) | *Çizgi silgisi* dokunduğu çizgiyi bütünüyle siler; *Alan silgisi* yalnız dokunduğu yeri siler. Kalemin arka ucu (silgi düğmesi) da siler. |
| **⬚ Seçim** (S) | Yazıların çevresine bir alan çizin: içindekiler seçilir. Seçimi sürükleyip taşıyın, köşesindeki kareden büyütüp küçültün, paletten bir renge basıp rengini değiştirin, **Çoğalt** ya da **Sil** (Delete tuşu). Resme tıklamak onu doğrudan seçer. |
| ↶ ↷ | Geri al (Ctrl+Z) / Yinele (Ctrl+Y). |
| 🖼 | Resim ekle (PNG, JPG, GIF, WEBP, BMP). |
| 🎙 | Ses kaydını başlatır; tekrar basınca durur ve kayıt notun üstündeki şeride eklenir. Oradan dinlenir, adı değiştirilir, silinir. |
| Çizgili / Kareli / Noktalı / Boş | Sayfa şablonu. |
| ＋ Sayfa | Nota yeni sayfa ekler. Sayfayı silmek için farenin sayfanın üstüne gelince sağda çıkan × düğmesi. |
| − 100% ＋ | Yakınlaştırma (%50 - %300). Ctrl + fare tekerleği de olur; yüzdeye tıklamak %100'e döndürür. |

**PDF üzerine yazma:** Sol üstteki **PDF aç** ile bir PDF seçin. PDF yeni bir not olarak açılır; her sayfasının üstüne
kalemle yazabilir, metin ekleyebilirsiniz. Asıl PDF dosyanız değişmez.

**Düzenleme:** Sol kenarda *Tüm notlar*, *Favoriler*, *Çöp kutusu*, *Klasörler* (＋ ile yeni klasör; klasörün üstüne
gelince ✎ ad değiştirir, ✕ siler — klasör silinince içindeki notlar silinmez) ve *Etiketler*. Notun klasörü, etiketleri
(+ etiket kutusuna yazıp Enter) ve favori yıldızı başlığın yanındadır. Arama kutusu başlıkta, yazıda, etikette ve klasör
adında arar (Ctrl+F). Sıralama: son değiştirilen, oluşturulma tarihi, başlık.

**Silme ve geri getirme:** Notun ⋯ menüsünden **Notu çöp kutusuna taşı**. Çöp kutusundan **Geri getir** ya da
**Kalıcı sil** (onay sorulur). Çöp kutusundaki notlar 30 gün sonra kendiliğinden kalıcı silinir.

**Kayıt:** Ayrıca kaydetmeniz gerekmez; her değişiklik yarım saniye içinde kendiliğinden diske yazılır (sağ üstte
"✓ Kaydedildi"). Program kapatılırken bekleyen değişiklikler de yazılır.

**Dışa aktarma:** ⋯ menüsünden **PDF olarak** ya da **Resim (PNG) olarak**. Notun bütün sayfaları (yazı, çizim, resim,
şablon) dosyaya yazılır; resimde sayfalar alt alta tek resim olur. Dışa aktarma her zaman açık temada yapılır.

**Yedek:** Sol alttaki **Yedek al** bütün notları, klasörleri, resimleri, PDF'leri ve ses kayıtlarını tek bir
`.mnyedek` dosyasına yazar. **Geri yükle** bu dosyadaki notları mevcut notlarınıza **ekler**; hiçbir notu silmez ya da
üzerine yazmaz (aynı not zaten varsa kopyası eklenir). Başka bir bilgisayara taşımak için de bunu kullanın.

**Koyu tema:** Sol alttaki **☾ Koyu tema** / **☀ Açık tema**. Seçim hatırlanır.

## Veriler nerede durur
`%APPDATA%\Murekkep Not\veri\` klasöründe:
- `notlar\` — her not bir `.json` dosyası,
- `ekler\` — notlara eklenen resimler, PDF'ler ve ses kayıtları,
- `ayarlar.json` — klasörler, tema, sıralama.

Program internete hiçbir şey göndermez (dış adreslere istekler programın içinde engellidir) ve hesap istemez.

## Bilinen sınırlar
- Samsung hesabıyla bulut eşitleme, yapay zeka özetleri ve el yazısını metne çevirme yoktur (internet ve özel yapay zeka
  modeli gerektirir). Bilgisayarlar arasında taşımak için yedek dosyasını kullanın.
- El yazısı aramada bulunmaz; arama başlık, klavyeyle yazılan metin, etiket ve klasör adında yapılır.
- PDF ve resim dışa aktarmada sayfalar resim olarak yazılır (PDF'teki yazı seçilemez).
- Word / PowerPoint olarak dışa aktarma ve not kilitleme yoktur.
- Ses kayıtları `.webm` biçimindedir.
- Program imzasızdır (yukarıdaki Windows uyarısına bakın).

## Geliştirici için
Kod `kaynak/` klasöründe (Electron). Gerekenler: Node.js 22.
```
cd kaynak
npm ci
npm start            # programı aç
npm test             # bütün testler (Linux'ta: xvfb-run -a npm test)
npm run dist         # Windows .exe -> ../dagitim/
```
GitHub'a gönderildiğinde `.github/workflows/windows-exe.yml` gerçek bir Windows makinesinde testleri çalıştırır,
`.exe`'yi derler, açıp dener ve indirilebilir dosya olarak koyar.
