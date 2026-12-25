/* Paket Sohbeti: rehber metinleri. Komutlar KAYIT-REHBERI.md ve claude-kayit.md ile aynıdır; test/uygulama.test.js bunu denetler. */
(function (kok) {
  'use strict';

  // Sitenin adresi yalnızca burada durur. Değiştirmek için: node araclar/adres.js <yeni adres>
  var SITE = 'https://paket.wynfirdolf.com/';

  function prompt(site) {
    return (site || SITE) + 'claude-kayit.md dosyasını curl -fsSL ile olduğu gibi indir (özetleyen bir web aracı kullanma), tamamını oku ve adımlarını uygulayarak bu bilgisayarda örnek bir ağ kaydı almama yardım et. Dosya açılmazsa bana söyle, tahminle ilerleme.';
  }

  // Adım: { b: başlık, y: açıklama, k: kopyalanacak komut }
  var SISTEMLER = {
    mac: [
      { b: 'Klasörü aç, arayüzü bul', y: 'Terminal’e yapıştır. Ekranda en0 gibi bir ad çıkmalı; utun ile başlıyorsa büyük ihtimalle VPN açıktır.',
        k: 'mkdir -p "$HOME/paket-sohbeti"\nARAYUZ=$(route -n get default | awk \'/interface:/{print $2}\'); echo "$ARAYUZ"' },
      { b: 'Kaydı başlat', y: 'Aynı pencerede çalıştır. Parolanı sorarsa yazarken ekranda bir şey görünmez. 60 pakette kendiliğinden durur.',
        k: 'sudo tcpdump -p -n -U -i "$ARAYUZ" -c 60 -w "$HOME/paket-sohbeti/site.pcap" \'port 53 or host example.com\'' },
      { b: 'Trafiği üret', y: 'İkinci bir Terminal penceresinde çalıştır. Sonra ilk pencerede Ctrl+C’ye bas; o ana kadarki paketler dosyada kalır.',
        k: 'curl -s -o /dev/null https://example.com' },
      { b: 'Dosyayı bu sayfaya bırak', y: 'Komut klasörü açar. İçinden site.pcap dosyasını sürükle.', k: 'open "$HOME/paket-sohbeti"' },
      { b: 'Dosya okunamıyorsa', y: 'Sahibi yönetici olarak kalmıştır. Üzerine al.', k: 'sudo chown "$USER" "$HOME/paket-sohbeti/site.pcap"' }
    ],
    win: [
      { b: 'Eski süzgeç var mı bak', y: 'Başlat menüsünde PowerShell’i bul, "Yönetici olarak çalıştır"ı seç. Liste doluysa dur: sıradaki adım bütün süzgeçleri siler, onları başka bir iş için sen ya da BT ekibin eklemiş olabilir.',
        k: 'pktmon filter list' },
      { b: 'Kaydet, durdur, çevir', y: 'Bloğun tamamını yapıştır. example.com’a bağlanır, kaydı kapatır, sonunda dosyanın yerini gösterir.',
        k: '$Klasor = "$HOME\\paket-sohbeti"\nNew-Item -ItemType Directory -Force $Klasor\n$Ip = (Resolve-DnsName example.com -Type A | Where-Object IPAddress | Select-Object -First 1).IPAddress\npktmon filter add DNS -p 53\npktmon filter add Site -i $Ip -t TCP -p 443\npktmon start --capture --comp nics --pkt-size 0 --file-name "$Klasor\\kayit.etl" --file-size 16\nnslookup example.com\ncurl.exe -s -o NUL --max-time 10 --resolve "example.com:443:$Ip" https://example.com\nStart-Sleep -Seconds 2\npktmon stop\npktmon etl2pcap "$Klasor\\kayit.etl" --out "$Klasor\\kayit.pcapng"\npktmon filter remove\nGet-Item "$Klasor\\kayit.pcapng"' },
      { b: 'Dosyayı bu sayfaya bırak', y: 'Kullanıcı klasöründeki paket-sohbeti klasöründen kayit.pcapng dosyasını sürükle, .etl olanı değil. etl2pcap tanınmadıysa Windows sürümün eski olabilir, Wireshark yolunu kullan.' }
    ],
    lin: [
      { b: 'Klasörü aç, arayüzü bul', y: 'Ekranda eth0 ya da wlan0 gibi bir ad çıkmalı. tun ya da wg ile başlıyorsa büyük ihtimalle VPN açıktır. tcpdump yoksa Debian ve Ubuntu’da: sudo apt install tcpdump',
        k: 'mkdir -p "$HOME/paket-sohbeti"\nARAYUZ=$(ip -4 route show default | awk \'{for(i=1;i<NF;i++) if($i=="dev"){print $(i+1); exit}}\'); echo "$ARAYUZ"' },
      { b: 'Kaydı başlat', y: 'Aynı pencerede çalıştır. 60 pakette kendiliğinden durur. -Z "$USER", dosya yöneticinin değil senin olsun diye.',
        k: 'sudo tcpdump -Z "$USER" -p -n -U -i "$ARAYUZ" -c 60 -w "$HOME/paket-sohbeti/site.pcap" \'port 53 or host example.com\'' },
      { b: 'Trafiği üret', y: 'İkinci bir terminalde çalıştır. Sonra ilk pencerede Ctrl+C’ye bas; o ana kadarki paketler dosyada kalır.',
        k: 'curl -s -o /dev/null https://example.com' },
      { b: 'Dosyayı bu sayfaya bırak', y: 'Kullanıcı klasöründeki paket-sohbeti klasöründen site.pcap dosyasını sürükle.' }
    ]
  };

  var WIRESHARK = [
    { b: 'Kur', y: 'wireshark.org adresinden indir. Windows’ta Npcap’i, macOS’ta varsa ChmodBPF’yi de kur; kaydı onlar mümkün kılar.' },
    { b: 'Bağlantını seç', y: 'Capture > Options menüsünde, yanındaki çizgi kıpırdayan bağlantıya tıkla. Karma mod (promiscuous) kutusunun işaretini kaldır, başkasının paketi bize gerekmiyor.' },
    { b: 'Daralt ve başlat', y: 'Süzgeç alanına aşağıdakini yaz, Options sekmesinden 100 pakette durmasını iste, Start’a bas.', k: 'port 53' },
    { b: 'Trafiği üret, durdur', y: 'Terminal ya da PowerShell’de çalıştır. Birkaç satır görünce kırmızı kareye bas.', k: 'nslookup example.com' },
    { b: 'Kaydet', y: 'File > Save As ile pcapng türünde kaydet, sıkıştırma kapalı olsun. Dosyayı bu sayfaya bırak.' }
  ];

  var SORUNLAR = [
    ['Kayıt boş', 'Trafiği kayıt başladıktan sonra ürettiğinden emin ol. Sonra arayüzü ve süzgeci kontrol et.'],
    ['İzin hatası (Permission denied)', 'macOS ve Linux’ta komut sudo ile başlamalı. Windows’ta PowerShell’i yönetici olarak aç.'],
    ['VPN açık', 'Kayıtta çoğunlukla yalnızca VPN’e giden şifreli trafik görünür. Kendi VPN’inse kayıt süresince kapatabilirsin. İşyeri VPN’ini kapatmadan önce sor.'],
    ['DNS sorusu görünmüyor', 'Cevap önbellekte olabilir. Başka bir ad dene: nslookup example.org. Tarayıcın şifreli DNS kullanıyorsa sorusu zaten 443’ten gider.'],
    ['Siteye girdim, TCP yok', 'Tarayıcı QUIC kullanıyor olabilir, o da genelde UDP 443’ten gider. TCP görmek için curl komutunu kullan.'],
    ['Dosya açılmıyor', '.pcap ya da .pcapng olduğundan ve sıkıştırılmadığından emin ol.']
  ];

  var disa = { SITE: SITE, prompt: prompt, SISTEMLER: SISTEMLER, WIRESHARK: WIRESHARK, SORUNLAR: SORUNLAR };
  if (typeof module !== 'undefined' && module.exports) module.exports = disa;
  else kok.Rehber = disa;
})(typeof window !== 'undefined' ? window : globalThis);
