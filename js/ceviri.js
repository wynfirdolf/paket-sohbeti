/* Paket Sohbeti: olayı Türkçe sohbet satırına çevirir.
 * Klasik script (window.Ceviri); Node'dan require ile de kullanılır.
 * Cümle seçimi sabit karmayla yapılır: aynı kayıt hep aynı sohbeti verir.
 */
(function (kok) {
  'use strict';

  /* Cümlelerdeki {yer} tutucuları olayın verisinden dolar. Verisi eksik olan cümle elenir;
   * her listede tutucusuz (ya da yalnızca {kime}/{kimden} isteyen) en az bir cümle bulunur. */
  var CUMLELER = {
    'arp-soru': [
      '{ip} hanginizsiniz? Adınızı değil, MAC adresinizi soruyorum.',
      'Herkese sesleniyorum: {ip} kimdeyse MAC adresini söylesin.',
      '{ip} için bir paketim var. Kapı numarası belli, kapıyı kim açacak belli değil.',
      'Affedersiniz, {ip} burada mı oturuyor?',
      'Bir IP adresi arıyorum, sahibi MAC adresiyle dönsün.'
    ],
    'arp-soru:yoklama': [
      '{ip} boş mu? Oturacağım da.',
      '{ip} için konuşuyorum: sahibi varsa şimdi söylesin ya da sonsuza dek sussun.',
      'Bu adreste biri var mı? Sessizliği "yok" sayacağım.',
      'Yerleşmeden soruyorum: {ip} kimsenin mi?'
    ],
    'arp-cevap': [
      '{ip} benim. MAC adresim {mac}, çekinme yaz.',
      'Buyur, {ip} burası. {mac} diye kaydet.',
      'Aradığın benim. MAC adresimi bırakıyorum, kaybetme.',
      'Benim o. {mac}. Kimlik sormadın ama söylemiş olayım.'
    ],
    'arp-duyuru': [
      'Duyduk duymadık demeyin: {ip} artık {mac} adresinde.',
      'Kimse sormadı ama söyleyeyim: {ip} benim.',
      'Rehberinizi güncelleyin, bu IP adresi bende.',
      'Ben geldim. {ip}. Alkış beklemiyorum, not alın yeter.'
    ],
    'ndp-soru': [
      '{ip} kimde? IPv6 mahallesinden soruyorum.',
      '{ip} için bağlantı katmanı adresi arıyorum. Bilen değil, sahibi yazsın.',
      'Komşu, orada mısın? Uzun adresliyi arıyorum.',
      'Adresi yazarken yoruldum, bari cevap ver: {ip} sen misin?'
    ],
    'ndp-soru:yoklama': [
      '{ip} adresini almayı düşünüyorum. İtirazı olan?',
      'Bu IPv6 adresi boş mu? 340 undesilyon ihtimalden bunu seçtim.',
      '{ip} birinin mi? Ses çıkmazsa yerleşiyorum.',
      'Çakışma var mı diye soruyorum. Cevap gelmemesi iyi haber.'
    ],
    'ndp-cevap': [
      '{ip} benim, komşu. Buradayım.',
      'Evet, {ip} burası. MAC adresim {mac}.',
      'Benim. Adres uzun ama kapı açık.',
      'Komşuluk ölmedi: {ip} bende, yazabilirsin.'
    ],
    'dhcp-kesif': [
      'Merhaba, yeniyim. Bana bir IP adresi verebilecek biri var mı?',
      'Adresim yok, yurdum yok. DHCP sunucusu olan bir el uzatsın.',
      'Kapıdan girdim ama adım yok. Bana adres dağıtan kim?',
      'Boşta IP adresi olan var mı? Titiz biriyim, iade ederim.'
    ],
    'dhcp-teklif': [
      '{ip} boşta. İster misin?',
      'Sana {ip} yakışır. Süresi {sure}, gerisi sende.',
      'Bir adres ayırdım. Kabul edersen resmîleştiririz.',
      'Elimde {ip} var, temiz kullanılmış.'
    ],
    'dhcp-istek': [
      '{ip} olsun, onu alıyorum.',
      '{ip} için resmen başvuruyorum. Evrak tam.',
      'Teklif makul. Bu adresi istiyorum.',
      'Kararımı verdim, adresimi onaylar mısınız?'
    ],
    'dhcp-istek:yenileme': [
      '{ip} bende kalsın mı? Alıştım.',
      'Kira süresi doluyor, {ip} için uzatma rica ediyorum.',
      'Adresimden memnunum, sözleşmeyi yenileyelim.',
      'Aynı adreste devam etmek istiyorum. Komşular da memnun.'
    ],
    'dhcp-istek:hatirlama': [
      '{ip} eskiden benimdi, yine benim olsun.',
      'Beni hatırladın mı? {ip}, aynı masa.',
      'Keşfe gerek yok, adresimi biliyorum. Onaylarsan geçiyorum.',
      'Eski adresimle geldim, hâlâ geçerli mi?'
    ],
    'dhcp-onay': [
      '{ip} senin. Süre: {sure}. Hayırlı olsun.',
      'Onaylandı. {ip} üzerine kayıtlı.',
      'Tamamdır, adres senin. Depozito almıyoruz.',
      'İşlem tamam. Adresini, ağ ayarlarını al, güle güle kullan.'
    ],
    'dhcp-ret': [
      'Olmaz. O adresi sana veremem, baştan başvur.',
      'Başvurun reddedildi. Şahsi değil, ağ meselesi.',
      'Bu adres bu ağda geçmez. Yenisini iste.',
      'Hayır. Ama kapı açık, sıfırdan sorabilirsin.'
    ],
    'dhcp-birakma': [
      '{ip} adresini bırakıyorum. Anahtar paspasın altında.',
      'Ben çıkıyorum, adres boşta.',
      'Adresi teslim ediyorum. Bıraktığım gibi bulursunuz.',
      'Kirayı bitiriyorum, {ip} artık başkasının olabilir.'
    ],
    'dns-soru': [
      '{ad} nerede oturuyor? ({kayit} kaydı lazım)',
      'Rehberden bir bakar mısın: {ad}',
      '{ad} adını biliyorum, numarasını bilmiyorum.',
      'Şunun {kayit} kaydını okur musun: {ad}',
      'Bir ad soracağım, sen bilirsin.'
    ],
    'dns-cevap': [
      '{ad} için cevap: {cevap}',
      'Buldum: {cevap}. Selamımı söyle.',
      'Yaz bir kenara: {ad} → {cevap}',
      'Rehberde var: {cevap}',
      'Buldum, okuyorum. Kalemin var mı?'
    ],
    'dns-cevap:bos': [
      'Öyle biri var ama istediğin türden kaydı yok.',
      'Adı tanıyorum, {kayit} kaydını tanımıyorum.',
      'Kayıt sayfası var, içi boş.',
      'Bu soruya verecek cevabım yok. Ad doğru, tür yanlış kapı.'
    ],
    'dns-cevap:yonlendirme': [
      'Bunu ben bilmem, bilen birini göstereyim.',
      'Yanlış kapı değil ama son kapı da değil. Şu sunucuya sor.',
      '{ad} için adres bende yok, yetkilisinin adı var.',
      'Seni bir alt kata yönlendiriyorum.'
    ],
    'dns-cevap:sigmadi': [
      'Cevap uzun, buraya sığmadı. TCP’den sor.',
      'Anlatması uzun sürer, TCP’ye geçelim.',
      'Mektubun devamı var ama zarf küçük. TCP ile gel.',
      'Kısa kesmek zorundayım. Tamamını TCP’den vereyim.'
    ],
    'dns-yok': [
      '{ad} diye biri yok.',
      'Baktım, bir daha baktım: böyle bir ad kayıtlı değil.',
      'Yok öyle biri. Harfleri kontrol et istersen.',
      '{ad} rehberde yok. Hiç olmamış gibi.'
    ],
    'dns-hata': [
      'Bir sorun çıktı, cevap veremiyorum. ({kod})',
      'Soruyu aldım, işin içinden çıkamadım.',
      'Bugün rehber bende değil. Kod: {kod}',
      'Cevap yok, bahane var: {kod}'
    ],
    'mdns-soru': [
      'Evde {ad} var mı?',
      'Salona sesleniyorum: {ad} kimse ses versin.',
      'Rehbere gerek yok, aramızda soruyorum. Bu adı taşıyan var mı?',
      '{ad} arıyorum. Yerliler cevaplasın.'
    ],
    'mdns-cevap': [
      '{ad} buradayım, salondan yazıyorum.',
      'Evin yerlisiyim: {ad}',
      'Bilginize, bu ağda böyle biri var: ben.',
      '{ad} sorulursa bende. {cevap}'
    ],
    'ssdp:arama': [
      'Ortalıkta tak-çalıştır cihaz var mı?',
      '{ad} arıyorum. Olan parmak kaldırsın.',
      'Kendini tanıtmak isteyen cihaz var mı? Sıra sizde.',
      'Yoklama alıyorum, UPnP bilen ses versin.'
    ],
    'ssdp': [
      'Ben buradayım, hizmetlerim var. İsteyene.',
      'Tanıtım yapıyorum: {ad}',
      'Kartvizit bırakıyorum, belki lazım olur.',
      'Hatırlatma: hâlâ bu ağdayım ve hâlâ yetenekliyim.'
    ],
    'ssdp:veda': [
      'Ben kaçtım, hizmetlerimi defterden silin.',
      'Kapanıyorum. {ad} artık yok.',
      'Gidiyorum, aramayın.',
      'Duyuru: birazdan yokum.'
    ],
    'tcp-syn': [
      'Merhaba, {port} numaralı kapıyı çalıyorum. Konuşabilir miyiz?',
      'Müsait misin? Bir bağlantı kuracaktım.',
      'Selam, benden başlangıç numarası. Seninkini de alayım.',
      'Tık tık. Port {port}.'
    ],
    'tcp-synack': [
      'Müsaitim, buyur. Benim numaram da bu.',
      'Aldım selamını, iade ediyorum. Sen de duydun mu?',
      'Kapı açık. Duyduğunu onayla, başlayalım.',
      'Merhaba, port {port} dinliyor. Sen beni duyuyor musun?'
    ],
    'tcp-ack': [
      'Aldım.',
      'Tamam, buraya kadar bende.',
      'Not ettim, devam.',
      'Hı hı.',
      'Elime ulaştı, sıradakini bekliyorum.'
    ],
    'tcp-ack:coklu': [
      'Aldım, onu da aldım. ({adet} kere)',
      '{adet} onay birden: hepsi bende.',
      'Tamam, devam. Bunu {adet} kez söyledim.',
      'Üst üste {adet} kere "aldım" dedim, ilgisiz sanma.'
    ],
    'tcp-ack:canli': [
      'Buradayım, bir yere gitmedim.',
      'Yaşıyorum, merak etme.',
      'Sessizim ama hattayım.',
      'Hâlâ buradayım. Sen yazmayınca ben de yazmadım.'
    ],
    'tcp-ack:pencere': [
      'Bende yer değişti: şu an {pencere} alabilirim.',
      'Tampon durumunu güncelliyorum, ona göre yolla.',
      'Ne kadar yollayabileceğini yeniden yazıyorum: {pencere}',
      'Onay aynı, yer bilgisi yeni.'
    ],
    'tcp-ack:acildi': [
      'Yer açtım, devam edebilirsin.',
      'Tamam, nefes aldım. Yolla.',
      'Tampon boşaldı: {pencere} yer var.',
      'Beklettim, kusura bakma. Kaldığımız yerden.'
    ],
    'tcp-veri': [
      '{boy} yolladım, say istersen.',
      'Al bakalım: {boy}.',
      'Paket sende, içine bakmadım. {boy}.',
      'Şunu tutar mısın? {boy}.',
      'Bir şeyler gönderdim, sırası belli.'
    ],
    'tcp-veri:coklu': [
      '{adet} pakette toplam {boy} yolladım.',
      'Peş peşe {adet} paket. Toplam {boy}, taşıması senden.',
      'Taşınıyorum: {adet} koli, {boy}.',
      'Durmadan yolladım. {adet} paket etti.'
    ],
    'tcp-veri:sirasiz': [
      'Bu öncekinden önceydi, yolda sıra karıştı.',
      'Geç kaldım ama benim sıram daha önceydi.',
      'Sıralamaya takılma, numaram üstümde.',
      'Kestirmeden gelenler beni geçmiş. {boy} getirdim.'
    ],
    'tcp-veri:yoklama': [
      'Yer açıldı mı? Tek bayt deniyorum.',
      'Şunu bir dene, sığıyor mu?',
      'Bir baytlık yer de mi yok?',
      'Kapıyı aralıyorum: tek bayt.'
    ],
    'tcp-fin': [
      'Benden bu kadar, sen bitirebilirsin.',
      'Söyleyeceklerim bitti. Kendine iyi bak.',
      'Ben kapatıyorum. Senin varsa dinlerim.',
      'Hadi görüşürüz. Önce sen kapat demeyeceğim, ben kapattım.'
    ],
    'tcp-rst': [
      'Konuşma bitmiştir.',
      'Kapatıyorum. Veda yok.',
      'Bu bağlantıyı tanımıyorum, düşürüyorum.',
      'Hat kesildi. Kaza değil, ben kestim.'
    ],
    'tcp-rst:ret': [
      'İstek reddedildi. Şahsi algılama.',
      '{port} mi? O kapıdan giriş yok.',
      'Hayır. Bekletmeden söyleyeyim dedim.',
      'Başlamadan bitirelim.'
    ],
    'tcp-tekrar': [
      'Bunu demiştim ama cevap gelmedi, bir daha diyorum.',
      'Tekrar yolluyorum, ilki yolda kalmış olabilir.',
      'Görüldü atmadın, yeniden gönderdim.',
      'Bir daha: {boy}. Bu sefer tutarsan sevinirim.'
    ],
    'tcp-tekrar:coklu': [
      '{adet} paketi baştan yolladım. Yol bozuk galiba.',
      'Aynı şeyleri {adet} pakette yeniden anlattım.',
      'Baştan alıyorum. {adet} paket oldu.',
      '{adet} paket daha, hepsi eski haber.'
    ],
    'tcp-tekrar:syn': [
      'Tık tık demiştim. Duymadın mı?',
      'Kapıyı yeniden çalıyorum, evde misin?',
      'İlk merhabam ortada kaldı, yenisi bu.',
      'Selamım cevapsız kaldı. Israrcı değilim, protokol böyle.'
    ],
    'tcp-cift-ack': [
      'Arada bir şey eksik. Hâlâ onu bekliyorum.',
      'Aynı yerde kaldım: eksik parça gelmeden ilerleyemem.',
      'Sonrası geldi, öncesi yok. Baştan anlatır mısın?',
      'Bunu bir daha söylüyorum: sıradaki parça elime geçmedi.'
    ],
    'tcp-cift-ack:coklu': [
      '{adet} kere söyledim: arada eksik var.',
      'Aynı parçayı {adet} kez istedim, plak takılmadı, paket eksik.',
      'Eksik var dedim, yine dedim. Etti {adet}.',
      '{adet} kez aynı yeri gösteriyorum, orada bir boşluk var.'
    ],
    'tcp-sifir-pencere': [
      'Dur, yetişemiyorum. Yer kalmadı.',
      'Ağzım dolu, bekle.',
      'Tampon tıka basa. Ben haber verene kadar yollama.',
      'Bir saniye, elimdekiler bitsin.'
    ],
    'tcp-canli-mi': [
      'Orada mısın? Sesin çıkmıyor.',
      'Yaşıyor musun diye baktım.',
      'Bir şey demeyeceğim, hatta mısın diye soruyorum.',
      'Uzun sessizlik oldu. Aramız iyi, değil mi?'
    ],
    'tcp-canli-mi:yoklama': [
      'Yer açıldı mı? Bir şey göndermiyorum, soruyorum.',
      'Hâlâ dolu musun?',
      'Tamponu merak ettim, acelem yok. Biraz var.',
      'Kapıdayım. Açılınca haber ver.'
    ],
    'tls-istemci': [
      '{sni} ile özel konuşacaktım. Bildiğim şifre takımları ekte.',
      'Gizli konuşalım. Ben şunları biliyorum, sen birini seç.',
      'Buradan sonrası aramızda kalsın. En iyi sürümüm {surum}.',
      'Merhaba, {sni} için geldim. Kısık sesle konuşabilir miyiz?'
    ],
    'tls-sunucu': [
      'Anlaştık, {surum} olsun.',
      'Şifreyi seçtim. Artık yan masa duysa da anlamaz.',
      'Uygundur. {surum} ile devam, perdeleri çekiyorum.',
      'Seçimimi yaptım, anahtar payımız da hazır sayılır.'
    ],
    'tls-sunucu:yeniden': [
      'Anahtar önerin bana uymadı, bir daha dene.',
      'Niyetin güzel, anahtar grubun başka. Yeniden yaz.',
      'Bir daha merhaba de, bu sefer dediğim grupla.',
      'Az kalsın anlaşıyorduk. Tek düzeltmeyle yeniden gel.'
    ],
    'tls-uyari': [
      'İçime sinmedi: {uyari}',
      'Burada duralım. Gerekçe: {uyari}',
      'Güven meselesi: {uyari}',
      'Bir itirazım var, tutanağa geçsin.'
    ],
    'tls-uyari:kapanis': [
      'Gizli konuşmayı kapatıyorum. Usulüyle.',
      'Diyeceklerim bitti, perdeleri açabilirsin.',
      'Bu konuşma burada bitti, yarım kalmadı.',
      'Şifreli kısmın sonu. Kırgınlık yok.'
    ],
    'tls-uyari:sifreli': [
      'Bir uyarım var ama o da şifreli.',
      'Söylediğim aramızda: uyarının içi kapalı.',
      'Bir şey bildirdim. Ne olduğunu dışarıdan bilemezsin.',
      'Not bıraktım, zarfı kapalı.'
    ],
    'tls-veri': [
      '(fısıldıyor: {boy})',
      'Bunu yalnızca sen anlarsın. {boy}.',
      'Şifreli bir şey dedim, dinleyen boşuna dinledi.',
      '••• ••••• •• •••• ({boy}, kapalı zarf)'
    ],
    'tls-veri:coklu': [
      '(uzun uzun fısıldıyor: {adet} paket, {boy})',
      'Kapalı zarfla {adet} paket yolladım, toplam {boy}.',
      'Aramızda kalsın diye {adet} pakette anlattım.',
      '{boy} sır verdim. {adet} pakete bölündü.'
    ],
    'tls-veri:elsikisma': [
      'Belgelerimi de iliştiriyorum, tanışma sürüyor.',
      'Güven kolay kurulmuyor, bir evrak daha.',
      'El sıkışma sürüyor, elimi bırakma.',
      'Tanışma faslının devamı bu.'
    ],
    'http-istek': [
      '{sunucu} üzerinden {yol} rica ediyorum. Yöntem: {yontem}',
      '{yontem} diyorum, {yol} diyorum. Zarf açık, okuyan okur.',
      'Şifresiz soruyorum, çekinecek bir şeyim yok: {yontem} {yol}',
      'Bir ricam var, alenen söylüyorum.'
    ],
    'http-cevap': [
      '{kod}. Buyur, istediğin bu.',
      'Tamamdır, {kod}. Sıcak sıcak.',
      'Hazır, veriyorum. Herkesin gözü önünde.',
      'İstediğin geldi. Kod {kod}, sorun yok.'
    ],
    'http-cevap:ara': [
      'Dur, daha bitmedi. {kod}.',
      'Ara cevap: {kod}. Asıl söz arkadan geliyor.',
      'Duydum seni, devam et.',
      'Şimdilik {kod} diyeyim.'
    ],
    'http-cevap:gecis': [
      '{kod}. Anlaştık, başka dilden devam.',
      'Olur, bundan sonra öteki protokolden konuşalım.',
      'Kabul, dil değiştiriyorum. {kod}.',
      'Tamam, HTTP buraya kadardı.'
    ],
    'http-cevap:yon': [
      '{kod}. Taşındı, yeni adrese bak.',
      'Burada değil. Yönlendireyim: {kod}.',
      'Yanlış gişe değil ama işlem başka yerde. {kod}.',
      'Ben yol gösteririm, yürümek senden.'
    ],
    'http-cevap:degismedi': [
      'Sendeki hâlâ geçerli, değişen bir şey yok.',
      '304. Eskisi taze, onu kullan.',
      'Bıraktığın gibi duruyor, yeniden yollamıyorum.',
      'Elindeki güncel. İkimiz de yorulmayalım.'
    ],
    'http-cevap:istemci': [
      '{kod}. Sorun sende, benden söylemesi.',
      'Bu istek böyle olmaz: {kod}.',
      'İstediğini veremem. {kod}. Bir daha bak istersen.',
      'Talebini aldım, geri veriyorum.'
    ],
    'http-cevap:sunucu': [
      '{kod}. Sorun bende, sen bir şey yapmadın.',
      'İçeride işler karışık: {kod}.',
      'Bugün iyi değilim. {kod}.',
      'Suç benim, lütfen üstüne alınma.'
    ],
    'quic': [
      'Hızlıca, UDP üstünden, yine şifreli: {boy}.',
      'QUIC konuşuyorum, uzatmayacağım.',
      'Lafı UDP’ye verdim, sırrı kendime sakladım.',
      '{boy} yolladım, çoğu mühürlü.'
    ],
    'quic:tanisma': [
      'Tanışmayı da şifreleşmeyi de aynı ana sığdırıyorum.',
      'QUIC ile geldim. Önce bağlanalım, sonra gizlenelim demiyorum, ikisi bir arada.',
      'Selamlaşma sürüyor, UDP üstündeyiz diye ciddiyetsiz sanma.',
      'Uzun başlıkla yazıyorum, tanışana kadar böyle.'
    ],
    'quic:coklu': [
      '{adet} QUIC paketi, toplam {boy}. Hepsi mühürlü.',
      'Çabuk çabuk {adet} paket yolladım.',
      'UDP dedik, düzensiz demedik: {adet} paket, {boy}.',
      '{boy} geçti, içini soran olmasın.'
    ],
    'udp': [
      '{boy} bıraktım, aldın mı diye sormayacağım.',
      'Yolladım gitti. Ulaşırsa ne âlâ.',
      'Kapıya bıraktım, zile basmadım. {boy}.',
      'Onay beklemiyorum, ben böyleyim. Port {port}.'
    ],
    'udp:coklu': [
      '{adet} paket fırlattım, toplam {boy}. Sayısı sende tutmayabilir.',
      'Arka arkaya {adet} paket. Ulaşanı ulaştı.',
      '{boy} yolladım, {adet} seferde, arkama bakmadan.',
      '{adet} kere yolladım, bir kere onay istemedim.'
    ],
    'ntp-soru': [
      'Saat kaç? Saniyenin kesirleriyle lütfen.',
      'Saatime güvenmiyorum, seninkini söyler misin?',
      'Zamanın var mı? Tam olarak ne kadar?',
      'Bir saat ayarı rica edeceğim.'
    ],
    'ntp-cevap': [
      'Saat tam olarak bu. Yolda geçen süreyi sen düş.',
      'Zamanım bol, buyur: aldığım an, yolladığım an.',
      'Saati söyledim, geç kalan sensin.',
      'Kaynağa uzaklığım {katman} basamak, ona göre güven.'
    ],
    'ping': [
      'Orada mısın? (sıra {sira})',
      'Ping.',
      'Ses ver, gerisini istemem.',
      'Bir şey yok, sesini duymak istedim.'
    ],
    'ping-cevap': [
      'Buradayım. (sıra {sira})',
      'Pong.',
      'Duydum, aynısını geri yolluyorum.',
      '{gecikme} sürdü ama geldim.'
    ],
    'icmp-ulasilamaz': [
      'Oraya ulaştıramadım. Sebep: {neden}',
      'Paketin elimde kaldı: {neden}',
      'İletemedim, kusura bakma.',
      'Kapı duvar. {neden}'
    ],
    'icmp-sure-doldu': [
      'Paketinin ömrü bende bitti, başın sağ olsun.',
      'Buraya kadarmış. {neden}',
      'Yolun bu durağında süre doldu.',
      'Paketini burada indirdim, bileti bitmişti.'
    ],
    'icmp-buyuk': [
      'Paket kapıdan sığmadı. En fazla {mtu} geçer.',
      'Büyük geldi, küçültüp yolla.',
      'Bu yoldan bu boyda geçilmez. Sınır: {mtu}',
      'Biraz daha küçük paketle, yine beklerim.'
    ],
    'diger': [
      'Bir şey söyledim ama bu sohbette çevirmeni yok.',
      'Kendi aramızda bir protokol: {aciklama}',
      'Teknik bir mesele, seni sıkmayayım.',
      '{aciklama}. Bilen anladı.'
    ]
  };

  CUMLELER['tcp-rst:koptu'] = CUMLELER['tcp-rst'];

  // Olayın durumuna göre cümle ve açıklama alt türü
  function altTur(o) {
    var v = o.veri || {}, kod;
    switch (o.tur) {
      case 'arp-soru': case 'ndp-soru': return v.yoklama ? 'yoklama' : '';
      case 'dhcp-istek': 
        // Sunucu kimliği yalnızca bir teklif seçilirken yazılır (RFC 2131)
        if (v.yenileme || (v.ip && !v.sunucu && o.kime !== 'herkes')) return 'yenileme';
        return v.ip && !v.sunucu ? 'hatirlama' : '';
      case 'dns-cevap':
        if (Array.isArray(v.cevaplar) && !v.cevaplar.length) return v.kesildi ? 'sigmadi' : v.yonlendirme ? 'yonlendirme' : 'bos';
        return '';
      case 'ssdp': return v.yontem === 'M-SEARCH' ? 'arama' : /byebye/i.test(v.durum || '') ? 'veda' : '';
      case 'tcp-ack': return v.canliCevabi ? 'canli' : v.pencereAcildi ? 'acildi' : v.pencereGuncelleme ? 'pencere' : o.adet > 1 ? 'coklu' : '';
      case 'tcp-canli-mi': return v.pencereYoklama ? 'yoklama' : '';
      case 'tcp-veri': return o.adet > 1 ? 'coklu' : v.sirasiz ? 'sirasiz' : v.pencereYoklama ? 'yoklama' : '';
      case 'tcp-tekrar': return /^SYN/.test(v.tekrarlanan || '') ? 'syn' : o.adet > 1 ? 'coklu' : '';
      case 'tcp-rst': return v.reddedildi ? 'ret' : v.kurulmustu ? 'koptu' : '';
      case 'quic': return v.paketTuru && v.paketTuru !== '1-RTT' ? 'tanisma' : o.adet > 1 ? 'coklu' : '';
      case 'tcp-cift-ack': case 'udp': return o.adet > 1 ? 'coklu' : '';
      case 'tls-sunucu': return v.yenidenDene ? 'yeniden' : '';
      case 'tls-uyari': return v.sifreli ? 'sifreli' : /close_notify/i.test(v.uyari || '') ? 'kapanis' : '';
      case 'tls-veri': return o.adet > 1 ? 'coklu' : /el sıkışma|ChangeCipherSpec|Merhaba/i.test(v.aciklama || '') ? 'elsikisma' : '';
      case 'http-cevap':
        kod = Number(v.kod);
        return kod === 304 ? 'degismedi' : kod >= 500 ? 'sunucu' : kod >= 400 ? 'istemci' : kod >= 300 ? 'yon' : kod === 101 ? 'gecis' : kod >= 100 && kod < 200 ? 'ara' : '';
    }
    return '';
  }

  // ---------- biçimleme ----------

  function sayi(n) { return typeof n === 'number' ? n.toLocaleString('tr-TR', { maximumFractionDigits: 3 }) : String(n); }
  function bayt(n) { return typeof n === 'number' ? sayi(n) + ' bayt' : String(n); }
  function sure(n) {
    if (typeof n !== 'number') return String(n);
    if (n === 0xffffffff) return 'süresiz';
    var b = [[86400, 'gün'], [3600, 'saat'], [60, 'dakika']];
    for (var i = 0; i < 3; i++) if (n >= b[i][0] && n % b[i][0] === 0) return sayi(n / b[i][0]) + ' ' + b[i][1];
    return sayi(n) + ' saniye';
  }
  var GIZLI = '•••';

  function karma(s) {                              // FNV-1a
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13;
    return h >>> 0;
  }

  function kisiAdi(id, kisiler) {
    if (id === 'herkes') return 'Herkes';
    var k = kisiler instanceof Map ? kisiler.get(id) : (kisiler || []).find(function (x) { return x.id === id; });
    return k ? k.ad : id || 'Bilinmeyen';
  }

  function gizliMi(o, a) { return !!(o.gizli && o.gizli.indexOf(a) >= 0); }

  function doldurucu(o, kisiler, icerikGoster) {
    var v = o.veri || {};
    return function (a) {
      var d;
      if (a === 'kime') return kisiAdi(o.kime, kisiler);
      if (a === 'kimden') return kisiAdi(o.kimden, kisiler);
      if (a === 'adet') return o.adet ? sayi(o.adet) : undefined;
      if (a === 'cevap') {
        if (!Array.isArray(v.cevaplar) || !v.cevaplar.length) return undefined;
        return v.cevaplar[0] + (v.cevaplar.length > 1 ? ' (ve ' + (v.cevaplar.length - 1) + ' kayıt daha)' : '');
      }
      if (a === 'gecikme') return typeof v.gecikmeMs === 'number' ? sayi(v.gecikmeMs) + ' milisaniye' : undefined;
      d = v[a];
      if (d === undefined || d === null || d === '' || (a === 'boy' && d === 0)) return undefined;
      if (gizliMi(o, a) && !icerikGoster) return GIZLI;
      if (a === 'boy' || a === 'pencere' || a === 'mtu') return bayt(d);
      if (a === 'sure') return sure(d);
      return String(d);
    };
  }

  function cumle(o, kisiler, secenek) {
    if (o.soz) return o.soz;
    var alt = altTur(o), liste = CUMLELER[alt ? o.tur + ':' + alt : o.tur] || CUMLELER.diger;
    var al = doldurucu(o, kisiler, secenek && secenek.icerikGoster);
    var uygun = liste.filter(function (c) {
      return (c.match(/\{(\w+)\}/g) || []).every(function (y) { return al(y.slice(1, -1)) !== undefined; });
    });
    var c = uygun[karma([o.tur, o.kimden, o.kime, o.t, o.no || 0].join('|')) % uygun.length];
    return c.replace(/\{(\w+)\}/g, function (_, y) { return al(y); });
  }

  // ---------- "Aslında ne oldu" ----------

  var ASLINDA = {
    'arp-soru': 'ARP isteği: Cihaz, aynı yerel ağdaki bir IPv4 adresinin hangi MAC adresinde olduğunu sordu. İstek genellikle ağdaki herkese yayınlanır.',
    'arp-soru:yoklama': 'ARP yoklaması: Cihaz, kullanmak istediği IPv4 adresi başkasında mı diye sordu. Gönderen IP alanı 0.0.0.0 olduğu için kimsenin ARP tablosu değişmez.',
    'arp-cevap': 'ARP cevabı: Adresin sahibi MAC adresini bildirdi. Soran cihaz bu eşleşmeyi bir süre ARP tablosunda tutar. ARP’de kimlik doğrulama yoktur.',
    'arp-duyuru': 'Karşılıksız ARP: Cihaz kendi IP ve MAC eşleşmesini sorulmadan duyurdu. Adres yeni alındığında ya da başka bir ağ kartına geçtiğinde görülür.',
    'ndp-soru': 'Komşu isteği (Neighbor Solicitation): IPv6’da ARP’nin işini ICMPv6 üstünden NDP görür. Cihaz bir IPv6 adresinin bağlantı katmanı adresini sordu ya da komşunun hâlâ ulaşılabilir olduğunu denetledi.',
    'ndp-soru:yoklama': 'Yinelenen adres denetimi (DAD): Cihaz, almak istediği IPv6 adresi kullanımda mı diye sordu. Kaynak adres "::" olur; cevap gelmezse adres kullanılabilir.',
    'ndp-cevap': 'Komşu duyurusu (Neighbor Advertisement): Cihaz bu IPv6 adresinin kendisinde olduğunu bildirdi.',
    'dhcp-kesif': 'DHCP Discover: Adresi olmayan istemci, ağdaki DHCP sunucularını bulmak için yayın yaptı.',
    'dhcp-teklif': 'DHCP Offer: Sunucu, istemciye kullanabileceği bir IP adresi ve ağ ayarları önerdi. Adres henüz kesinleşmedi.',
    'dhcp-istek': 'DHCP Request: İstemci belirli bir adresi istedi. Birden çok teklif geldiyse diğer sunucular da bu yayından seçilmediklerini anlar.',
    'dhcp-istek:yenileme': 'DHCP Request (yenileme): İstemci, elindeki adresin kira süresini uzatmak istedi. Bu genellikle sürenin yarısında yapılır.',
    'dhcp-istek:hatirlama': 'DHCP Request: İstemci daha önce kullandığı adresi, keşif yapmadan yayınla istedi. Ağa yeniden bağlanınca ya da kira süresinin sonuna yaklaşınca görülür.',
    'dhcp-onay': 'DHCP ACK: Sunucu isteği onayladı. İstemci bildirilen süre boyunca adresi ve gönderilen ağ ayarlarını kullanabilir.',
    'dhcp-ret': 'DHCP NAK: Sunucu isteği reddetti. İstenen adres bu ağ için geçersiz ya da kirası sona ermiş olabilir; istemci keşfe baştan başlar.',
    'dhcp-birakma': 'DHCP Release: İstemci adresini süresi dolmadan geri verdi. Sunucu bu iletiye cevap vermez.',
    'dns-soru': 'DNS sorgusu: Cihaz bir alan adına ait kaydı sordu. A kaydı IPv4, AAAA kaydı IPv6 adresi verir. Klasik DNS şifresizdir; yoldaki biri sorulan adı görebilir.',
    'dns-cevap': 'DNS cevabı: Sunucu istenen kayıtları döndürdü. Cihaz cevabı, kayıttaki yaşam süresi (TTL) boyunca önbellekte tutabilir.',
    'dns-cevap:bos': 'Boş DNS cevabı (NODATA): Hata yok, ancak sorulan türde kayıt dönmedi. Örneğin adın yalnızca IPv4 adresi varken AAAA sorulduğunda görülür.',
    'dns-cevap:yonlendirme': 'DNS yönlendirmesi: Sunucu adresi vermedi, bu alandan sorumlu DNS sunucularını gösterdi. Çözümleyici sıradaki soruyu onlardan birine sorar.',
    'dns-cevap:sigmadi': 'Kesilmiş DNS cevabı: Cevap UDP iletisine sığmadığı için TC işareti kondu. İstemci aynı soruyu TCP üstünden yineler.',
    'dns-yok': 'NXDOMAIN: DNS’e göre bu ad hiçbir kayıt türü için yok. Ad yanlış yazılmış, silinmiş ya da hiç kaydedilmemiş olabilir; ters DNS’te (PTR) sık görülür.',
    'dns-hata': 'DNS hatası: Sunucu soruyu cevaplayamadı. SERVFAIL çözümleme sırasında sorun çıktığını, REFUSED sunucunun soruyu cevaplamayı reddettiğini gösterir.',
    'mdns-soru': 'mDNS sorgusu: Ad, bir DNS sunucusu yerine yerel ağdaki cihazlara çoklu yayınla (UDP 5353) soruldu. ".local" adları böyle çözülür.',
    'mdns-cevap': 'mDNS cevabı: Cihaz kendi adını ya da sunduğu hizmeti yerel ağa bildirdi. Bu, sorulmadan da yapılabilir.',
    'ssdp': 'SSDP duyurusu ya da cevabı: UPnP cihazı, sunduğu hizmeti SSDP ile tanıttı.',
    'ssdp:arama': 'SSDP araması (M-SEARCH): Cihaz, yerel ağdaki UPnP cihazlarını bulmak için UDP 1900’e çoklu yayın yaptı.',
    'ssdp:veda': 'SSDP vedası (ssdp:byebye): UPnP cihazı bu hizmetin artık sunulmadığını duyurdu.',
    'tcp-syn': 'TCP SYN: Üçlü el sıkışmanın ilk adımı. İstemci bağlantı istedi ve başlangıç sıra numarasını bildirdi.',
    'tcp-synack': 'TCP SYN-ACK: El sıkışmanın ikinci adımı. Karşı taraf bağlantıyı kabul etti, istemcinin numarasını onayladı ve kendi başlangıç numarasını bildirdi.',
    'tcp-ack': 'TCP ACK: Alıcı, onay numarasına kadar olan bütün baytları aldığını bildirdi.',
    'tcp-ack:coklu': 'Art arda TCP ACK: Alıcı, veri geldikçe aldığı son noktayı bildirdi. Onaylar birikimlidir; her biri öncekini de kapsar.',
    'tcp-ack:canli': 'Canlılık cevabı: Karşı tarafın "keep-alive" yoklamasına onayla karşılık verildi. Bağlantı hâlâ açık.',
    'tcp-ack:pencere': 'Pencere güncellemesi: Alıcı yeni veri onaylamadı, yalnızca ne kadar veri kabul edebileceğini yeniden bildirdi.',
    'tcp-ack:acildi': 'Pencere yeniden açıldı: Alıcının dolu tamponunda yer açıldı; gönderen veri yollamayı sürdürebilir.',
    'tcp-veri': 'TCP veri parçası: Uygulamanın verisi sıra numarasıyla gönderildi. Alıcı parçaları bu numaraya göre dizer ve onaylar.',
    'tcp-veri:coklu': 'Art arda TCP veri parçaları: Veri, bağlantının taşıyabileceği boyda parçalara bölünerek gönderildi. Burada tek satırda toplandı.',
    'tcp-veri:sirasiz': 'Sırasız gelen parça: Sıra numarası, daha önce görülen bir parçadan küçük ve o boşluğu dolduruyor. Kısa sürede geldiği için yeniden gönderim değil, yolda yer değiştirme sayıldı; bu bir tahmindir.',
    'tcp-veri:yoklama': 'Sıfır pencere yoklaması: Alıcının tamponu doluyken gönderen, yer açıldı mı diye tek baytlık bir parça yolladı.',
    'tcp-fin': 'TCP FIN: Gönderen kendi yönünde veri göndermeyi bitirdi. Karşı taraf kendi yönünü ayrıca kapatır.',
    'tcp-rst': 'TCP RST: Bağlantı isteği reddedildi, yarıda bırakıldı ya da var olan bağlantı bir anda kesildi. Kapalı porta gelen isteklerde, uygulama bağlantıyı ansızın kapattığında ya da aradaki bir güvenlik duvarı araya girdiğinde görülür.',
    'tcp-rst:ret': 'TCP RST: Bağlantı isteği reddedildi, bağlantı hiç kurulmadı. Çoğunlukla o portu dinleyen bir program olmadığını gösterir; aradaki bir güvenlik duvarı da böyle cevap verebilir.',
    'tcp-rst:koptu': 'TCP RST: Kurulmuş bağlantı bir anda kesildi. Uygulama bağlantıyı ansızın kapattığında, karşı taraf yeniden başlayıp bağlantıyı unuttuğunda ya da aradaki bir güvenlik duvarı araya girdiğinde görülür.',
    'tcp-tekrar': 'TCP yeniden gönderimi: Daha önce gönderilen sıra numaraları yeniden yollandı. Paket ya da onayı kaybolmuş veya gecikmiş olabilir.',
    'tcp-tekrar:coklu': 'Art arda yeniden gönderimler: Birden çok parça ikinci kez yollandı. Çok sayıda görülmesi yolda kayıp olduğunu düşündürür.',
    'tcp-tekrar:syn': 'Yinelenen el sıkışma paketi: Beklenen cevap gelmeyince SYN ya da SYN-ACK yeniden gönderildi. Karşı taraf kapalı, meşgul ya da bir güvenlik duvarının arkasında olabilir.',
    'tcp-cift-ack': 'Yinelenen ACK: Alıcı aynı onay numarasını tekrarladı; sırası gelen parça eksik ama sonrakiler ulaşıyor olabilir. Üç yinelenen ACK, gönderenin beklemeden yeniden göndermesini tetikler.',
    'tcp-cift-ack:coklu': 'Art arda yinelenen ACK’ler: Alıcı aynı noktada bekliyor. Üç yinelenen ACK, gönderenin süre dolmadan yeniden göndermesini (hızlı yeniden gönderim) tetikler.',
    'tcp-sifir-pencere': 'Sıfır pencere: Alıcının tamponu doldu ve gönderenden durmasını istedi. Neden çoğunlukla ağ değil, veriyi yeterince hızlı okumayan uygulamadır.',
    'tcp-canli-mi': 'TCP keep-alive: Boştaki bağlantının hâlâ açık olup olmadığı yoklandı. Paket, zaten onaylanmış son sıra numarasını kullanır.',
    'tcp-canli-mi:yoklama': 'Sıfır pencere yoklaması: Alıcı yer kalmadığını bildirmişti. Gönderen, onaylanmış son sıra numarasıyla boş bir paket yollayıp pencerenin açılıp açılmadığını sordu.',
    'tls-istemci': 'TLS ClientHello: İstemci desteklediği sürümleri ve şifre takımlarını bildirdi. Bağlanmak istediği alan adı (SNI) genellikle bu iletide açık görünür.',
    'tls-sunucu': 'TLS ServerHello: Sunucu kullanılacak sürümü ve şifre takımını seçti. TLS 1.3’te bundan sonraki el sıkışma iletileri şifrelidir.',
    'tls-sunucu:yeniden': 'HelloRetryRequest: Sunucu, istemcinin gönderdiği anahtar payını kullanamadı ve başka bir grupla yeniden ClientHello istedi.',
    'tls-uyari': 'TLS uyarısı: Taraflardan biri güvenlik katmanında bir sorun bildirdi. Ölümcül uyarılardan sonra bağlantı kapanır.',
    'tls-uyari:kapanis': 'TLS close_notify: Gönderen şifreli oturumu olağan biçimde kapattı. Bu bir hata değildir; verinin yolda kesilmediğini gösterir.',
    'tls-uyari:sifreli': 'Şifreli TLS uyarısı: Kaydın uyarı olduğu görülüyor, içeriği şifreli. Bağlantı sonunda çoğunlukla olağan kapanış bildirimidir.',
    'tls-veri': 'Şifreli TLS verisi: İçeriği yalnızca iki uç okuyabilir. Kayıttan kimin kiminle, ne zaman ve ne kadar konuştuğu görülür.',
    'tls-veri:coklu': 'Art arda şifreli TLS verisi: İçerik okunamaz; paket sayısı, boyutu ve zamanı görülür. Burada tek satırda toplandı.',
    'tls-veri:elsikisma': 'TLS el sıkışmasının ara adımı: Taraflar sertifika, anahtar ya da "artık şifreliyoruz" bilgisini paylaşıyor.',
    'http-istek': 'HTTP isteği: İstemci bir kaynak istedi. Bu bağlantı şifresizdir; adres yolu, başlıklar ve gövde yoldaki herkesçe okunabilir.',
    'http-cevap': 'HTTP cevabı: Sunucu isteği başarıyla karşıladı (2xx). Bu bağlantı şifresizdir.',
    'http-cevap:ara': 'HTTP ara cevabı (1xx): Sunucu isteği aldı, asıl cevap daha sonra gelecek.',
    'http-cevap:gecis': 'HTTP 101 Switching Protocols: Sunucu, bağlantının başka bir protokolle (örneğin WebSocket) sürmesini kabul etti.',
    'http-cevap:yon': 'HTTP yönlendirmesi (3xx): Sunucu istemciyi başka bir adrese gönderdi. Sık görülen örnek, http’den https’ye geçiştir.',
    'http-cevap:degismedi': 'HTTP 304 Not Modified: İstemcinin önbelleğindeki kopya hâlâ geçerli, bu yüzden gövde yeniden gönderilmedi.',
    'http-cevap:istemci': 'HTTP istemci hatası (4xx): Sunucu isteği bu hâliyle karşılayamadı. 404 kaynağın bulunamadığını, 401 kimlik doğrulama gerektiğini, 403 erişime izin verilmediğini gösterir.',
    'http-cevap:sunucu': 'HTTP sunucu hatası (5xx): İstek ulaştı ama sunucu tarafında işlenirken sorun çıktı.',
    'quic': 'QUIC paketi: HTTP/3’ün de kullandığı, UDP üstünde çalışan taşıma protokolü. El sıkışması TLS 1.3 ile birleşiktir ve uygulama verisi şifrelidir.',
    'quic:tanisma': 'QUIC el sıkışması: Uzun başlıklı bu paketler bağlantıyı kurar. Taşıma ve TLS 1.3 el sıkışması birlikte yürüdüğü için bağlantı daha az gidiş dönüşle hazır olur.',
    'quic:coklu': 'Art arda QUIC paketleri: Şifreli veri UDP üstünden aktı. Onay ve yeniden gönderim işini UDP değil, QUIC’in kendisi yapar.',
    'udp': 'UDP paketi: Bağlantı kurulmadan gönderildi. UDP’nin kendisinde onay, sıra ya da yeniden gönderim yoktur; gerekiyorsa üstündeki uygulama sağlar.',
    'udp:coklu': 'Art arda UDP paketleri: Bağlantı kurulmadan gönderildi. Kaybolan olursa UDP bunu fark etmez. Burada tek satırda toplandı.',
    'ntp-soru': 'NTP isteği: Cihaz, saatini ayarlamak için bir zaman sunucusuna sordu (UDP 123).',
    'ntp-cevap': 'NTP cevabı: Sunucu isteği aldığı ve cevabı yolladığı anları bildirdi. İstemci bunlarla hem saat farkını hem yoldaki gecikmeyi hesaplar.',
    'ping': 'ICMP yankı isteği (Echo Request): Cihaz, karşı tarafa ulaşılıp ulaşılamadığını ve gidiş dönüş süresini ölçmek için yolladı.',
    'ping-cevap': 'ICMP yankı cevabı (Echo Reply): Karşı taraf aynı veriyi geri gönderdi. Ping’e cevap gelmemesi tek başına cihazın kapalı olduğunu göstermez; güvenlik duvarı da engelleyebilir.',
    'icmp-ulasilamaz': 'ICMP hedefe ulaşılamıyor: Yoldaki bir yönlendirici ya da hedefin kendisi paketi teslim edemediğini bildirdi.',
    'icmp-sure-doldu': 'ICMP süre aşımı: Paketin atlama sayısı (TTL) bir yönlendiricide sıfıra indi ya da parçaları zamanında birleşmedi. Traceroute yoldaki durakları TTL’yi bilerek kısa tutup bu iletiyle bulur.',
    'icmp-buyuk': 'ICMP paket çok büyük: Paket sonraki bağlantının en büyük boyunu (MTU) aşıyor ve bölünemiyor. Gönderen daha küçük paket yollamalı; bu ileti engellenirse bağlantı takılabilir.',
    'diger': 'Bu paket için ayrı bir sohbet çevirisi yok. Bilinen kadarı teknik ayrıntılarda.'
  };

  function aslinda(o) {
    var v = o.veri || {}, alt = altTur(o), m = ASLINDA[alt ? o.tur + ':' + alt : o.tur] || ASLINDA.diger;
    if (o.tur === 'diger' && v.parcaKaymasi) m = 'Parçalanmış IP paketi: Büyük bir paket yola sığması için bölündü. Bu devam parçasında port bilgisi bulunmaz; parçaları hedef cihaz birleştirir.';
    if (v.ech) m += ' Burada şifreli ClientHello (ECH) uzantısı var; görünen ad gerçek hedef olmayabilir.';
    if (v.tahmin) m += ' Bağlantının başı görülmediği için QUIC olduğu UDP 443’ten tahmin edildi.';
    if (v.oncesiEksik) m += ' Bundan önceki bazı baytlar kayıtta görünmüyor.';
    if (v.tcp && /^dns/.test(o.tur)) m += ' Bu ileti TCP üstünden gitti.';
    return m;
  }

  // ---------- teknik alanlar ----------

  var ALAN = {
    ip: 'IP adresi', soranIp: 'Soranın IP adresi', mac: 'MAC adresi', sure: 'Kira süresi', sunucu: 'Sunucu', agGecidi: 'Ağ geçidi', dnsSunuculari: 'DNS sunucuları',
    istemciAdi: 'Cihazın bildirdiği ad', ad: 'Ad', kayit: 'Kayıt türü', cevaplar: 'Cevaplar', kod: 'Kod', kimlik: 'Kimlik', port: 'Hizmet portu', kaynakPort: 'Kaynak port',
    hedefPort: 'Hedef port', seq: 'Sıra numarası', ack: 'Onay numarası', boy: 'Veri boyu', pencere: 'Pencere', pencereHam: 'Pencere (ölçeklenmemiş)', sni: 'Sunucu adı (SNI)',
    surum: 'Sürüm', alpn: 'Uygulama protokolü (ALPN)', uyari: 'Uyarı', duzey: 'Düzey', yontem: 'Yöntem', yol: 'Yol', sorgu: 'Sorgu', govde: 'Gövdenin başı', icerikTuru: 'İçerik türü',
    sira: 'Sıra', ttl: 'TTL', neden: 'Neden', mtu: 'En büyük paket (MTU)', gecikmeMs: 'Gidiş dönüş', aciklama: 'Açıklama', vlan: 'VLAN', katman: 'Katman (stratum)',
    paketTuru: 'Paket türü', durum: 'Bildirim', kacinci: 'Kaçıncı yineleme', tekrarlanan: 'Yeniden gönderilen', ilgiliHedef: 'İlgili hedef', ilgiliProtokol: 'İlgili protokol',
    ilgiliPort: 'İlgili port', parcaKaymasi: 'Parça kayması', sonParca: 'Son parça', ilkParca: 'İlk parça', soruSayisi: 'Soru sayısı', yoklama: 'Çakışma yoklaması',
    yenileme: 'Kira yenileme', kesildi: 'Kesilmiş (TC)', yonlendirme: 'Yönlendirme', tcp: 'TCP üstünden', ech: 'ECH uzantısı', yenidenDene: 'HelloRetryRequest', sifreli: 'İçeriği şifreli', tahmin: 'Tahmin',
    sirasiz: 'Sırasız', oncesiEksik: 'Öncesi kayıtta yok', pencereYoklama: 'Pencere yoklaması', pencereGuncelleme: 'Pencere güncellemesi', pencereAcildi: 'Pencere yeniden açıldı',
    canliCevabi: 'Keep-alive cevabı', yonlendirici: 'Yönlendirici', istenmeden: 'Sorulmadan',
    reddedildi: 'İstek reddedildi', kurulmustu: 'Bağlantı kurulmuştu'
  };
  // Soruda IP arananın, MAC soranındır; aynı cihazınmış gibi görünmesin
  var SORU_ALANI = { ip: 'Sorulan IP adresi', mac: 'Soranın MAC adresi' };

  // [{ anahtar, ad, deger, gizli }]; gizli: true ise arayüz "içeriği göster" demeden değer yerine ••• gelir
  function alanlar(o, secenek) {
    var v = o.veri || {}, r = [], goster = secenek && secenek.icerikGoster;
    function ekle(anahtar, ad, deger, gizli) { r.push({ anahtar: anahtar, ad: ad, deger: gizli && !goster ? GIZLI : deger, gizli: !!gizli }); }
    if (o.no) ekle('no', 'Paket no', o.adet > 1 ? sayi(o.no) + ' ve sonrası' : sayi(o.no));
    if (o.adet > 1) ekle('adet', 'Toplanan paket', sayi(o.adet));
    if (o.ackSayisi) ekle('ackSayisi', 'Aradaki onaylar', sayi(o.ackSayisi));
    if (o.kaynak) ekle('kaynak', 'Kaynak', o.kaynak);
    if (o.hedef) ekle('hedef', 'Hedef', o.hedef);
    Object.keys(v).forEach(function (a) {
      var d = v[a];
      if (d === undefined || d === null) return;
      if (Array.isArray(d)) d = d.length ? d.join(', ') : 'yok';
      else if (d === true) d = 'evet';
      else if (d === false) d = 'hayır';
      else if (a === 'boy' || a === 'pencere' || a === 'mtu') d = bayt(d);
      else if (a === 'sure') d = sure(d);
      else if (a === 'gecikmeMs') d = sayi(d) + ' ms';
      else d = String(d);
      ekle(a, (/^(arp|ndp)-soru$/.test(o.tur) && SORU_ALANI[a]) || ALAN[a] || a, d, gizliMi(o, a));
    });
    return r;
  }

  var TUR_ADI = {
    'arp-soru': 'ARP isteği', 'arp-cevap': 'ARP cevabı', 'arp-duyuru': 'ARP duyurusu', 'ndp-soru': 'NDP komşu isteği', 'ndp-cevap': 'NDP komşu duyurusu',
    'dhcp-kesif': 'DHCP Discover', 'dhcp-teklif': 'DHCP Offer', 'dhcp-istek': 'DHCP Request', 'dhcp-onay': 'DHCP ACK', 'dhcp-ret': 'DHCP NAK', 'dhcp-birakma': 'DHCP Release',
    'dns-soru': 'DNS sorgusu', 'dns-cevap': 'DNS cevabı', 'dns-yok': 'DNS NXDOMAIN', 'dns-hata': 'DNS hatası', 'mdns-soru': 'mDNS sorgusu', 'mdns-cevap': 'mDNS cevabı', 'ssdp': 'SSDP',
    'tcp-syn': 'TCP SYN', 'tcp-synack': 'TCP SYN-ACK', 'tcp-ack': 'TCP ACK', 'tcp-veri': 'TCP verisi', 'tcp-fin': 'TCP FIN', 'tcp-rst': 'TCP RST', 'tcp-tekrar': 'TCP yeniden gönderim',
    'tcp-cift-ack': 'Yinelenen ACK', 'tcp-sifir-pencere': 'Sıfır pencere', 'tcp-canli-mi': 'TCP keep-alive', 'tls-istemci': 'TLS ClientHello', 'tls-sunucu': 'TLS ServerHello',
    'tls-uyari': 'TLS uyarısı', 'tls-veri': 'TLS verisi', 'http-istek': 'HTTP isteği', 'http-cevap': 'HTTP cevabı', 'quic': 'QUIC', 'udp': 'UDP', 'ntp-soru': 'NTP isteği', 'ntp-cevap': 'NTP cevabı',
    'ping': 'Ping isteği', 'ping-cevap': 'Ping cevabı', 'icmp-ulasilamaz': 'ICMP ulaşılamıyor', 'icmp-sure-doldu': 'ICMP süre aşımı', 'icmp-buyuk': 'ICMP paket çok büyük', 'diger': 'Diğer'
  };

  function satir(o, kisiler, secenek) {
    return { kimden: kisiAdi(o.kimden, kisiler), kime: kisiAdi(o.kime, kisiler), metin: cumle(o, kisiler, secenek), turAdi: TUR_ADI[o.tur] || o.tur, aslinda: aslinda(o), alanlar: alanlar(o, secenek) };
  }

  var disa = { cumle: cumle, aslinda: aslinda, alanlar: alanlar, satir: satir, kisiAdi: kisiAdi, turAdi: function (t) { return TUR_ADI[t] || t; }, TURLER: Object.keys(TUR_ADI), CUMLELER: CUMLELER, ASLINDA: ASLINDA };
  if (typeof module !== 'undefined' && module.exports) module.exports = disa;
  else kok.Ceviri = disa;
})(typeof window !== 'undefined' ? window : globalThis);
