// Sınamalar için bayt bayt paket ve kayıt dosyası kurar. Gerçek trafik içermez.
'use strict';

const u8 = (...x) => Buffer.from(x);
const u16 = (n) => u8((n >> 8) & 255, n & 255);
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
const bir = (...x) => Buffer.concat(x.map((y) => (typeof y === 'string' ? Buffer.from(y) : y)));

const mac = (s) => Buffer.from(s.replace(/:/g, ''), 'hex');
const ip4 = (s) => Buffer.from(s.split('.').map(Number));
function ip6(s) {
  const [a, b] = s.split('::');
  const g = (x) => (x ? x.split(':') : []);
  const bas = g(a), son = b === undefined ? [] : g(b);
  const orta = Array(8 - bas.length - son.length).fill('0');
  return bir(...[...bas, ...orta, ...son].map((x) => u16(parseInt(x, 16))));
}
const ipB = (s) => (s.includes(':') ? ip6(s) : ip4(s));

function saglama(b) {
  let t = 0;
  for (let i = 0; i < b.length; i += 2) t += (b[i] << 8) | (b[i + 1] || 0);
  while (t >> 16) t = (t & 0xffff) + (t >> 16);
  return ~t & 0xffff;
}
function ustSaglama(k, h, proto, b) {
  const s = saglama(bir(ipB(k), ipB(h), u32(b.length), u32(proto), b));
  return s;
}

const M = { laptop: '00:00:5e:00:53:01', gecit: '00:00:5e:00:53:fe', yazici: '00:00:5e:00:53:09', herkes: 'ff:ff:ff:ff:ff:ff', sifir: '00:00:00:00:00:00' };

const eth = (h, k, tip, yuk) => bir(mac(h), mac(k), u16(tip), yuk);
const vlan = (no, tip, yuk) => bir(u16(no), u16(tip), yuk);
const arp = (op, sha, spa, tha, tpa) => bir(u16(1), u16(0x800), u8(6, 4), u16(op), mac(sha), ip4(spa), mac(tha), ip4(tpa));

let kimlik = 1;
function ipv4(k, h, proto, yuk, s = {}) {
  const sec = s.secenek || Buffer.alloc(0);
  const b = bir(u8(0x40 | (5 + sec.length / 4), 0), u16(20 + sec.length + yuk.length), u16(s.kimlik ?? kimlik++), u16(s.parca || 0), u8(s.ttl ?? 64, proto), u16(0), ip4(k), ip4(h), sec);
  b.writeUInt16BE(saglama(b), 10);
  return bir(b, yuk);
}
const ipv6 = (k, h, proto, yuk, s = {}) => bir(u32(0x60000000), u16(yuk.length), u8(proto, s.ttl ?? 64), ip6(k), ip6(h), yuk);
const ip = (k, h, proto, yuk, s) => (k.includes(':') ? ipv6 : ipv4)(k, h, proto, yuk, s);

function udp(k, kp, h, hp, yuk, s) {
  yuk = bir(yuk);
  const b = bir(u16(kp), u16(hp), u16(8 + yuk.length), u16(0), yuk);
  b.writeUInt16BE(ustSaglama(k, h, 17, b) || 0xffff, 6);
  return ip(k, h, 17, b, s);
}
const BAYRAK = { F: 1, S: 2, R: 4, P: 8, A: 16 };
function tcp(k, kp, h, hp, bayrak, seq, ack, yuk = Buffer.alloc(0), s = {}) {
  yuk = bir(yuk);
  const sec = s.secenek || Buffer.alloc(0);
  const b = bir(u16(kp), u16(hp), u32(seq), u32(ack), u8(((5 + sec.length / 4) << 4), [...bayrak].reduce((t, x) => t | BAYRAK[x], 0)), u16(s.pencere ?? 65535), u16(0), u16(0), sec, yuk);
  b.writeUInt16BE(ustSaglama(k, h, 6, b), 16);
  return ip(k, h, 6, b, s);
}
function icmp(k, h, tip, kod, orta, yuk = Buffer.alloc(0), s) {
  const b = bir(u8(tip, kod), u16(0), orta, yuk);
  b.writeUInt16BE(k.includes(':') ? ustSaglama(k, h, 58, b) : saglama(b), 2);
  return ip(k, h, k.includes(':') ? 58 : 1, b, s);
}

const dnsAd = (ad) => bir(...ad.split('.').filter(Boolean).map((p) => bir(u8(Buffer.byteLength(p)), p)), u8(0));
const KAYIT = { A: 1, CNAME: 5, PTR: 12, MX: 15, TXT: 16, AAAA: 28 };
// cevaplar: [[ad ya da null (soruya işaretçi), tür, veri]]
function dns(id, bayraklar, soru, cevaplar = []) {
  return bir(u16(id), u16(bayraklar), u16(soru ? 1 : 0), u16(cevaplar.length), u16(0), u16(0),
    soru ? bir(dnsAd(soru[0]), u16(KAYIT[soru[1]]), u16(1)) : Buffer.alloc(0),
    ...cevaplar.map(([ad, tur, veri]) => bir(ad === null ? u16(0xc00c) : dnsAd(ad), u16(KAYIT[tur]), u16(1), u32(300), u16(veri.length), veri)));
}

