# Kendi ağ kaydını al

Bilgisayarın gün boyu ağda birileriyle konuşuyor. Burada o konuşmanın kısa bir parçasını dosyaya kaydedip Paket Sohbeti'nde açacaksın.

**Baştan anlaşalım:** Yalnızca kendi cihazının ya da açıkça izinli olduğun ağın trafiğini kaydet. İşyeri, okul ya da müşteri ağındaysan önce yetkiliden izin al. "Sadece bakıyordum" bir izin türü değildir.

Üç yol var: Claude'a yaptırmak, Wireshark ile tıklayarak almak ya da hazır komutları kullanmak.

## Claude Code kullanıyorsan: tek prompt

Bunu Claude Code'a yapıştır:

```text
https://paket.wynfirdolf.com/claude-kayit.md dosyasını curl -fsSL ile olduğu gibi indir (özetleyen bir web aracı kullanma), tamamını oku ve adımlarını uygulayarak bu bilgisayarda örnek bir ağ kaydı almama yardım et. Dosya açılmazsa bana söyle, tahminle ilerleme.
```

Claude sana ne görmek istediğini sorar, komutu hazırlar ve dosyanın yerini söyler. Parola gereken adımı sen çalıştırırsın. Ne yapacağını önceden görmek istersen aynı adresi tarayıcıda açıp okuyabilirsin.

## Elle en kolay yol: Wireshark

Wireshark ücretsiz bir ağ kayıt programıdır; macOS, Windows ve Linux'ta aynı adımlarla çalışır. Menü adları İngilizce arayüze göre yazıldı.

### Kur

