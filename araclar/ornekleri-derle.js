// ornekler/*.json dosyalarını denetler ve js/ornekler.js dosyasını üretir.
// Kullanım: node araclar/ornekleri-derle.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const KOK = path.join(__dirname, '..');
const KATEGORILER = ['tanisma', 'isim', 'baglanti', 'guvenlik', 'web', 'teshis', 'ariza', 'ev', 'ileri'];
const CIHAZLAR = ['laptop', 'telefon', 'masaustu', 'yonlendirici', 'anahtar', 'dns', 'sunucu', 'yazici', 'tv', 'kamera', 'buzdolabi', 'bilinmeyen'];
const ADRES = /^(192\.0\.2|198\.51\.100|203\.0\.113|192\.168\.1)\.\d{1,3}$|^2001:db8:|^169\.254\./;
const ALAN = /(^|\.)(example\.(com|org|net)|example|local|in-addr\.arpa)$/;

function oku() {
  return KATEGORILER.flatMap((k) => JSON.parse(fs.readFileSync(path.join(KOK, 'ornekler', k + '.json'), 'utf8')));
}

// Sıra numarası, onay, boy, TTL ve soru-cevap eşleşmesi gibi değerleri denetler; hata listesi döner.
function denetle(s, turler) {
  const h = [], kisi = new Map(s.kisiler.map((k) => [k.id, k]));
  const hata = (i, m) => h.push(`${s.id}${i === null ? '' : ' #' + (i + 1) + ' ' + s.olaylar[i].tur}: ${m}`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id)) hata(null, 'kimlik biçimi');
  if (!KATEGORILER.includes(s.kategori) || ![1, 2, 3].includes(s.seviye)) hata(null, 'kategori ya da seviye');
  if (s.ozet.length > 90) hata(null, 'özet uzun');
  if (!s.ders || !s.baslik || kisi.size !== s.kisiler.length) hata(null, 'eksik alan ya da yinelenen kişi');
  for (const k of s.kisiler) if (!CIHAZLAR.includes(k.cihaz) || !ADRES.test(k.adres)) hata(null, 'kişi ' + k.id);

  const akis = new Map(), pingler = [], sorular = [], istekler = [];
  let mtu = null, dhcpIstek = null, sonT = 0;
  s.olaylar.forEach((o, i) => {
    const v = o.veri;
    if (!turler.includes(o.tur)) hata(i, 'bilinmeyen tür');
    if (!kisi.has(o.kimden) || (o.kime !== 'herkes' && !kisi.has(o.kime))) return hata(i, 'bilinmeyen kişi');
    if (!(o.t >= sonT)) hata(i, 'zaman geri gidiyor');
    sonT = o.t;
    for (const a of ['ip', 'sunucu']) if (v[a] && /^[\d.]+$/.test(v[a]) && !ADRES.test(v[a])) hata(i, a + ' ' + v[a]);
    for (const a of ['ad', 'sni']) if (v[a] && !/^(urn|upnp):/.test(v[a]) && !ALAN.test(v[a])) hata(i, a + ' ' + v[a]);
    if (v.mac && !/^00:00:5e:00:53:[0-9a-f]{2}$/.test(v.mac)) hata(i, 'mac ' + v.mac);
    if (v.ttl !== undefined && !(v.ttl >= 1 && v.ttl <= 255)) hata(i, 'ttl');
    if (v.port !== undefined && !(v.port >= 1 && v.port <= 65535)) hata(i, 'port');

    if (/^tcp-/.test(o.tur)) {
      const a = [o.kimden, o.kime].sort().join('|') + '|' + v.port, A = akis.get(a) || akis.set(a, {}).get(a);
      const y = (A[o.kimden] ||= {}), d = (A[o.kime] ||= {});
      const boy = v.boy || 0;
      if (o.tur === 'tcp-syn' || o.tur === 'tcp-synack') {
        if (o.tur === 'tcp-synack' && v.ack !== d.syn + 1) hata(i, `ack ${v.ack}, beklenen ${d.syn + 1}`);
        if (o.tur === 'tcp-syn') { delete d.syn; delete d.sonraki; delete d.ack; }
        Object.assign(y, { syn: v.seq, sonraki: v.seq + 1, ack: v.ack });
        // Eşzamanlı açılışta karşı tarafın SYN'i silinmesin
        if (o.tur === 'tcp-syn' && s.olaylar[i - 1] && s.olaylar[i - 1].tur === 'tcp-syn' && s.olaylar[i - 1].kimden === o.kime) Object.assign(d, { syn: s.olaylar[i - 1].veri.seq, sonraki: s.olaylar[i - 1].veri.seq + 1 });
        return;
      }
      if (v.seq === undefined) return;                    // sıra numarası verilmemiş satır
      if (o.tur === 'tcp-rst') {
        if ((y.sonraki === undefined && d.syn !== undefined) !== !!v.reddedildi) hata(i, 'reddedildi işareti duruma uymuyor');
        if (v.kurulmustu && (y.ack === undefined || d.ack === undefined)) hata(i, 'bağlantı kurulmamış');
        if (y.sonraki === undefined && d.syn !== undefined && (v.seq !== 0 || v.ack !== d.sonraki)) hata(i, 'kapalı port RST değerleri');
        if (y.sonraki !== undefined && v.seq !== y.sonraki) hata(i, `seq ${v.seq}, beklenen ${y.sonraki}`);
        return;
      }
      if (o.tur === 'tcp-canli-mi') { if (y.sonraki !== undefined && v.seq !== y.sonraki - 1) hata(i, 'yoklama seq'); }
      else if (o.tur === 'tcp-tekrar') { if (y.sonraki !== undefined && v.seq + boy > y.sonraki) hata(i, 'tekrar yeni veri taşıyor'); if (mtu && boy + mtu.baslik > mtu.deger) hata(i, 'MTU aşılıyor'); }
      else {
        if (y.sonraki !== undefined && v.seq !== y.sonraki) hata(i, `seq ${v.seq}, beklenen ${y.sonraki}`);
        y.sonraki = v.seq + boy + (o.tur === 'tcp-fin' ? 1 : 0);
      }
      if (v.ack !== undefined) {
        if (d.sonraki !== undefined && v.ack > d.sonraki) hata(i, `ack ${v.ack}, karşı taraf ${d.sonraki} noktasında`);
        if (y.ack !== undefined && v.ack < y.ack) hata(i, 'ack geri gidiyor');
        if (o.tur === 'tcp-cift-ack' && v.ack !== y.ack) hata(i, 'yinelenen ack farklı');
        if (d.sonraki === undefined) d.sonraki = v.ack;
        y.ack = v.ack;
      }
      if ((o.tur === 'tcp-sifir-pencere') !== (v.pencere === 0)) hata(i, 'pencere');
    } else if (/^(tls|http|diger)/.test(o.tur)) {
      // Üst katman satırları da aynı TCP akışında bayt taşır; boyu bilinmiyorsa takip bırakılır
      const cift = [o.kimden, o.kime].sort().join('|') + '|';
      for (const [a, A] of akis) if (a.startsWith(cift) && A[o.kimden] && A[o.kimden].sonraki !== undefined) {
        if (v.boy && /^tls/.test(o.tur)) A[o.kimden].sonraki += v.boy; else akis.delete(a);
      }
    }
    if (/^tcp-/.test(o.tur)) return;
    if (o.tur === 'ping') pingler.push(o);
    else if (o.tur === 'ping-cevap') { if (!pingler.some((p) => p.kimden === o.kime && p.kime === o.kimden && p.veri.sira === v.sira)) hata(i, 'eşi yok'); }
    else if (o.tur === 'icmp-sure-doldu') { const p = pingler.at(-1); if (!p || p.kimden !== o.kime) hata(i, 'eşi yok'); }
    else if (o.tur === 'icmp-buyuk') mtu = { deger: v.mtu, baslik: kisi.get(o.kime).adres.includes(':') ? 60 : 40 };
    else if (o.tur === 'dns-soru') { sorular.push(o); if (v.ad.endsWith('in-addr.arpa') !== (v.kayit === 'PTR')) hata(i, 'ters ad ve PTR'); }
    else if (/^dns-/.test(o.tur)) {
      if (!sorular.some((q) => q.kimden === o.kime && q.kime === o.kimden && q.veri.ad === v.ad && q.veri.kayit === v.kayit)) hata(i, 'sorusu yok');
      if ({ 'dns-cevap': 'NOERROR', 'dns-yok': 'NXDOMAIN', 'dns-hata': 'SERVFAIL' }[o.tur] !== v.kod) hata(i, 'kod');
      if (o.tur === 'dns-cevap' && !v.cevaplar.length && !v.kesildi && !v.yonlendirme) hata(i, 'boş cevabın nedeni belirtilmemiş');
    } else if (o.tur === 'http-istek') istekler.push(o);
    else if (o.tur === 'http-cevap') { const q = istekler.pop(); if (!q || q.kimden !== o.kime || q.kime !== o.kimden) hata(i, 'isteği yok'); }
    else if (o.tur === 'dhcp-istek') dhcpIstek = v.ip;
    else if (o.tur === 'dhcp-onay') { if (dhcpIstek && dhcpIstek !== v.ip) hata(i, 'istenen adres başka'); }
    else if (o.tur === 'tls-uyari') { if (v.boy !== 7) hata(i, 'açık uyarı 7 bayttır'); }
    else if (/^ntp/.test(o.tur)) { if (v.boy !== 48 || v.port !== 123) hata(i, 'NTP boyu ya da portu'); }
    else if (o.tur === 'ssdp') { if (!v.yontem) hata(i, 'yöntem yok, arama ile duyuru ayrılmıyor'); }
    if (/^ndp-soru$/.test(o.tur) && !v.mac && !v.yoklama) hata(i, 'MAC yok ama yoklama işareti de yok');
  });
  return h;
}

function derle(ornekler) {
  return '// Bu dosya üretilir: node araclar/ornekleri-derle.js. Elle düzenleme, ornekler/*.json dosyalarını değiştir.\n' +
    'window.ORNEKLER = [\n' + ornekler.map((o) => JSON.stringify(o)).join(',\n') + '\n];\n';
}

module.exports = { oku, denetle, derle, KOK };

if (require.main === module) {
  const turler = require('../js/ceviri.js').TURLER, o = oku();
  const h = o.flatMap((s) => denetle(s, turler));
  if (new Set(o.map((s) => s.id)).size !== o.length) h.push('yinelenen sohbet kimliği');
  if (h.length) { console.error(h.join('\n')); process.exit(1); }
  fs.writeFileSync(path.join(KOK, 'js', 'ornekler.js'), derle(o));
  console.log(o.length + ' sohbet, ' + o.reduce((t, s) => t + s.olaylar.length, 0) + ' olay yazıldı.');
}
