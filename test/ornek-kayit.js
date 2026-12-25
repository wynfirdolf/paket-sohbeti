// Bütün olay türlerini içeren yapay kayıt. Adresler belgeleme aralıklarından.
'use strict';
const P = require('./paket-kur.js');
const { M, bir, u8, u16, u32 } = P;

const L = '192.168.1.20', G = '192.168.1.1', S = '203.0.113.10', S2 = '198.51.100.7', L6 = '2001:db8::20', S6 = '2001:db8:1::10', LL = 'fe80::1';
const olcek = (n) => bir(u8(2, 4), u16(1460), u8(1, 3, 3, n));

function ornekPaketler() {
  const l = [];
  let t = 0;
  const ekle = (b, dt = 0.01) => { l.push({ t: +t.toFixed(6), b }); t += dt; };
  const git = (b, dt) => ekle(P.eth(M.gecit, M.laptop, b[0] >> 4 === 6 ? 0x86dd : 0x800, b), dt);
  const gel = (b, dt) => ekle(P.eth(M.laptop, M.gecit, b[0] >> 4 === 6 ? 0x86dd : 0x800, b), dt);
  const yay = (b, dt) => ekle(P.eth(M.herkes, M.laptop, 0x800, b), dt);

  // DHCP
  const dy = (sec, x) => yay(P.udp('0.0.0.0', 68, '255.255.255.255', 67, P.dhcp(1, 77, M.laptop, { sec, ...x })));
  const dc = (tip, yi, sec = []) => gel(P.udp(G, 67, L, 68, P.dhcp(2, 77, M.laptop, { yi, sec: [[53, u8(tip)], [54, P.ip4(G)], ...sec] })));
  const ayar = [[51, u32(86400)], [1, P.ip4('255.255.255.0')], [3, P.ip4(G)], [6, P.ip4(G)]];
  dy([[53, u8(1)], [12, 'deneme-laptop']]);
  dc(2, L, ayar);
  dy([[53, u8(3)], [50, P.ip4(L)], [54, P.ip4(G)], [12, 'deneme-laptop']]);
  dc(5, L, ayar);
  dc(6, '0.0.0.0');
  git(P.udp(L, 68, G, 67, P.dhcp(1, 78, M.laptop, { ci: L, sec: [[53, u8(3)]] })));
  git(P.udp(L, 68, G, 67, P.dhcp(1, 78, M.laptop, { ci: L, sec: [[53, u8(7)], [54, P.ip4(G)]] })));

  // ARP
  ekle(P.eth(M.herkes, M.laptop, 0x806, P.arp(1, M.laptop, '0.0.0.0', M.sifir, L)));
  ekle(P.eth(M.herkes, M.laptop, 0x806, P.arp(1, M.laptop, L, M.sifir, L)));
  ekle(P.eth(M.herkes, M.laptop, 0x806, P.arp(1, M.laptop, L, M.sifir, G)));
  ekle(P.eth(M.laptop, M.gecit, 0x806, P.arp(2, M.gecit, G, M.laptop, L)));

  // NDP
  ekle(P.eth('33:33:ff:00:00:01', M.laptop, 0x86dd, P.icmp(L6, 'ff02::1:ff00:1', 135, 0, u32(0), bir(P.ip6(LL), u8(1, 1), P.mac(M.laptop)), { ttl: 255 })));
  gel(P.icmp(LL, L6, 136, 0, u32(0xe0000000), bir(P.ip6(LL), u8(2, 1), P.mac(M.gecit)), { ttl: 255 }));

  // DNS
  const sor = (id, ad, tur) => git(P.udp(L, 50000 + id, G, 53, P.dns(id, 0x0100, [ad, tur])));
  const de = (id, f, ad, tur, c) => gel(P.udp(G, 53, L, 50000 + id, P.dns(id, f, [ad, tur], c)));
  sor(1, 'www.example.com', 'A');
  de(1, 0x8180, 'www.example.com', 'A', [[null, 'CNAME', P.dnsAd('cdn.example.net')], ['cdn.example.net', 'A', P.ip4(S)]]);
  sor(2, 'www.example.com', 'AAAA'); de(2, 0x8180, 'www.example.com', 'AAAA');
  sor(3, 'yok.example.org', 'A'); de(3, 0x8183, 'yok.example.org', 'A');
  sor(4, 'bozuk.example.org', 'A'); de(4, 0x8182, 'bozuk.example.org', 'A');

  // mDNS ve SSDP
  const cok = (h, b) => ekle(P.eth('01:00:5e:7f:ff:fa', M.yazici, 0x800, P.udp('192.168.1.9', h === '224.0.0.251' ? 5353 : 1900, h, h === '224.0.0.251' ? 5353 : 1900, b, { ttl: 255 })));
  cok('224.0.0.251', P.dns(0, 0, ['_ipp._tcp.local', 'PTR']));
  cok('224.0.0.251', P.dns(0, 0x8400, null, [['_ipp._tcp.local', 'PTR', P.dnsAd('Salon Yazici._ipp._tcp.local')], ['salon-yazici.local', 'A', P.ip4('192.168.1.9')]]));
  cok('239.255.255.250', 'M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nST: ssdp:all\r\n\r\n');

  // TCP + HTTP, sıkıntılı akış
  let a = 1000, b = 5000;
  const g = (f, yuk, s) => git(P.tcp(L, 51000, S, 80, f, a, f.includes('A') ? b : 0, yuk, s), 0.02);
  const c = (f, seq, yuk, s) => gel(P.tcp(S, 80, L, 51000, f, seq, a, yuk, s), 0.02);
  g('S', undefined, { secenek: olcek(6) }); a++;
  c('SA', b, undefined, { secenek: olcek(7) }); b++;
  g('A', undefined, { pencere: 1024 });
  const istek = 'GET /gizli/sayfa?parola=ornek HTTP/1.1\r\nHost: www.example.com\r\n\r\n';
  g('PA', istek, { pencere: 1024 }); a += istek.length;
  const cevap = 'HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: 3000\r\n\r\n' + '<p>gizli govde</p>';
  c('PA', b, cevap); b += cevap.length;
  g('A', undefined, { pencere: 1024 });
  c('A', b + 100, Buffer.alloc(100, 65));                                    // aradaki 100 bayt kayıp
  g('A', undefined, { pencere: 1024 });                                      // yinelenen ACK
  g('A', undefined, { pencere: 1024 });
  c('A', b, Buffer.alloc(100, 66)); b += 200;                                // yeniden gönderim
  g('A', undefined, { pencere: 0 });                                         // sıfır pencere
  g('A', undefined, { pencere: 1024 });                                      // açıldı
  c('A', b - 1, Buffer.alloc(0));                                            // keep-alive
  g('A', undefined, { pencere: 1024 });                                      // cevabı
  c('A', b, Buffer.alloc(120, 67)); b += 120;
  g('A', undefined, { pencere: 1024 });
  g('FA', undefined, { pencere: 1024 }); a++;
  c('FA', b); b++;
  g('A', undefined, { pencere: 1024 });
  git(P.tcp(L, 51001, S, 81, 'S', 9000, 0));
  gel(P.tcp(S, 81, L, 51001, 'RA', 0, 9001));

  // TLS
  const m = P.istemciMerhaba({ sni: 'gizli.example.org', dolgu: 1500 });
  git(P.tcp(L, 51002, S2, 443, 'S', 100, 0)); gel(P.tcp(S2, 443, L, 51002, 'SA', 200, 101)); git(P.tcp(L, 51002, S2, 443, 'A', 101, 201));
  git(P.tcp(L, 51002, S2, 443, 'A', 101, 201, m.subarray(0, 1400)));
  git(P.tcp(L, 51002, S2, 443, 'PA', 1501, 201, m.subarray(1400)));
  const sm = bir(P.sunucuMerhaba(), P.kayit(20, u8(1)), P.kayit(23, Buffer.alloc(300, 1)));
  gel(P.tcp(S2, 443, L, 51002, 'PA', 201, 101 + m.length, sm));
  const v = P.kayit(23, Buffer.alloc(80, 2));
  git(P.tcp(L, 51002, S2, 443, 'PA', 101 + m.length, 201 + sm.length, v));
  gel(P.tcp(S2, 443, L, 51002, 'PA', 201 + sm.length, 101 + m.length + v.length, P.kayit(21, u8(2, 40))));

  // QUIC, UDP, NTP
  git(P.udp(L, 52000, S2, 443, bir(u8(0xc3), u32(1), u8(8), Buffer.alloc(8, 1), u8(0), Buffer.alloc(1200))));
  gel(P.udp(S2, 443, L, 52000, bir(u8(0x43), Buffer.alloc(60, 3))));
  git(P.udp(L, 52001, S2, 9999, 'selam'));
  git(P.udp(L, 123, S2, 123, bir(u8(0x23), Buffer.alloc(47))));
  gel(P.udp(S2, 123, L, 123, bir(u8(0x24, 2), Buffer.alloc(46))));

  // ICMP
  const kime = (n) => bir(u16(7), u16(n));
  git(P.icmp(L, S, 8, 0, kime(1), Buffer.alloc(56, 9)), 0.0125);
  gel(P.icmp(S, L, 0, 0, kime(1), Buffer.alloc(56, 9), { ttl: 55 }));
  const ic = P.udp(L, 33000, S, 33434, 'x', { ttl: 1 }).subarray(0, 28);
  gel(P.icmp(G, L, 11, 0, u32(0), ic));
  gel(P.icmp(S, L, 3, 3, u32(0), ic));
  gel(P.icmp(G, L, 3, 4, bir(u16(0), u16(1400)), ic));
  git(P.icmp(L6, S6, 128, 0, kime(2), Buffer.alloc(8)));
  gel(P.icmp(S6, L6, 129, 0, kime(2), Buffer.alloc(8)));
  gel(P.icmp(LL, L6, 2, 0, u32(1280), P.udp(L6, 1, S6, 2, 'x')));
  // Diğer
  ekle(P.eth(M.herkes, M.gecit, 0x88cc, Buffer.alloc(40)));
  return l;
}

module.exports = { ornekPaketler, L, G, S, S2, L6, S6, LL };
