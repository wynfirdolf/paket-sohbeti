'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/cozucu.js');
const P = require('./paket-kur.js');
const { ornekPaketler, L, G, S, S2, L6, S6 } = require('./ornek-kayit.js');
const { M, u8, u16, u32, bir } = P;

const coz = (b, s) => C.coz(b, { hataFirlat: true, ...s });
const ethIp = (b) => P.eth(M.gecit, M.laptop, b[0] >> 4 === 6 ? 0x86dd : 0x800, b);
const tekler = (...b) => coz(P.pcap(b.map((x, i) => ({ t: i * 0.01, b: ethIp(x) }))));
const turler = (s) => s.olaylar.map((o) => o.tur);
const kod = (k) => (e) => e.name === 'CozucuHatasi' && e.kod === k;

test('örnek kayıtta bütün türler, artan zaman ve geçerli kişiler var', () => {
  const s = coz(P.pcap(ornekPaketler()));
  const beklenen = require('../js/ceviri.js').TURLER;
  const olan = new Set(turler(s));
  assert.deepEqual(beklenen.filter((t) => !olan.has(t)), []);
  assert.deepEqual([...olan].filter((t) => !beklenen.includes(t)), []);
  const id = new Set(s.kisiler.map((k) => k.id).concat('herkes')), kon = new Set(s.konusmalar.map((k) => k.id));
  s.olaylar.forEach((o, i) => {
    assert.ok(id.has(o.kimden) && id.has(o.kime) && kon.has(o.konusma));
    assert.ok(i === 0 || o.t >= s.olaylar[i - 1].t);
  });
  assert.equal(s.bilgi.bozukPaket, 0);
  assert.deepEqual(s.bilgi.uyarilar, []);
  assert.ok(s.ozet.length <= 90);
});

test('kişiler kanıtla adlandırılır ve MAC, IPv4, IPv6 tek kişide birleşir', () => {
  const s = coz(P.pcap(ornekPaketler()));
  const bul = (a) => s.kisiler.find((k) => k.adres === a);
  assert.equal(bul(G).cihaz, 'yonlendirici');
  assert.equal(bul(G).ad, 'Ağ geçidi');
  assert.equal(bul(S).ad, 'www.example.com');
  assert.equal(bul(S).cihaz, 'sunucu');
  assert.equal(bul(S2).ad, 'gizli.example.org');
  assert.equal(bul('192.168.1.9').cihaz, 'yazici');
  assert.equal(bul(L).ad, 'deneme-laptop');
  assert.equal(bul(L).mac, M.laptop);
  assert.deepEqual(bul(L).digerAdresler, [L6]);
  assert.ok(!s.kisiler.some((k) => k.adres === M.laptop));
});

test('kanıt yoksa cihaz bilinmeyen kalır', () => {
  const s = tekler(P.udp('192.168.1.5', 4000, '192.168.1.6', 5000, 'x'));
  assert.deepEqual(s.kisiler.map((k) => [k.ad, k.cihaz]), [['192.168.1.5', 'bilinmeyen'], ['192.168.1.6', 'bilinmeyen']]);
});

test('pcap: iki bayt sırası, mikro ve nano saniye', () => {
  const pk = [{ t: 0.000001, b: ethIp(P.udp(L, 1, G, 2, 'a')) }, { t: 1.5, b: ethIp(P.udp(L, 1, G, 2, 'b')) }];
  for (const le of [true, false]) for (const nano of [true, false]) {
    const s = coz(P.pcap(pk, { le, nano }));
    assert.deepEqual(s.olaylar.map((o) => o.t), [0, 1.499999], `${le} ${nano}`);
  }
});

