// Elle çalıştırılır: node test/hiz.js [MB] — bellekte büyük kayıt üretip süre ölçer, dosya yazmaz.
'use strict';
const C = require('../js/cozucu.js');
const P = require('./paket-kur.js');
const { M } = P, MB = Number(process.argv[2] || 50);
function uret(yukBoyu) {
  const parca = [], n = 64, kisi = 40;
  for (let i = 0; i < n; i++) parca.push(P.eth(M.laptop, M.gecit, 0x800, P.tcp('203.0.113.' + (1 + (i % kisi)), 443, '192.168.1.20', 50000 + i, 'A', 1, 1, P.kayit(23, Buffer.alloc(yukBoyu, i)))));
  const l = []; let top = 24, sira = 0;
  while (top < MB * 1048576) {
    const b = Buffer.from(parca[sira % n]);
    b.writeUInt32BE((1 + Math.floor(sira / n) * (yukBoyu + 5)) >>> 0, 14 + 20 + 4);
    l.push({ t: sira * 1e-5, b }); top += b.length + 16; sira++;
  }
  return P.pcap(l);
}
(async () => {
  for (const [ad, yuk] of [['büyük paketler', 1400], ['küçük paketler', 40]]) {
    const b = uret(yuk);
    let t = performance.now();
    const s = C.coz(b);
    const esz = performance.now() - t;
    // Bir dilim bir önceki ilerleme bildiriminden sonra başlar; son dilim sonucu kurmayı da içerir.
    let enUzun = 0;
    t = performance.now(); let son = t;
    const isaretle = () => { const x = performance.now(); enUzun = Math.max(enUzun, x - son); son = x; };
    await C.cozParcali(b, { ilerleme: isaretle });
    isaretle();
    const par = performance.now() - t;
    t = performance.now(); C.topla(s.olaylar); const top = performance.now() - t;
    t = performance.now(); C.maskele(s); const mas = performance.now() - t;
    console.log(`${ad}: ${(b.length / 1048576).toFixed(0)} MB, ${s.bilgi.paketSayisi} paket, yarım: ${s.bilgi.yarim}; eşzamanlı ${esz.toFixed(0)} ms, parçalı ${par.toFixed(0)} ms (en uzun kilitlenme ${enUzun.toFixed(0)} ms), topla ${top.toFixed(0)} ms, maskele ${mas.toFixed(0)} ms, bellek ${(process.memoryUsage().heapUsed / 1048576).toFixed(0)} MB`);
  }
})();
