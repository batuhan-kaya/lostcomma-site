# Görsel listesi

Sitede gerçek görsel (fotoğraf · ekran görüntüsü · video) gelmesi gereken her yer burada. Her aşamada güncellenir. Proje sonunda Batuhan'a bu liste teslim edilir.

Görsel hattı 3. aşamada kuruldu: her görsel sunucuda AVIF ve WebP'ye çevrilir ve 320 · 640 · 960 · 1280 · 1920 · 2560 px genişliklerinde servis edilir (asla büyütülmez). Bu yüzden teslim edilen dosya büyük ve kaliteli olmalı: en az aşağıdaki boyutun iki katı. Kamera ve konum bilgisi otomatik silinir · yan yatmış fotoğraflar düzeltilir.

## Nasıl teslim edilir

- Fotoğraf ve ekran görüntüsü: JPEG · PNG · WebP · AVIF · HEIC (iPhone) · TIFF. SVG kabul edilmez (logo ve ikonlar ayrı yoldan gelir · B9).
- Her görsel için iki kısa açıklama (alt metin): Türkçe ve İngilizce · virgülsüz. Görme engelli ziyaretçiler ekran okuyucuda bunu duyar.
- Dosya adı önemli değil · hangi yere gittiğini bu listedeki numarayla söylemen yeterli (A1 · No. 014 gibi).
- Panel gelene kadar (11. aşama) görselleri ben eklerim: `npm run media -- cover 14 dosya.jpg --alt-tr "…" --alt-en "…"`.
- Hizmetler çerçevesindeki ürün maketlerinin fotoğrafları (A3 · A4) panelden değil koddan gelir: `npm run mock -- <ad> <dosya>` fotoğrafı yuvasına göre kırpar ve `src/images/<ad>.webp` yazar (commit edilir · build içerik özetiyle kopyalar). `npm run mock -- list` hangi yuvaların dolu olduğunu gösterir. Yuvalar `src/server/pages/home/pictures.ts` içinde. Alt metin gerekmez: maketler ekran okuyucudan gizli.
- Video (A6 ve hareket işleri): hazır dosya olarak teslim edilir (karar · 8. aşama). Sunucu dosyayı yeniden kodlamaz, sadece kontrol eder ve sunar. Nasıl hazırlanacağı aşağıda: **Döngü videoları nasıl hazırlanır**.

Durum sütunu: **Hazır** = yer görsel almaya hazır · görsel gelene kadar çizim duruyor · **CSS** = şu an kodla çizilmiş bir illüstrasyon duruyor ve görseli alacak kod henüz yok · **Boş** = henüz yer tutucu · **Gerekmez** = kodla yapılan ve öyle kalacak bir şey.

## Üretilen görseller (17i)

A1 · A3 · A4'teki 20 görsel yapay zekâ ile (GPT · Batuhan'ın ChatGPT hesabı) kurgusal markalar için üretildi. Kurallar: tek gerçek nesne · tek güçlü renk · sol üstten gelen sert ve net ışık · yan boşluklar kırpma için temiz · görünen yazıda virgül yok. Pocket kapağındaki ekran sitedeki uygulamanın kendisi. **Gerçek müşteri işi · ekip portresi (E1) ve müşteri alıntısı için yapay görsel kullanılmaz.**

Panodaki çerçevelerin şekli farklı (yatay ve dikey). Kapak çerçeveye göre kırpılır ve açılan kartta 3:2 görünür: önemli kısım ortada kalsın.

## Ana sayfa (2. aşama)