test('pcapng: iki bayt sırası, çözünürlükler, birden çok arayüz, SPB, ikinci bölüm', () => {
  for (const le of [true, false]) {
    const y = P.ngYazici(le), a = P.udp(L, 1, G, 2, 'a');
    const s = coz(bir(y.shb(), y.idb(1), y.idb(101, 9), y.idb(101, 0x8a), y.blok(5, Buffer.alloc(12)),
      y.epb(0, 1700000000000000n, ethIp(a)), y.epb(1, 1700000001000000005n, a), y.epb(2, 1700000002n * 1024n + 512n, a), y.spb(ethIp(a)),
      y.shb(), y.idb(228), y.epb(0, 1700000003000000n, a)));
    assert.deepEqual(s.olaylar.map((o) => o.t), [0, 1.000000005, 2.5, 2.5, 3]);
    assert.ok(s.olaylar.every((o) => o.tur === 'udp'));
    assert.equal(s.bilgi.arayuzSayisi, 4);
  }
});

test('bağlantı türleri: VLAN, SLL, SLL2, null, loop, ham, PKTAP', () => {
  const a = P.udp(L, 1, G, 2, 'a'), a6 = P.udp(L6, 1, S6, 2, 'a'), bak = (tur, b, ip = L) => {
    const s = coz(P.pcap([{ t: 0, b }], { tur }));
    assert.equal(s.olaylar[0].tur, 'udp', 'tür ' + tur);
    assert.equal(s.olaylar[0].kaynak, ip);
    return s.olaylar[0];
  };
  assert.equal(bak(1, P.eth(M.gecit, M.laptop, 0x88a8, P.vlan(5, 0x8100, P.vlan(42, 0x800, a)))).veri.vlan, 42);
  bak(113, bir(u16(0), u16(1), u16(6), P.mac(M.laptop), u16(0), u16(0x800), a));
  bak(276, bir(u16(0x86dd), u16(0), u32(1), u16(1), u8(0, 6), P.mac(M.laptop), u16(0), a6), L6);
  bak(0, bir(u8(2, 0, 0, 0), a)); bak(0, bir(u8(30, 0, 0, 0), a6), L6); bak(108, bir(u32(2), a));
  bak(101, a); bak(12, a6, L6); bak(228, a); bak(229, a6, L6);
  const pktap = Buffer.alloc(156); pktap.writeUInt32LE(156, 0); pktap.writeUInt32LE(1, 4); pktap.writeUInt32LE(1, 8);
  bak(258, bir(pktap, ethIp(a)));
});

test('anlaşılır hatalar', () => {
  assert.throws(() => coz(Buffer.alloc(0)), kod('bos'));
  assert.throws(() => coz(Buffer.from('merhaba dünya, ben pcap değilim')), kod('bicim'));
  assert.throws(() => coz(u8(0x1f, 0x8b, 8, 0)), kod('sikistirilmis'));
  assert.throws(() => coz(P.pcap([])), kod('paket-yok'));
  assert.throws(() => coz(P.pcap([{ t: 0, b: Buffer.alloc(60) }], { tur: 127 })), (e) => kod('baglanti-turu')(e) && /izleme/.test(e.message));
  assert.throws(() => coz(P.pcap(ornekPaketler()), { enFazlaBayt: 100 }), kod('buyuk'));
});

test('kesik dosyada okunabilen kısım kalır, uyarı çıkar', () => {
  const b = P.pcap(ornekPaketler());
  const s = coz(b.subarray(0, b.length - 5));
  assert.ok(s.olaylar.length > 50);
  assert.match(s.bilgi.uyarilar.join(), /kesik/);
});

test('IPv4 seçenekleri ve parçalanma', () => {
  const tam = P.udp(L, 5000, S, 6000, Buffer.alloc(1600)).subarray(20);
  const s = tekler(P.ipv4(L, S, 17, P.udp(L, 5, S, 6, 'abc').subarray(20), { secenek: u8(148, 4, 0, 0) }),
    P.ipv4(L, S, 17, tam.subarray(0, 1480), { parca: 0x2000, kimlik: 9 }), P.ipv4(L, S, 17, tam.subarray(1480), { parca: 185, kimlik: 9 }));
  assert.equal(s.olaylar[0].veri.boy, 3);
  assert.equal(s.olaylar[1].veri.ilkParca, true);
  assert.equal(s.olaylar[1].veri.boy, 1600);
  assert.equal(s.olaylar[2].tur, 'diger');
  assert.equal(s.olaylar[2].veri.parcaKaymasi, 1480);
});

