// Gerçek tarayıcı denemesi (Chrome gerekir). Kullanım: node test/tarayici.js [bölüm ...]
// Bölümler: ornek-0 .. ornek-5, kayit, hatalar, maske, yerlesim, klavye, hareket, uzun, goruntu
// Bölüm verilmezse "goruntu" dışındakilerin hepsi ayrı süreçlerde aynı anda çalışır.
'use strict';
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const P = require('./paket-kur.js');
const { ornekPaketler, L, S2 } = require('./ornek-kayit.js');

const KOK = path.join(__dirname, '..');
const ADRES = process.env.ADRES || 'file://' + path.join(KOK, 'index.html');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const DILIM = 6;

async function tarayici(is) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'paket-chrome-'));
  const c = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + path.join(d, 'profil'), '--no-first-run', '--no-default-browser-check', '--window-size=1200,900', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const bitti = new Promise((r) => c.on('exit', r));
  try {
    const ws = await new Promise((r, x) => { let s = ''; c.stderr.on('data', (b) => { s += b; const m = /DevTools listening on (\S+)/.exec(s); if (m) r(m[1]); }); c.on('exit', () => x(new Error('Chrome açılmadı\n' + s))); });
    const w = new WebSocket(ws);
    await new Promise((r) => { w.onopen = r; });
    let no = 0, oturum;
    const bekleyen = new Map(), konsol = [];
    w.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id) { const [r, x] = bekleyen.get(m.id); bekleyen.delete(m.id); m.error ? x(new Error(m.error.message)) : r(m.result); return; }
      if (m.method === 'Runtime.exceptionThrown') konsol.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) konsol.push(m.params.args.map((a) => a.value || a.description).join(' '));
      if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) konsol.push(m.params.entry.text + ' ' + (m.params.entry.url || ''));
    };
    const komut = (method, params = {}) => new Promise((r, x) => { bekleyen.set(++no, [r, x]); w.send(JSON.stringify({ id: no, method, params, sessionId: oturum })); });
    const { targetId } = await komut('Target.createTarget', { url: 'about:blank' });
    oturum = (await komut('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    for (const x of ['Page', 'Runtime', 'Log', 'DOM']) await komut(x + '.enable');
    await komut('Emulation.setScrollbarsHidden', { hidden: true });
    const s = {
      d, komut, konsol,
      async js(ifade) {
        const r = await komut('Runtime.evaluate', { expression: ifade, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      },
      async ac(adres = ADRES) { await komut('Page.navigate', { url: 'about:blank' }); await komut('Page.navigate', { url: adres }); await s.olana('document.readyState==="complete" && !!document.querySelector(".ornek")'); },
      async olana(ifade, sure = 20000) { const t = Date.now(); while (Date.now() - t < sure) { if (await s.js(ifade)) return; await bekle(40); } throw new Error('Beklenen olmadı: ' + ifade); },
      async boyut(g, y, mobil) { await komut('Emulation.setDeviceMetricsOverride', { width: g, height: y, deviceScaleFactor: 1, mobile: !!mobil }); },
      async tus(key, ek = {}) {
        const kod = { Tab: 9, Enter: 13, ' ': 32, ArrowRight: 39, ArrowDown: 40, Escape: 27 }[key];
        const o = { key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: kod, ...ek };
        await komut('Input.dispatchKeyEvent', { type: 'keyDown', text: key === 'Enter' ? '\r' : key === ' ' ? ' ' : undefined, ...o });
        await komut('Input.dispatchKeyEvent', { type: 'keyUp', ...o });
      },
      async sec(yol) { const { root } = await komut('DOM.getDocument'); const { nodeId } = await komut('DOM.querySelector', { nodeId: root.nodeId, selector: '#dosya' }); await komut('DOM.setFileInputFiles', { nodeId, files: [yol] }); },
      async birak(yol) {
        const data = { items: [], files: [yol], dragOperationsMask: 1 };
        for (const type of ['dragEnter', 'dragOver', 'drop']) await komut('Input.dispatchDragEvent', { type, x: 300, y: 300, data });
      },
      dosya(ad, b) { const y = path.join(d, ad); fs.writeFileSync(y, b); return y; },
      hal: () => s.js('[...document.querySelectorAll("[data-kayit-hali]")].filter(e=>!e.hidden).map(e=>e.id).join()'),
      async goruntu(y) { fs.writeFileSync(y, Buffer.from((await komut('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
    };
    await is(s);
    assert.deepEqual(konsol, [], 'konsol temiz olmalı');
    w.close();
  } finally {
    c.kill(); await bitti;
    fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

const TIK = (s) => `document.querySelector(${JSON.stringify(s)}).click()`;
const ngDosya = (pk) => { const y = P.ngYazici(); return Buffer.concat([y.shb(), y.idb(1), ...pk.map((p) => y.epb(0, BigInt(Math.round(p.t * 1e6)) + 1700000000000000n, p.b))]); };
// Kayıttaki gerçek değerler; maske açıkken hiçbiri sayfada kalmamalı
const GERCEK = ['192.168.1.', '203.0.113.10', '198.51.100.7', 'fe80::1', '2001:db8:1::10', '00:00:5e:00:53:fe', 'www.example.com', 'cdn.example.net', 'yok.example.org', 'gizli.example.org', 'salon-yazici', 'Salon Yazici', 'deneme-laptop', 'parola=ornek', 'gizli/sayfa', 'gizli govde', 'ozel-dosya-adi'];

const BOLUM = {
  async kayit(s) {
    const pk = ornekPaketler(), a = s.dosya('a.pcap', P.pcap(pk)), b = s.dosya('b.pcapng', ngDosya(pk));
    await s.ac();
    await s.js(TIK('[data-hedef=kayit]'));
    for (const [yol, ver] of [[a, s.sec], [b, s.sec], [a, s.birak], [b, s.birak]]) {
      await ver(yol);
      await s.olana('!document.querySelector("#k-secim").hidden');
      assert.match(await s.js('document.querySelector("#secim-ozet").textContent'), new RegExp(path.basename(yol) + ': 67 paket, \\d+ konuşma'));
      await s.js(TIK('#k-secim [data-is=kayit-bos]'));
      assert.equal(await s.hal(), 'k-bos');
    }
    await s.sec(a); await s.olana('!document.querySelector("#k-secim").hidden');
    // Arama, sıralama, konuşma seçme
    await s.js('(()=>{const a=document.querySelector("#konusma-ara");a.value="tls 443";a.dispatchEvent(new Event("input"))})()');
    assert.equal(await s.js('document.querySelectorAll(".konusma-sec").length'), 1);
    await s.js('(()=>{const a=document.querySelector("#konusma-ara");a.value="";a.dispatchEvent(new Event("input"));const x=document.querySelector("#konusma-sirala");x.value="sorun";x.dispatchEvent(new Event("change"))})()');
    assert.match(await s.js('document.querySelectorAll(".konusma-sec")[1].textContent'), /HTTP 80.*1 dürtme.*1 meşgul|HTTP 80.*meşgul/);
    await s.js('document.querySelectorAll(".konusma-sec")[1].click()');
    await s.olana('document.body.dataset.ekran==="sohbet"');
    await s.js(TIK('#tumu'));
    assert.equal(await s.js('document.querySelectorAll(".satir").length'), await s.js('+document.querySelector("#sayac").textContent.split("/")[1].match(/\\d+/)[0]'));
    // İçerik gizli başlar, düğmeyle açılır
    const ac = 'document.querySelectorAll(".satir").forEach(l=>{if(/HTTP isteği/.test(l.textContent))l.querySelector("button").click()})';
    await s.js(ac);
    const metin = () => s.js('document.querySelector("#mesajlar").textContent');
    assert.ok(!/gizli\/sayfa|parola=ornek/.test(await metin()));
    await s.js(TIK('#icerik-dugme'));
    assert.match(await metin(), /gizli\/sayfa[^]*parola=ornek/);
    await s.js('history.back()'); await s.olana('document.body.dataset.ekran==="kayit"');
    assert.equal(await s.hal(), 'k-secim');
    await s.js('document.querySelector(".konusma-sec").click()'); await s.olana('document.body.dataset.ekran==="sohbet"');
    assert.equal(await s.js('document.querySelector("#b-sohbet").textContent'), 'Bütün kayıt');
    // Sohbet ekranındayken bırakılan dosya da açılır
    await s.birak(b); await s.olana('document.body.dataset.ekran==="kayit" && !document.querySelector("#k-secim").hidden');
  },

  async hatalar(s) {
    await s.ac(); await s.js(TIK('[data-hedef=kayit]'));
    const buyuk = path.join(s.d, 'buyuk.pcap'); fs.writeFileSync(buyuk, ''); fs.truncateSync(buyuk, 201 * 1048576);
    const dene = [[s.dosya('x.pcap', 'ben kayıt değilim, ismim öyle'), /ağ kaydı değil/], [s.dosya('bos.pcap', ''), /Dosya boş/], [s.dosya('yok.pcap', P.pcap([])), /konuşan yok/],
      [s.dosya('z.pcap', Buffer.from([0x1f, 0x8b, 8, 0, 0])), /sıkıştırılmış/], [s.dosya('w.pcap', P.pcap([{ t: 0, b: Buffer.alloc(80) }], { tur: 127 })), /bağlantı türünü/], [buyuk, /çok büyük/]];
    for (const [y, b] of dene) {
      await s.sec(y); await s.olana('!document.querySelector("#k-hata").hidden');
      assert.match(await s.js('document.querySelector("#hata-baslik").textContent'), b);
      assert.ok((await s.js('document.querySelector("#hata-metin").textContent')).length > 20);
      assert.equal(await s.js('document.activeElement.id'), 'hata-baslik');
      await s.js(TIK('#k-hata button')); assert.equal(await s.hal(), 'k-bos');
    }
    fs.mkdirSync(path.join(s.d, 'klasor')); await s.birak(path.join(s.d, 'klasor'));
    await s.olana('!document.querySelector("#k-hata").hidden');
    assert.match(await s.js('document.querySelector("#hata-baslik").textContent'), /okunamadı/);
    // Kesik kayıt açılır ve uyarı görünür
    const tam = P.pcap(ornekPaketler());
    await s.sec(s.dosya('kesik.pcap', tam.subarray(0, tam.length - 9))); await s.olana('!document.querySelector("#k-secim").hidden');
    assert.match(await s.js('document.querySelector("#kayit-uyari").textContent'), /kesik/);
    // İptal: okuma sürerken vazgeç, sonra geç gelen sonuç ekranı değiştirmesin
    const cok = Array.from({ length: 150000 }, (_, i) => ({ t: i / 1e4, b: P.eth(P.M.gecit, P.M.laptop, 0x800, P.udp(L, 5000 + (i % 50), S2, 9999, 'x')) }));
    const y = s.dosya('cok.pcap', P.pcap(cok));
    await s.js('window.gorulen=[];new MutationObserver(()=>{const k=document.querySelector("#k-okunuyor");if(!k.hidden&&+document.querySelector("#okuma").value>0&&!gorulen.length){gorulen.push(+document.querySelector("#okuma").value);document.querySelector("#vazgec").click()}}).observe(document.querySelector("#k-okunuyor"),{attributes:true,subtree:true})');
    await s.sec(y); await s.olana('gorulen.length===1'); await bekle(1500);
    assert.ok((await s.js('gorulen[0]')) < 100);
    assert.equal(await s.hal(), 'k-bos');
  },

  async maske(s) {
    await s.ac(); await s.js(TIK('[data-hedef=kayit]'));
    await s.sec(s.dosya('ters\u202e\u061cad.pcap', P.pcap(ornekPaketler()))); await s.olana('!document.querySelector("#k-secim").hidden');
    assert.match(await s.js('document.querySelector("#secim-ozet").textContent'), /^ters\ufffd\ufffdad\.pcap/);
    await s.boyut(1200, 900);
    await s.ac(); await s.js(TIK('[data-hedef=kayit]'));
    await s.sec(s.dosya('ozel-dosya-adi.pcap', P.pcap(ornekPaketler()))); await s.olana('!document.querySelector("#k-secim").hidden');
    const sayfa = 'document.title+location.href+[...document.querySelectorAll("input")].map(i=>i.value).join()+document.querySelector("main").outerHTML.replace(/<section class="ekran ekran-(ornekler|rehber)[^]*?<\\/section>/g,"")+document.querySelector("#duyuru").textContent';
    const kalan = async () => { const h = await s.js(sayfa); return GERCEK.filter((x) => h.includes(x)); };
    assert.ok((await kalan()).length > 3);
    await s.js('(()=>{const a=document.querySelector("#konusma-ara");a.value="deneme-laptop";a.dispatchEvent(new Event("input"))})()');
    await s.js(TIK('#k-secim .maske-dugme')); await bekle(100);
    assert.deepEqual(await kalan(), []);
    const n = await s.js('document.querySelectorAll(".konusma-sec").length');
    for (let i = 0; i < n; i++) {
      await s.js(`document.querySelectorAll(".konusma-sec")[${i}].click()`); await s.olana('document.body.dataset.ekran==="sohbet"');
      await s.js(TIK('#tumu')); await s.js(TIK('#icerik-dugme'));
      const m = await s.js('document.querySelectorAll(".satir").length'), kk = await s.js('document.querySelectorAll(".kisi").length');
      for (let k = 0; k < kk; k++) { await s.js(`document.querySelectorAll(".kisi")[${k}].click()`); assert.deepEqual(await kalan(), []); }
      for (let k = 0; k < m; k++) { await s.js(`document.querySelectorAll(".satir-dugme")[${k}].click()`); assert.deepEqual(await kalan(), [], `konuşma ${i} satır ${k}`); }
      await s.js(TIK('#geri')); await s.olana('document.body.dataset.ekran==="kayit"');
    }
    // Oynarken aç kapa: konum korunur, "yazıyor" satırı da maskelenir
    await s.js('document.querySelector(".konusma-sec").click()'); await s.olana('document.querySelectorAll(".satir").length>=2');
    await s.js(TIK('#kayit-araclari .maske-dugme')); assert.ok((await kalan()).length > 0);
    const once = await s.js('document.querySelectorAll(".satir").length');
    await s.js(TIK('#kayit-araclari .maske-dugme'));
    assert.deepEqual(await kalan(), []);
    assert.ok((await s.js('document.querySelectorAll(".satir").length')) >= once);
    // Maske yeni dosyada da açık kalır
    await s.birak(s.dosya('ozel-dosya-adi.pcapng', ngDosya(ornekPaketler()))); await s.olana('!document.querySelector("#k-secim").hidden');
    await bekle(100); assert.deepEqual(await kalan(), []);
  },

  async yerlesim(s) {
    const pk = s.dosya('a.pcap', P.pcap(ornekPaketler()));
    const tasan = `(()=>{const g=document.documentElement.clientWidth,k=[];if(document.documentElement.scrollWidth>g)k.push('sayfa '+document.documentElement.scrollWidth);
      for(const e of document.querySelectorAll('body *')){if(e.closest('.kisi-listesi,.gizli-metin,svg'))continue;const r=e.getBoundingClientRect();if(r.width&&r.height&&(r.right>g+.5||r.left<-.5))k.push(e.tagName+'.'+e.className+' '+r.left+' '+r.right)}
      const a=document.querySelector('#akis');if(a.scrollWidth>a.clientWidth)k.push('akis '+a.scrollWidth);return {g,k:k.slice(0,5)}})()`;
    for (const [g, y, mobil] of [[320, 640, true], [360, 740, true], [768, 1024, true], [900, 700, false], [1280, 800, false]]) {
      await s.boyut(g, y, mobil); await s.ac();
      const bak = async (ad) => { const r = await s.js(tasan); assert.equal(r.g, g, 'gerçek genişlik'); assert.deepEqual(r.k, [], `${g} px ${ad}`); };
      await s.js('document.querySelectorAll(".grup").forEach(x=>x.open=true)'); await bak('liste');
      for (const h of ['#/rehber', '#/kayit']) { await s.js(`location.hash=${JSON.stringify(h)}`); await bekle(60); if (h === '#/rehber') for (const p of ['mac', 'win', 'lin']) { await s.js(TIK('#s-' + p)); await bak(h + p); } else await bak(h); }
      await s.sec(pk); await s.olana('!document.querySelector("#k-secim").hidden'); await bak('seçim');
      await s.js('document.querySelector(".konusma-sec").click()'); await s.olana('document.body.dataset.ekran==="sohbet"'); await s.js(TIK('#tumu'));
      for (let i = 0, n = await s.js('document.querySelectorAll(".satir").length'); i < n; i += 3) { await s.js(`document.querySelectorAll(".satir-dugme")[${i}].click()`); await bak('kayıt satırı ' + i); }
      if (g !== 360 && g !== 320) continue;
      const idler = await s.js('ORNEKLER.map(o=>o.id)');
      for (const id of idler) {
        await s.js(`location.hash='#/sohbet/${id}'`); await s.olana(`document.querySelector('#b-sohbet').textContent===ORNEKLER.find(o=>o.id==='${id}').baslik`);
        await s.js(TIK('#tumu')); await s.js('document.querySelectorAll(".kisi")[0].click();document.querySelectorAll(".satir-dugme")[1].click()'); await bak(id);
        assert.ok(await s.js('document.querySelector(".oynatici").getBoundingClientRect().bottom<=document.querySelector(".gezinme").getBoundingClientRect().top+1'), id + ' oynatıcı gezinmenin altında kalıyor');
      }
    }
  },

  async klavye(s) {
    await s.boyut(1200, 900); await s.ac();
    const odak = () => s.js('(()=>{const e=document.activeElement;return (e.id||e.className||e.tagName)+"|"+e.textContent.trim().slice(0,60)})()');
    const git = async (desen, enCok = 80) => { for (let i = 0; i < enCok; i++) { await s.tus('Tab'); const o = await odak(); if (desen.test(o)) {
      assert.ok(await s.js('(()=>{const e=document.activeElement,h=e.matches("input[type=radio],input[type=file]")?e.nextElementSibling||e.parentElement:e;return getComputedStyle(h).outlineStyle!=="none"&&parseFloat(getComputedStyle(h).outlineWidth)>=2})()'), 'odak görünmüyor: ' + o); return o; } } throw new Error('Tab ile ulaşılamadı: ' + desen + ' son: ' + await odak()); };
    await git(/^atla/, 1); await s.tus('Enter'); assert.match(await odak(), /^icerik/);
    await git(/Rastgele/); await git(/^ara/);
    await s.komut('Input.insertText', { text: 'ping' });
    assert.match(await s.js('document.querySelector("#liste-sayi").textContent'), /Pong\./);
    await git(/^ornek/); await s.tus('Enter'); await s.olana('document.body.dataset.ekran==="sohbet"');
    assert.match(await odak(), /^b-sohbet/);
    await git(/^oynat/); await s.tus(' '); assert.match(await odak(), /Oynat/);
    await git(/^siradaki/); const n = await s.js('document.querySelectorAll(".satir").length'); await s.tus('Enter');
    assert.equal(await s.js('document.querySelectorAll(".satir").length'), n + 1);
    await git(/^tumu/); await s.tus('Enter'); assert.equal(await s.js('document.querySelector("#ders").hidden'), false);
    await s.js('document.querySelector("#kisi-listesi button").focus()'); await git(/satir-dugme/); await s.tus('Enter');
    assert.equal(await s.js('document.activeElement.getAttribute("aria-expanded")'), 'true');
    assert.ok(await s.js('!!document.querySelector(".ayrinti:not([hidden])").textContent'));
    await s.js('document.querySelector("#atla").focus()');
    await git(/Kendi kaydım/); await s.tus('Enter'); await s.olana('document.body.dataset.ekran==="kayit"');
    await git(/^dosya/);
    await s.sec(s.dosya('a.pcap', P.pcap(ornekPaketler()))); await s.olana('!document.querySelector("#k-secim").hidden');
    assert.match(await odak(), /^secim-baslik/);
    await git(/konusma-sec/); await s.tus('Enter'); await s.olana('document.body.dataset.ekran==="sohbet"');
    await s.js('document.querySelector("#atla").focus()');
    await git(/Nasıl kaydederim/); await s.tus('Enter'); await s.olana('document.body.dataset.ekran==="rehber"');
    await git(/dugme ana\|Kopyala/); await s.tus('Enter'); await s.olana('/Kopyalandı|elle kopyala/.test(document.activeElement.textContent)');
    await git(/^s-/); const sekme = await odak(); await s.tus('ArrowRight'); assert.notEqual(await odak(), sekme);
    assert.equal(await s.js('document.querySelectorAll("[role=tabpanel]:not([hidden])").length'), 1);
  },

  async hareket(s) {
    await s.ac(); await s.js('location.hash="#/sohbet/tcp-medeni-ayrilik"'); await bekle(100); await s.js(TIK('#tumu'));
    assert.equal(await s.js('document.querySelector("#baglanti-hali").textContent'), 'Kapandı');
    await s.komut('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await s.ac(); await s.js('location.hash="#/sohbet/duvar-sessiz-kapici"'); await s.olana('document.querySelector("#yaziyor i")');
    assert.equal(await s.js('getComputedStyle(document.querySelector("#yaziyor i")).animationName'), 'none');
    await s.js('for(let i=0;i<2;i++)document.querySelector("#siradaki").click()');
    assert.match(await s.js('document.querySelector("#mesajlar").textContent'), /dürttü/);
    assert.equal(await s.js('getComputedStyle(document.querySelector("#sohbet")).animationName'), 'none');
    await s.komut('Emulation.setEmulatedMedia', { features: [] });
    await s.js('document.querySelector("#siradaki").click()');
    assert.equal(await s.js('getComputedStyle(document.querySelector("#sohbet")).animationName'), 'durt');
  },

  // Büyük kayıt: süre, en uzun kilitlenme, sayfadaki satır sayısı
  async uzun(s) {
    const parca = [], dizi = (n, uret) => { const l = []; for (let i = 0; i < n; i++) l.push(uret(i)); return l; };
    const tek = P.eth(P.M.gecit, P.M.laptop, 0x800, P.udp(L, 5000, S2, 9999, 'x'.repeat(1000)));
    // Toplanmasın diye yön değiştiren küçük paketler, ardından büyük dolgu paketleri
    const yon = [0, 1].map((k) => (k ? P.eth(P.M.laptop, P.M.gecit, 0x800, P.udp(S2, 9999, L, 5000, 'y')) : P.eth(P.M.gecit, P.M.laptop, 0x800, P.udp(L, 5000, S2, 9999, 'x'))));
    parca.push(P.pcap(dizi(20000, (i) => ({ t: i / 1000, b: yon[i % 2] })).concat(dizi(3000, (i) => ({ t: 21 + i / 1000, b: P.eth(P.M.gecit, P.M.laptop, 0x800, P.udp(L, 6000 + (i % 1500), S2, 7000, 'z')) })))));
    const dolgu = Buffer.concat([u32le(1700000100), u32le(0), u32le(tek.length), u32le(tek.length), tek]);
    const MB = Number(process.env.MB || 190), n = Math.floor((MB * 1048576 - parca[0].length) / dolgu.length);
    const yol = path.join(s.d, 'uzun.pcap'), f = fs.openSync(yol, 'w');
    fs.writeSync(f, parca[0]); const blok = Buffer.concat(Array(1000).fill(dolgu)); for (let i = 0; i < n / 1000 - 1; i++) fs.writeSync(f, blok); fs.closeSync(f);
    await s.ac(); await s.js(TIK('[data-hedef=kayit]'));
    await s.js('window.enUzun=0;window.son=performance.now();(function k(){const x=performance.now();enUzun=Math.max(enUzun,x-son);son=x;setTimeout(k,0)})()');
    const olc = async (ad, is, bitti) => { await s.js('enUzun=0;son=performance.now()'); const t = Date.now(); await is(); await s.olana(bitti, 60000); const g = Date.now() - t; await bekle(150); const r = `${ad}: ${g} ms, en uzun kilitlenme ${Math.round(await s.js('enUzun'))} ms`; console.log('  ' + r); return [g, await s.js('enUzun')]; };
    const [sure] = await olc(`${(fs.statSync(yol).size / 1048576).toFixed(0)} MB aç`, () => s.sec(yol), '!document.querySelector("#k-secim").hidden');
    assert.ok(sure < 30000);
    console.log('  ' + await s.js('document.querySelector("#secim-ozet").textContent'));
    assert.equal(await s.js('document.querySelectorAll(".konusma-sec").length'), 101);
    await s.js(TIK('#konusma-devam')); assert.equal(await s.js('document.querySelectorAll(".konusma-sec").length'), 201);
    await olc('maskele', () => s.js(TIK('#k-secim .maske-dugme')), 'document.querySelector("#k-secim .maske-dugme").getAttribute("aria-pressed")==="true"');
    await olc('bütün kaydı aç', () => s.js('document.querySelector(".konusma-sec").click()'), 'document.body.dataset.ekran==="sohbet"');
    await olc('tümünü göster', () => s.js(TIK('#tumu')), '!document.querySelector("#ders").hidden');
    assert.equal(await s.js('document.querySelectorAll(".satir").length'), 500);
    const once = await s.js('document.querySelector(".satir").dataset.i');
    await olc('önceki 500', () => s.js('document.querySelector("#akis").scrollTop=0;' + TIK('#onceki')), 'document.querySelectorAll(".satir").length===1000');
    assert.ok(await s.js(`(()=>{const r=document.querySelector('.satir[data-i="${once}"]').getBoundingClientRect(),a=document.querySelector('#akis').getBoundingClientRect();return r.top>=a.top-1&&r.top<a.bottom})()`), 'okunan yer kaymamalı');
    // Akarken eski satırlar sayfadan alınır
    await s.js(TIK('[data-is=bastan]')); await s.js('for(let i=0;i<1700;i++)document.querySelector("#siradaki").click()');
    const satir = await s.js('document.querySelectorAll(".satir").length'); assert.ok(satir <= 1500, String(satir));
    assert.equal(await s.js('document.querySelector("#onceki").hidden'), false);
    console.log('  bellek ' + Math.round(await s.js('performance.memory.usedJSHeapSize/1048576')) + ' MB');
  },

  async goruntu(s) {
    await s.boyut(1200, 860); await s.ac();
    await s.js('location.hash="#/sohbet/tcp-sifir-pencere"'); await s.olana('document.querySelectorAll(".satir").length>=1');
    await s.js('document.querySelector("#oynat").click();while(document.querySelectorAll(".satir").length<4)document.querySelector("#siradaki").click()');
    await bekle(600);
    await s.js('document.querySelectorAll(".satir-dugme")[3].click();document.activeElement.blur()'); await bekle(300);
    await s.goruntu(process.env.CIKTI || path.join(KOK, 'ekran-goruntusu.png'));
  }
};
function u32le(n) { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; }

// Bütün örnekler gerçekten, düğmeye basılmadan sonuna kadar oynar
for (let d = 0; d < DILIM; d++) BOLUM['ornek-' + d] = async (s) => {
  await s.ac();
  await s.js('(()=>{const h=document.querySelector("#hiz");h.value="4"})()');
  const idler = (await s.js('ORNEKLER.map(o=>o.id)')).filter((_, i) => i % DILIM === d);
  for (const id of idler) {
    await s.js(`location.hash='#/sohbet/${id}'`);
    await s.olana(`document.querySelector('#b-sohbet').textContent===ORNEKLER.find(o=>o.id==='${id}').baslik && !document.querySelector('#ders').hidden && document.querySelector('#oynat').textContent==='Baştan'`, 60000);
    const r = await s.js(`(()=>{const o=ORNEKLER.find(o=>o.id==='${id}'),l=[...document.querySelectorAll('.satir')];return {n:l.length===o.olaylar.length,soz:l.every((x,i)=>x.querySelector('.satir-soz').textContent.startsWith(o.olaylar[i].soz)),ders:document.querySelector('#ders-metin').textContent===o.ders,kablo:document.querySelector('#kablo-dolu').style.clipPath}})()`);
    assert.ok(r.n && r.soz && r.ders, id + JSON.stringify(r));
    // Her satırın ayrıntısı açılır, tanımsız değer yazmaz
    const a = await s.js(`[...document.querySelectorAll('.satir-dugme')].map(b=>{b.click();return b.nextSibling?.textContent||b.parentElement.querySelector('.ayrinti').textContent}).join('\\n')`);
    assert.ok(a.length > 100 && !/undefined|NaN|\[object|null/.test(a), id + a);
  }
  console.log('  ' + idler.length + ' örnek sonuna kadar oynadı');
};

module.exports = { tarayici, TIK };
if (require.main === module) (async () => {
  const ist = process.argv.slice(2);
  if (ist.length === 1) {
    try { await tarayici(BOLUM[ist[0]]); console.log('GEÇTİ ' + ist[0]); } catch (e) { console.log('KALDI ' + ist[0] + '\n' + e.stack); process.exitCode = 1; }
    process.exit();
  }
  const hepsi = ist.length ? ist : Object.keys(BOLUM).filter((x) => x !== 'goruntu');
  const kod = await Promise.all(hepsi.map((b) => new Promise((r) => { let c = ''; const p = spawn(process.execPath, [__filename, b]); p.stdout.on('data', (x) => { c += x; }); p.stderr.on('data', (x) => { c += x; }); p.on('exit', (k) => { process.stdout.write(c); r(k); }); })));
  process.exitCode = kod.some(Boolean) ? 1 : 0;
})();
