/* Paket Sohbeti: arayüz. Dışarıdan gelen metin yalnızca textContent ile yazılır. */
(function () {
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const ORNEKLER = window.ORNEKLER;
const EN_BUYUK_MB = 200;     // tarayıcıda ölçülerek seçildi
const TEK_SEFERDE = 500;     // sayfaya bir kerede çizilen en çok satır
const EN_COK_SATIR = 1500;   // akarken sayfada tutulan en çok satır; eskiler "Önceki mesajlar" ile geri gelir
const KONUSMA_SAYFASI = 100;
const KATEGORILER = [['tanisma', 'Tanışma'], ['isim', 'İsim sorma'], ['baglanti', 'Bağlantı'], ['guvenlik', 'Güvenlik'], ['web', 'Web'],
  ['teshis', 'Teşhis'], ['ariza', 'Arıza'], ['ev', 'Ev halkı'], ['ileri', 'İleri']];
const SEVIYE = ['', 'Kolay', 'Orta', 'İleri'];

/* --- Yardımcılar. Dışarıdan gelen metin yalnızca textContent ile yazılır. --- */
function el(ad, oz, ...cocuk) {
  const e = document.createElement(ad);
  for (const [k, v] of Object.entries(oz || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'tikla') e.addEventListener('click', v); else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...cocuk.filter(c => c !== null && c !== undefined));
  return e;
}
function svg(ic, boy, kutu) { // ic yalnızca bu dosyadaki sabitlerden gelir
  const t = document.createElement('template');
  t.innerHTML = `<svg width="${boy}" height="${boy}" viewBox="0 0 ${kutu} ${kutu}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ic}</svg>`;
  return t.content.firstChild;
}
const DOLGU = 'fill="#dfe8b0"';
const CIHAZ = {
  laptop: `<rect x="5" y="5" width="14" height="10" rx="1" ${DOLGU}/><path d="M4.5 15h15l2 4h-19z" fill="#fff"/>`,
  telefon: `<rect x="7" y="2.5" width="10" height="19" rx="2" fill="#fff"/><path d="M7 6h10v10H7z" ${DOLGU}/><path d="M11 19h2"/>`,
  masaustu: `<rect x="2.5" y="5" width="12" height="10" rx="1" ${DOLGU}/><path d="M8.5 15v4M5.5 19h6"/><rect x="17" y="4" width="4.5" height="15" fill="#fff"/><path d="M18.8 7h1"/>`,
  yonlendirici: `<path d="M7 13V4M17 13V4"/><rect x="3" y="13" width="18" height="6.5" rx="1.5" ${DOLGU}/><path d="M7 16.3h.01M10 16.3h.01M13 16.3h.01"/>`,
  anahtar: `<rect x="2" y="7.5" width="20" height="9" rx="1" ${DOLGU}/><path d="M5 13.5v-3h2.5v3M10.7 13.5v-3h2.5v3M16.4 13.5v-3h2.5v3"/>`,
  dns: `<path d="M5 5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2z" ${DOLGU}/><path d="M5 20a1.5 1.5 0 0 0 1.5 1.5H19V18M9 7.5h6M9 11h6"/>`,
  sunucu: `<rect x="5" y="2.5" width="14" height="6" ${DOLGU}/><rect x="5" y="8.5" width="14" height="6" fill="#fff"/><rect x="5" y="14.5" width="14" height="6" ${DOLGU}/><path d="M8 5.5h.01M8 11.5h.01M8 17.5h.01M12 5.5h4M12 11.5h4M12 17.5h4"/>`,
  yazici: `<path d="M7 9V3h10v6" fill="#fff"/><rect x="3" y="9" width="18" height="8" rx="1" ${DOLGU}/><path d="M7 14h10v7H7z" fill="#fff"/><path d="M9.5 17.5h5"/>`,
  tv: `<path d="M8.5 2.5L12 6l3.5-3.5"/><rect x="2.5" y="6" width="19" height="12" rx="1.5" ${DOLGU}/><path d="M8 21h8"/>`,
  kamera: `<circle cx="12" cy="9" r="6.5" ${DOLGU}/><circle cx="12" cy="9" r="2.3" fill="#fff"/><path d="M12 15.5V20M8 20.5h8"/>`,
  buzdolabi: `<rect x="6" y="2.5" width="12" height="18.5" rx="1.5" ${DOLGU}/><path d="M6 9h12M9 5v1.7M9 12v3.5"/>`,
  bilinmeyen: `<rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="#fff" stroke-dasharray="3 3"/><path d="M9.7 9.6a2.4 2.4 0 1 1 3.4 2.2c-.8.4-1.1.9-1.1 1.8M12 16.8h.01"/>`
};
/* Durum rozeti: her hâlin rengi kadar biçimi de farklı */
const HAL = {
  sessiz: { ad: 'Henüz konuşmadı', ic: '<circle cx="7" cy="7" r="4.6" fill="#fff"/>', neden: 'Bu görüşmede henüz paket göndermedi.' },
  cevrimici: { ad: 'Çevrimiçi', ic: '<circle cx="7" cy="7" r="5.4" fill="#2f8f46" stroke="#fff"/><path d="M4.8 7.2l1.6 1.6 3-3.3" stroke="#fff"/>', neden: 'Bu görüşmede paket gönderdi.' },
  mesgul: { ad: 'Meşgul', ic: '<rect x="1.6" y="1.6" width="10.8" height="10.8" fill="#a61e35" stroke="#fff"/><path d="M4.3 7h5.4" stroke="#fff" stroke-width="2.2"/>', neden: 'Pencere boyutunu sıfır bildirdi, şu an yeni veri alamıyor.' },
  veda: { ad: 'Vedalaştı', ic: '<circle cx="7" cy="7" r="5" fill="#fff"/><path d="M7 2a5 5 0 0 1 0 10z" fill="currentColor"/>', neden: 'FIN gönderdi, başka veri yollamayacak.' },
  cikti: { ad: 'Çevrimdışı', ic: '<circle cx="7" cy="7" r="5.4" fill="#fff"/><path d="M4.8 4.8l4.4 4.4M9.2 4.8L4.8 9.2" stroke-width="2"/>', neden: 'Bu görüşmeden ayrıldı. Cihazın kendisi hâlâ açık olabilir.' }
};
const seviyeIkon = n => svg([1, 2, 3].map(i => `<path d="M${i * 4 - 1} 13V${12 - i * 3}" stroke-width="2.6" stroke-linecap="butt" ${i > n ? 'opacity=".28"' : ''}/>`).join(''), 14, 14);
const MEGAFON = '<path d="M3 9v5h3l9 5V4L6 9z" fill="#ffc27d"/><path d="M18 9a4 4 0 0 1 0 5M7 14l1.5 6"/>';
const sade = s => s.toLocaleLowerCase('tr').replace(/[çğıöşüâî]/g, c => 'cgiosuai'['çğıöşüâî'.indexOf(c)]);
const sayi = (n, h) => n.toLocaleString('tr-TR', { minimumFractionDigits: h, maximumFractionDigits: h });

/* --- Duyurular: oynarken mesajlar toplanır, 5 saniyede en çok bir kez okunur --- */
let duyuruKuyruk = [], duyuruSaat = 0;
function duyur(metin) { const d = $('#duyuru'); d.textContent = ''; setTimeout(() => { d.textContent = metin; }, 60); }
function duyuruBirik(metin) { duyuruKuyruk.push(metin); if (!duyuruSaat) duyuruSaat = setTimeout(duyuruBosalt, 5000); }
function duyuruBosalt() {
  clearTimeout(duyuruSaat); duyuruSaat = 0;
  const k = duyuruKuyruk; duyuruKuyruk = [];
  if (k.length) duyur(k.length <= 2 ? k.join(' ') : `${k.length} yeni mesaj. Sonuncusu: ${k[k.length - 1]}`);
}
function duyuruSil() { clearTimeout(duyuruSaat); duyuruSaat = 0; duyuruKuyruk = []; }

/* --- Maskeleme: bütün iş Cozucu.maskele'de. Maske açıkken ekrana yalnızca maskeli kopya gider. --- */
let maskeAcik = false;
function maskeDugme() { $$('.maske-dugme').forEach(b => { b.setAttribute('aria-pressed', maskeAcik); }); }

/* --- Örnek seçici --- */
const okunan = new Set();
let ilkCizim = true;
function listeCiz() {
  const aranan = sade($('#ara').value.trim()), sev = +$('input[name=seviye]:checked').value, suz = !!(aranan || sev);
  const acikti = new Set($$('.grup[open]').map(g => g.dataset.kat));
  const uygun = ORNEKLER.filter(o => (!sev || o.seviye === sev) && (!aranan ||
    sade([o.baslik, o.ozet, (KATEGORILER.find(k => k[0] === o.kategori) || [])[1] || '', ...o.kisiler.map(k => k.ad), ...o.olaylar.map(x => Ceviri.turAdi(x.tur))].join(' ')).includes(aranan)));
  const kap = $('#gruplar'); kap.replaceChildren();
  for (const [kat, ad] of KATEGORILER) {
    const u = uygun.filter(o => o.kategori === kat);
    if (!u.length) continue;
    const ilk = ilkCizim && !kap.children.length;
    kap.append(el('details', { class: 'grup', 'data-kat': kat, open: suz || ilk || acikti.has(kat) },
      el('summary', {}, ad, el('span', { class: 'grup-sayi' }, `${u.length} sohbet`)),
      el('ul', {}, ...u.map(o => el('li', {}, el('a', { class: 'ornek' + (okunan.has(o.id) ? ' okundu' : ''), href: '#/sohbet/' + o.id, 'data-id': o.id },
        el('span', { class: 'ornek-ust' }, el('span', { class: 'ornek-ad' }, o.baslik), el('span', { class: 'seviye' }, seviyeIkon(o.seviye), SEVIYE[o.seviye])),
        el('span', { class: 'ornek-ozet' }, o.ozet)))))));
  }
  if (!uygun.length) kap.append(el('div', { class: 'bos-sonuc' }, el('p', {}, 'Bu konuda konuşan olmamış. Aramayı kısalt ya da süzgeci temizle.'),
    el('button', { class: 'dugme', type: 'button', tikla() { $('#ara').value = ''; $('input[name=seviye][value="0"]').checked = true; listeCiz(); $('#ara').focus(); } }, 'Süzgeci temizle')));
  $('#liste-sayi').textContent = `${uygun.length} sohbet` + (aranan === 'ping' ? '. Pong.' : '');
  ilkCizim = false; listeIsaretle();
}
function listeIsaretle() {
  $$('.ornek').forEach(a => { if (S.sohbet && a.dataset.id === S.sohbet.id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
}
function rastgele() {
  const s = ORNEKLER.filter(o => !S.sohbet || o.id !== S.sohbet.id), taze = s.filter(o => !okunan.has(o.id)), h = taze.length ? taze : s;
  if (h.length) location.hash = '#/sohbet/' + h[Math.floor(Math.random() * h.length)].id;
}

/* --- Sohbet --- */
const S = { sohbet: null, kisiler: new Map(), renkler: new Map(), n: 0, bas: 0, sistem: [], saat: 0, oynuyor: false, acik: -1, kart: null, icerik: false, d: null };
const kisi = id => S.kisiler.get(id) || { id, ad: id, cihaz: 'bilinmeyen', adres: '', durum: '' };
const renk = id => S.renkler.get(id) || 'k0';

function sohbetKur(sohbet) {
  S.sohbet = sohbet;
  S.kisiler = new Map(sohbet.kisiler.map(k => [k.id, k]));
  S.renkler = new Map(sohbet.kisiler.map((k, i) => [k.id, 'k' + i % 8]));
}
function sohbetAc(sohbet, kullanici) {
  durdur(); duyuruSil();
  sohbetKur(sohbet);
  Object.assign(S, { n: 0, bas: 0, acik: -1, kart: null, icerik: false });
  $('#kayit-araclari').hidden = !sohbet.kendi;
  $('#icerik-dugme').setAttribute('aria-pressed', 'false');
  $('#geri').href = sohbet.kendi ? '#/kayit' : '#/ornekler';
  $('#geri').setAttribute('aria-label', sohbet.kendi ? 'Konuşma seçimine dön' : 'Sohbet listesine dön');
  bastanCiz(); $('#akis').scrollTop = 0; $('#asagi-in').hidden = true;
  if (kullanici) {
    if (!sohbet.kendi) { okunan.add(sohbet.id); $$('.ornek').forEach(a => { if (a.dataset.id === sohbet.id) a.classList.add('okundu'); }); }
    baslat();
  }
  listeIsaretle();
}
/* Her şeyi S.n'e kadar yeniden çizer: maske, içerik düğmesi ve baştan oynatma bunu kullanır */
function bastanCiz() {
  S.d = { hal: {}, bag: new Map(), son: '', sifreli: new Set() };
  S.sohbet.kisiler.forEach(k => { S.d.hal[k.id] = 'sessiz'; });
  S.sistem = [];
  for (let i = 0; i < S.n; i++) S.sistem.push(olayIsle(S.sohbet.olaylar[i]));
  $('#b-sohbet').textContent = S.sohbet.baslik;
  $('#basla-ozet').textContent = S.sohbet.ozet;
  S.bas = Math.max(Math.min(S.bas, S.n), S.n - EN_COK_SATIR, 0);
  const parca = document.createDocumentFragment();
  for (let i = S.bas; i < S.n; i++) satirEkle(i, parca);
  $('#mesajlar').replaceChildren(parca);
  kisileriCiz(); guncelle();
  if (S.oynuyor && S.n < S.sohbet.olaylar.length) yaziyorCiz();
}
function kisileriCiz() {
  $('#kisi-listesi').replaceChildren(...S.sohbet.kisiler.map(k => el('li', {}, el('button', {
    class: 'kisi', type: 'button', 'data-id': k.id, 'aria-expanded': 'false', 'aria-controls': 'kisi-karti',
    tikla() { S.kart = S.kart === k.id ? null : k.id; kisiGuncelle(); } },
    el('span', { class: 'kisi-ikon' }, svg(CIHAZ[k.cihaz] || CIHAZ.bilinmeyen, 32, 24), el('span', { class: 'rozet' })),
    el('span', { class: 'kisi-yazi' }, el('span', { class: 'kisi-ad ' + renk(k.id) }, k.ad), el('span', { class: 'kisi-hal' }), el('span', { class: 'kisi-durum' }, k.durum || ''))))));
}
function kisiGuncelle() {
  $$('.kisi').forEach(b => {
    const hal = S.d.hal[b.dataset.id];
    b.setAttribute('aria-expanded', S.kart === b.dataset.id);
    if (b.dataset.hal === hal) return;
    b.dataset.hal = hal;
    b.querySelector('.rozet').replaceChildren(svg(HAL[hal].ic, 16, 14));
    b.querySelector('.kisi-hal').textContent = HAL[hal].ad;
  });
  const kart = $('#kisi-karti'); kart.hidden = !S.kart;
  if (S.kart) {
    const k = kisi(S.kart), h = HAL[S.d.hal[k.id]];
    kart.replaceChildren(el('dt', {}, k.ad), el('dd', {}, k.durum || 'Durum iletisi yok'),
      el('dt', {}, 'Adres'), el('dd', {}, [k.adres || 'Bilinmiyor', ...(k.digerAdresler || [])].join(', ')),
      ...(k.mac ? [el('dt', {}, 'MAC adresi'), el('dd', {}, k.mac)] : []),
      ...(k.digerAdlar && k.digerAdlar.length ? [el('dt', {}, 'Öteki adları'), el('dd', {}, k.digerAdlar.join(', '))] : []),
      ...(k.cihazNedeni ? [el('dt', {}, 'Nereden bildik'), el('dd', {}, k.cihazNedeni)] : []),
      el('dt', {}, h.ad), el('dd', {}, h.neden));
  }
}

/* Ağ olayını 2004 alışkanlığına çevirir. Bütün eşleştirme bu işlevdedir.
   Bağlantı durumu iki uç ve port başına tutulur: biriyle kopan kişi başkasıyla konuşuyor olabilir. */
function olayIsle(o) {
  const d = S.d, v = o.veri || {}, satirlar = [], ad = kisi(o.kimden).ad, ekle = (sinif, metin) => satirlar.push({ sinif, metin });
  const anahtar = o.konusma || [o.kimden, o.kime].sort().join('|') + '|' + (v.port || ''), el = d.bag.get(anahtar) || 0;
  const saltOnay = o.tur === 'tcp-ack' || o.tur === 'tcp-cift-ack', hal = d.hal[o.kimden];
  const bag = (n, metin) => { d.bag.set(anahtar, n); d.son = metin; };
  const baskaAcik = () => Array.from(d.bag).some(([a, n]) => n === 3 && a !== anahtar);
  if (!(saltOnay && (hal === 'veda' || hal === 'cikti'))) d.hal[o.kimden] = 'cevrimici';
  switch (o.tur) {
    case 'tcp-syn': bag(1, 'Bağlanıyor'); break;
    case 'tcp-synack': bag(2, 'Bağlanıyor'); break;
    case 'tcp-ack': if (el === 2) { bag(3, 'Bağlı'); ekle('', 'Bağlantı kuruldu: SYN, SYN-ACK, ACK tamam.'); } else if (el === 5) d.son = 'Kapandı'; break;
    case 'tcp-fin': d.hal[o.kimden] = 'veda'; bag(el === 4 ? 5 : 4, 'Kapanıyor'); ekle('', `${ad} vedalaştı, başka veri göndermeyecek. (FIN)`); break;
    case 'tcp-rst':
      if (el === 1) { bag(0, 'Bağlantı reddedildi'); ekle('kopma', `${ad} bağlantıyı reddetti. (RST)`); break; }
      if (el === 2 && !v.kurulmustu) { bag(0, 'Bağlantı yarıda kaldı'); ekle('kopma', `${ad} bağlantıyı kurulmadan bıraktı. (RST)`); break; }
      bag(0, 'Bağlantı koptu');
      if (baskaAcik()) { d.son = 'Bağlı'; ekle('kopma', `${ad} bu bağlantıyı kesti, öteki sürüyor. (RST)`); break; }
      d.hal[o.kimden] = 'cikti'; ekle('kopma', `${ad} çevrimdışı oldu. Bağlantı sıfırlandı. (RST)`); break;
    case 'tcp-tekrar': ekle('durtme', o.adet > 1 ? `${ad} ${sayi(o.adet, 0)} kez dürttü: gönderdiklerini yineledi.` : `${ad} dürttü: gönderdiğini yineledi.`); break;
    case 'tcp-canli-mi': ekle('durtme', v.pencereYoklama ? `${ad} hafifçe dürttü: yer açıldı mı diye baktı.` : `${ad} hafifçe dürttü: bağlantı hâlâ açık mı diye baktı.`); break;
    case 'tcp-sifir-pencere': d.hal[o.kimden] = 'mesgul'; ekle('', `${ad} meşgul: alım tamponu doldu.`); break;
    case 'dhcp-birakma': d.hal[o.kimden] = 'cikti'; ekle('kopma', `${ad} adresini geri verip ayrıldı.`); break;
    // Sertifika gibi açık giden el sıkışma iletileri de bu türdedir, onlar şifreli sayılmaz
    case 'tls-veri': if (!d.sifreli.has(anahtar) && (!v.aciklama || v.aciklama.startsWith('Şifreli'))) { d.sifreli.add(anahtar); ekle('', 'Görüşme şifreli. Boyutu görünür, içeriği görünmez.'); } break;
  }
  return satirlar;
}
const turEtiketi = o => Ceviri.turAdi(o.tur) + (o.adet > 1 ? ` \u00d7${o.adet}` : '');
function satirEkle(i, kap) {
  const o = S.sohbet.olaylar[i], once = S.sohbet.olaylar[i - 1], herkes = o.kime === 'herkes';
  const ara = once ? o.t - once.t : 0;
  if (ara >= 1) kap.append(el('li', { class: 'sistem sessizlik' }, `${sayi(ara, 1)} sn sessizlik`));
  const kimden = kisi(o.kimden).ad, kime = herkes ? 'HERKES' : kisi(o.kime).ad, soz = Ceviri.cumle(o, S.kisiler, { icerikGoster: S.icerik }), kimlik = 'ayrinti-' + i;
  kap.append(el('li', { class: 'satir' + (herkes ? ' anons' : ''), 'data-i': i },
    el('button', { class: 'satir-dugme', type: 'button', 'aria-expanded': String(S.acik === i), 'aria-controls': kimlik, tikla: () => ayrintiAc(i) },
      el('span', { class: 'satir-bas' },
        el('span', { class: 'satir-kim ' + renk(o.kimden) }, kimden, el('span', { class: 'gizli-metin' }, ' kime: '),
          el('span', { class: 'hedef', 'aria-hidden': 'true' }, ' \u2192 '),
          herkes ? el('span', { class: 'anons-ad' }, svg(MEGAFON, 18, 24), kime) : el('span', { class: 'hedef' }, kime)),
        el('span', { class: 'satir-an' }, `${sayi(o.t, 3)} sn`)),
      el('span', { class: 'satir-soz' }, soz, ' ', el('span', { class: 'satir-tur' }, turEtiketi(o)))),
    el('div', { class: 'ayrinti', id: kimlik, hidden: S.acik !== i }, ...(S.acik === i ? ayrintiIc(o) : []))));
  const sistem = S.sistem[i];
  sistem.forEach(x => kap.append(el('li', { class: 'sistem ' + x.sinif }, x.metin)));
  return { metin: [`${kimden}, ${herkes ? 'herkese' : 'alıcı ' + kime}: ${soz} (${turEtiketi(o)}).`, ...sistem.map(x => x.metin)].join(' '), durt: sistem.some(x => x.sinif === 'durtme') };
}
function ayrintiIc(o) {
  const a = kisi(o.kimden), b = o.kime === 'herkes' ? { ad: 'Herkes', adres: 'yayın' } : kisi(o.kime);
  const r = Ceviri.satir(o, S.kisiler, { icerikGoster: S.icerik }), satir = (ad, deger) => [el('dt', {}, ad), el('dd', {}, deger)];
  const uc = k => k.adres && k.adres !== k.ad ? `${k.ad} (${k.adres})` : k.ad;
  return [el('h3', {}, 'Aslında ne oldu'), el('p', {}, r.aslinda), el('h3', {}, 'Pakette yazanlar'),
    el('dl', { class: 'alanlar' }, ...satir('Tür', r.turAdi), ...satir('Kimden', uc(a)), ...satir('Kime', uc(b)),
      ...r.alanlar.flatMap(x => satir(x.ad, x.gizli && !S.icerik ? 'gizli' : x.deger)))];
}
function ayrintiAc(i) {
  durdur(); // okurken sohbet akıp gitmesin
  const eski = S.acik; S.acik = eski === i ? -1 : i;
  for (const n of new Set([eski, i])) {
    const li = document.querySelector(`.satir[data-i="${n}"]`); if (!li) continue;
    const ac = S.acik === n, kutu = li.querySelector('.ayrinti');
    li.querySelector('.satir-dugme').setAttribute('aria-expanded', ac);
    kutu.hidden = !ac; kutu.replaceChildren(...(ac ? ayrintiIc(S.sohbet.olaylar[n]) : []));
  }
  if (S.acik < 0) return;
  const li = document.querySelector(`.satir[data-i="${i}"]`);   // sığmayan ayrıntı başından gösterilir
  li.scrollIntoView({ block: li.offsetHeight > $('#akis').clientHeight ? 'start' : 'nearest' });
}

const altta = () => { const a = $('#akis'); return a.scrollHeight - a.scrollTop - a.clientHeight < 70; };
const alta = () => { const a = $('#akis'); a.scrollTop = a.scrollHeight; $('#asagi-in').hidden = true; };
function ilerle(kac) {
  const takip = altta(), son = Math.min(S.sohbet.olaylar.length, S.n + kac), ilk = S.n, parca = document.createDocumentFragment();
  let r = null;
  for (; S.n < son; S.n++) S.sistem.push(olayIsle(S.sohbet.olaylar[S.n]));
  const ciz = Math.max(ilk, son - TEK_SEFERDE);         // atlanan satırlar "Önceki mesajlar" ile gelir
  if (ciz > ilk) { $('#mesajlar').replaceChildren(); S.bas = ciz; S.acik = -1; }
  for (let i = ciz; i < son; i++) r = satirEkle(i, parca);
  $('#mesajlar').append(parca);
  if (takip && S.n - S.bas > EN_COK_SATIR) bastanKirp();
  guncelle();
  if (takip || ciz > ilk) alta(); else $('#asagi-in').hidden = false;
  if (r && r.durt && kac === 1) { const p = $('#sohbet'); p.classList.remove('sallan'); void p.offsetWidth; p.classList.add('sallan'); }
  return r;
}
/* Okuyan yukarı kaydırmadıysa en eski satırlar sayfadan alınır; veri durur */
function bastanKirp() {
  const yeni = S.n - (EN_COK_SATIR - TEK_SEFERDE), l = $('#mesajlar'), ilk = l.querySelector(`.satir[data-i="${yeni}"]`);
  const odak = document.activeElement;
  if (l.contains(odak) && !(ilk.compareDocumentPosition(odak) & (Node.DOCUMENT_POSITION_FOLLOWING | Node.DOCUMENT_POSITION_CONTAINED_BY))) $('#oynat').focus();
  while (l.firstChild !== ilk) l.firstChild.remove();
  S.bas = yeni; if (S.acik < yeni) S.acik = -1;
}
function oncekiler() {
  durdur();
  const a = $('#akis'), alttan = a.scrollHeight - a.scrollTop, bas = Math.max(0, S.bas - TEK_SEFERDE), kac = S.bas - bas, parca = document.createDocumentFragment();
  for (let i = bas; i < S.bas; i++) satirEkle(i, parca);
  $('#mesajlar').prepend(parca); S.bas = bas; guncelle();
  a.scrollTop = a.scrollHeight - alttan;
  duyur(`Önceki ${sayi(kac, 0)} mesaj eklendi.`);
  if (!bas) $('.satir-dugme').focus({ preventScroll: true });
}
function guncelle() {
  const N = S.sohbet.olaylar.length, bitti = S.n >= N;
  kisiGuncelle();
  $('#basla').hidden = S.n > 0 || S.oynuyor;
  $('#onceki').hidden = !S.bas;
  $('#onceki').textContent = `Önceki ${sayi(Math.min(TEK_SEFERDE, S.bas), 0)} mesajı göster (toplam ${sayi(S.bas, 0)})`;
  $('#ders').hidden = !bitti;
  $('#ders').querySelector('h3').textContent = S.sohbet.ders ? 'Dersimiz' : 'Kayıt burada bitiyor';
  $('#ders-metin').textContent = S.sohbet.ders || 'Bu konuşmada başka paket yok.';
  $('#baglanti-hali').textContent = S.d.son || (S.n ? 'Dinleniyor' : 'Hazır');
  $('#sayac').textContent = `${sayi(S.n, 0)} / ${sayi(N, 0)} mesaj`;
  $('#kablo-dolu').style.clipPath = `inset(0 ${100 - S.n / N * 100}% 0 0)`;
  $('#oynat').textContent = S.oynuyor ? 'Duraklat' : bitti ? 'Baştan' : 'Oynat';
  $('#siradaki').disabled = $('#tumu').disabled = bitti;
  if (!S.oynuyor) $('#yaziyor').replaceChildren();
}
function yaziyorCiz() { $('#yaziyor').replaceChildren(`${kisi(S.sohbet.olaylar[S.n].kimden).ad} yazıyor`, el('i'), el('i'), el('i')); }
function planla() {
  const o = S.sohbet.olaylar[S.n], once = S.sohbet.olaylar[S.n - 1];
  yaziyorCiz();
  // Gerçek bekleme logaritmayla sıkıştırılır; önceki cümleyi okumaya da zaman kalır
  const bekle = once ? Math.max(900 + 450 * Math.log10(1 + (o.t - once.t) * 1000), Ceviri.cumle(once, S.kisiler).length * 45) : 600;
  S.saat = setTimeout(() => {
    duyuruBirik(ilerle(1).metin);
    if (S.n < S.sohbet.olaylar.length) planla();
    else { S.oynuyor = false; guncelle(); if ($('#asagi-in').hidden) alta(); duyuruBirik(S.sohbet.kendi ? 'Kayıt burada bitiyor.' : 'Sohbet bitti. Dersimiz mesajların altında.'); duyuruBosalt(); }
  }, bekle / +$('#hiz').value);
}
function baslat() {
  if (S.n >= S.sohbet.olaylar.length) { S.n = S.bas = 0; S.acik = -1; bastanCiz(); }
  S.oynuyor = true; guncelle(); planla();
}
function durdur() {
  clearTimeout(S.saat); if (!S.oynuyor) return;
  S.oynuyor = false; guncelle(); duyuruBosalt();
}
function oynatDugmesi() {
  const odakta = $('#basla').contains(document.activeElement);
  if (S.oynuyor) durdur(); else baslat();
  if (odakta) $('#oynat').focus();
}
$('#siradaki').addEventListener('click', () => { durdur(); duyuruSil(); const r = ilerle(1); duyur(r.metin); if (S.n >= S.sohbet.olaylar.length) $('#oynat').focus(); });
$('#tumu').addEventListener('click', () => {
  durdur(); duyuruSil(); const once = S.n; ilerle(S.sohbet.olaylar.length);
  duyur(`${sayi(S.n - once, 0)} mesaj daha gösterildi. ${S.sohbet.kendi ? 'Kayıt burada bitiyor.' : 'Dersimiz mesajların altında.'}`);
  $('#oynat').focus();
});
$('#hiz').addEventListener('change', () => { if (S.oynuyor) { clearTimeout(S.saat); planla(); } });
$('#asagi-in').addEventListener('click', () => { alta(); $('#oynat').focus(); });
$('#akis').addEventListener('scroll', () => { if (altta()) $('#asagi-in').hidden = true; });
$('#sohbet').addEventListener('animationend', e => { if (e.animationName === 'durt') $('#sohbet').classList.remove('sallan'); });
$('#onceki').addEventListener('click', oncekiler);
$$('.maske-dugme').forEach(b => b.addEventListener('click', () => {
  maskeAcik = !maskeAcik; maskeDugme(); duyuruSil();
  if (KAYIT) { $('#konusma-ara').value = ''; konusmaCiz(); }        // arama kutusunda gerçek ad kalmasın
  if (S.sohbet.kendi) { KAYIT.acik = konusmaAl(S.sohbet.konusma); sohbetKur(KAYIT.acik); bastanCiz(); }
  duyur(maskeAcik ? 'Adresler ve adlar maskelendi.' : 'Maske kaldırıldı, gerçek adresler görünüyor.');
}));
$('#icerik-dugme').addEventListener('click', e => { S.icerik = !S.icerik; e.currentTarget.setAttribute('aria-pressed', S.icerik); bastanCiz(); });

/* --- Kendi kaydım --- */
let KAYIT = null, okuma = null;
const HATALAR = {
  bicim: ['Bu bir ağ kaydı değil', 'Dosyanın başında geçerli bir pcap ya da pcapng işareti yok. Uzantıyı değiştirmek onu ikna etmiyor. Kaydı alan programdan .pcap olarak yeniden kaydet.'],
  bos: ['Dosya boş', 'İçinde tek bayt bile yok. Kayıt durmadan kopyalanmış olabilir.'],
  'paket-yok': ['Kayıtta konuşan yok', 'Dosya açıldı ama içinden okunabilir paket çıkmadı. Doğru ağ arayüzünü seçtiğinden emin olup kaydı yeniden al.'],
  sikistirilmis: ['Dosya sıkıştırılmış', 'Önce aç, içinden çıkan .pcap ya da .pcapng dosyasını buraya bırak.'],
  buyuk: ['Dosya çok büyük', `En çok ${EN_BUYUK_MB} MB açılabiliyor. Kaydı daha kısa tut ya da komuta paket sınırı ekle. Örneğin tcpdump için: -c 500`],
  'baglanti-turu': ['Bu bağlantı türünü bilmiyorum'],
  okunamadi: ['Dosya okunamadı', 'Klasör bırakmış olabilirsin ya da dosyayı okuma iznin yok. macOS\u2019ta sudo ile alınan kayıt yöneticinin olabilir, rehberdeki chown komutu bunu düzeltir.'],
  beklenmeyen: ['Burada bir şey ters gitti', 'Kayıt okunurken beklenmeyen bir hata çıktı. Kabahat büyük ihtimalle dosyada değil, bizde.']
};
$$('.sinir').forEach(e => { e.textContent = `${EN_BUYUK_MB} MB`; });
function kayitHali(hal, odak) {
  $$('[data-kayit-hali]').forEach(e => { e.hidden = e.id !== 'k-' + hal; });
  if (odak) odak.focus();
}
function kayitHata(tur, metin) {
  const h = HATALAR[tur] || HATALAR.beklenmeyen;
  $('#hata-baslik').textContent = h[0]; $('#hata-metin').textContent = h[1] || metin; kayitHali('hata', $('#hata-baslik'));
}
function okumaBirak() { if (okuma) okuma.abort(); okuma = null; }
function kayitUnut() { KAYIT = null; if (S.sohbet.kendi) sohbetAc(ORNEKLER[0], false); }
function kayitBos() { okumaBirak(); kayitUnut(); kayitHali('bos'); $('#dosya').focus(); }
async function dosyaAl(f) {
  if (!f) return;
  const ad = Cozucu.temiz(f.name);
  okumaBirak(); kayitUnut();
  if (document.body.dataset.ekran !== 'kayit') git('#/kayit');
  if (f.size > EN_BUYUK_MB * 1048576) return kayitHata('buyuk');
  const bu = okuma = new AbortController();
  $('#okunan-ad').textContent = dosyaAdi(ad); $('#okuma').value = 0; kayitHali('okunuyor', $('#vazgec')); duyur('Dosya okunuyor.');
  let bayt;
  try { bayt = await f.arrayBuffer(); } catch (_) { if (okuma === bu) { okuma = null; kayitHata('okunamadi'); } return; }
  if (okuma !== bu) return;                              // bu arada vazgeçilmiş ya da başka dosya bırakılmış
  try {
    const ham = await Cozucu.cozParcali(bayt, { sinyal: bu.signal, enFazlaBayt: EN_BUYUK_MB * 1048576, ilerleme: o => { if (okuma === bu) $('#okuma').value = o * 100; } });
    if (okuma !== bu) return;
    okuma = null; kayitHazir(ad, ham);
  } catch (h) {
    if (okuma !== bu) return;
    okuma = null;
    if (h.name !== 'CozucuHatasi') console.error(h);
    kayitHata(h.name === 'CozucuHatasi' ? h.kod : 'beklenmeyen', h.message);
  }
}
const dosyaAdi = ad => maskeAcik ? 'Kayıt dosyası' : ad;
const TUMU = 'tumu';
function kayitHazir(ad, ham) {
  $('#okunan-ad').textContent = '';
  const sorun = new Map();
  for (const o of ham.olaylar) {
    const s = o.tur === 'tcp-rst' ? 'kopma' : o.tur === 'tcp-tekrar' ? 'dürtme' : o.tur === 'tcp-sifir-pencere' ? 'meşgul' : null;
    if (!s) continue;
    if (!sorun.has(o.konusma)) sorun.set(o.konusma, {});
    const x = sorun.get(o.konusma); x[s] = (x[s] || 0) + 1;
  }
  KAYIT = { ad, ham, maskeli: null, sorun, acik: null, gorunen: KONUSMA_SAYFASI };
  $('#konusma-ara').value = ''; konusmaCiz(); kayitHali('secim', $('#secim-baslik'));
}
/* Maske açıkken ekrana giden her şey buradan, maskeli kopyadan gelir */
function kaynak() {
  if (!maskeAcik) return KAYIT.ham;
  return KAYIT.maskeli || (KAYIT.maskeli = Cozucu.maskele(KAYIT.ham));
}
function konusmaAl(id) {
  const k = kaynak(), sec = id === TUMU ? k : Cozucu.konusmaSec(k, id), n = id === TUMU ? k.bilgi.paketSayisi : sec.konusmalar[0].paketSayisi;
  const olaylar = Cozucu.topla(sec.olaylar);
  return { kendi: true, konusma: id, kisiler: sec.kisiler, olaylar, ders: '', baslik: id === TUMU ? 'Bütün kayıt' : sec.konusmalar[0].baslik,
    ozet: `${sayi(n, 0)} paket, ${sayi(olaylar.length, 0)} mesaj.${olaylar.length < n ? ' Art arda gelenler tek mesajda toplandı.' : ''}` };
}
function konusmaAc(id) { KAYIT.acik = konusmaAl(id); location.hash = '#/sohbet/kayit'; }
function konusmaCiz() {
  const k = kaynak(), q = sade($('#konusma-ara').value.trim()), s = $('#konusma-sirala').value, kisiler = new Map(k.kisiler.map(x => [x.id, x]));
  const tur = x => `${x.uygulama || x.protokol}${x.port ? ' ' + x.port : ''}`;
  const sorunSayi = x => Object.values(KAYIT.sorun.get(x.id) || {}).reduce((a, b) => a + b, 0);
  const aranan = x => sade([x.baslik, x.protokol, tur(x), ...x.kisiler.map(i => (kisiler.get(i) || {}).adres || '')].join(' '));
  $('#secim-ozet').textContent = `${dosyaAdi(KAYIT.ad)}: ${sayi(k.bilgi.paketSayisi, 0)} paket, ${sayi(k.konusmalar.length, 0)} konuşma.`;
  $('#kayit-uyari').replaceChildren(...k.bilgi.uyarilar.map(u => el('li', {}, u)));
  const l = k.konusmalar.filter(x => !q || aranan(x).includes(q))
    .sort((a, b) => s === 'bas' ? a.baslangic - b.baslangic : s === 'sorun' ? sorunSayi(b) - sorunSayi(a) || b.paketSayisi - a.paketSayisi : b.paketSayisi - a.paketSayisi);
  const satir = (id, baslik, alt, sorun) => el('li', {}, el('button', { class: 'konusma-sec', type: 'button', tikla: () => konusmaAc(id) },
    el('b', {}, baslik), el('span', {}, alt), sorun ? el('span', { class: 'sorun' }, sorun) : null));
  $('#konusmalar').replaceChildren(...(q || k.konusmalar.length < 2 ? [] : [satir(TUMU, 'Hepsini bir arada izle', 'Bütün konuşmalar, zaman sırasıyla')]),
    ...l.slice(0, KAYIT.gorunen).map(x => satir(x.id, x.baslik, `${tur(x)}, ${sayi(x.paketSayisi, 0)} paket, ${sayi(x.bitis - x.baslangic, 1)} sn`,
      Object.entries(KAYIT.sorun.get(x.id) || {}).map(([a, n]) => `${sayi(n, 0)} ${a}`).join(', '))));
  if (!l.length) $('#konusmalar').append(el('li', { class: 'bos-sonuc' }, 'Eşleşen konuşma yok.'));
  const kalan = l.length - KAYIT.gorunen, d = $('#konusma-devam');
  d.hidden = kalan <= 0; d.textContent = `${sayi(Math.min(kalan, KONUSMA_SAYFASI), 0)} konuşma daha göster (${sayi(kalan, 0)} kaldı)`;
}
$('#konusma-devam').addEventListener('click', () => {
  const ilk = $$('.konusma-sec').length; KAYIT.gorunen += KONUSMA_SAYFASI; konusmaCiz();
  $$('.konusma-sec')[ilk].focus();
});
for (const [s, olay] of [['#konusma-ara', 'input'], ['#konusma-sirala', 'change']]) $(s).addEventListener(olay, () => { KAYIT.gorunen = KONUSMA_SAYFASI; konusmaCiz(); });
$('#dosya').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; dosyaAl(f); });
/* Dosya sayfanın herhangi bir yerine bırakılabilir */
let derinlik = 0;
const birakIsareti = v => $('#birak').classList.toggle('ustunde', v);
window.addEventListener('dragenter', () => { derinlik++; birakIsareti(true); });
window.addEventListener('dragleave', () => { if (--derinlik <= 0) { derinlik = 0; birakIsareti(false); } });
window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => {
  e.preventDefault(); derinlik = 0; birakIsareti(false);
  dosyaAl(e.dataTransfer.files[0]);
});

/* --- Rehber: metinler js/rehber.js dosyasında --- */
// Site başka adrese taşınırsa prompt kendiliğinden o adresi verir; dosyadan açılınca yayındaki adres kullanılır
const PROMPT = Rehber.prompt(location.protocol === 'https:' ? new URL('./', location.href.split('#')[0]).href : undefined);
const adimCiz = l => l.map(a => el('li', {}, el('h4', {}, a.b), el('p', { class: 'metin' }, a.y), a.k ? komutKutusu(a.k, a.b) : null));
function komutKutusu(metin, ad, sinif) {
  const pre = el('pre', {}, metin);
  const b = el('button', { class: 'dugme' + (sinif || ''), type: 'button', 'aria-label': 'Kopyala: ' + ad, tikla: () => kopyala(metin, b, pre) }, 'Kopyala');
  return el('div', { class: 'komut' }, pre, el('div', { class: 'komut-alt' }, b));
}
async function kopyala(metin, b, pre) {
  let oldu = false;
  try { await navigator.clipboard.writeText(metin); oldu = true; } catch (_) {
    const t = el('textarea', { readonly: true, class: 'kopya-alani' }); t.value = metin; document.body.append(t); t.select();
    try { oldu = document.execCommand('copy'); } catch (_) { /* aşağıda söylenir */ }
    t.remove(); b.focus();
  }
  if (!oldu) getSelection().selectAllChildren(pre);
  b.textContent = oldu ? 'Kopyalandı' : 'Metin seçildi, elle kopyala';
  duyur(b.textContent); setTimeout(() => { b.textContent = 'Kopyala'; }, 2500);
}
for (const [s, adimlar] of Object.entries(Rehber.SISTEMLER)) $('#p-' + s).append(el('ol', { class: 'adimlar' }, ...adimCiz(adimlar)));
$('#wireshark-adimlar').append(...adimCiz(Rehber.WIRESHARK));
$('#sorunlar').append(...Rehber.SORUNLAR.flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, b)]));
$('#prompt-yeri').append(komutKutusu(PROMPT, 'Claude için hazır metin', ' ana'));
const sekmeler = $$('#sekmeler button');
function sekmeSec(t, odak) {
  sekmeler.forEach(x => { const s = x === t; x.setAttribute('aria-selected', s); x.tabIndex = s ? 0 : -1; document.getElementById(x.getAttribute('aria-controls')).hidden = !s; });
  if (odak) t.focus();
}
sekmeler.forEach((t, i) => {
  t.addEventListener('click', () => sekmeSec(t));
  t.addEventListener('keydown', e => {
    const y = { ArrowRight: (i + 1) % 3, ArrowLeft: (i + 2) % 3, Home: 0, End: 2 }[e.key];
    if (y !== undefined) { e.preventDefault(); sekmeSec(sekmeler[y], true); }
  });
});
sekmeSec(/Windows/.test(navigator.userAgent) ? sekmeler[1] : /Linux|X11/.test(navigator.userAgent) ? sekmeler[2] : sekmeler[0]);
function claudeGit() { $('#claude').scrollIntoView({ block: 'start' }); $('#b-claude').focus({ preventScroll: true }); }
$$('a[href="#/rehber/claude"]').forEach(a => a.addEventListener('click', () => { if (location.hash === '#/rehber/claude') claudeGit(); }));