test('IPv6 uzantı başlıkları', () => {
  const u = P.udp(L6, 5, S6, 6, 'abc').subarray(40);
  const s = tekler(P.ipv6(L6, S6, 0, bir(u8(60, 0), Buffer.alloc(6), u8(44, 0), Buffer.alloc(6), u8(17, 0), u16(1), u32(1), u)),
    P.ipv6(L6, S6, 44, bir(u8(17, 0), u16(1480), u32(1), Buffer.alloc(20))), P.ipv6(L6, S6, 0, u8(17, 255)));
  assert.equal(s.olaylar[0].veri.boy, 3);
  assert.equal(s.olaylar[0].veri.ilkParca, true);
  assert.equal(s.olaylar[1].veri.parcaKaymasi, 1480);
  assert.match(s.olaylar[2].veri.aciklama, /uzantı/);
});

test('DNS: işaretçi, boş cevap, NXDOMAIN, SERVFAIL', () => {
  const o = coz(P.pcap(ornekPaketler())).olaylar.filter((x) => /^dns/.test(x.tur));
  assert.deepEqual(o[1].veri.cevaplar, ['cdn.example.net', S]);
  assert.deepEqual([o[3].tur, o[3].veri.cevaplar], ['dns-cevap', []]);
  assert.deepEqual([o[5].tur, o[5].veri.kod], ['dns-yok', 'NXDOMAIN']);
  assert.deepEqual([o[7].tur, o[7].veri.kod], ['dns-hata', 'SERVFAIL']);
});

test('DNS: döngülü ve ileri işaretçi, yazı yönü karakterleri', () => {
  const bas = bir(u16(1), u16(0x100), u16(1), u32(0), u16(0));
  const s = tekler(P.udp(L, 5, G, 53, bir(bas, u16(0xc00c), u16(1), u16(1))), P.udp(L, 5, G, 53, bir(bas, u16(0xc0ff), u16(1), u16(1))),
    P.udp(L, 5, G, 53, bir(bas, u8(1, 97), u16(0xc00c), u16(1), u16(1))), P.udp(L, 5, G, 53, P.dns(1, 0x100, ['a\u202eb\u0007.example', 'A'])));
  assert.deepEqual(turler(s), ['udp', 'udp', 'udp', 'dns-soru']);
  assert.equal(s.olaylar[3].veri.ad, 'a\ufffdb\ufffd.example');
});

test('DNS TCP üstünden, iki parçaya bölünmüş', () => {
  const d = P.dns(5, 0x100, ['uzun.example.com', 'TXT']), m = bir(u16(d.length), d);
  const s = tekler(P.tcp(L, 40000, G, 53, 'PA', 1, 1, m.subarray(0, 10)), P.tcp(L, 40000, G, 53, 'PA', 11, 1, m.subarray(10)));
  assert.deepEqual(turler(s), ['tcp-veri', 'dns-soru']);
  assert.equal(s.olaylar[1].veri.ad, 'uzun.example.com');
  assert.equal(s.olaylar[1].veri.tcp, true);
});

test('TCP: tekrar, yinelenen ACK, sıfır pencere, açılma, keep-alive', () => {
  const s = coz(P.pcap(ornekPaketler()));
  const k = s.konusmalar.find((x) => x.port === 80);
  assert.equal(k.ortadan, false);
  const o = s.olaylar.filter((x) => x.konusma === k.id);
  assert.deepEqual(o.map((x) => x.tur), ['tcp-syn', 'tcp-synack', 'tcp-ack', 'http-istek', 'http-cevap', 'tcp-ack', 'tcp-veri', 'tcp-cift-ack', 'tcp-cift-ack', 'tcp-tekrar',
    'tcp-sifir-pencere', 'tcp-ack', 'tcp-canli-mi', 'tcp-ack', 'tcp-veri', 'tcp-ack', 'tcp-fin', 'tcp-fin', 'tcp-ack']);
  assert.equal(o[2].veri.pencere, 65536);           // 1024 << 6
  assert.equal(o[6].veri.oncesiEksik, true);
  assert.equal(o[8].veri.kacinci, 2);
  assert.equal(o[11].veri.pencereAcildi, true);
  assert.equal(o[13].veri.canliCevabi, true);
  assert.deepEqual([o[0].veri.seq, o[2].veri.seq, o[2].veri.ack], [0, 1, 1]);
});

