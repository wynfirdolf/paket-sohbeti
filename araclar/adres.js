// Sitenin adresini bütün dosyalarda değiştirir.
// Kullanım: node araclar/adres.js https://ornek.example/
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { SITE } = require('../js/rehber.js');
const DOSYALAR = ['js/rehber.js', 'KAYIT-REHBERI.md', 'claude-kayit.md', 'README.md'];

module.exports = { DOSYALAR };

if (require.main === module) {
  const yeni = process.argv[2];
  if (!/^https:\/\/[^\s/]+\/(\S*\/)?$/.test(yeni || '')) { console.error('https:// ile başlayan ve / ile biten bir adres ver.'); process.exit(1); }
  for (const d of DOSYALAR) {
    const y = path.join(__dirname, '..', d);
    if (!fs.existsSync(y)) continue;
    const m = fs.readFileSync(y, 'utf8'), n = m.split(SITE).length - 1;
    if (n) fs.writeFileSync(y, m.split(SITE).join(yeni));
    console.log(`${d}: ${n} yer`);
  }
}