Programı [wireshark.org](https://www.wireshark.org/download.html) adresinden indir.

- **Windows:** Kurulum sırasında Npcap'i de kur. Paketleri yakalayan parça odur.
- **macOS:** İndirdiğin pakette ChmodBPF kurulumu da varsa onu da kur. Kayıt iznini o verir.
- **Linux (Debian, Ubuntu):** `sudo apt install wireshark` yaz. "Yönetici olmayanlar kayıt alabilsin mi?" sorusuna evet de. Ardından `sudo usermod -aG wireshark "$USER"` komutunu çalıştır, oturumu kapatıp yeniden aç.

### Kaydet

1. Wireshark'ı aç, **Capture > Options** menüsüne gir.
2. Yanındaki çizgi kıpırdayan bağlantıyı seç. Genelde adı Wi-Fi ya da Ethernet'tir.
3. **Enable promiscuous mode on all interfaces** kutusunun işaretini kaldır. Karma mod, kartın kendisine gelmeyen paketleri de almasıdır; bize gerekmiyor.
4. Süzgeç alanına (capture filter) `port 53` yaz. Böylece yalnızca klasik DNS, yani ad sorma trafiği kaydedilir.
5. **Options** sekmesinde otomatik durdurmayı 100 pakete ayarla.
6. **Start** düğmesine bas.
7. Terminal ya da PowerShell aç, `nslookup example.com` yaz.
8. Birkaç satır görünce kırmızı kareye basıp kaydı durdur.
9. **File > Save As** ile kaydet. Tür olarak **pcapng** seç, sıkıştırma (compression) kapalı olsun.

### Aç

[Paket Sohbeti](https://paket.wynfirdolf.com/) sayfasında kaydettiğin dosyayı seç. Dosya cihazından çıkmaz, tarayıcının içinde okunur.

## Program kurmadan: macOS ve Linux

`tcpdump` macOS'ta hazır gelir. Linux'ta yoksa Debian ve Ubuntu için: `sudo apt install tcpdump`.

### 1. Klasörü aç, arayüzü bul

Ağ arayüzü, bilgisayarın ağa çıktığı kapıdır. Aşağıdaki komutlar internete çıkan kapıyı bulur. Tariflerin hepsi bu iki satırdan sonra, **aynı terminal penceresinde** çalışır.

macOS:

```sh
mkdir -p "$HOME/paket-sohbeti"
ARAYUZ=$(route -n get default | awk '/interface:/{print $2}'); echo "$ARAYUZ"
```

Linux:

```sh
mkdir -p "$HOME/paket-sohbeti"
ARAYUZ=$(ip -4 route show default | awk '{for(i=1;i<NF;i++) if($i=="dev"){print $(i+1); exit}}'); echo "$ARAYUZ"
```

Ekranda `en0`, `eth0` ya da `wlan0` gibi bir ad çıkmalı. `utun`, `tun` ya da `wg` ile başlıyorsa büyük ihtimalle VPN açıktır. Bütün arayüzleri görmek için `tcpdump -D` yaz.

### 2. Kaydı başlat

macOS:

```sh
sudo tcpdump -p -n -U -i "$ARAYUZ" -c 20 -w "$HOME/paket-sohbeti/dns.pcap" 'port 53'
```

Linux:

```sh
sudo tcpdump -Z "$USER" -p -n -U -i "$ARAYUZ" -c 20 -w "$HOME/paket-sohbeti/dns.pcap" 'port 53'
```

Parola sorulursa bilgisayarının parolasını yaz. Yazarken ekranda bir şey görünmez, bu normal.

| Parça | Anlamı |
| --- | --- |
| `-p` | Karma modu açma |
| `-n` | Adresleri ada çevirmeye uğraşma |
| `-U` | Her paketi gelir gelmez dosyaya yaz |
| `-i` | Hangi arayüz |
| `-c 20` | 20 pakette kendiliğinden dur |
| `-w` | Bu dosyaya yaz (aynı adlı eski dosyanın üzerine yazar) |
| `-Z "$USER"` | Linux'ta dosya yöneticinin değil senin olsun |
| `'port 53'` | Süzgeç: yalnızca bunu kaydet |

### 3. Trafiği üret, durdur, kontrol et

İkinci bir terminal penceresi aç ve `nslookup example.com` yaz. Kayıt 20 pakete ulaşınca durur. Beklemek istemezsen ilk pencerede **Ctrl+C**'ye bas; o ana kadarki paketler dosyada kalır.

İçinde ne var, bak:

```sh
tcpdump -n -r "$HOME/paket-sohbeti/dns.pcap" -c 10
```

Dosya, kullanıcı klasörünün içindeki `paket-sohbeti` klasöründedir. macOS'ta klasörü açmak için `open "$HOME/paket-sohbeti"` yaz.

macOS'ta `sudo` ile alınan dosyanın sahibi yönetici olabilir. Üzerine almak için:

```sh
sudo chown "$USER" "$HOME/paket-sohbeti/dns.pcap"
```

## Program kurmadan: Windows

`pktmon`, Windows 10'un yeni sürümlerinde ve Windows 11'de hazır gelir. Başlat menüsünde PowerShell'i bul, **Yönetici olarak çalıştır**'ı seç.

Önce eski süzgeç var mı bak:

```powershell
pktmon filter list
```

Liste doluysa bunları başka bir iş için sen ya da BT ekibin eklemiş olabilir. Aşağıdaki `pktmon filter remove` **bütün süzgeçleri siler**; emin değilsen dur.

Kaydı başlat:

```powershell
$Klasor = "$HOME\paket-sohbeti"
New-Item -ItemType Directory -Force $Klasor
pktmon filter remove
pktmon filter add DNS -p 53
pktmon start --capture --comp nics --pkt-size 0 --file-name "$Klasor\kayit.etl" --file-size 16
```

Trafiği üret:

```powershell
nslookup example.com
```

Durdur, pcapng'ye çevir, süzgeci temizle:

```powershell
pktmon stop
pktmon etl2pcap "$Klasor\kayit.etl" --out "$Klasor\kayit.pcapng"
pktmon filter remove
Get-Item "$Klasor\kayit.pcapng"
```

Son komut dosyanın yerini ve boyutunu gösterir. Paket Sohbeti'nde `.etl` değil, **`.pcapng`** dosyasını aç.

- `--comp nics` yalnızca ağ kartlarında kaydeder. Bu olmazsa aynı paket birkaç kez görünebilir.
- `--pkt-size 0` paketin tamamını alır.
- `--file-size 16` dosyayı 16 MB ile sınırlar. Burada paket sayısı sınırı yok; işin bitince `pktmon stop` yazmayı unutma.
- Bilgisayarında `etl2pcap` ya da `--capture` tanınmıyorsa Windows sürümün eski olabilir. Wireshark yolunu kullan.

## Hazır tarifler

**macOS ve Linux:** Önce yukarıdaki "Klasörü aç, arayüzü bul" satırlarını çalıştır. Kayıt komutunu birinci pencereye, trafik komutunu ikinci pencereye yaz. Linux'ta `tcpdump`'tan sonra `-Z "$USER"` ekle. Bitince birinci pencerede Ctrl+C.

**Windows:** Yukarıdaki başlatma bloğunda `pktmon filter add DNS -p 53` satırının yerine tarifteki süzgeci koy. Durdurma bloğu aynı kalır.

### Yalnızca DNS

Kayıt:

```sh
sudo tcpdump -p -n -U -i "$ARAYUZ" -c 20 -w "$HOME/paket-sohbeti/dns.pcap" 'port 53'
```

Windows süzgeci:

```powershell
pktmon filter add DNS -p 53
```

Trafik (hepsinde aynı):

```sh
nslookup example.com
```

**Sohbette ne göreceksin:** Bilgisayarın DNS sunucusuna "example.com nerede oturuyor?" diye soruyor, sunucu adresi veriyor.

### Tek siteye bağlanma

Kayıt:

```sh
sudo tcpdump -p -n -U -i "$ARAYUZ" -c 60 -w "$HOME/paket-sohbeti/site.pcap" 'port 53 or host example.com'
```

Trafik:

```sh
curl -s -o /dev/null https://example.com
```

Windows süzgeçleri:

```powershell
$Ip = (Resolve-DnsName example.com -Type A | Where-Object IPAddress | Select-Object -First 1).IPAddress
pktmon filter add DNS -p 53
pktmon filter add Site -i $Ip -t TCP -p 443
```

Windows trafiği:

```powershell
nslookup example.com
curl.exe -s -o NUL --resolve "example.com:443:$Ip" https://example.com
```

**Sohbette ne göreceksin:** Önce adres sorulur, sonra TCP ile el sıkışılır, ardından TLS ile şifreli konuşmaya geçilir. Sayfanın içeriği şifreli olduğu için görünmez.

### Ping

Kayıt:

```sh
sudo tcpdump -p -n -U -i "$ARAYUZ" -c 8 -w "$HOME/paket-sohbeti/ping.pcap" 'icmp'
```

macOS trafiği:

```sh
ping -c 4 example.com
```

Linux trafiği:

```sh
ping -4 -c 4 example.com
```

Windows süzgeci:

```powershell
pktmon filter add Ping -t ICMP
```

Windows trafiği:

```powershell
ping -4 -n 4 example.com
```

**Sohbette ne göreceksin:** Dört kez "orada mısın?", dört kez "buradayım". Karşı taraf ping'e kapalıysa tek taraflı bir ilişki izlersin.

### DHCP yenileme

DHCP, yönlendiricinin cihazına adres vermesidir. **Uzak masaüstü ya da SSH ile bağlıysan bu tarifi yapma;** bağlantın kısa süre kopabilir.

Kayıt:

```sh
sudo tcpdump -p -n -U -i "$ARAYUZ" -c 10 -w "$HOME/paket-sohbeti/dhcp.pcap" 'udp port 67 or udp port 68'
```

Trafik:

- **macOS:** Sistem Ayarları > Wi-Fi > bağlı ağın Ayrıntılar düğmesi > TCP/IP > DHCP kirasını yenile.
- **Linux, NetworkManager varsa:** `nmcli connection show --active` ile bağlantının adını bul, sonra `nmcli connection up "BAĞLANTI ADI"` yaz.
- **Linux, systemd-networkd varsa:** `sudo networkctl renew ARAYÜZ` (yerine kendi arayüzünün adını yaz).
- **Windows:** `ipconfig /renew`

Windows süzgeçleri:

```powershell
pktmon filter add DHCP1 -t UDP -p 67
pktmon filter add DHCP2 -t UDP -p 68
```

**Sohbette ne göreceksin:** Yenilemede çoğunlukla iki satır: "aynı adreste kalabilir miyim?" ve "kalabilirsin". Ağa sıfırdan katılırken keşif, teklif, istek ve onay olarak dört adım görünebilir.

### Yazıcı arama

Cihazlar yerel ağda birbirini mDNS ile, yani odaya seslenerek bulur.

Kayıt:

```sh
sudo tcpdump -p -n -U -i "$ARAYUZ" -c 40 -w "$HOME/paket-sohbeti/yazici.pcap" 'udp port 5353'
```

macOS trafiği (birkaç saniye sonra Ctrl+C):

```sh
dns-sd -B _ipp._tcp
```

Linux trafiği (`avahi-utils` paketi gerekir):

```sh
avahi-browse -rt _ipp._tcp
```

Windows süzgeçleri:

```powershell
pktmon filter add MDNS -t UDP -p 5353
pktmon filter add SSDP -t UDP -p 1900
```

Windows trafiği: Ayarlar > Bluetooth ve cihazlar > Yazıcılar ve tarayıcılar > Cihaz ekle.

**Sohbette ne göreceksin:** Bilgisayarın herkese "burada yazıcı var mı?" diye seslenir. Varsa yazıcı kendini tanıtır. Televizyon ve telefon gibi başka cihazlar da lafa karışabilir, çünkü bu mesajlar herkese gider.

## Sık sorunlar

| Sorun | Ne yapmalı |
| --- | --- |
| **Kayıt boş** | Trafiği kayıt başladıktan sonra ürettiğinden emin ol. Sonra arayüzü ve süzgeci kontrol et. |
| **Yanlış arayüz** | Kablo mu Wi-Fi mı kullandığına bak, arayüz bulma komutunu yeniden çalıştır. |
| **İzin hatası (Permission denied)** | macOS ve Linux'ta komut `sudo` ile başlamalı. Linux'ta dosya yazma hatasında `-Z "$USER"` ekli mi bak. Windows'ta PowerShell'i yönetici olarak aç. |
| **VPN açık** | Wi-Fi ya da Ethernet kaydında çoğunlukla yalnızca VPN'e giden şifreli trafik görünür. Kendi VPN'inse kayıt süresince kapatabilirsin. İşyeri VPN'ini kapatmadan önce sor. |
| **DNS sorusu görünmüyor** | Cevap önbellekte, yani bilgisayarın aklında olabilir. Başka bir ad dene: `nslookup example.org`. |
| **Tarayıcıyla girdim, DNS yok** | Tarayıcı şifreli DNS (DoH) kullanıyor olabilir; o trafik 443 numaralı porttan gider. Ayarını bozma, `nslookup` kullan. |
| **Tarayıcıyla girdim, TCP yok** | Tarayıcı QUIC (HTTP/3) kullanıyor olabilir. Bu, genelde UDP 443 ile gider. TCP görmek için tarifteki `curl` komutunu kullan. |
| **Vekil sunucu (proxy) var** | Trafik siteye değil vekile gider, `host example.com` süzgeci boş kalabilir. |
| **Dosya açılmıyor** | `.pcap` ya da `.pcapng` olduğundan ve sıkıştırılmadığından emin ol. |

Önbelleği gerçekten temizlemek istersen:

- **macOS:** `sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder`
- **Linux (systemd-resolved):** `resolvectl flush-caches`
- **Windows:** `ipconfig /flushdns`

## Gizlilik: göndermeden önce bir düşün

Bir kayıt dosyası göründüğünden konuşkandır. İçinde şunlar olabilir:

- Bağlandığın sitelerin adları, IP adresleri ve saatleri.
- Cihazının MAC adresi (ağ kartının kimlik numarası) ve bilgisayarının adı. Bilgisayarının adında senin adın da geçebilir.
- Evdeki yazıcı, televizyon ve telefonların adları.
- Şifresiz bağlantılarda (HTTP gibi) sayfa adresleri, form bilgileri, çerezler ve parolalar.

Paket Sohbeti dosyayı hiçbir yere göndermez. Ama sen gönderirsen dosya bütün içeriğiyle gider. Ekrandaki maskeleme yalnızca **görüntüyü** gizler, dosyanın kendisini değiştirmez.

Birine göndermeden önce:

1. Dosya gerçekten gerekli mi, maskelenmiş ekran görüntüsü yetmez mi?
2. Kayıt yalnızca göstermek istediğin şeyi mi içeriyor? İçermiyorsa daha dar bir süzgeçle yeniden al.
3. İçinde başkasının cihazı ya da işyeri bilgisi var mı? Varsa izinsiz gönderme.
4. Herkese açık bir yere mi yüklüyorsun? Yükleme. Oradan geri toplamak zordur.

`-p` seçeneği karma modu kapatır ama herkese giden mesajları engellemez. Bu yüzden özellikle yazıcı aramasında başka cihazların adları da kayda girebilir.

İşin bitince kayıt dosyasını sil. Windows'ta `.etl` dosyasını da unutma.
