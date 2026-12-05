# MeshImmune

**Telefonlardan oluşan yerel bir "bağışıklık ağı."** Biri belirtilerini paylaştığında, etrafındaki telefonlar internet ya da sunucu olmadan, Bluetooth üzerinden anında uyarılır ve risk seviyesine göre önlem önerisi alır.

*A local "immune network" made of phones. When someone shares symptoms, nearby phones are warned instantly over Bluetooth, with no internet and no server, and get advice matched to their risk.*

> MeshImmune tıbbi tanı koymaz. Acil durumda 112'yi arayın.

## Nasıl çalışır

```
 [Ayşe] --BLE--> [Ben] --BLE--> [Can] --BLE--> [Deniz] --BLE--> [Ece]
  bildirir      doğrudan       1 adım         2 adım          3 adım   (TTL biter)
```

1. Her telefon sürekli Bluetooth Low Energy ile çevresini dinler (bağlantı ya da eşleştirme yok).
2. Biri belirti bildirdiğinde 18 baytlık anonim bir uyarı yayınlanır.
3. Uyarıyı duyan her telefon onu bir adım eksik TTL ile yeniden yayınlar (gossip / flooding). Aynı uyarı ikinci kez işlenmez.
4. Uyarı en fazla 4 adım yayılır ve 24 saat sonra geçersiz olur.
5. Alıcı; belirtilerin şiddeti, adım sayısı ve sinyal gücünden tahmini mesafeye göre **düşük / orta / yüksek** risk hesaplar ve bildirim gösterir.

## Gizlilik

- Hesap, telefon numarası, konum, sunucu **yok**.
- Kimlik: her 15 dakikada değişen rastgele 32 bitlik sayı.
- Bildirim sıklığı sınırlı (30 dakikada bir) — spam ve panik yayılmasını azaltır.
- Geçmiş yalnızca cihazda (AsyncStorage) tutulur, tek dokunuşla silinir.

## Protokol

Tek bir eski tip BLE reklamına sığan sabit 18 baytlık çerçeve (`src/core/protocol.ts`):

| Bayt | Alan | Açıklama |
|---|---|---|
| 0 | version | 1 |
| 1 | type | 1 = uyarı, 2 = iyileşti |
| 2 | ttl | kalan adım |
| 3–6 | id | tekrarları elemek için rastgele |
| 7–10 | origin | dönen anonim kimlik |
| 11 | severity | 0–3 |
| 12–13 | symptoms | belirti bit maskesi |
| 14–17 | createdMin | Unix dakikası |

Veri, üretici verisi (manufacturer data) alanında `0xFFFF` (test) şirket kimliği ile taşınır.

## Proje yapısı

```
App.tsx                      sekmeler ve kabuk
src/core/protocol.ts         çerçeve kodlama, belirtiler, şiddet
src/core/mesh.ts             gossip motoru: TTL, tekrar eleme, hız sınırı, kimlik döndürme
src/core/risk.ts             mesafe tahmini ve risk değerlendirmesi
src/transport/BleTransport.ts         gerçek Bluetooth (tarama + reklam)
src/transport/SimulatedTransport.ts   demo modu
src/state/MeshContext.tsx    durum, bildirimler, kalıcılık
src/screens/*                Ağ, Bildir, Uyarılar, Ayarlar ekranları
tests/core.test.ts           çekirdek testleri (Node test runner)
```

Çekirdek (`src/core`) platformdan bağımsızdır; React Native olmadan test edilir.

## Çalıştırma

Gereken: Node 22+, Android Studio (Android için) veya Xcode (iOS için).

```bash
npm install
npm test                 # çekirdek testleri
npx expo prebuild
npx expo run:android     # gerçek cihaz önerilir; emülatörde Bluetooth yoktur
```

Bluetooth ağı için en az iki gerçek Android telefon gerekir. Tek cihazda ya da emülatörde **Ayarlar → Demo** modu çevredeki telefonları simüle eder.

## Bilinen sınırlar

- **iOS** uygulamaların üretici verisi yayınlamasına izin vermez: iPhone uyarı alır ama aktaramaz. Android hem alır hem aktarır.
- `react-native-ble-advertiser` eski mimari bir modüldür; React Native'in uyumluluk katmanı üzerinden çalışır. Uzun vadede yerel bir Expo modülüne taşınmalı.
- Arka planda sürekli yayın için Android'de ön plan servisi eklenmeli (yol haritasında).
- Sahte bildirimler: hız sınırı var, ancak sağlık kuruluşu imzalı "doğrulandı" bildirimi henüz yok.
- RSSI ile mesafe tahmini telefonlara göre çok değişir; yalnızca ipucudur.

## Yol haritası

- [ ] Android ön plan servisi ile arka plan çalışma
- [ ] Sağlık kuruluşu imzalı doğrulanmış bildirimler (Ed25519)
- [ ] Wi-Fi Aware / Nearby Connections ile daha uzun menzil
- [ ] Çoklu dil desteği

## Katkı

Pull request'ler açıktır. Değişiklik yapmadan önce `npm test` çalıştırın.

## Lisans

MIT
