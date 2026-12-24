# Vira POS – Online Sipariş Köprüsü (Chrome Eklentisi)

Trendyol Go Yemek (`partner.tgoyemek.com`) satıcı panelinden siparişleri yakalar, her halükarda PocketBase `online_orders` koleksiyonuna yedekler ve açık olan Vira POS sekmesine adisyon olarak aktarır.

## 1. PocketBase koleksiyonunu oluşturma (tek seferlik)

Proje kök dizininde migration komutunu çalıştırın:

```bash
pnpm pb:migrate
```

Bu komut `online_orders` koleksiyonunu (ham sipariş metni, opsiyonlar, eşleşmeyen ürün adları ve benzersiz `external_id` indeksiyle) oluşturur.

## 2. Müşterinin POS bilgisayarına kurulum (Chrome Web Store olmadan)

1. `chrome-extension/` klasörünü POS bilgisayarında sabit bir konuma kopyalayın (ör. `C:\vira-pos-extension`).
2. Chrome'da `chrome://extensions` adresini açın.
3. Sağ üstteki **Geliştirici modu (Developer mode)** anahtarını açın.
4. **Paketlenmemiş öğe yükle (Load unpacked)** düğmesine tıklayıp `C:\vira-pos-extension` klasörünü seçin.
5. Daha önce kurulu olan Tampermonkey script'ini **devre dışı bırakın veya silin** (aynı sipariş iki kez gönderilmesin).

## 3. İlk bağlantı ayarları

1. Aynı tarayıcıda **Vira POS** sekmesini açıp giriş yapın.
   - Eklenti, PocketBase oturum bilgisini ve seçili restoranı POS'tan otomatik alır.
   - POS özel bir domain üzerinde çalışıyorsa eklenti ikonuna tıklayın → **Ayarlar & Bağlantı** → **Bu Sekmeyi POS Yap** butonuna basın.
2. **Trendyol Go Yemek** (`partner.tgoyemek.com`) sekmesini açın (zaten açıksa bir kez yenileyin).
3. Test için bir sipariş detayı açıkken eklenti popup'ındaki **Aktif Sekmeden Yakala** butonuna basabilir ya da doğrudan **Etiketi Yazdır**'a tıklayabilirsiniz.

## Özellikler

- **Hiçbir sipariş kaybolmaz:** Ürün satırları okunamasa bile siparişin ham metni (`raw_text`), URL'si ve opsiyonları PocketBase'e kaydedilir; yerel kuyrukta hata/beklemede kalan kayıtlar asla silinmez.
- **Opsiyon ve menü eşleştirme desteği:** Ürünün altındaki opsiyon satırları (`options`) ve POS menüsünde bulunamayan ürün adları (`unmatched_items`) PocketBase'de saklanır.
- **Otomatik yeniden deneme:** İnternet kopması veya POS sekmesinin kapalı olması durumunda eklenti her 1 dakikada bir bekleyen siparişleri otomatik tekrar gönderir.
- **Manuel yedek:** Popup altındaki **JSON İndir (Yedek)** butonuyla yakalanan tüm siparişleri JSON olarak indirebilirsiniz.

## Güncelleme

Eklenti dosyalarını güncellediğinizde POS bilgisayarındaki klasördeki dosyaları değiştirip `chrome://extensions` ekranındaki yenile (↻) ikonuna basın.