/* --- Yönlendirme: adres çubuğundaki # ile, telefonun geri tuşu çalışsın diye --- */
function git(adres) { history.pushState(null, '', adres); yonlendir(false); }
function yonlendir(ilk) {
  const [yer, id] = location.hash.replace(/^#\/?/, '').split('/');
  let ekran = ['sohbet', 'kayit', 'rehber'].includes(yer) ? yer : 'ornekler', ac = null;
  if (ekran === 'sohbet') {
    ac = id === 'kayit' ? KAYIT && KAYIT.acik : ORNEKLER.find(o => o.id === id);
    if (!ac) { ekran = id === 'kayit' ? 'kayit' : 'ornekler'; history.replaceState(null, '', '#/' + ekran); }
  }
  document.body.dataset.ekran = ekran;
  if (ekran !== 'sohbet') durdur();
  // İlk örnek açılışta zaten yüklüdür; seçilince o da oynamaya başlamalı
  if (ac && (ac !== S.sohbet || (!ilk && !S.n && !S.oynuyor))) sohbetAc(ac, !ilk);
  if (ekran === 'ornekler' && S.sohbet && S.sohbet.kendi) sohbetAc(ORNEKLER[0], false);
  $$('.gezinme a').forEach(a => {
    const bu = a.dataset.hedef === (ekran === 'sohbet' ? (ac.kendi ? 'kayit' : 'ornekler') : ekran);
    if (bu) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  if (ekran === 'rehber' && id === 'claude') return claudeGit();
  if (!ilk) { scrollTo(0, 0); $('#b-' + ekran).focus({ preventScroll: true }); }
}
const ISLER = { rastgele, oynat: oynatDugmesi, bastan() { durdur(); S.n = S.bas = 0; S.acik = -1; bastanCiz(); baslat(); $('#oynat').focus(); }, 'kayit-bos': kayitBos };
$$('[data-is]').forEach(b => b.addEventListener('click', () => ISLER[b.dataset.is]()));
$('#ara').addEventListener('input', listeCiz);
$$('input[name=seviye]').forEach(r => r.addEventListener('change', listeCiz));
$('#atla').addEventListener('click', e => { e.preventDefault(); $('#icerik').focus(); });
window.addEventListener('hashchange', () => yonlendir(false));

sohbetAc(ORNEKLER[0], false);
listeCiz();
yonlendir(true);
})();
