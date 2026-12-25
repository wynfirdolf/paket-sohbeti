'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('../araclar/ornekleri-derle.js');
const R = require('../js/rehber.js');
const T = require('../js/ceviri.js');
const C = require('../js/cozucu.js');
const P = require('./paket-kur.js');

const oku = (d) => fs.readFileSync(path.join(D.KOK, d), 'utf8');

test('örnekler teknik denetimden geçiyor ve js/ornekler.js güncel', () => {
  const o = D.oku();
  assert.equal(o.length, 75);
  assert.equal(new Set(o.map((s) => s.id)).size, o.length);
  assert.deepEqual(o.flatMap((s) => D.denetle(s, T.TURLER)), []);
  assert.equal(oku('js/ornekler.js'), D.derle(o));
});

test('denetim hatayı gerçekten yakalıyor', () => {
  const s = structuredClone(D.oku().find((x) => x.id === 'tcp-uclu-el-sikisma'));
  s.olaylar[1].veri.ack = 1002;
  assert.match(D.denetle(s, T.TURLER).join(), /beklenen 1001/);
});

test('prompt her yerde aynı, site adresi tek', () => {
  assert.ok(oku('KAYIT-REHBERI.md').includes('```text\n' + R.prompt() + '\n```'));
  assert.ok(oku('README.md').includes('```text\n' + R.prompt() + '\n```'));
  for (const d of ['README.md', 'KAYIT-REHBERI.md', 'claude-kayit.md', 'js/rehber.js', 'js/arayuz.js', 'index.html']) {
    assert.doesNotMatch(oku(d), /github\.io|paket-sohbeti\.wynfirdolf/, d);
    for (const u of oku(d).match(/https:\/\/[\w.-]*wynfirdolf\.com[^\s)'"]*/g) || []) assert.ok(u.startsWith(R.SITE), d + ' ' + u);
  }
  assert.equal(R.prompt('https://x.example/').indexOf('https://x.example/claude-kayit.md'), 0);
});

test('uygulamadaki komutlar rehber dosyalarında aynen var', () => {
  const md = oku('KAYIT-REHBERI.md') + oku('claude-kayit.md');
  for (const a of [...Object.values(R.SISTEMLER).flat(), ...R.WIRESHARK]) if (a.k) {
    // Rehber, Linux'ta -Z "$USER" eklemeyi ayrıca söyler
    assert.ok(md.includes(a.k) || md.includes(a.k.replace('-Z "$USER" ', '')), a.k);
  }
});

// Tek dış bağlantı yapanın imzası; kendiliğinden bir şey yüklemez
const IMZA = '<a href="https://github.com/wynfirdolf" target="_blank" rel="noopener">github.com/wynfirdolf</a>';
test('sayfa dışarıya kapalı: CSP, göreli bağlantılar, satır içi betik ve stil yok', () => {
  assert.equal(oku('index.html').split(IMZA).length, 2);
  const h = oku('index.html').replace(IMZA, '');
  assert.match(h, /default-src 'none'/);
  assert.match(h, /connect-src 'none'/);
  assert.doesNotMatch(h, /unsafe-|<style|style="|<script>|\son\w+="/);
  for (const [, u] of h.matchAll(/(?:href|src)="([^"]+)"/g)) {
    assert.doesNotMatch(u, /^(https?:)?\//);
    if (!u.startsWith('#')) assert.ok(fs.existsSync(path.join(D.KOK, u)), u);
  }
  assert.doesNotMatch(oku('js/arayuz.js') + oku('js/cozucu.js') + oku('js/ceviri.js'), /\bfetch\(|XMLHttpRequest|localStorage|sessionStorage|\beval\(|new WebSocket|sendBeacon/);
});

test('açıklama duruma göre seçilir: DHCP, DNS yönlendirme, pencere yoklaması', () => {
  const a = (tur, veri, kime = 'b') => T.aslinda({ tur, veri, kime });
  assert.match(a('dhcp-istek', { ip: '192.168.1.2' }), /yenileme/);
  assert.match(a('dhcp-istek', { ip: '192.168.1.2' }, 'herkes'), /daha önce kullandığı/);
  assert.match(a('dhcp-istek', { ip: '192.168.1.2', sunucu: '192.168.1.1' }, 'herkes'), /seçilmediklerini/);
  assert.match(a('dns-cevap', { cevaplar: [], yonlendirme: true }), /yönlendirmesi/);
  assert.match(a('tcp-canli-mi', { pencereYoklama: true }), /Sıfır pencere/);
});

test('çözücü DNS yönlendirmesini ve pencere yoklamasını ayırır', () => {
  const e = (b) => ({ t: 0, b: P.eth(P.M.gecit, P.M.laptop, 0x800, b) });
  const d = P.dns(1, 0x8000, ['www.example.com', 'A'], [['com', 'CNAME', P.dnsAd('ns.example.net')]]);
  d.writeUInt16BE(0, 6); d.writeUInt16BE(1, 8);                       // kaydı yetkili bölümüne taşı
  d.writeUInt16BE(2, d.length - P.dnsAd('ns.example.net').length - 10); // türü NS yap
  const s = C.coz(P.pcap([e(P.udp('192.0.2.1', 53, '192.0.2.2', 999, d)),
    e(P.tcp('192.0.2.1', 80, '192.0.2.2', 99, 'A', 1, 1, 'abc')), e(P.tcp('192.0.2.2', 99, '192.0.2.1', 80, 'A', 1, 4, '', { pencere: 0 })), e(P.tcp('192.0.2.1', 80, '192.0.2.2', 99, 'A', 3, 1))]));
  assert.equal(s.olaylar[0].veri.yonlendirme, true);
  assert.deepEqual([s.olaylar[3].tur, s.olaylar[3].veri.pencereYoklama], ['tcp-canli-mi', true]);
});

test('404 dersi sorunu ağda değil istenen adreste gösterir', () => {
  const d = D.oku().find((x) => x.id === 'http-aradiginiz-sayfa').ders;
  assert.doesNotMatch(d, /sorun yolda/);
  assert.match(d, /sorun ağda değil, istenen adrestedir/);
});

test('claude-kayit.md: ad ya da adres yazan komutların çıktısı atılır', () => {
  const md = oku('claude-kayit.md').split('### Windows')[0];
  for (const [k] of md.matchAll(/`[^`\n]*(?:dns-sd -B|avahi-browse -|nslookup "|ping -)[^`\n]*`/g)) assert.match(k, />\/dev\/null 2>&1/, k);
  assert.match(md, /Çıktısını okuma, cihaz adları içerir/);
});