function dhcp(op, xid, istemciMac, { ci = '0.0.0.0', yi = '0.0.0.0', sec = [] }) {
  return bir(u8(op, 1, 6, 0), u32(xid), u16(0), u16(0), ip4(ci), ip4(yi), ip4('0.0.0.0'), ip4('0.0.0.0'), mac(istemciMac), Buffer.alloc(10), Buffer.alloc(192),
    u32(0x63825363), ...sec.map(([k, v]) => bir(u8(k, bir(v).length), v)), u8(255));
}

const uzunluklu16 = (b) => bir(u16(b.length), b);
const uzunluklu8 = (b) => bir(u8(b.length), b);
const kayit = (tip, yuk, surum = 0x0303) => bir(u8(tip), u16(surum), u16(yuk.length), yuk);
const elSikisma = (tip, yuk) => bir(u8(tip, yuk.length >> 16), u16(yuk.length & 0xffff), yuk);
const uzanti = (tip, yuk) => bir(u16(tip), uzunluklu16(yuk));
function istemciMerhaba({ sni, surumler = [0x0304, 0x0303], alpn = ['h2', 'http/1.1'], dolgu = 0, ech }) {
  const e = [uzanti(0x1a1a, Buffer.alloc(0))];
  if (dolgu) e.push(uzanti(21, Buffer.alloc(dolgu)));
  if (sni) e.push(uzanti(0, uzunluklu16(bir(u8(0), uzunluklu16(Buffer.from(sni))))));
  if (surumler) e.push(uzanti(43, uzunluklu8(bir(u16(0x2a2a), ...surumler.map(u16)))));
  if (alpn) e.push(uzanti(16, uzunluklu16(bir(...alpn.map((x) => uzunluklu8(Buffer.from(x)))))));
  if (ech) e.push(uzanti(0xfe0d, Buffer.alloc(8, 1)));
  return kayit(22, elSikisma(1, bir(u16(0x0303), Buffer.alloc(32, 7), uzunluklu8(Buffer.alloc(32, 9)), uzunluklu16(bir(u16(0x1301), u16(0xc02f))), u8(1, 0), uzunluklu16(bir(...e)))), 0x0301);
}
const HRR = Buffer.from('cf21ad74e59a6111be1d8c021e65b891c2a211167abb8c5e079e09e2c8a8339c', 'hex');
const sunucuMerhaba = ({ surum = 0x0304, yeniden } = {}) => kayit(22, elSikisma(2, bir(u16(0x0303), yeniden ? HRR : Buffer.alloc(32, 5), uzunluklu8(Buffer.alloc(32, 9)), u16(0x1301), u8(0),
  uzunluklu16(surum === 0x0304 ? uzanti(43, u16(0x0304)) : Buffer.alloc(0)))));

// paketler: [{ t: saniye, b: Buffer, asil }]
function pcap(paketler, { tur = 1, le = true, nano = false, bas = 1700000000 } = {}) {
  const y = (n) => { const b = Buffer.alloc(4); le ? b.writeUInt32LE(n >>> 0) : b.writeUInt32BE(n >>> 0); return b; };
  const y2 = (n) => { const b = Buffer.alloc(2); le ? b.writeUInt16LE(n) : b.writeUInt16BE(n); return b; };
  const kat = nano ? 1e9 : 1e6;
  return Buffer.concat([y(nano ? 0xa1b23c4d : 0xa1b2c3d4), y2(2), y2(4), y(0), y(0), y(262144), y(tur)].concat(
    paketler.map((p) => { const top = Math.round(p.t * kat), s = Math.floor(top / kat); return bir(y(bas + s), y(top - s * kat), y(p.b.length), y(p.asil ?? p.b.length), p.b); })));
}

function ngYazici(le = true) {
  const y4 = (n) => { const b = Buffer.alloc(4); le ? b.writeUInt32LE(n >>> 0) : b.writeUInt32BE(n >>> 0); return b; };
  const y2 = (n) => { const b = Buffer.alloc(2); le ? b.writeUInt16LE(n) : b.writeUInt16BE(n); return b; };
  const dolgu = (b) => bir(b, Buffer.alloc((4 - (b.length & 3)) & 3));
  const blok = (tip, g) => { g = dolgu(g); return bir(y4(tip), y4(g.length + 12), g, y4(g.length + 12)); };
  return {
    blok,
    shb: () => blok(0x0a0d0d0a, bir(y4(0x1a2b3c4d), y2(1), y2(0), y4(0xffffffff), y4(0xffffffff))),
    idb: (tur, tsresol) => blok(1, bir(y2(tur), y2(0), y4(262144), tsresol === undefined ? Buffer.alloc(0) : bir(y2(9), y2(1), u8(tsresol, 0, 0, 0), y2(0), y2(0)))),
    epb: (arayuz, zaman, b, asil) => { const z = BigInt(zaman); return blok(6, bir(y4(arayuz), y4(Number(z >> 32n)), y4(Number(z & 0xffffffffn)), y4(b.length), y4(asil ?? b.length), b)); },
    spb: (b) => blok(3, bir(y4(b.length), b))
  };
}

module.exports = { u8, u16, u32, bir, mac, ip4, ip6, M, eth, vlan, arp, ipv4, ipv6, ip, udp, tcp, icmp, dns, dnsAd, dhcp, kayit, elSikisma, istemciMerhaba, sunucuMerhaba, pcap, ngYazici };
