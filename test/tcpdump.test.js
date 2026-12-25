// Üretilen kayıtları sistemdeki tcpdump ile okuyup çözücünün sonucuyla karşılaştırır. Ağ dinlenmez, yalnızca -r.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const C = require('../js/cozucu.js');
const P = require('./paket-kur.js');
const { ornekPaketler } = require('./ornek-kayit.js');

const ARAC = ['/usr/sbin/tcpdump', '/usr/bin/tcpdump'].find((y) => fs.existsSync(y));

// Her tür için tcpdump satırında bulunması gereken işaret
const BEKLENEN = {
  'arp-soru': (v) => 'who-has ' + v.ip, 'arp-cevap': (v) => `${v.ip} is-at ${v.mac}`, 'arp-duyuru': (v) => v.ip,
  'ndp-soru': (v) => 'who has ' + v.ip, 'ndp-cevap': (v) => 'tgt is ' + v.ip,
  'dhcp-kesif': () => 'Discover', 'dhcp-teklif': (v) => 'Your-IP ' + v.ip, 'dhcp-istek': () => 'Request', 'dhcp-onay': (v) => 'Your-IP ' + v.ip, 'dhcp-ret': () => 'NACK', 'dhcp-birakma': () => 'Release',
  'dns-soru': (v) => `${v.kimlik}+ ${v.kayit}? ${v.ad}.`, 'dns-cevap': (v) => (v.cevaplar.length ? v.cevaplar.at(-1) : `${v.kimlik} 0/0/0`), 'dns-yok': () => 'NXDomain', 'dns-hata': () => 'ServFail',
  'mdns-soru': (v) => v.ad, 'mdns-cevap': (v) => v.cevaplar[0].split(' ')[0], 'ssdp': () => '.1900: ',
  'tcp-rst': () => 'Flags [R', 'tcp-fin': () => 'Flags [F.]', 'tcp-syn': () => 'Flags [S]', 'tcp-synack': () => 'Flags [S.]', 'http-istek': (v) => `${v.yontem} ${v.yol}?${v.sorgu} HTTP/1.1`, 'http-cevap': (v) => `HTTP/1.1 ${v.kod}`,
  'ntp-soru': () => 'NTPv4, Client', 'ntp-cevap': () => 'NTPv4, Server',
  'ping': (v) => `echo request, id ${v.kimlik}, seq ${v.sira}`, 'ping-cevap': (v) => `echo reply, id ${v.kimlik}, seq ${v.sira}`,
  'icmp-ulasilamaz': () => 'unreachable', 'icmp-sure-doldu': () => 'time exceeded in-transit', 'icmp-buyuk': (v) => 'mtu ' + v.mtu, 'diger': () => 'LLDP'
};

test('tcpdump aynı şeyi görüyor', { skip: !ARAC && 'tcpdump yok' }, () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'paket-'));
  try {
    const pk = ornekPaketler(), y = P.ngYazici(), dosyalar = {
      'a.pcap': P.pcap(pk), 'b.pcap': P.pcap(pk, { le: false, nano: true }),
      'c.pcapng': Buffer.concat([y.shb(), y.idb(1), ...pk.map((p) => y.epb(0, BigInt(Math.round(p.t * 1e6)) + 1700000000000000n, p.b))])
    };
    for (const [ad, b] of Object.entries(dosyalar)) {
      const yol = path.join(d, ad);
      fs.writeFileSync(yol, b);
      const satirlar = execFileSync(ARAC, ['-r', yol, '-n', '-S', '-tt', '-v', '-K'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
        .split('\n').reduce((l, s) => { if (/^\d+\.\d+ /.test(s)) l.push(s); else if (s && l.length) l[l.length - 1] += ' ' + s.trim(); return l; }, []);
      assert.equal(satirlar.length, pk.length, ad);
      const s = C.coz(b, { hataFirlat: true, mutlakSira: true });
      assert.equal(s.bilgi.paketSayisi, pk.length);
      for (const o of s.olaylar) {
        const satir = satirlar[o.no - 1], v = o.veri, yer = `${ad} #${o.no} ${o.tur}\n${satir}`;
        assert.ok(Math.abs(Number(satir.split(' ')[0]) - 1700000000 - o.t) < 2e-6, yer);
        if (/^(tcp|http|tls)/.test(o.tur)) {
          assert.ok(satir.includes(`${o.kaynak}.${v.kaynakPort} > ${o.hedef}.${v.hedefPort}: `), yer);
          if (o.tur !== 'tcp-fin' || v.boy) assert.match(satir, new RegExp(`length ${v.boy}\\b`), yer);
          if (o.tur !== 'tcp-rst') assert.match(satir, new RegExp(`win ${v.pencereHam ?? v.pencere}\\b`), yer);
          const sira = /seq (\d+)/.exec(satir), onay = /ack (\d+)/.exec(satir);
          if (sira) assert.equal(v.seq, Number(sira[1]), yer);
          if (onay) assert.equal(v.ack, Number(onay[1]), yer);
        } else if (/^(quic|udp)/.test(o.tur)) assert.ok(satir.includes(`${o.kaynak}.${v.kaynakPort} > ${o.hedef}.${v.hedefPort}: `), yer);
        if (BEKLENEN[o.tur]) assert.ok(satir.includes(BEKLENEN[o.tur](v)), yer + '\nbeklenen: ' + BEKLENEN[o.tur](v));
      }
    }
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
