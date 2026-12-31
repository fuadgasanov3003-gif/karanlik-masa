# Karanlık Masa — Nasıl Çalıştırılır & Her Şehirden Nasıl Oynanır?

**Karanlık Masa**, çok oyunculu, sosyal çıkarımlı, hisseli tapulu ve mobil öncelikli bir web kutu oyunudur. Harici veritabanı veya API anahtarı gerektirmez; her şey yerel Node.js sunucusunda bellek içi (in-memory) çalışır.

---

## 1. Başka Şehirdeki Arkadaşlarla Ücretsiz Oynamak (Önerilen — Tek Komut!)

Proje klasöründe (`karanlik-masa`) terminal açıp şu komutu çalıştırın:

```bash
npm run share
```

*(Windows PowerShell'de `npm` engellenirse `npm.cmd run share` yazın.)*

Bu komut:
1. Oyunun güncel halini derler ve **tek port (`3001`)** üzerinden tüm oyunu + WebSocket bağlantısını sunar.
2. Ücretsiz, kayıtsız ve reklamsız **HTTPS internet tüneli (`localhost.run`)** açar ve terminalde size özel canlı bir link üretir:
   `https://xxxxxxxxxxxx.lhr.life`
3. Bu linki WhatsApp'tan **ister aynı Wi-Fi'deki cihazlara, ister başka şehirdeki arkadaşlarınıza** gönderin!
4. Oda kurduğunuzda lobi ekranında **Linki Kopyala** butonuna basarak doğrudan oda kodlu davet linkini (`https://.../?room=KAVACIK`) paylaşabilirsiniz — linke tıklayan arkadaşınızın ekranında oda kodu otomatik dolar.
5. **Windows Güvenlik Duvarı (Public Wi-Fi) engeline takılmaz!**

> Bilgisayarınız ve bu terminal açık olduğu sürece link aktif kalır. Kapatıp yeniden `npm run share` dediğinizde yeni bir ücretsiz link üretilir.

---

## 2. Sadece Aynı Wi-Fi'de (Yerel Ağda) Çalıştırmak

```bash
npm run dev
```
- **Bilgisayardan:** `http://localhost:5173`
- **Aynı Wi-Fi'deki telefondan:** Terminalde ve Lobi ekranında çıkan `192.168.x.x` adresini açın (Radmin VPN gibi sanal ağ IP'leri otomatik filtrelenir).
- *Not:* Windows Wi-Fi ağ profiliniz **Ortak (Public)** ise Windows Güvenlik Duvarı yerel IP'den gelen bağlantıları engelleyebilir. Bu durumda ya Wi-Fi ayarından ağı **Özel (Private)** yapın ya da hiçbir ayar değiştirmeden doğrudan **`npm run share`** linkini kullanın (tüm cihazlardan anında açılır).

---

## 3. Oyun Özeti & Testler
- **9×9 Tam Simetrik 32 Karelik İstanbul Haritası** (her kenarda 7 orta kare + 4 köşe, 20 semt, 4 ulaşım, 2 Fırsat, 2 Kriz).
- **Tek Zar (`1–6`) & 30/45/60 Tur Seçeneği** (varsayılan 45 tur, sakin adım adım piyon ve bot temposu).
- **Gelişmiş Gizli Bankacı Konsolu:** `+50M Sızdır`, `+120M Vurgun`, `Gizli Komisyon Tırtıkla`, `Kayıtları Makyajla` (iz -1 tur & şüphe -%20), `Kasaya İade Et` (-60M ile kasa açığını ve maaşı düzeltme).
- **Fısılda & Gizli Paktlar:** 6 hazır kulis mesajı, **3 Tur Denetim Ateşkesi (Sus Payı)**, **1 Kez Kira Muafiyeti**, anlık nakit rüşvet ve akıllı bot yanıtları.
- **Testler:** `npm run typecheck`, `npm run build` ve `npm test` (**12/12 Vitest birim testi**) 0 hata ile geçer.
