# Paket Sohbeti

Cihazların ağda ne konuştuğunu oku: **https://paket.wynfirdolf.com/**

Paket Sohbeti, ağ paketlerini 2004 tarzı bir sohbet penceresinde konuşma gibi gösterir. 75 hazır sohbet var, istersen kendi ağ kaydını da açarsın. Bir satıra tıklayınca aslında ne olduğu ve pakette ne yazdığı çıkar.

![Paket Sohbeti ekranı: solda sohbet listesi, sağda televizyon ile film sunucusunun konuşması ve "Pencere sıfır" satırının teknik açıklaması](ekran-goruntusu.png)

## Örnek

"Kiralık adres, sahibinden" sohbetinde telefon ağa yeni katılıyor (DHCP):

> **Telefon → HERKES:** Merhaba, yeni geldim. Kalacak bir adresim yok. Kiralık bir şey bilen var mı?
>
> **Yönlendirici → Telefon:** 192.168.1.34 boş. 24 saatliğine senin. Depozito yok, komşular sessiz.
>
> **Telefon → HERKES:** 192.168.1.1'in teklifini kabul ediyorum. Başka teklif veren olduysa duysun diye herkese yazdım.
>
> **Yönlendirici → Telefon:** Hayırlı olsun. Ağ geçidi ve DNS bilgisi de zarfın içinde.
>
> **Telefon → HERKES:** Arkadaşlar 192.168.1.34 artık benim. Ev hediyesi olarak bant genişliği alabilirim.

Her hazır sohbetin sonunda kısa ve ciddi bir ders var.

## Nasıl açılır?

Yukarıdaki bağlantıdan aç. İnternetsiz kullanmak için repoyu indir, `index.html` dosyasına çift tıkla. Kurulum gerekmez.

## Kendi kaydını aç

"Kendi kaydım" bölümünde `.pcap` ya da `.pcapng` dosyanı seç veya sayfaya sürükle. Sonra izlemek istediğin konuşmaya tıkla.

Yalnızca kendi cihazının ya da izinli olduğun ağın trafiğini kaydet.

Kaydın yoksa iki yol var:

- **Elle:** [Kayıt rehberi](KAYIT-REHBERI.md) Wireshark'ı ve macOS, Linux, Windows için hazır komutları anlatır.
- **Claude Code ile:** Şunu yapıştır:

```text
https://paket.wynfirdolf.com/claude-kayit.md dosyasını curl -fsSL ile olduğu gibi indir (özetleyen bir web aracı kullanma), tamamını oku ve adımlarını uygulayarak bu bilgisayarda örnek bir ağ kaydı almama yardım et. Dosya açılmazsa bana söyle, tahminle ilerleme.
```

Claude'un izleyeceği adımları önceden görmek istersen [talimatı oku](claude-kayit.md). Parola gerekiyorsa Claude'a değil, kendi terminaline yazarsın.

## Gizlilik

- Site dosyanı hiçbir yere göndermez. Kaydı tarayıcın okur, sayfa kapanınca unutur.
- Web sayfası yolu ve form verisi gibi şifresiz HTTP içeriği gizli başlar, istersen açarsın. Site adları ve IP adresleri ise görünür.
- Ekran görüntüsü paylaşmadan önce "Adresleri ve adları maskele" düğmesine bas. Portlar ve zamanlar görünür kalır.
- Maske yalnızca ekrandakini değiştirir. Kayıt dosyasını birine gönderirsen içindeki her şey gider: site adları, IP ve MAC adresleri, cihaz adları, şifresiz bağlantılarda parolalar bile.

## Sınırlar

- Dosya en çok 200 MB olabilir. Çok kalabalık kayıtların yaklaşık ilk 200.000 paketi gösterilir, sayfa bunu söyler.
- Sıkıştırılmış dosyalar ve izleme kipinde alınmış Wi-Fi kayıtları açılmaz.
- Şifreli trafiğin içeriği görünmez, yalnızca kimin kiminle ne kadar konuştuğu görünür.
- Şimdiye kadar yalnızca Chrome'da denendi. Safari, Firefox, gerçek telefon ve ekran okuyucuyla denenmedi.
- Kayıt açma, testlerin ürettiği dosyalarla denendi. Gerçek bir ağ kaydıyla ve rehberdeki kayıt komutlarıyla henüz denenmedi.

## Testler

Node.js yalnızca testler için gerekir. Proje klasöründe:

```
node --test test/
```

Tarayıcı denemesi için Chrome da gerekir:

```
node test/tarayici.js
```

Chrome macOS'taki olağan yerinde değilse yolunu `CHROME` ortam değişkeniyle ver.

## Katkı

Sohbetler `ornekler/` klasöründeki JSON dosyalarında durur. Değiştirdikten sonra `node araclar/ornekleri-derle.js` çalıştır; teknik değerleri denetler ve `js/ornekler.js` dosyasını yeniden üretir.

## Yapan

[github.com/wynfirdolf](https://github.com/wynfirdolf)

## Lisans

[MIT](LICENSE)