test('TCP: kısa sürede gelen eksik parça sırasız sayılır; sıra numarası taşması', () => {
  const x = (seq, n) => P.tcp(S, 80, L, 5000, 'A', seq, 1, Buffer.alloc(n, 1));
  const s = coz(P.pcap([x(0xffffffce, 100), x(150, 100), x(50, 100), x(250, 10), x(50, 100)].map((b, i) => ({ t: i * 0.001, b: ethIp(b) }))));
  assert.deepEqual(turler(s), ['tcp-veri', 'tcp-veri', 'tcp-veri', 'tcp-veri', 'tcp-tekrar']);
  assert.deepEqual(s.olaylar.map((o) => !!o.veri.sirasiz), [false, false, true, false, false]);
  assert.equal(s.konusmalar[0].ortadan, true);
  assert.deepEqual(s.olaylar.map((o) => o.veri.seq), [1, 201, 101, 301, 101]);
});

test('TCP: SYN tekrarı aynı konuşma, port yeniden kullanımı yeni konuşma', () => {
  const s = tekler(P.tcp(L, 5, S, 80, 'S', 10, 0), P.tcp(L, 5, S, 80, 'S', 10, 0), P.tcp(L, 5, S, 80, 'S', 999, 0));
  assert.deepEqual(turler(s), ['tcp-syn', 'tcp-tekrar', 'tcp-syn']);
  assert.equal(s.olaylar[0].konusma, s.olaylar[1].konusma);
  assert.notEqual(s.olaylar[1].konusma, s.olaylar[2].konusma);
});

test('TLS: bölünmüş ClientHello, sürüm, uyarı, HelloRetryRequest, ECH', () => {
  const s = coz(P.pcap(ornekPaketler()));
  const o = s.olaylar.filter((x) => /^tls/.test(x.tur));
  assert.deepEqual(o.map((x) => x.tur), ['tls-istemci', 'tls-veri', 'tls-sunucu', 'tls-veri', 'tls-uyari']);
  assert.deepEqual([o[0].veri.sni, o[0].veri.surum, o[0].veri.alpn], ['gizli.example.org', 'TLS 1.3', 'h2, http/1.1']);
  assert.equal(o[2].veri.surum, 'TLS 1.3');
  assert.equal(o[4].veri.uyari, 'handshake_failure');

  const ch = P.istemciMerhaba({ sni: 'paravan.example', ech: true }), hrr = P.sunucuMerhaba({ yeniden: true }), ch2 = bir(P.kayit(20, u8(1)), ch);
  const r = tekler(P.tcp(L, 9, S, 443, 'PA', 1, 1, ch), P.tcp(S, 443, L, 9, 'PA', 1, 1 + ch.length, hrr), P.tcp(L, 9, S, 443, 'PA', 1 + ch.length, 1 + hrr.length, ch2));
  assert.deepEqual(turler(r), ['tls-istemci', 'tls-sunucu', 'tls-istemci']);
  assert.equal(r.olaylar[1].veri.yenidenDene, true);
  assert.equal(r.kisiler.find((k) => k.adres === S).ad, S);        // paravan ad kişiye verilmez
  const eski = tekler(P.tcp(S, 443, L, 9, 'PA', 1, 1, P.sunucuMerhaba({ surum: 0x0303 })));
  assert.equal(eski.olaylar[0].veri.surum, 'TLS 1.2');
});

