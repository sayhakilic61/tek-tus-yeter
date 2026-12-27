# Tek Tuş Yeter

![CI](https://github.com/sayhakilic61/tek-tus-yeter/actions/workflows/ci.yml/badge.svg)
![Lisans](https://img.shields.io/badge/Lisans-T%C3%BCm%20Haklar%C4%B1%20Sakl%C4%B1-8A2BE2)

İnme, ALS ya da ağır bir kaza sonrası aklı yerinde olup konuşamayan biri düşün. Bir parmağını, başını ya da dizini oynatabiliyorsa **konuşabilir.** Işık harflerin üstünde gezer, doğru yere gelince dokunur, telefon Türkçe okur.

**Dene:** https://sayhakilic61.github.io/tek-tus-yeter/

> **EN:** Single-switch scanning communicator for Turkish. A light walks over rows, then cells; one press of anything selects. An on-device n-gram model puts likely letters and words in the cheapest cells, and learns the user's own sentences locally. Offline voices only, zero dependencies, no network. Not a medical device.

![Pano](docs/ekran.png)

## Neden tahmin?

Tarama yavaştır: her harf için ışığı beklersin. Pano, sıradaki harfi ve kelimeyi tahmin edip en erken yanan yerlere koyar. Derlemde birebir geçmeyen 40 cümlede (923 karakter):

| Pano | Cümle başına adım | Cümle başına basış |
|---|---|---|
| Alfabetik pano | 167,9 | 48,1 |
| Sık harf önde + kelime | 96,4 | 35,0 |
| Tahminli pano | 70,5 | 35,0 |

Bir adım, ışığın bir yerde durma süresidir (başlangıçta 1 saniye). Hiç hata yapmayan bir benzetim kullanıcısıyla ölçüldü; gerçek kişide sayılar daha yüksek çıkar. Tekrarla: `node olcum/olc.js`.

## Nasıl çalışır?

```mermaid
flowchart LR
    A[Yazılan metin] --> B[Harf modeli<br/>0-4 harf bağlam, Witten-Bell]
    A --> C[Kelime modeli<br/>önceki kelime + önek]
    B --> D[Köşegen yerleşim<br/>bedel = satır + sütun]
    C --> D
    D --> E[Işık gezer] --> F[Tek dokunuş]
    F --> A
    F --> G[Cihazın kendi sesi]
    G -.söylenen cümleyi öğren.-> B
```

- **Hız kişiye göre.** Beş dokunuşla tepki süresi ölçülür; adım süresi, tek tuşlu tarama yazınında Simpson ve Koester'in 0,65 kuralıyla (ortalama tepki / 0,65) önerilir.
- **Titreyen el için.** Kısa dokunuşlar ve arka arkaya gelen ikinci dokunuş süzülür. Işık yeni geçtiyse geç kalan parmak bir önceki hücreye sayılır.
- **Yanlış satır ceza değil.** Beklenir, ışık iki turda çıkar.
- **Zil.** İki saniye basılı tutmak odadaki kişiyi çağırır ve o sırada yapılan seçimi geri alır.
- **Yazılan kaybolmaz.** Ayar değişse ya da sayfa yenilense de yarım cümle durur; son söz tek seçimle tekrar söylenir.
- **İnternet kesikken açılır.** Sayfa bir kez açıldıktan sonra tarayıcıda kopyası kalır.
- **Yerler değişmesin** diyen için sabit ve alfabetik düzen de var.

Tuş gibi davranan engelli erişim düğmeleri (klavye tuşu gönderen anahtarlar) ek ayar gerektirmez.

## Sınırlar

- **Tıbbi cihaz, hasta çağrı sistemi ya da 112 yerine geçmez.** Zil yalnızca cihazın hoparlöründen çalar. Acil durumda 112'yi arayın. Aile ve Sosyal Hizmetler Bakanlığı, işitme engelliler için görüntülü görüşme ve mesajla 112'ye ulaşan [ESİM uygulamasını](https://aile.gov.tr/sss/engelli-ve-yasli-hizmetleri-genel-mudurlugu/saglik-hizmetleri/q-0006/) anlatır; güncel durumunu oradan doğrulayın.
- Gerçek hastalarla denenmedi. Uygun yöntem için dil ve konuşma terapistine danışın.
- Başlangıç derlemi 203 cümledir ve ölçüm cümlelerini de aynı kişi yazdı; başka konularda kazanç düşer, kullandıkça artar.
- Sesli okuma için cihazda çevrimdışı Türkçe ses olmalı. Yoksa cümle yalnızca ekrana yazılır. İnternete bağlanan sesler bilerek kullanılmaz.
- Noktalama işareti yok, metin en çok 200 karakter.

## Güvenlik

Sayfanın dışarıyla bağlantısı CSP ile kapalıdır; çevrimdışı kopya yalnızca sayfanın kendi dosyalarını yeniler. Öğrenilen cümleler yalnızca tarayıcıda durur (son 300), tek düğmeyle silinir ya da baştan kapatılır. Ortak kullanılan cihazda kapatın: cümleler özel olabilir.

## Çalıştırma

`index.html` dosyasını aç. Testler: `node --test tests/*.test.js` (Node.js 20+).

## Lisans

**Tüm Hakları Saklıdır.** Kod yalnızca görüntüleme ve inceleme içindir; yazılı izin olmadan kopyalanamaz, değiştirilemez, dağıtılamaz veya başka projelerde kullanılamaz. Ayrıntılar ve FSEK uyarısı: [LICENSE](LICENSE). Canlı sayfayı kullanmak serbesttir.
