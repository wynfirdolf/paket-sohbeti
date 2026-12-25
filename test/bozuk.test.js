// Rastgele bozulmuş dosyalar: çökme, asılma ya da tanımsız hata olmamalı. Tohum sabit, sonuç yinelenebilir.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/cozucu.js');
const T = require('../js/ceviri.js');
const P = require('./paket-kur.js');
const { ornekPaketler } = require('./ornek-kayit.js');

const ADET = Number(process.env.BOZUK_ADET || 6000);
let tohum = 20261226;
const rast = (n) => { tohum = (Math.imul(tohum, 1664525) + 1013904223) >>> 0; return Math.floor((tohum / 4294967296) * n); };

test(ADET + ' bozuk dosya', () => {
  const pk = ornekPaketler(), y = P.ngYazici(), govdeler = [
    P.pcap(pk), P.pcap(pk, { le: false, nano: true }),
    Buffer.concat([y.shb(), y.idb(1), ...pk.map((p) => y.epb(0, BigInt(Math.round(p.t * 1e6)) + 1700000000000000n, p.b))])
  ];
  let okunan = 0, hatali = 0, enUzun = 0;
  for (let i = 0; i < ADET; i++) {
    const asil = govdeler[i % 3], b = Buffer.from(asil), kip = rast(4);
    if (kip < 3) {                                   // paket içi ya da başlık baytları
      for (let k = 0, n = 1 + rast(kip === 0 ? 4 : 200); k < n; k++) b[24 + rast(b.length - 24)] = [rast(256), 255, 0, 0xc0][rast(4)];
    }
    let g = b;
    if (kip === 3 || rast(5) === 0) g = b.subarray(0, rast(b.length));
    if (rast(20) === 0) b[rast(24)] = rast(256);
    if (rast(10) === 0) { const o = rast(b.length - 64); b.copy(b, rast(b.length - 64), o, o + 64); }
    const t0 = performance.now();
    try {
      const s = C.coz(g, { hataFirlat: true });
      okunan++;
      for (const o of C.topla(s.olaylar)) assert.ok(!/undefined|NaN/.test(JSON.stringify(T.satir(o, s.kisiler))));
      C.maskele(s);
    } catch (e) {
      if (e.name !== 'CozucuHatasi') { e.message = 'dosya ' + i + ': ' + e.message; throw e; }
      hatali++;
    }
    enUzun = Math.max(enUzun, performance.now() - t0);
  }
  console.log(`okunan ${okunan}, anlaşılır hata ${hatali}, en uzun ${enUzun.toFixed(0)} ms`);
  assert.ok(okunan > ADET / 3);
  assert.ok(enUzun < 2000);
});

test('tek paketi her uzunlukta kesmek', () => {
  for (const p of ornekPaketler()) for (let n = 0; n < Math.min(p.b.length, 400); n++) C.coz(P.pcap([{ t: 0, b: p.b.subarray(0, n), asil: p.b.length }]), { hataFirlat: true });
});