test('TLS: kayıt başlığı iki pakete bölünse de akış izlenir', () => {
  const v = bir(P.kayit(23, Buffer.alloc(50)), P.kayit(23, Buffer.alloc(50)), P.kayit(21, u8(1, 0)));
  const s = tekler(P.tcp(L, 9, S, 443, 'A', 1, 1, v.subarray(0, 57)), P.tcp(L, 9, S, 443, 'A', 58, 1, v.subarray(57)));
  assert.deepEqual(turler(s), ['tls-veri', 'tls-uyari']);
  assert.equal(s.olaylar[1].veri.uyari, 'close_notify');
});

test('HTTP içeriği gizli işaretlenir', () => {
  const o = coz(P.pcap(ornekPaketler())).olaylar.filter((x) => /^http/.test(x.tur));
  assert.deepEqual(o[0].veri.yol, '/gizli/sayfa');
  assert.equal(o[0].veri.sorgu, 'parola=ornek');
  assert.deepEqual(o[0].gizli, ['yol', 'sorgu']);
  assert.equal(o[1].veri.kod, 200);
  assert.deepEqual(o[1].gizli, ['govde']);
});

test('ping süresi, ICMP içindeki hedef, MTU', () => {
  const o = coz(P.pcap(ornekPaketler())).olaylar;
  const bul = (t) => o.filter((x) => x.tur === t);
  assert.equal(bul('ping-cevap')[0].veri.gecikmeMs, 12.5);
  assert.equal(bul('icmp-sure-doldu')[0].veri.ilgiliPort, 33434);
  assert.deepEqual(bul('icmp-buyuk').map((x) => x.veri.mtu), [1400, 1280]);
  assert.equal(bul('icmp-ulasilamaz')[0].veri.neden, 'port ulaşılamaz');
});

test('snaplen ile kısalmış pakette gerçek boy korunur', () => {
  const b = ethIp(P.tcp(L, 9, S, 8000, 'A', 1, 1, Buffer.alloc(1000)));
  const s = coz(P.pcap([{ t: 0, b: b.subarray(0, 60), asil: b.length }]));
  assert.equal(s.olaylar[0].veri.boy, 1000);
  assert.equal(s.bilgi.kesikPaket, 1);
});

test('zamanı geri giden kayıt sıralanır, sıfırdan başlar', () => {
  const s = coz(P.pcap([5, 1, 3].map((t) => ({ t, b: ethIp(P.udp(L, t, G, 9, 'a')) }))));
  assert.deepEqual(s.olaylar.map((o) => o.t), [0, 2, 4]);
  assert.deepEqual(s.olaylar.map((o) => o.no), [2, 3, 1]);
});

test('vekil ARP kişileri birbirine karıştırmaz', () => {
  const a = (ip) => ({ t: 0, b: P.eth(M.laptop, M.gecit, 0x806, P.arp(2, M.gecit, ip, M.laptop, L)) });
  const s = coz(P.pcap([a('192.168.1.7'), a('192.168.1.8')]));
  assert.ok(s.kisiler.some((k) => k.adres === '192.168.1.7') && s.kisiler.some((k) => k.adres === '192.168.1.8'));
});

test('olay sınırı', () => {
  const s = coz(P.pcap(ornekPaketler()), { enFazlaOlay: 10 });
  assert.equal(s.olaylar.length, 10);
  assert.equal(s.bilgi.yarim, true);
  assert.match(s.bilgi.uyarilar[0], /kalabalık/);
});

test('konuşma seçme ve toplama', () => {
  const s = coz(P.pcap(ornekPaketler())), k = s.konusmalar.find((x) => x.port === 80);
  const y = C.konusmaSec(s, k.id);
  assert.equal(y.kisiler.length, 2);
  assert.equal(y.olaylar.length, k.olaySayisi);

  const l = [];
  for (let i = 0; i < 10; i++) { l.push(P.tcp(S, 80, L, 5, 'A', 1 + i * 100, 1, Buffer.alloc(100))); if (i % 2) l.push(P.tcp(L, 5, S, 80, 'A', 1, 101 + i * 100)); }
  l.push(P.tcp(S, 80, L, 5, 'FA', 1001, 1));
  const ham = tekler(...l), t = C.topla(ham.olaylar);
  assert.deepEqual(t.map((o) => [o.tur, o.adet]), [['tcp-veri', 10], ['tcp-fin', 1]]);
  assert.equal(t[0].veri.boy, 1000);
  assert.equal(t[0].ackSayisi, 5);
  assert.equal(ham.olaylar[0].veri.boy, 100);       // girdi değişmez
});