| # | Yer | Ne lazım | Oran · teslim boyutu | Durum |
|---|---|---|---|---|
| A1 | Pano · 7 proje kapağı + Lab | Panodaki her proje için bir kapak (ekran görüntüsü · ürün fotoğrafı · afiş) · Lab çerçevesi kodla çizili kalabilir | 520×340 → 1040×680 · 300×400 → 600×800 · 340×440 → 680×880 · 460×300 → 920×600 · 540×340 → 1080×680 · 320×420 → 640×840 · 420×300 → 840×600 | **Var** (17i): yedi örnek projenin kapağı `src/covers/` içinde · GPT ile üretildi · 1672×941 · örnek içerikle gelir (`npm run media -- samples`) · gerçek proje gelince panelden kendi kapağıyla değişir · Lab kodla çizili kalır |
| A2 | Pano · açılan proje kartı | A1 ile aynı kapak (ayrıca gerekmez) | 3:2 · 1200×800 | Var (A1 ile aynı) |
| A3 | Hizmetler çerçevesi · Web sitesi (Lodos yelken kulübü) | Beş fotoğraf: `web-hero` (Boğaz'da gün batımında yelkenli · sol taraf sakin) · `web-j70` · `web-laser` · `web-cruiser` (filo kartları) · `web-skipper` (kaptan Defne Arslan portresi) | hero 16:9 en az 2400×1350 · filo 3:2 en az 1500×1000 · portre 1:1 en az 800×800 | **Var** (17i): beş fotoğraf GPT ile üretildi · üst gökyüzü menü için koyu · tekne çubuğun üstünde · kurgusal kulüp |
| A4 | Hizmetler çerçevesi · Uygulama (Pocket cüzdan) | Sekiz portre: `app-deniz` (hesap sahibi) · `app-ece` · `app-mert` · `app-zeynep` · `app-can` · `app-ada` · `app-berk` · `app-cem` | 1:1 en az 800×800 · aynı ışık ve arka plan | **Var** (17i): sekiz portre GPT ile üretildi · aynı ışık ve fon · gerçek kişiler değil |
| A5 | Hizmetler çerçevesi · Kimlik (Clay) | Marka panosu: işaret · ambalaj · yazı · renk ve baskı (`id-board`) | 1:1 · 1254×1254 geldi | Var: Batuhan'ın gönderdiği pano (16e) · seçim çerçevesi üzerinden geçer |
| A6 | Hizmetler çerçevesi · Hareket | D5'teki döngülerden en yenisi otomatik oynar (ayrıca gerekmez) | Ortadaki geniş şerit görünür: önemli kısım ortada kalsın | Hazır: döngüsü olan bir hareket projesi yoksa çizim kalır |
| A7 | Süreç · Katman katman · Yayın kâğıdı | Örnek projenin (fonra · ses ve hareket stüdyosu) canlı ana sayfası (`ly-launch`) · aynı görsel Geliştirme önizlemesinde ve Planla'daki ruh hali kartında da görünür | 16:9 · 1920×1080 geldi · 1280×720 olarak kırpıldı | Var: Batuhan'ın gönderdiği görsel (16h) · alt başlıktaki virgül silindi (marka kuralı) · diğer dört kâğıt çizim |

## İşler ve vaka sayfaları (4. aşama)

Her projenin kapağı tek bir görsel: ana sayfa panosu · İşler önizlemesi · tuval görünümü · vaka sayfasının hero'su aynı kapağı kullanır ve her yerde kendi şekline göre kırpar. Bu yüzden kapak geniş olsun ve önemli kısım ortada dursun.

| # | Yer | Ne lazım | Oran · teslim boyutu | Durum |
|---|---|---|---|---|
| C1 | Proje kapağı (her proje) | Projenin en iyi tek görseli | 16:9 ya da daha geniş · en az 2720×1120 | Örnek projelerin yedisinde var (A1 ile aynı dosya: 1672 px · en az 2720 px isteyen gerçek projeler için yeterli değil) · kalan yedi örnek proje çizimini gösterir |
| C2 | Vaka · sürüm geçmişi | Her sürüm için bir ekran: eskiz fotoğrafı · tel çerçeve · tasarım · kodlanmış hal · yayın · uygulama | 16:10 · 1800×1125 | Hazır: görseli olmayan sürüm kapağı gösterir (örnek projede çizili site) |
| C3 | Vaka · detaylar | Yakın plan detaylar (bileşen · ikon · ambalaj · hareket karesi) | Kare ya da 2:1 · 1000×1000 veya 1800×900 | Hazır (görsel karosu) |
| C4 | Vaka · alıntı ve sonuçlar | Müşteriden bir cümle · gerçek sayılar | Metin | Yer tutucu ([X] · [İsim]) |

Renk paleti ve yazı karoları görsel istemez: renk kodları ve font adı yeter.

## Hizmetler ve hizmet detayları (5. aşama)

Bu sayfalardaki etkileşimli parçaların çoğu kodla çiziliyor ve öyle kalacak. Gerçek görsel isteyen yerler:

| # | Yer | Ne lazım | Oran · teslim boyutu | Durum |
|---|---|---|---|---|
| D1 | Hizmetler · çizim tahtası ve dört araç kartı | Görsel gerekmez | | Gerekmez |
| D2 | Web siteleri · yeniden boyutlanan çerçeve | Çerçevedeki site kurgusal bir seramik atölyesi ("kil"). İsteğe bağlı: kase fotoğrafları (1 büyük + 4 ürün) koyarsak çizimlerin yerine geçer | Büyük 5:4 · 1400×1120 · ürünler kare · 800×800 | CSS (çizili kaseler) |
| D3 | Uygulamalar · başparmak alanı | Telefondaki vapur saatleri kodla çiziliyor | | Gerekmez |
| D4 | Kimlik · favicon'dan reklam panosuna | Kurgusal "fırın" markası SVG ile çiziliyor. İsteğe bağlı: gerçek bir müşterinin logosuyla değiştirilebilir (SVG · altı boyut için sürümleri) | SVG | Gerekmez |
| D5 | Hareket · makara | Hareket projelerinden sessiz döngü videoları (her proje için bir tane) + poster karesi | 16:10 · 1280×800 · 6 ile 12 sn · MP4 (+ WebM) | Hazır: `npm run media -- loop <proje no> dosya.mp4 --webm dosya.webm --poster ilk-kare.jpg` · döngüsü olmayan proje çizimini gösterir |
| D6 | Web · Uygulama · Kimlik · "yaptığımız işler" | C1 ile aynı kapak (ayrıca gerekmez) | 16:10'a kırpılır | Hazır |

Fiyatlar görsel değil ama hâlâ yer tutucu: her hizmet sayfasında üç şekil · hizmetler sayfasında dört "başlangıç fiyatı" ([FİYAT] · [PRICE]).

## Süreç ve Stüdyo (6. aşama)

| # | Yer | Ne lazım | Oran · teslim boyutu | Durum |
|---|---|---|---|---|
| E1 | Stüdyo · ekip kartları | Üç portre (tasarım · kod · hareket). Aynı ışık ve aynı fon · omuz hizasından · doğal | 4:3 · 1200×900 | Hazır: portre gelene kadar kartta imleç çizimi duruyor · `npm run media -- portrait design dosya.jpg --alt-tr "…" --alt-en "…"` |
| E2 | Süreç · kurgu masasındaki ekran | Yedi hafta sahnesi kodla çiziliyor | | Gerekmez |
| E3 | Stüdyo · İstanbul haritası ve vapur | SVG ile çiziliyor · vapur İstanbul saatine göre geçiyor | | Gerekmez |

Görsel olmayan yer tutucular: ekip adları ve rolleri ([Name] · veritabanında) · stüdyo adresi ([ADRES]) · yayın sonrası iki planın fiyatı ([FİYAT]).

## Notes ve Not (7. aşama)

| # | Yer | Ne lazım | Oran · teslim boyutu | Durum |
|---|---|---|---|---|
| F1 | Notes · son notun dosya kartı | Notun kendi metninden çizilen küçük harita | | Gerekmez |
| F2 | Not · yay oyun alanı ve şekil | Kodla çiziliyor | | Gerekmez |
| F3 | Paylaşım görselleri (OG) · bütün sayfalar | Sunucu kendi fontlarımızla çiziyor | 1200×630 | Hazır · görsel gerekmez |
| F4 | Not içi görseller | Panel (11. aşama) gelince yazının içine görsel eklenebilecek | 16:10 · 1600×1000 | Şimdilik kapalı |

Örnek notların metinleri bu sitenin gerçekte nasıl yapıldığını anlatıyor ama yer tutucu: panel gelince kendi notlarınla değiştirilecek. Yazar adları hâlâ [Name].

## Lab (8. aşama)

| # | Yer | Ne lazım | Oran · teslim boyutu | Durum |
|---|---|---|---|---|
| G1 | Lab · virgül alanı ve altı deney | Hepsi tarayıcıda kodla çiziliyor | | Gerekmez |

## Başla (9. aşama)

| # | Yer | Ne lazım | Oran · teslim boyutu | Durum |
|---|---|---|---|---|
| H1 | Başla · iki saat · cetvel · saatler · bilet | Hepsi kodla çiziliyor | | Gerekmez |
| H2 | Başla · "Ziyaret" kartı | İsteğe bağlı: stüdyonun kapısı ya da masası. Şimdilik kart Stüdyo sayfasındaki haritaya gidiyor | 4:3 · 1200×900 | İsteğe bağlı |

Görsel olmayan yer tutucular: telefon numarası ([+90 telefon] · `src/server/content/start.ts`) · görüşme bağlantısı (`MEET_URL` boşsa bağlantıyı bir gün önce elle gönderiyoruz) · e-posta ayarları (`MAIL_URL` · boşsa mesajlar outbox tablosunda bekler).

## 404 (10. aşama)

| # | Yer | Ne lazım | Oran · teslim boyutu | Durum |
|---|---|---|---|---|
| I1 | 404 · site haritası ve kayıp virgül | Kodla çiziliyor | | Gerekmez |

## Panel (11. aşama)

Panel görsel istemiyor. Görseller artık panelden yükleniyor: **Görseller** sayfasına sürükle bırak · alt metni iki dilde yaz · sonra işin formunda kapak olarak seç. Portreler **Ekip** sayfasından · döngüler **Görseller → Döngü videoları** bölümünden.

## Döngü videoları nasıl hazırlanır (D5 · A6)

Her hareket projesi için bir döngü: sessiz · kendi içinde dönen · 6 ile 12 saniye. Sayfada ses olmadan ve ekrandayken oynar. Azaltılmış hareket isteyen ziyaretçi önce posteri görür.

1. **Kurgu:** son kare ilk kareye yumuşakça bağlansın (döngü dikiş yeri belli olmasın). Önemli kısım ortada dursun: ana sayfadaki çerçeve videonun ortasındaki geniş şeridi gösterir.
2. **MP4 (zorunlu):** 1280×800 (16:10) · H.264 · 24 ya da 30 kare · ses kanalı yok · yaklaşık 2–2.5 Mbps · "web için optimize" (fast start) açık. Hedef: 3 MB altı.
3. **WebM (isteğe bağlı ama önerilir):** aynı boyut · VP9 · ses yok. Genelde MP4'ten küçük olur ve destekleyen tarayıcı onu seçer. Hedef: 3 MB altı.
4. **Poster:** videonun ilk karesi · aynı oranda · 2560×1600 (en az 1280×800) · JPEG ya da PNG.
5. **Alt metin:** Türkçe ve İngilizce birer cümle · virgülsüz. Ne hareket ettiğini anlatsın.

Ücretsiz yol: HandBrake. MP4 için "H.264" ve "Web Optimized" işaretli · ses sekmesinde parçayı kaldır. WebM için kapsayıcıyı WebM ve kodlayıcıyı VP9 seç. Komut satırı tercih edilirse:

```
ffmpeg -i kurgu.mov -vf scale=1280:800 -c:v libx264 -profile:v high -pix_fmt yuv420p -b:v 2.2M -movflags +faststart -an dongu.mp4
ffmpeg -i kurgu.mov -vf scale=1280:800 -c:v libvpx-vp9 -b:v 1.6M -an dongu.webm
ffmpeg -i kurgu.mov -frames:v 1 -vf scale=2560:1600 poster.png
```

Teslim: üç dosyayı ve iki alt metni gönder. Ekleme komutu dosyaları kontrol eder ve düzeltilmesi gereken bir şey varsa söyler: ses kanalı var · fast start kapalı · dosya 3 MB'den büyük · süre 6–12 sn dışında · posterin oranı videoyla aynı değil. 20 MB üstü ya da H.264 olmayan MP4 kabul edilmez.

## Sonraki aşamalarda gelecekler (taslaklardan)

| # | Sayfa | Ne lazım | Not |
|---|---|---|---|
| B8 | Araçlar | Donanım fotoğrafları (bilgisayar · kulaklık · monitör) | İsteğe bağlı |
| B9 | Marka | Son logo · favicon · apple-touch-icon (180) · PWA ikonları (192 · 512) | Şu an geçici imleç ikonu |
