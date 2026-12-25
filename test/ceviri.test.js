'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../js/ceviri.js');
const C = require('../js/cozucu.js');
const P = require('./paket-kur.js');
const { ornekPaketler } = require('./ornek-kayit.js');

test('her türde ve alt türde en az 4 farklı cümle ve bir açıklama var', () => {
  for (const t of T.TURLER) assert.ok(T.CUMLELER[t] && T.ASLINDA[t], t);
  for (const [t, l] of Object.entries(T.CUMLELER)) { assert.ok(new Set(l).size >= 4, t); assert.ok(T.ASLINDA[t], t); }
  assert.deepEqual(Object.keys(T.ASLINDA).sort(), Object.keys(T.CUMLELER).sort());
});

test('verisi eksik olayda da boşluksuz cümle çıkar', () => {
  for (const tur of T.TURLER) for (let i = 0; i < 40; i++) for (const adet of [undefined, 3]) {
    const m = T.cumle({ t: i, kimden: 'a', kime: 'b', tur, adet }, []);
    assert.ok(m && !/undefined|null|[{}]/.test(m), tur + ': ' + m);
  }
});

test('tam veride bütün cümleler kullanılabilir', () => {
  const veri = { ip: '1', mac: '2', sure: 3600, ad: 'x', kayit: 'A', kod: 200, port: 1, boy: 5, pencere: 7, sni: 's', surum: 'v', uyari: 'u', yontem: 'GET', yol: '/', sunucu: 'h', cevaplar: ['c'],
    katman: 2, sira: 1, gecikmeMs: 3, neden: 'n', mtu: 1400, aciklama: 'a' };
  for (const tur of T.TURLER) {
    const g = new Set();
    for (let i = 0; i < 400; i++) g.add(T.cumle({ t: i / 7, kimden: 'a', kime: 'b', tur, veri }, []));
    assert.equal(g.size, T.CUMLELER[tur].length, tur);
  }
});

test('aynı kayıt aynı sohbet; maskeleme cümle seçimini bozmaz', () => {
  const b = P.pcap(ornekPaketler()), s = C.coz(b), m = C.maskele(s);
  const d = (x) => x.olaylar.map((o) => T.cumle(o, x.kisiler));
  assert.deepEqual(d(s), d(C.coz(b)));
const adsiz = (x) => ({ ...x, olaylar: x.olaylar.filter((o) => /^(tcp|quic|ping|ntp|udp)/.test(o.tur)) });   // cümlesinde ad geçmeyen türler
  assert.deepEqual(d(adsiz(s)), d(adsiz(m)));
});

test('soz varsa o kullanılır', () => assert.equal(T.cumle({ tur: 'ping', soz: 'Alo?' }, []), 'Alo?'));

test('gizli içerik cümlede ve alanlarda varsayılan olarak görünmez', () => {
  const s = C.coz(P.pcap(ornekPaketler()));
  for (const o of s.olaylar) assert.ok(!/sayfa|parola|govde</.test(JSON.stringify(T.satir(o, s.kisiler))));
  const i = s.olaylar.find((o) => o.tur === 'http-istek');
  assert.equal(T.alanlar(i).find((a) => a.anahtar === 'yol').deger, '•••');
  assert.equal(T.alanlar(i, { icerikGoster: true }).find((a) => a.anahtar === 'yol').deger, '/gizli/sayfa');
});

test('çözücünün ürettiği her alanın Türkçe adı var', () => {
  const s = C.coz(P.pcap(ornekPaketler()));
  for (const o of s.olaylar) for (const a of T.alanlar(o)) {
    const teknik = ['ttl', 'vlan'];
    assert.ok(a.ad !== a.anahtar || teknik.includes(a.anahtar), a.anahtar);
  }
});

test('durumlar doğru açıklanır', () => {
  const a = (tur, veri, ek) => T.aslinda({ tur, veri, ...ek });
  assert.match(a('dns-cevap', { cevaplar: [] }), /NODATA/);
  assert.match(a('http-cevap', { kod: 404 }), /4xx/);
  assert.match(a('http-cevap', { kod: '503' }), /5xx/);
  assert.match(a('tls-uyari', { uyari: 'close_notify' }), /hata değildir/);
  assert.match(a('tls-istemci', { ech: true }), /ECH/);
});

// Ağ bilgisi denetiminde bulunan yanlışlar geri gelmesin
test('ARP ve NDP sorusunda IP arananın, MAC soranın diye yazılır', () => {
  const ad = (tur) => T.alanlar({ tur, veri: { ip: '1', mac: '2' } }).map((a) => a.ad);
  for (const t of ['arp-soru', 'ndp-soru']) assert.deepEqual(ad(t), ['Sorulan IP adresi', 'Soranın MAC adresi']);
  for (const t of ['arp-cevap', 'arp-duyuru', 'ndp-cevap']) assert.deepEqual(ad(t), ['IP adresi', 'MAC adresi']);
});

test('RST: ret, kopma ve belirsiz durum ayrı açıklanır', () => {
  const e = (b, i) => ({ t: i / 100, b: P.eth(P.M.gecit, P.M.laptop, 0x800, b) }), A = '192.0.2.1', B = '192.0.2.2';
  const rst = (...p) => { const s = C.coz(P.pcap(p.map(e))); return T.aslinda(s.olaylar.filter((o) => o.tur === 'tcp-rst').at(-1)); };
  const a = (...x) => P.tcp(A, 5000, B, 80, ...x), b = (...x) => P.tcp(B, 80, A, 5000, ...x);
  const syn = a('S', 100, 0), synack = b('SA', 900, 101), ack = a('A', 101, 901), ret = b('RA', 0, 101);
  const RET = /reddedildi, bağlantı hiç kurulmadı/, KOPTU = /Kurulmuş bağlantı bir anda kesildi/, BELIRSIZ = /reddedildi, yarıda bırakıldı ya da var olan/;
  assert.match(rst(syn, ret), RET);
  assert.match(rst(syn, ret, syn, ret), RET);
  assert.match(rst(syn, synack, ack, b('RA', 901, 101)), KOPTU);
  assert.match(rst(syn, synack, a('R', 101, 0)), BELIRSIZ);            // yarım bırakılan el sıkışma
  assert.match(rst(b('RA', 901, 101)), BELIRSIZ);                      // öncesi kayıtta yok
  const veri = a('A', 101, 901, 'abc');
  assert.match(rst(veri, b('RA', 0, 104), veri, b('RA', 0, 104)), BELIRSIZ);
});

test('NXDOMAIN için kaynaksız "en sık neden" söylenmez', () => {
  const m = T.aslinda({ tur: 'dns-yok', veri: {} });
  assert.doesNotMatch(m, /en sık/i);
  assert.match(m, /hiç kaydedilmemiş/);
});

test('HTTP 101 protokol değişimidir, ara cevap değildir', () => {
  const o = (kod, t) => ({ tur: 'http-cevap', veri: { kod }, t, kimden: 'a', kime: 'b' });
  assert.match(T.aslinda(o(101)), /Switching Protocols/);
  assert.match(T.aslinda(o(100)), /ara cevabı/);
  for (let i = 0; i < 100; i++) assert.doesNotMatch(T.cumle(o(101, i), []), /arkadan|bitmedi|Şimdilik|devam et\./);
});