test('maskeleme: hiçbir özgün adres, ad ya da içerik kalmaz; tutarlıdır', () => {
  const s = coz(P.pcap(ornekPaketler())), once = JSON.stringify(s), m = C.maskele(s), y = JSON.stringify(m);
  assert.equal(JSON.stringify(s), once);
  for (const x of ['192.168.1.', S, S2, '2001:db8:1::', 'fe80::1', '53:fe', 'www.example.com', 'cdn.example', 'gizli.example', 'deneme-laptop', 'alon', 'parola', 'sayfa', 'govde</p>']) assert.ok(!y.includes(x), x);
  assert.equal(m.bilgi.baslangicZamani, null);
  const h = m.kisiler.find((k) => k.id === s.kisiler.find((x) => x.adres === S).id);
  const c = m.olaylar.find((o) => o.tur === 'dns-cevap');
  assert.equal(c.veri.cevaplar[1], h.adres);        // aynı adres her yerde aynı takma ad
  assert.equal(c.veri.ad, h.ad);
  assert.ok(y.includes('_ipp._tcp.local'));         // hizmet türü kalır
});

test('maskeleme hazır örnek biçiminde de çalışır (konusmalar ve bilgi yok)', () => {
  const m = C.maskele({ id: 'x', baslik: 'B', ozet: 'O', kisiler: [{ id: 'a', ad: 'Laptop', cihaz: 'laptop', adres: '192.168.1.20', durum: 'Meşgul' }],
    olaylar: [{ t: 0, kimden: 'a', kime: 'herkes', tur: 'arp-soru', veri: { ip: '192.168.1.1' }, soz: '192.168.1.1 kimde? Ben 192.168.1.20.' }] });
  assert.equal(m.kisiler[0].ad, 'Laptop');
  assert.ok(!JSON.stringify(m).includes('192.168'));
});

test('parçalı çözüm aynı sonucu verir, ilerleme bildirir, iptal edilir', async () => {
  const b = P.pcap(ornekPaketler()), il = [];
  assert.deepEqual(await C.cozParcali(b, { ilerleme: (o) => il.push(o) }), C.coz(b));
  assert.equal(il.at(-1), 1);
  await assert.rejects(C.cozParcali(b, { sinyal: AbortSignal.abort() }), kod('iptal'));
  await assert.rejects(C.cozParcali(Buffer.from('xxxxxxxx')), kod('bicim'));
});

// Paketten serbest metin olarak gelen her alana özel bir değer koyar
test('maskeleme: serbest metin alanlarında bilinmeyen değer kalmaz, bilinen kalır', () => {
  const G = 'AhmetOzel', kur = (tip, nts, st, alpn) => [
    P.tcp(S, 80, L, 5, 'PA', 1, 1, 'HTTP/1.1 200 ' + G + '\r\nContent-Type: ' + tip + '\r\nServer: ' + G + '\r\n\r\n'),
    P.udp(L, 1900, '239.255.255.250', 1900, 'NOTIFY * HTTP/1.1\r\nHOST: x\r\nNT: ' + st + '\r\nNTS: ' + nts + '\r\n\r\n'),
    P.tcp(L, 6, S2, 443, 'PA', 1, 1, P.istemciMerhaba({ sni: G + '.example.org', alpn })),
    P.tcp(L, 7, S, 80, 'PA', 1, 1, 'POST /' + G + '?' + G + ' HTTP/1.1\r\nHost: ' + G + '.example\r\nContent-Type: text/plain; name=' + G + '\r\nCookie: ' + G + '\r\n\r\n' + G),
    P.udp(L, 5353, '224.0.0.251', 5353, P.dns(0, 0x8400, null, [['_' + G + '._tcp.local', 'PTR', P.dnsAd(G + '._' + G + '._tcp.local')], [G + '.local', 'TXT', Buffer.concat([Buffer.from([G.length]), Buffer.from(G)])]])),
    P.udp(L, 68, '255.255.255.255', 67, P.dhcp(1, 1, P.M.laptop, { sec: [[53, Buffer.from([1])], [12, G]] }))
  ];
  const s = tekler(...kur('application/' + G + '; name="' + G + '.pdf"', 'ssdp:' + G, 'urn:' + G + ':device:' + G + ':1', ['h2', G])), m = C.maskele(s);
  assert.ok(!JSON.stringify(m).toLowerCase().includes(G.toLowerCase()), JSON.stringify(m.olaylar));
  const v = (x, t) => x.olaylar.find((o) => o.tur === t).veri;
  assert.equal(v(s, 'http-cevap').icerikTuru, 'application/' + G);
  assert.equal(v(m, 'http-cevap').icerikTuru, '(gizlendi)');
  assert.equal(v(m, 'ssdp').durum, '(gizlendi)');
  assert.equal(v(m, 'tls-istemci').alpn, 'h2, (gizlendi)');

  const y = C.maskele(tekler(...kur('text/html; charset=utf-8', 'ssdp:alive', 'urn:schemas-upnp-org:device:MediaServer:1', ['h2', 'http/1.1'])));
  assert.equal(v(y, 'http-cevap').icerikTuru, 'text/html');
  assert.equal(v(y, 'ssdp').durum, 'ssdp:alive');
  assert.equal(v(y, 'ssdp').ad, 'urn:schemas-upnp-org:device:MediaServer:1');
  assert.equal(v(y, 'tls-istemci').alpn, 'h2, http/1.1');
});

test('HTTP içerik türünde parametre kalmaz, biçimsiz değer yazılmaz', () => {
  const t = (x) => tekler(P.tcp(S, 80, L, 5, 'PA', 1, 1, 'HTTP/1.1 200 OK\r\nContent-Type: ' + x + '\r\n\r\n')).olaylar[0].veri;
  assert.equal(t('application/pdf; name="ozel-ad.pdf"').icerikTuru, 'application/pdf');
  assert.ok(!('icerikTuru' in t('ozel ad.pdf')));
  assert.ok(!('icerikTuru' in t('; name=ozel')));
});

test('maskeleme: kuralı olmayan yeni alan her düzeyde gizli kalır', () => {
  const s = coz(P.pcap(ornekPaketler()));
  for (const x of [s, s.bilgi, ...s.kisiler, ...s.konusmalar, ...s.olaylar]) x.yeniAlan = 'OZEL';
  Object.assign(s.olaylar[0].veri, { yeniMetin: 'OZEL', yeniSayi: 424242, yeniListe: ['OZEL'], yeniNesne: { a: 'OZEL' }, ttl: 'OZEL' });
  const m = C.maskele(s), v = m.olaylar[0].veri;
  assert.ok(!/OZEL|424242/.test(JSON.stringify(m)));
  assert.deepEqual([v.yeniMetin, v.yeniSayi, v.yeniListe, v.yeniNesne, v.ttl], Array(5).fill('(gizlendi)'));
});

test('maskeleme: çözücünün bugünkü alanlarının hiçbiri gereksiz yere gizlenmez', () => {
  const s = coz(P.pcap(ornekPaketler())), m = C.maskele(s);
  m.olaylar.forEach((o, i) => { for (const a in o.veri) if (o.veri[a] === '(gizlendi)') assert.ok((s.olaylar[i].gizli || []).includes(a), o.tur + ' ' + a); });
  const { baslangicZamani: _, ...bilgi } = s.bilgi, { baslangicZamani: __, ...maskeli } = m.bilgi;
  assert.deepEqual(maskeli, bilgi);
});

test('ad süzgeci yön ve görünmez karakterleri değiştirir', () => {
  assert.equal(C.temiz('a\u061cb\u202ec\u200bd.pcap'), 'a\ufffdb\ufffdc\ufffdd.pcap');
});
