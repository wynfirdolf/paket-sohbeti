/* Paket Sohbeti: .pcap / .pcapng dosyasını olaylara çözer.
 * Klasik script (window.Cozucu); Node'dan require ile de kullanılır.
 * Dosya güvenilmez sayılır: her okuma sınır denetimlidir, döngüler sınırlıdır.
 */
(function (kok) {
  'use strict';

  var SINIRLAR = {
    enFazlaBayt: 512 * 1024 * 1024,
    enFazlaPaket: 2000000,
    enFazlaOlay: 200000,
    tampon: 16 * 1024,   // yarım kalan TLS merhabası
    dnsTampon: 65537     // TCP üstünden tek DNS iletisi
  };

  function CozucuHatasi(kod, mesaj) {
    var e = new Error(mesaj);
    e.name = 'CozucuHatasi';
    e.kod = kod;
    return e;
  }

  // ---------- metin ve adres yardımcıları ----------

  var utf8 = new TextDecoder('utf-8');
  // Denetim, sıfır genişlikli ve yazı yönü değiştiren karakterler
  var ZARARLI = /[\u0000-\u001f\u007f-\u009f\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;

  function temiz(s, enFazla) {
    enFazla = enFazla || 255;
    if (s.length > enFazla) s = s.slice(0, enFazla) + '…';
    return s.replace(ZARARLI, '\ufffd');
  }

  function latin(b, bas, son) {
    var s = '';
    for (var i = bas; i < son; i++) s += String.fromCharCode(b[i]);
    return s;
  }

  function u16(b, o) { return (b[o] << 8) | b[o + 1]; }
  function u32(b, o) { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; }

  var ONALTI = [];
  for (var hi = 0; hi < 256; hi++) ONALTI.push((hi < 16 ? '0' : '') + hi.toString(16));

  function macYaz(b, o) {
    return ONALTI[b[o]] + ':' + ONALTI[b[o + 1]] + ':' + ONALTI[b[o + 2]] + ':' +
      ONALTI[b[o + 3]] + ':' + ONALTI[b[o + 4]] + ':' + ONALTI[b[o + 5]];
  }

  function ip4Yaz(b, o) { return b[o] + '.' + b[o + 1] + '.' + b[o + 2] + '.' + b[o + 3]; }

  // RFC 5952: küçük harf, en uzun sıfır dizisi (en az iki grup) "::"
  function ip6Yaz(b, o) {
    var g = [], i;
    for (i = 0; i < 8; i++) g.push(u16(b, o + i * 2));
    if (!g[0] && !g[1] && !g[2] && !g[3] && !g[4] && g[5] === 0xffff) return '::ffff:' + ip4Yaz(b, o + 12);
    var enBas = -1, enUzun = 1, bas = -1;
    for (i = 0; i <= 8; i++) {
      if (i < 8 && g[i] === 0) { if (bas < 0) bas = i; }
      else if (bas >= 0) { if (i - bas > enUzun) { enUzun = i - bas; enBas = bas; } bas = -1; }
    }
    var hx = g.map(function (x) { return x.toString(16); });
    if (enBas < 0) return hx.join(':');
    return hx.slice(0, enBas).join(':') + '::' + hx.slice(enBas + enUzun).join(':');
  }

  function ip4Mu(s) { return /^\d{1,3}(\.\d{1,3}){3}$/.test(s); }
  function ip6Mi(s) { return /^[0-9a-f:]*:[0-9a-f:]*:[0-9a-f:.]*$/i.test(s) && !macMi(s); }
  function macMi(s) { return /^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/i.test(s); }

  function yerelMi(ip) {
    if (ip4Mu(ip)) {
      var p = ip.split('.').map(Number);
      return p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
        (p[0] === 192 && p[1] === 168) || (p[0] === 169 && p[1] === 254);
    }
    return /^(fe[89ab]|f[cd])/i.test(ip) || ip === '::1' || ip === '::';
  }

  // ---------- dosya okuyucu ----------

  var TUR_ADLARI = {
    105: '802.11 (izleme kipinde Wi-Fi)', 119: '802.11 + Prism', 127: '802.11 + radiotap (izleme kipinde Wi-Fi)',
    163: '802.11 + AVS', 187: 'Bluetooth HCI', 201: 'Bluetooth HCI', 251: 'Bluetooth LE', 189: 'USB', 220: 'USB',
    249: 'USBPcap', 195: '802.15.4 (Zigbee/Thread)', 9: 'PPP', 192: 'PPI', 239: 'NFLOG', 227: 'CAN'
  };
  var DESTEKLENEN = { 0: 1, 1: 1, 12: 1, 14: 1, 101: 1, 108: 1, 113: 1, 149: 1, 228: 1, 229: 1, 258: 1, 276: 1 };
  var DESTEK_ADI = {
    0: 'BSD loopback', 1: 'Ethernet', 12: 'Ham IP', 14: 'Ham IP', 101: 'Ham IP', 108: 'OpenBSD loopback',
    113: 'Linux SLL', 149: 'Apple PKTAP', 228: 'Ham IPv4', 229: 'Ham IPv6', 258: 'Apple PKTAP', 276: 'Linux SLL2'
  };

  function Okuyucu(b, uyar) {
    this.b = b;
    this.dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    this.uyar = uyar;
    this.o = 0;
    this.le = true;
    this.arayuzler = [];
    // Son okunan paket
    this.bas = 0; this.son = 0; this.asil = 0; this.tur = 1; this.sn = 0; this.kesir = 0; this.zamanli = true;
    this.paketVar = false;

    if (b.length === 0) throw CozucuHatasi('bos', 'Dosya boş. İçinde konuşan kimse yok.');
    if (b.length >= 2 && b[0] === 0x1f && b[1] === 0x8b || (b.length >= 4 && (u32(b, 0) === 0x504b0304 || u32(b, 0) === 0x28b52ffd))) {
      throw CozucuHatasi('sikistirilmis', 'Bu dosya sıkıştırılmış. Önce aç, içinden çıkan .pcap ya da .pcapng dosyasını ver.');
    }
    var m = b.length >= 4 ? u32(b, 0) : 0;
    if (m === 0x0a0d0d0a) { this.bicim = 'pcapng'; this.oku = this.okuNg; return; }
    if (m === 0xa1b2c3d4 || m === 0xa1b23c4d) this.le = false;
    else if (m !== 0xd4c3b2a1 && m !== 0x4d3cb2a1) {
      throw CozucuHatasi('bicim', 'Bu dosya .pcap ya da .pcapng değil. Uzantısı öyle olsa bile içi başka konuşuyor.');
    }
    if (b.length < 24) throw CozucuHatasi('bicim', 'Dosya daha başlık bitmeden kesilmiş.');
    this.bicim = 'pcap';
    this.bolen = (m === 0xa1b23c4d || m === 0x4d3cb2a1) ? 1e9 : 1e6;
    this.tur = this.dv.getUint32(20, this.le) & 0xffff;
    this.arayuzler.push({ tur: this.tur });
    this.o = 24;
    this.oku = this.okuEski;
  }

  Okuyucu.prototype.okuEski = function () {
    var kalan = this.b.length - this.o;
    if (kalan === 0) return false;
    if (kalan < 16) { this.uyar('Dosyanın sonu kesik; son paket okunamadı.'); return false; }
    var boy = this.dv.getUint32(this.o + 8, this.le);
    if (boy > kalan - 16) { this.uyar('Dosya kesik ya da bozuk; bir yerden sonrası okunamadı.'); return false; }
    this.sn = this.dv.getUint32(this.o, this.le);
    this.kesir = this.dv.getUint32(this.o + 4, this.le) / this.bolen;
    this.asil = Math.max(boy, this.dv.getUint32(this.o + 12, this.le));
    this.bas = this.o + 16;
    this.son = this.bas + boy;
    this.o = this.son;
    this.paketVar = true;
    return true;
  };

  Okuyucu.prototype.zaman = function (a, yuksek, dusuk) {
    if (a.taban <= 1e6 && yuksek < 0x200000) {      // çift duyarlıkta tam sığar
      var v = yuksek * 4294967296 + dusuk;
      this.sn = Math.floor(v / a.taban);
      this.kesir = (v - this.sn * a.taban) / a.taban;
    } else {
      var B = BigInt(yuksek) * 4294967296n + BigInt(dusuk);
      this.sn = Number(B / a.tabanB);
      this.kesir = Number(B % a.tabanB) / a.taban;
    }
    this.sn += a.kayma;
    this.zamanli = true;
  };

  Okuyucu.prototype.arayuzOku = function (o, son) {
    var a = { tur: this.dv.getUint16(o, this.le), anlik: this.dv.getUint32(o + 4, this.le), taban: 1e6, tabanB: 1000000n, kayma: 0 };
    o += 8;
    while (o + 4 <= son) {
      var kod = this.dv.getUint16(o, this.le), boy = this.dv.getUint16(o + 2, this.le);
      o += 4;
      if (kod === 0 || o + boy > son) break;
      if (kod === 9 && boy >= 1) {
        var r = this.b[o];
        a.tabanB = (r & 0x80) ? 2n ** BigInt(r & 0x7f) : 10n ** BigInt(r);
        a.taban = Number(a.tabanB);
      } else if (kod === 14 && boy >= 8) {
        a.kayma = Number(this.dv.getBigInt64(o, this.le));
      }
      o += boy + ((4 - (boy & 3)) & 3);
    }
    this.arayuzler.push(a);
    this.bolum.push(a);
  };

  Okuyucu.prototype.okuNg = function () {
    var n = this.b.length, dv = this.dv;
    while (this.o < n) {
      if (n - this.o < 12) { this.uyar('Dosyanın sonu kesik; son blok okunamadı.'); return false; }
      if (u32(this.b, this.o) === 0x0a0d0d0a) {
        var s = u32(this.b, this.o + 8);
        if (s === 0x4d3c2b1a) this.le = true;
        else if (s === 0x1a2b3c4d) this.le = false;
        else {
          if (this.o === 0) throw CozucuHatasi('bicim', 'pcapng başlığı bozuk; bayt sırası anlaşılamadı.');
          this.uyar('Dosyanın ortasında bozuk bir bölüm başlığı var; sonrası okunamadı.');
          return false;
        }
        this.bolum = [];
      }
      var tip = dv.getUint32(this.o, this.le), boy = dv.getUint32(this.o + 4, this.le);
      if (boy < 12 || (boy & 3) || boy > n - this.o) {
        this.uyar('Dosya kesik ya da bozuk; bir yerden sonrası okunamadı.');
        return false;
      }
      var g = this.o + 8, son = this.o + boy - 4, a, yakalanan;
      this.o += boy;
      if (tip === 1) {
        if (son - g >= 8) this.arayuzOku(g, son);
      } else if (tip === 6 || tip === 2) {          // EPB ve eski Packet Block
        if (son - g < 20) { this.uyar('Bozuk bir paket bloğu atlandı.'); continue; }
        a = this.bolum[tip === 6 ? dv.getUint32(g, this.le) : dv.getUint16(g, this.le)];
        if (!a) { this.uyar('Tanımsız arayüze ait paketler atlandı.'); continue; }
        yakalanan = dv.getUint32(g + 12, this.le);
        if (yakalanan > son - g - 20) { this.uyar('Bozuk bir paket bloğu atlandı.'); continue; }
        this.zaman(a, dv.getUint32(g + 4, this.le), dv.getUint32(g + 8, this.le));
        this.asil = Math.max(yakalanan, dv.getUint32(g + 16, this.le));
        this.bas = g + 20;
      } else if (tip === 3) {                       // SPB: zamanı yok, 0. arayüze ait
        a = this.bolum[0];
        if (!a || son - g < 4) { this.uyar('Bozuk bir paket bloğu atlandı.'); continue; }
        this.asil = dv.getUint32(g, this.le);
        yakalanan = Math.min(this.asil, son - g - 4, a.anlik || Infinity);
        this.zamanli = false;
        this.bas = g + 4;
        this.uyar('Bazı paketlerin zaman damgası yok; önceki paketin zamanı kullanıldı.');
      } else continue;
      if (tip === 1) continue;
      this.tur = a.tur;
      this.son = this.bas + yakalanan;
      this.paketVar = true;
      return true;
    }
    return false;
  };

  // ---------- DNS ----------

  var KAYIT = { 1: 'A', 2: 'NS', 5: 'CNAME', 6: 'SOA', 12: 'PTR', 13: 'HINFO', 15: 'MX', 16: 'TXT', 28: 'AAAA', 33: 'SRV',
    35: 'NAPTR', 41: 'OPT', 43: 'DS', 46: 'RRSIG', 47: 'NSEC', 48: 'DNSKEY', 52: 'TLSA', 64: 'SVCB', 65: 'HTTPS', 255: 'ANY', 257: 'CAA' };
  var RKOD = ['NOERROR', 'FORMERR', 'SERVFAIL', 'NXDOMAIN', 'NOTIMP', 'REFUSED'];

  // İşaretçiler yalnızca geriye gidebilir ve ad 255 baytı geçemez: döngü olanaksız.
  function dnsAd(b, o, bas, son) {
    var parca = [], toplam = 0, donus = -1, sinir = o;
    for (;;) {
      if (o >= son) return null;
      var n = b[o];
      if (n === 0) { o++; break; }
      if ((n & 0xc0) === 0xc0) {
        if (o + 2 > son) return null;
        var hedef = bas + (((n & 0x3f) << 8) | b[o + 1]);
        if (donus < 0) donus = o + 2;
        if (hedef >= sinir) return null;
        sinir = o = hedef;
        continue;
      }
      if (n & 0xc0) return null;
      if (o + 1 + n > son) return null;
      toplam += n + 1;
      if (toplam > 255) return null;
      parca.push(temiz(utf8.decode(b.subarray(o + 1, o + 1 + n))).replace(/([.\\])/g, '\\$1'));
      o += n + 1;
    }
    return { ad: parca.join('.') || '.', son: donus < 0 ? o : donus };
  }

  function dnsVeri(b, tip, o, boy, bas, son) {
    var u = o + boy, a;
    if (tip === 1 && boy === 4) return ip4Yaz(b, o);
    if (tip === 28 && boy === 16) return ip6Yaz(b, o);
    if (tip === 2 || tip === 5 || tip === 12) { a = dnsAd(b, o, bas, u); return a ? a.ad : 'bozuk kayıt'; }
    if (tip === 15 && boy >= 3) { a = dnsAd(b, o + 2, bas, u); return a ? u16(b, o) + ' ' + a.ad : 'bozuk kayıt'; }
    if (tip === 33 && boy >= 7) { a = dnsAd(b, o + 6, bas, u); return a ? a.ad + ':' + u16(b, o + 4) : 'bozuk kayıt'; }
    if (tip === 16) {
      var s = [];
      for (var k = 0; o < u && k < 16; k++) { var n = Math.min(b[o], u - o - 1); s.push(utf8.decode(b.subarray(o + 1, o + 1 + n))); o += n + 1; }
      return 'TXT: ' + temiz(s.join(' '), 80);
    }
    return (KAYIT[tip] || 'TYPE' + tip) + ' (' + boy + ' bayt)';
  }

  function dnsCoz(b, o, son) {
    if (son - o < 12) return null;
    var bas = o, f = u16(b, o + 2), qd = u16(b, o + 4), an = u16(b, o + 6), i, a;
    var r = { kimlik: u16(b, o), cevap: !!(f & 0x8000), islem: (f >> 11) & 15, kod: f & 15, kesildi: !!(f & 0x200),
      sorular: [], cevaplar: [] };
    if (qd > 64) return null;
    o += 12;
    for (i = 0; i < qd; i++) {
      a = dnsAd(b, o, bas, son);
      if (!a || a.son + 4 > son) { r.eksik = true; return r.sorular.length ? r : null; }
      var t = u16(b, a.son);
      r.sorular.push({ ad: a.ad, kayit: KAYIT[t] || 'TYPE' + t });
      o = a.son + 4;
    }
    for (i = 0; i < an && i < 128; i++) {
      a = dnsAd(b, o, bas, son);
      if (!a || a.son + 10 > son) { r.eksik = true; break; }
      var tip = u16(b, a.son), boy = u16(b, a.son + 8);
      o = a.son + 10;
      if (o + boy > son) { r.eksik = true; break; }
      r.cevaplar.push({ ad: a.ad, kayit: KAYIT[tip] || 'TYPE' + tip, deger: dnsVeri(b, tip, o, boy, bas, son) });
      o += boy;
    }
    // Cevap boş, yetkili bölümünde NS varsa sunucu başka sunucuyu gösteriyordur
    if (r.cevap && !an && !r.kod && u16(b, bas + 8) > 0 && (a = dnsAd(b, o, bas, son)) && a.son + 2 <= son && u16(b, a.son) === 2) r.yonlendirme = true;
    return r.sorular.length || r.cevaplar.length || r.cevap ? r : null;
  }

  // ---------- TLS ----------

  var TLS_SURUM = { 0x0300: 'SSL 3.0', 0x0301: 'TLS 1.0', 0x0302: 'TLS 1.1', 0x0303: 'TLS 1.2', 0x0304: 'TLS 1.3' };
  var TLS_UYARI = { 0: 'close_notify', 10: 'unexpected_message', 20: 'bad_record_mac', 22: 'record_overflow', 40: 'handshake_failure',
    42: 'bad_certificate', 43: 'unsupported_certificate', 44: 'certificate_revoked', 45: 'certificate_expired', 46: 'certificate_unknown',
    47: 'illegal_parameter', 48: 'unknown_ca', 49: 'access_denied', 50: 'decode_error', 51: 'decrypt_error', 70: 'protocol_version',
    71: 'insufficient_security', 80: 'internal_error', 86: 'inappropriate_fallback', 90: 'user_canceled', 100: 'no_renegotiation',
    109: 'missing_extension', 110: 'unsupported_extension', 112: 'unrecognized_name', 113: 'bad_certificate_status_response',
    115: 'unknown_psk_identity', 116: 'certificate_required', 120: 'no_application_protocol' };
  var TLS_EL = { 0: 'HelloRequest', 4: 'NewSessionTicket', 11: 'Certificate', 12: 'ServerKeyExchange', 13: 'CertificateRequest',
    14: 'ServerHelloDone', 15: 'CertificateVerify', 16: 'ClientKeyExchange', 20: 'Finished', 22: 'CertificateStatus' };
  var HRR = [0xcf, 0x21, 0xad, 0x74, 0xe5, 0x9a, 0x61, 0x11]; // HelloRetryRequest rastgele değerinin başı

  // o: el sıkışma iletisinin başı (1 bayt tür, 3 bayt uzunluk). Kesik gelse de okunabildiği kadarını döner.
  function merhabaCoz(b, o, son) {
    var istemci = b[o] === 1, r = {};
    if (o + 4 + 34 > son) return r;
    var sonu = o + 4 + ((b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]);
    if (sonu < son) son = sonu;
    var surum = u16(b, o + 4), i;
    r.surum = TLS_SURUM[surum];
    if (!istemci) {
      for (i = 0; i < 8 && b[o + 6 + i] === HRR[i]; i++);
      if (i === 8) r.yenidenDene = true;
    }
    o += 38;
    if (o >= son) return r;
    o += 1 + b[o];
    if (istemci) {
      if (o + 2 > son) return r;
      o += 2 + u16(b, o);
      if (o >= son) return r;
      o += 1 + b[o];
    } else o += 3;
    if (o + 2 > son) return r;
    var ek = Math.min(son, o + 2 + u16(b, o));
    o += 2;
    while (o + 4 <= ek) {
      var tip = u16(b, o), boy = u16(b, o + 2), d = o + 4;
      if (d + boy > ek) break;
      if (tip === 0 && istemci && boy >= 5 && b[d + 2] === 0) {
        var n = u16(b, d + 3);
        if (n > 0 && 5 + n <= boy) r.sni = temiz(latin(b, d + 5, d + 5 + n));
      } else if (tip === 43) {
        if (istemci) {
          var en = 0;
          for (i = d + 1; i + 1 < d + boy; i += 2) { var v = u16(b, i); if (TLS_SURUM[v] && v > en) en = v; }
          if (en) r.surum = TLS_SURUM[en];
        } else if (boy === 2) r.surum = TLS_SURUM[u16(b, d)] || r.surum;
      } else if (tip === 16 && boy >= 3) {
        var l = [], p = d + 2;
        while (p < d + boy && l.length < 8) { var pn = b[p]; if (p + 1 + pn > d + boy) break; l.push(temiz(latin(b, p + 1, p + 1 + pn), 32)); p += pn + 1; }
        if (l.length) r.alpn = l.join(', ');
      } else if (tip === 0xfe0d && istemci) r.ech = true;
      o = d + boy;
    }
    return r;
  }

  function tlsBaslikMi(b, o, son) {
    return son - o >= 5 && b[o] >= 20 && b[o] <= 23 && b[o + 1] === 3 && b[o + 2] <= 4 && u16(b, o + 3) <= 16640 && u16(b, o + 3) > 0;
  }

  function birlestir(a, b) {
    var r = new Uint8Array(a.length + b.length);
    r.set(a); r.set(b, a.length);
    return r;
  }

  // Bir yönde sıradaki baytları kayıt kayıt okur; pakette görülen en anlamlı şeyi döner.
  function tlsCoz(y, b, o, son, tamponSiniri) {
    var st = y.tls;
    if (st && st.artik) { b = birlestir(st.artik, b.subarray(o, son)); o = 0; son = b.length; st.artik = null; }
    if (!st) {
      if (!tlsBaslikMi(b, o, son)) return null;
      st = y.tls = { kalan: 0, tip: 0, sifreli: false, merhaba: null, artik: null };
    }
    var enIyi = null, al, m;
    function aday(onem, tur, ek) { if (!enIyi || onem > enIyi.onem) enIyi = { onem: onem, tur: tur, ek: ek || {} }; }

    if (st.kalan > 0) {
      al = Math.min(st.kalan, son - o);
      m = st.merhaba;
      if (m) {
        if (m.veri.length + al <= tamponSiniri) m.veri = birlestir(m.veri, b.subarray(o, o + al));
        if (al === st.kalan) {
          var yeni = merhabaCoz(m.veri, 0, m.veri.length);
          for (var k in yeni) if (yeni[k] !== undefined) m.olay.veri[k] = yeni[k];
          enIyi = { onem: 1, tur: 'tls-veri', ek: { aciklama: 'Merhaba iletisinin devamı' }, tamam: m.olay };
          st.merhaba = null;
        } else aday(1, 'tls-veri', { aciklama: 'Merhaba iletisinin devamı' });
      } else aday(0, 'tls-veri', st.tip === 23 ? null : { aciklama: 'TLS kaydının devamı' });
      st.kalan -= al;
      o += al;
    }
    while (son - o >= 5) {
      if (!tlsBaslikMi(b, o, son)) { y.tls = null; break; }
      var tip = b[o], boy = u16(b, o + 3), g = o + 5, gs = Math.min(son, g + boy), elde = gs - g;
      st.tip = tip;
      st.kalan = boy - elde;
      if (tip === 23) aday(2, 'tls-veri');
      else if (tip === 20) { st.sifreli = true; aday(3, 'tls-veri', { aciklama: 'ChangeCipherSpec' }); }
      else if (tip === 21) {
        if (boy === 2 && elde === 2) aday(8, 'tls-uyari', { uyari: TLS_UYARI[b[g + 1]] || 'uyarı ' + b[g + 1], duzey: b[g] === 2 ? 'ölümcül' : 'uyarı' });
        else aday(8, 'tls-uyari', { sifreli: true });
      } else if (tip === 22) {
        // İkinci merhaba (HelloRetryRequest sonrası) ChangeCipherSpec'ten sonra da açık gelir
        var merhabaMi = elde >= 6 && (b[g] === 1 || b[g] === 2) && b[g + 1] === 0 && b[g + 4] === 3 && b[g + 5] === 3 && u16(b, g + 2) + 4 <= boy;
        if (st.sifreli && !merhabaMi) aday(4, 'tls-veri', { aciklama: 'Şifreli el sıkışma iletisi' });
        else if (elde > 0 && (b[g] === 1 || b[g] === 2)) {
          aday(9, b[g] === 1 ? 'tls-istemci' : 'tls-sunucu', merhabaCoz(b, g, gs));
          if (st.kalan > 0) { enIyi.yarim = true; st.merhaba = { veri: b.slice(g, gs), olay: null }; }
        } else aday(5, 'tls-veri', { aciklama: 'El sıkışma: ' + (TLS_EL[b[g]] && elde ? TLS_EL[b[g]] : 'bilinmeyen ileti') });
      }
      o = gs;
    }
    if (y.tls && o < son) y.tls.artik = b.slice(o, son);
    return enIyi || { onem: 0, tur: 'tls-veri', ek: { aciklama: 'TLS kaydının devamı' } };
  }

  // ---------- HTTP ----------

  var HTTP_ISTEK = /^(GET|HEAD|POST|PUT|DELETE|OPTIONS|PATCH|TRACE|CONNECT|PROPFIND|SUBSCRIBE|UNSUBSCRIBE|NOTIFY|M-SEARCH) (\S+)(?: HTTP\/1\.([01])\r?\n|$)/;
  var HTTP_CEVAP = /^HTTP\/1\.([01]) (\d{3})(?: ([^\r\n]*))?(?:\r?\n|$)/;

  function httpCoz(b, o, son) {
    var c = b[o];
    if (son - o < 5 || c < 65 || c > 90) return null;
    var m = latin(b, o, Math.min(son, o + 8192)), r, e;
    if ((e = HTTP_ISTEK.exec(m))) {
      r = { istek: true, yontem: e[1], surum: e[3] ? 'HTTP/1.' + e[3] : undefined };
      var soru = e[2].indexOf('?');
      r.yol = temiz(soru < 0 ? e[2] : e[2].slice(0, soru), 1024);
      if (soru >= 0) r.sorgu = temiz(e[2].slice(soru + 1), 1024);
    } else if ((e = HTTP_CEVAP.exec(m))) {
      r = { istek: false, kod: Number(e[2]), surum: 'HTTP/1.' + e[1] };
    } else return null;
    var bitis = m.search(/\r?\n\r?\n/);
    var basliklar = (bitis < 0 ? m : m.slice(0, bitis)).split(/\r?\n/).slice(1, 101);
    r.baslik = {};
    basliklar.forEach(function (s) {
      var i = s.indexOf(':');
      if (i > 0) r.baslik['h-' + s.slice(0, i).trim().toLowerCase()] = temiz(s.slice(i + 1).trim(), 255);
    });
    if (bitis >= 0) {
      var gb = o + bitis + /^\r?\n\r?\n/.exec(m.slice(bitis))[0].length;
      var tip = r.baslik['h-content-type'] || '';
      if (gb < son && /text|json|xml|urlencoded/i.test(tip) && !r.baslik['h-content-encoding']) {
        r.govde = temiz(utf8.decode(b.subarray(gb, Math.min(son, gb + 200))), 200);
      }
    }
    return r;
  }

  // Yalnızca "tür/alttür": parametrelerde dosya adı gibi kişisel bilgi olabilir
  function icerikTuru(s) {
    s = (s || '').split(';')[0].trim();
    return /^[\w.+-]+\/[\w.+-]+$/.test(s) ? s : undefined;
  }

  // ---------- çözücü çekirdek ----------

  function Cekirdek(girdi, secenek) {
    var b = girdi instanceof Uint8Array ? girdi
      : ArrayBuffer.isView(girdi) ? new Uint8Array(girdi.buffer, girdi.byteOffset, girdi.byteLength)
        : new Uint8Array(girdi);
    this.s = Object.assign({}, SINIRLAR, secenek);
    if (b.length > this.s.enFazlaBayt) {
      throw CozucuHatasi('buyuk', 'Dosya çok büyük (' + Math.round(b.length / 1048576) + ' MB). En fazla ' +
        Math.round(this.s.enFazlaBayt / 1048576) + ' MB okunur; kaydı kısaltıp yeniden dene.');
    }
    var uyarilar = this.uyarilar = [];
    this.b = b;
    this.r = new Okuyucu(b, function (m) { if (uyarilar.indexOf(m) < 0) uyarilar.push(m); });
    this.no = 0;
    this.olaylar = [];
    this.konusmalar = new Map();
    this.akislar = new Map();
    this.quic = new Set();
    this.pingler = new Map();
    this.baglar = [];               // [mac, ip] eşleşmeleri: ARP, NDP, DHCP
    this.bagGorulen = new Set();
    this.kanit = new Map();         // kişi anahtarı -> { ad, kaynak, rol... }
    this.uzak = new Map();          // mac -> dış adresler (ağ geçidi ipucu)
    this.ip4 = new Map();
    this.turler = new Set();
    this.desteksiz = new Map();
    this.kesik = 0; this.bozuk = 0; this.bayt = 0;
    this.ilk = null; this.sonT = 0; this.enAz = 0; this.sirali = true;
    this.bitti = false; this.yarim = false;
  }

  var K = Cekirdek.prototype;

  // En çok n paket işler; dosya bitince false döner.
  K.adim = function (n) {
    var r = this.r;
    while (n-- > 0) {
      if (this.bitti) return false;
      if (this.olaylar.length >= this.s.enFazlaOlay || this.no >= this.s.enFazlaPaket) {
        if (r.o < this.b.length) {
          this.yarim = true;
          this.uyarilar.push('Kayıt çok kalabalık; yalnızca ilk ' + this.no.toLocaleString('tr-TR') + ' paket gösteriliyor.');
        }
        this.bitti = true;
        return false;
      }
      if (!r.oku()) { this.bitti = true; return false; }
      this.no++;
      this.bayt += r.asil;
      if (r.son - r.bas < r.asil) this.kesik++;
      if (r.zamanli) {
        if (this.ilk === null) this.ilk = { sn: r.sn, kesir: r.kesir };
        this.t = Math.round(((r.sn - this.ilk.sn) + (r.kesir - this.ilk.kesir)) * 1e9) / 1e9;
        if (this.t < this.sonT) this.sirali = false;
        if (this.t < this.enAz) this.enAz = this.t;
        this.sonT = this.t;
      } else this.t = this.sonT;
      try {
        this.baglanti(r.tur, r.bas, r.son, r.asil, 0);
      } catch (e) {
        if (this.s.hataFirlat) throw e;   // sınamalar gerçek hataları görsün
        // son emniyet: tek bozuk paket bütün dosyayı düşürmesin
        this.bozuk++;
      }
    }
    return true;
  };

  K.kanitla = function (anahtar) {
    var k = this.kanit.get(anahtar);
    if (!k) this.kanit.set(anahtar, k = { adlar: [], kaynak: null });
    return k;
  };

  var AD_ONCELIK = { mdns: 4, dhcp: 3, dns: 2, sni: 1, http: 1 };
  K.adlandir = function (anahtar, ad, kaynak) {
    if (!ad || ad === '.' || anahtar === 'herkes') return;
    var k = this.kanitla(anahtar);
    if (k.adlar.indexOf(ad) < 0) {
      if ((AD_ONCELIK[kaynak] || 0) > (AD_ONCELIK[k.kaynak] || 0)) k.adlar.unshift(ad);
      else if (k.adlar.length < 8) k.adlar.push(ad);
      else return;
      if (k.adlar[0] === ad) k.kaynak = kaynak;
    }
  };

  K.bagla = function (mac, ip) {
    if (!ip || ip === '0.0.0.0' || ip === '::' || mac === '00:00:00:00:00:00' || mac === 'ff:ff:ff:ff:ff:ff') return;
    var a = mac + ' ' + ip;
    if (this.bagGorulen.has(a)) return;
    this.bagGorulen.add(a);
    this.baglar.push([mac, ip]);
  };

  // Paketin bağlamı: p = { smac, dmac, yayin, vlan, kaynak, hedef, kimden, kime, ttl, v6, parca }
  K.olay = function (tur, p, veri, konusma, gizli) {
    if (p.vlan !== undefined) veri.vlan = p.vlan;
    for (var a in veri) if (veri[a] === undefined) delete veri[a];
    var o = { t: this.t, kimden: p.kimden, kime: p.kime, tur: tur, veri: veri, konusma: konusma, no: this.no, kaynak: p.kaynak, hedef: p.hedef };
    if (gizli) {
      gizli = gizli.filter(function (g) { return veri[g] !== undefined; });
      if (gizli.length) o.gizli = gizli;
    }
    this.olaylar.push(o);
    return o;
  };

  K.konusma = function (anahtar, p, protokol, port) {
    var k = this.konusmalar.get(anahtar);
    if (!k) {
      this.konusmalar.set(anahtar, k = { id: 'konusma-' + (this.konusmalar.size + 1), a: p.kimden, b: p.kime, protokol: protokol, port: port,
        uygulama: undefined, sonNo: 0, paketSayisi: 0, olaySayisi: 0, bayt: 0, ortadan: false });
    }
    if (k.sonNo !== this.no) { k.sonNo = this.no; k.paketSayisi++; k.bayt += this.r.asil; }
    return k;
  };

  // Port ayırt etmeyen konuşmalar: iki uç ve protokol
  K.ikili = function (p, protokol, port) {
    var a = p.kimden, b = p.kime;
    return this.konusma(protokol + '|' + (a < b ? a + '|' + b : b + '|' + a), p, protokol, port);
  };

  K.diger = function (p, aciklama, boy, protokol, ek) {
    return this.olay('diger', p, Object.assign({ aciklama: aciklama, boy: boy }, ek), this.ikili(p, protokol || 'Diğer'));
  };

  // ---- bağlantı katmanı ----

  K.baglanti = function (tur, o, son, asil, derinlik) {
    var b = this.b, p = {}, n = son - o, et;
    if (!DESTEKLENEN[tur]) { this.desteksiz.set(tur, (this.desteksiz.get(tur) || 0) + 1); return; }
    if (tur === 149 || tur === 258) {               // Apple PKTAP: başlık uzunluğu ve içteki tür, küçük uçlu
      var dv = this.r.dv;
      var hb = n >= 12 ? dv.getUint32(o, true) : 0;
      if (hb < 12 || hb > n || derinlik) {
        if (tur === 149) this.desteksiz.set(tur, (this.desteksiz.get(tur) || 0) + 1); else this.bozuk++;
        return;
      }
      return this.baglanti(dv.getUint32(o + 8, true), o + hb, son, asil - hb, 1);
    }
    this.turler.add(tur);
    if (tur === 1) {
      if (n < 14) { this.bozuk++; return; }
      p.dmac = macYaz(b, o); p.smac = macYaz(b, o + 6);
      p.yayin = !!(b[o] & 1);
      et = u16(b, o + 12); o += 14; asil -= 14;
      for (var i = 0; i < 4 && (et === 0x8100 || et === 0x88a8 || et === 0x9100); i++) {
        if (son - o < 4) { this.bozuk++; return; }
        p.vlan = u16(b, o) & 0xfff;
        et = u16(b, o + 2); o += 4; asil -= 4;
      }
    } else if (tur === 113) {
      if (n < 16) { this.bozuk++; return; }
      p.yayin = u16(b, o) === 1 || u16(b, o) === 2;
      if (u16(b, o + 4) === 6) p.smac = macYaz(b, o + 6);
      et = u16(b, o + 14); o += 16; asil -= 16;
    } else if (tur === 276) {
      if (n < 20) { this.bozuk++; return; }
      et = u16(b, o);
      p.yayin = b[o + 10] === 1 || b[o + 10] === 2;
      if (b[o + 11] === 6) p.smac = macYaz(b, o + 12);
      o += 20; asil -= 20;
    } else if (tur === 0 || tur === 108) {
      if (n < 4) { this.bozuk++; return; }
      var af = u32(b, o);
      if (af > 0xffff) af = ((af >>> 24) | ((af >>> 8) & 0xff00)) >>> 0;
      et = af === 2 ? 0x0800 : (af === 10 || af === 24 || af === 28 || af === 30) ? 0x86dd : -1;
      o += 4; asil -= 4;
    } else {
      if (n < 1) { this.bozuk++; return; }
      et = tur === 228 || (tur !== 229 && b[o] >> 4 === 4) ? 0x0800 : tur === 229 || b[o] >> 4 === 6 ? 0x86dd : -1;
    }
    // Ağ katmanı bilinmiyorsa uçlar MAC ile anılır
    p.kaynak = p.smac; p.hedef = p.dmac;
    p.kimden = p.smac ? 'm:' + p.smac : 'bilinmeyen';
    p.kime = p.yayin ? 'herkes' : p.dmac ? 'm:' + p.dmac : 'bilinmeyen';
    if (et === 0x0800) return this.ipv4(p, o, son, asil);
    if (et === 0x86dd) return this.ipv6(p, o, son, asil);
    if (et === 0x0806) return this.arp(p, o, son);
    var ad = { 0x88cc: 'LLDP komşu tanıtımı', 0x888e: 'EAPOL (ağa giriş doğrulaması)', 0x8863: 'PPPoE keşif', 0x8864: 'PPPoE oturum',
      0x8847: 'MPLS', 0x893a: 'IEEE 1905.1', 0x88e1: 'HomePlug', 0x8899: 'Realtek denetim', 0x8035: 'RARP' }[et];
    if (!ad) ad = et < 0 ? 'Tanınmayan ağ protokolü' : et <= 1500 ? '802.3 LLC çerçevesi (ör. STP)' : 'EtherType 0x' + ('000' + et.toString(16)).slice(-4);
    this.diger(p, ad, Math.max(0, asil));
  };

  K.arp = function (p, o, son) {
    var b = this.b;
    if (son - o < 28 || u16(b, o) !== 1 || u16(b, o + 2) !== 0x0800 || b[o + 4] !== 6 || b[o + 5] !== 4) {
      this.diger(p, 'Bozuk ya da alışılmadık ARP', Math.max(0, son - o)); return;
    }
    var op = u16(b, o + 6), sha = macYaz(b, o + 8), spa = ip4Yaz(b, o + 14), tha = macYaz(b, o + 18), tpa = ip4Yaz(b, o + 24);
    p.kaynak = sha;
    p.kimden = spa === '0.0.0.0' ? 'm:' + sha : 'i:' + spa;
    this.bagla(sha, spa);
    if (op !== 1 && op !== 2) { this.diger(p, 'ARP işlem kodu ' + op, 28, 'ARP'); return; }
    var duyuru = spa === tpa;
    if (op === 1 && !p.dmac) p.yayin = true, p.kime = 'herkes';   // SLL giden paketi yayın diye işaretlemez
    if (!p.yayin) p.kime = op === 2 && tpa !== '0.0.0.0' ? 'i:' + tpa : op === 1 ? 'i:' + tpa : 'm:' + tha;
    var k = this.ikili(p, 'ARP');
    if (duyuru) this.olay('arp-duyuru', p, { ip: spa, mac: sha }, k);
    else if (op === 1) this.olay('arp-soru', p, { ip: tpa, mac: sha, soranIp: spa === '0.0.0.0' ? undefined : spa, yoklama: spa === '0.0.0.0' || undefined }, k);
    else this.olay('arp-cevap', p, { ip: spa, mac: sha }, k);
  };

  // ---- ağ katmanı ----

  K.ip4Metin = function (o) {
    var v = u32(this.b, o), s = this.ip4.get(v);
    if (!s) { s = ip4Yaz(this.b, o); if (this.ip4.size < 100000) this.ip4.set(v, s); }
    return s;
  };

  K.uclar = function (p) {
    p.kimden = (p.kaynak === '0.0.0.0' || p.kaynak === '::') && p.smac ? 'm:' + p.smac : 'i:' + p.kaynak;
    p.kime = p.cok || p.dmac === 'ff:ff:ff:ff:ff:ff' || (p.yayin && !p.dmac) ? 'herkes' : 'i:' + p.hedef;
    if (p.smac && !p.cok && !p.yayin && !yerelMi(p.kaynak)) {
      var u = this.uzak.get(p.smac);
      if (!u) this.uzak.set(p.smac, u = []);
      if (u.length < 2 && u.indexOf(p.kaynak) < 0) u.push(p.kaynak);
    }
  };

  K.ipv4 = function (p, o, son, asil) {
    var b = this.b;
    if (son - o < 20 || b[o] >> 4 !== 4) { this.diger(p, 'Bozuk IPv4 başlığı', Math.max(0, asil)); return; }
    var bb = (b[o] & 15) * 4, toplam = u16(b, o + 2) || asil;     // 0: ağ kartına bırakılmış bölme (TSO)
    if (bb < 20 || toplam < bb || son - o < bb) { this.diger(p, 'Bozuk IPv4 başlığı', Math.max(0, asil)); return; }
    p.ttl = b[o + 8];
    p.kaynak = this.ip4Metin(o + 12); p.hedef = this.ip4Metin(o + 16);
    p.cok = b[o + 16] >= 224;
    this.uclar(p);
    var f = u16(b, o + 6), kayma = (f & 0x1fff) * 8;
    if (kayma > 0) {
      this.diger(p, 'Parçalanmış IPv4 paketinin devamı', toplam - bb, 'IPv4', { parcaKaymasi: kayma, sonParca: !(f & 0x2000) || undefined });
      return;
    }
    p.parca = !!(f & 0x2000);
    this.tasima(p, b[o + 9], o + bb, Math.min(son, o + toplam), toplam - bb);
  };

  K.ipv6 = function (p, o, son, asil) {
    var b = this.b;
    if (son - o < 40 || b[o] >> 4 !== 6) { this.diger(p, 'Bozuk IPv6 başlığı', Math.max(0, asil)); return; }
    var boy = u16(b, o + 4) || Math.max(0, asil - 40), sira = b[o + 6];
    p.v6 = true;
    p.ttl = b[o + 7];
    p.kaynak = ip6Yaz(b, o + 8); p.hedef = ip6Yaz(b, o + 24);
    p.cok = b[o + 24] === 0xff;
    this.uclar(p);
    o += 40;
    son = Math.min(son, o + boy);
    for (var i = 0; i < 16; i++) {
      var uz;
      if (sira === 0 || sira === 43 || sira === 60 || sira === 135 || sira === 139 || sira === 140) uz = son - o >= 8 ? (b[o + 1] + 1) * 8 : -1;
      else if (sira === 51) uz = son - o >= 8 ? (b[o + 1] + 2) * 4 : -1;
      else if (sira === 44) {
        uz = son - o >= 8 ? 8 : -1;
        if (uz > 0) {
          var f = u16(b, o + 2);
          if (f & 0xfff8) { this.diger(p, 'Parçalanmış IPv6 paketinin devamı', boy - 8, 'IPv6', { parcaKaymasi: f & 0xfff8, sonParca: !(f & 1) || undefined }); return; }
          p.parca = !!(f & 1);
        }
      } else break;
      if (uz < 0 || uz > boy || o + uz > son) { this.diger(p, 'Bozuk ya da kesik IPv6 uzantı başlığı', boy, 'IPv6'); return; }
      sira = b[o]; o += uz; boy -= uz;
    }
    if (sira === 59) { this.diger(p, 'IPv6, üst katman yok', boy, 'IPv6'); return; }
    this.tasima(p, sira, o, son, boy);
  };

  // boy: gerçek uzunluk; son - o: dosyada bulunan kadarı
  K.tasima = function (p, proto, o, son, boy) {
    if (proto === 6) return this.tcp(p, o, son, boy);
    if (proto === 17) return this.udp(p, o, son, boy);
    if (proto === 1 && !p.v6) return this.icmp4(p, o, son, boy);
    if (proto === 58 && p.v6) return this.icmp6(p, o, son, boy);
    var ad = { 2: 'IGMP (çoklu yayın üyeliği)', 4: 'IP içinde IP', 41: 'IPv6 tüneli', 47: 'GRE tüneli', 50: 'IPsec ESP (şifreli)', 51: 'IPsec AH',
      89: 'OSPF', 103: 'PIM', 112: 'VRRP', 132: 'SCTP' }[proto] || 'IP protokolü ' + proto;
    this.diger(p, ad, boy);
  };

  // ICMP hatasının içindeki özgün paketin kimliği
  K.icPaket = function (o, son) {
    var b = this.b, r = {}, pr, u;
    if (son - o >= 20 && b[o] >> 4 === 4) { r.ilgiliHedef = this.ip4Metin(o + 16); pr = b[o + 9]; u = o + (b[o] & 15) * 4; }
    else if (son - o >= 40 && b[o] >> 4 === 6) { r.ilgiliHedef = ip6Yaz(b, o + 24); pr = b[o + 6]; u = o + 40; }
    else return r;
    r.ilgiliProtokol = { 1: 'ICMP', 6: 'TCP', 17: 'UDP', 58: 'ICMPv6' }[pr] || 'IP protokolü ' + pr;
    if ((pr === 6 || pr === 17) && u + 4 <= son) r.ilgiliPort = u16(b, u + 2);
    return r;
  };

  K.ping = function (p, istek, o, son, boy, protokol) {
    var b = this.b;
    if (son - o < 8) { this.diger(p, 'Kesik ' + protokol + ' iletisi', boy, protokol); return; }
    var kimlik = u16(b, o + 4), sira = u16(b, o + 6), v = { sira: sira, ttl: p.ttl, kimlik: kimlik, boy: Math.max(0, boy - 8) };
    var a = kimlik + '/' + sira + '/';
    if (istek) { if (this.pingler.size < 50000) this.pingler.set(a + p.kaynak + '/' + p.hedef, this.t); }
    else {
      var ta = a + p.hedef + '/' + p.kaynak, t0 = this.pingler.get(ta);
      if (t0 !== undefined && this.t >= t0) { v.gecikmeMs = Math.round((this.t - t0) * 1e6) / 1e3; this.pingler.delete(ta); }
    }
    this.olay(istek ? 'ping' : 'ping-cevap', p, v, this.ikili(p, protokol));
  };

  var ULAS4 = ['ağa yol yok', 'cihaz ulaşılamaz', 'protokol desteklenmiyor', 'port ulaşılamaz', 'parçalanması gerek ama yasak', 'kaynak yönlendirmesi başarısız',
    'hedef ağ bilinmiyor', 'hedef cihaz bilinmiyor', 'kaynak cihaz yalıtılmış', 'ağa erişim yönetimce yasak', 'cihaza erişim yönetimce yasak',
    'bu hizmet türü için ağa yol yok', 'bu hizmet türü için cihaza yol yok', 'iletişim yönetimce yasak'];
  var ULAS6 = ['hedefe yol yok', 'iletişim yönetimce yasak', 'kaynak adresin kapsamı dışında', 'adres ulaşılamaz', 'port ulaşılamaz',
    'kaynak adres ilkeye takıldı', 'yol reddediyor'];

  K.icmp4 = function (p, o, son, boy) {
    var b = this.b;
    if (son - o < 4) { this.diger(p, 'Kesik ICMP iletisi', boy, 'ICMP'); return; }
    var tip = b[o], kod = b[o + 1], k;
    if (tip === 8 || tip === 0) return this.ping(p, tip === 8, o, son, boy, 'ICMP');
    k = this.ikili(p, 'ICMP');
    var ic = this.icPaket(o + 8, son);
    if (tip === 3 && kod === 4) this.olay('icmp-buyuk', p, Object.assign({ mtu: son - o >= 8 && u16(b, o + 6) || undefined, neden: ULAS4[4], ttl: p.ttl }, ic), k);
    else if (tip === 3) this.olay('icmp-ulasilamaz', p, Object.assign({ neden: ULAS4[kod] || 'kod ' + kod, ttl: p.ttl }, ic), k);
    else if (tip === 11) this.olay('icmp-sure-doldu', p, Object.assign({ neden: kod === 1 ? 'parçalar zamanında birleşmedi' : 'TTL yolda bitti', ttl: p.ttl }, ic), k);
    else this.diger(p, 'ICMP ' + ({ 5: 'yönlendirme önerisi', 4: 'kaynak yavaşlatma', 9: 'yönlendirici duyurusu', 10: 'yönlendirici arama', 12: 'parametre sorunu',
      13: 'zaman damgası isteği', 14: 'zaman damgası cevabı' }[tip] || 'tür ' + tip), boy, 'ICMP');
  };

  K.icmp6 = function (p, o, son, boy) {
    var b = this.b;
    if (son - o < 4) { this.diger(p, 'Kesik ICMPv6 iletisi', boy, 'ICMPv6'); return; }
    var tip = b[o], kod = b[o + 1], k, ek, i;
    if (tip === 128 || tip === 129) return this.ping(p, tip === 128, o, son, boy, 'ICMPv6');
    if (tip >= 1 && tip <= 3) {
      k = this.ikili(p, 'ICMPv6');
      ek = this.icPaket(o + 8, son);
      ek.ttl = p.ttl;
      if (tip === 1) this.olay('icmp-ulasilamaz', p, Object.assign(ek, { neden: ULAS6[kod] || 'kod ' + kod }), k);
      else if (tip === 2) this.olay('icmp-buyuk', p, Object.assign(ek, { mtu: son - o >= 8 ? u32(b, o + 4) : undefined, neden: 'paket sonraki bağlantıya sığmıyor' }), k);
      else this.olay('icmp-sure-doldu', p, Object.assign(ek, { neden: kod === 1 ? 'parçalar zamanında birleşmedi' : 'atlama sınırı yolda bitti' }), k);
      return;
    }
    if ((tip === 135 || tip === 136) && son - o >= 24) {
      var hedef = ip6Yaz(b, o + 8), mac;
      for (i = o + 24; i + 8 <= son && b[i + 1] > 0; i += b[i + 1] * 8) if (b[i] === (tip === 135 ? 1 : 2)) mac = macYaz(b, i + 2);
      k = this.ikili(p, 'NDP');
      if (tip === 135) {
        if (mac) this.bagla(mac, p.kaynak);
        this.olay('ndp-soru', p, { ip: hedef, mac: mac || p.smac, yoklama: p.kaynak === '::' || undefined }, k);
      } else {
        if (mac) this.bagla(mac, hedef);
        this.olay('ndp-cevap', p, { ip: hedef, mac: mac, yonlendirici: !!(b[o + 4] & 0x80) || undefined, istenmeden: !(b[o + 4] & 0x40) || undefined }, k);
        if (b[o + 4] & 0x80) this.kanitla('i:' + hedef).gecit = 'komşu duyurusunda yönlendirici olduğunu söyledi';
      }
      return;
    }
    if (tip === 134 && son - o >= 16) {
      if (u16(b, o + 6) > 0) this.kanitla(p.kimden).gecit = 'yönlendirici duyurusu gönderdi';
      for (i = o + 16; i + 8 <= son && b[i + 1] > 0; i += b[i + 1] * 8) if (b[i] === 1) this.bagla(macYaz(b, i + 2), p.kaynak);
    }
    this.diger(p, 'ICMPv6 ' + ({ 4: 'parametre sorunu', 130: 'çoklu yayın sorgusu', 131: 'çoklu yayın üyeliği', 132: 'çoklu yayından ayrılma', 133: 'yönlendirici arama',
      134: 'yönlendirici duyurusu', 137: 'yönlendirme önerisi', 143: 'çoklu yayın üyeliği (MLDv2)' }[tip] || 'tür ' + tip), boy, 'ICMPv6');
  };

  // ---- UDP ----

  function servisPortu(a, b) { return a === b ? a : a < 1024 && b >= 1024 ? a : b < 1024 && a >= 1024 ? b : null; }

  K.udp = function (p, o, son, boy) {
    var b = this.b;
    if (son - o < 8) { this.diger(p, 'Kesik UDP başlığı', boy, 'UDP'); return; }
    var kp = u16(b, o), hp = u16(b, o + 2), ub = u16(b, o + 4);
    if (ub >= 8 && !p.parca) { boy = Math.min(boy, ub); son = Math.min(son, o + ub); }
    else if (ub >= 8) boy = ub;
    o += 8; boy = Math.max(0, boy - 8);
    var n = son - o, r;
    if ((kp === 67 || kp === 68) && (hp === 67 || hp === 68) && this.dhcp(p, o, son)) return;
    if ((kp === 53 || hp === 53) && n && (r = dnsCoz(b, o, son))) return this.dns(p, r, boy, false, kp, hp);
    if ((kp === 5353 || hp === 5353) && n && (r = dnsCoz(b, o, son))) return this.mdns(p, r, boy);
    if ((kp === 1900 || hp === 1900) && n && (r = httpCoz(b, o, son))) {
      var h = r.baslik, tur = h['h-st'] || h['h-nt'];
      this.olay('ssdp', p, { ad: tur, yontem: r.istek ? r.yontem : 'cevap', durum: h['h-nts'], boy: boy }, this.ikili(p, 'SSDP', 1900));
      if (r.yontem !== 'M-SEARCH' && /InternetGatewayDevice/.test(tur || '')) this.kanitla(p.kimden).gecit = 'SSDP ile internet ağ geçidi olduğunu duyurdu';
      return;
    }
    if ((kp === 123 || hp === 123) && n >= 48) {
      var kip = b[o] & 7;
      if (kip === 3 || kip === 4) {
        this.olay(kip === 3 ? 'ntp-soru' : 'ntp-cevap', p, { port: 123, boy: boy, surum: 'NTPv' + ((b[o] >> 3) & 7), katman: kip === 4 ? b[o + 1] : undefined }, this.ikili(p, 'NTP', 123));
        if (kip === 4) this.kanitla(p.kimden).sunucu = 'saat sorusuna cevap verdi';
        return;
      }
    }
    var a = p.kaynak + '#' + kp, c = p.hedef + '#' + hp, ak = 'UDP|' + (a < c ? a + '|' + c : c + '|' + a);
    var port = servisPortu(kp, hp) || hp;
    var q = n > 0 && this.quicMi(b, o, son, ak, kp, hp);
    var k = this.konusma(ak, p, 'UDP', port);
    var v = { port: k.port, boy: boy, kaynakPort: kp, hedefPort: hp };
    if (q) { k.uygulama = 'QUIC'; this.olay('quic', p, Object.assign(v, q), k); return; }
    if (p.parca) v.ilkParca = true;
    var ad = { 546: 'DHCPv6', 547: 'DHCPv6', 5355: 'LLMNR', 137: 'NetBIOS ad hizmeti', 138: 'NetBIOS veri', 3478: 'STUN', 514: 'Syslog', 161: 'SNMP', 162: 'SNMP',
      3702: 'WS-Discovery', 51820: 'WireGuard', 500: 'IKE', 4500: 'IPsec NAT geçişi' }[port];
    if (ad) v.aciklama = 'Porta bakılırsa ' + ad;
    this.olay('udp', p, v, k);
  };

  K.quicMi = function (b, o, son, anahtar, kp, hp) {
    var c = b[o];
    if ((c & 0x80) && son - o >= 7) {
      var v = u32(b, o + 1), d = b[o + 5], ad;
      if (v === 1) ad = 'QUIC v1';
      else if (v === 0x6b3343cf) ad = 'QUIC v2';
      else if (v >>> 8 === 0xff0000) ad = 'QUIC taslak ' + (v & 255);
      else if (v === 0 && (kp === 443 || hp === 443)) ad = 'sürüm pazarlığı';
      if (ad && d <= 20 && (v === 0 || (c & 0x40)) && o + 7 + d <= son) {
        this.quic.add(anahtar);
        var t = (c >> 4) & 3;
        return { surum: ad, paketTuru: v === 0 ? 'Version Negotiation' : (v === 0x6b3343cf ? ['Retry', 'Initial', '0-RTT', 'Handshake'] : ['Initial', '0-RTT', 'Handshake', 'Retry'])[t] };
      }
    }
    if ((c & 0xc0) === 0x40) {
      if (this.quic.has(anahtar)) return { paketTuru: '1-RTT' };
      if (kp === 443 || hp === 443) return { paketTuru: '1-RTT', tahmin: true };
    }
    return null;
  };

  K.dhcp = function (p, o, son) {
    var b = this.b;
    if (son - o < 240 || u32(b, o + 236) !== 0x63825363 || b[o + 1] !== 1 || b[o + 2] !== 6) return false;
    var mac = macYaz(b, o + 28), ci = this.ip4Metin(o + 12), yi = this.ip4Metin(o + 16), v = {}, tip = 0, i = o + 240, istenen;
    while (i < son && b[i] !== 255) {
      if (b[i] === 0) { i++; continue; }
      if (i + 2 > son || i + 2 + b[i + 1] > son) break;
      var kod = b[i], n = b[i + 1], d = i + 2;
      if (kod === 53 && n === 1) tip = b[d];
      else if (kod === 50 && n === 4) istenen = this.ip4Metin(d);
      else if (kod === 51 && n === 4) v.sure = u32(b, d);
      else if (kod === 54 && n === 4) v.sunucu = this.ip4Metin(d);
      else if (kod === 3 && n >= 4) v.agGecidi = this.ip4Metin(d);
      else if (kod === 6 && n >= 4) { v.dnsSunuculari = []; for (var j = 0; j + 4 <= n && j < 16; j += 4) v.dnsSunuculari.push(this.ip4Metin(d + j)); }
      else if (kod === 12 && n > 0) v.istemciAdi = temiz(utf8.decode(b.subarray(d, d + n)), 64);
      i = d + n;
    }
    var istemciden = b[o] === 1;
    var tur = { 1: 'dhcp-kesif', 2: 'dhcp-teklif', 3: 'dhcp-istek', 5: 'dhcp-onay', 6: 'dhcp-ret', 7: 'dhcp-birakma' }[tip];
    v.mac = mac;
    if (istemciden) {
      v.ip = istenen || (ci !== '0.0.0.0' ? ci : undefined);
      p.kimden = ci !== '0.0.0.0' ? 'i:' + ci : 'm:' + mac;
      if (ci !== '0.0.0.0') { this.bagla(mac, ci); if (tip === 3 && !istenen) v.yenileme = true; }
      if (v.istemciAdi) this.adlandir('m:' + mac, v.istemciAdi, 'dhcp');
    } else {
      v.ip = yi !== '0.0.0.0' ? yi : ci !== '0.0.0.0' ? ci : undefined;
      if (p.kime !== 'herkes') p.kime = 'm:' + mac;
      if (tip === 5 && v.ip) this.bagla(mac, v.ip);
      if (tip === 2 || tip === 5) {
        this.kanitla(p.kimden).dhcp = true;
        if (v.agGecidi) this.kanitla('i:' + v.agGecidi).gecit = 'DHCP cevabında ağ geçidi olarak bildirildi';
        (v.dnsSunuculari || []).forEach(function (x) { this.kanitla('i:' + x).dns = 'DHCP cevabında DNS sunucusu olarak bildirildi'; }, this);
      }
    }
    var k = this.konusma('DHCP|' + mac, p, 'DHCP', 67);
    if (tur) this.olay(tur, p, v, k);
    else this.olay('diger', p, Object.assign(v, { aciklama: 'DHCP ' + ({ 4: 'adresi geri çevirme (DECLINE)', 8: 'bilgi isteme (INFORM)' }[tip] || 'iletisi, tür ' + tip) }), k);
    return true;
  };

  K.dns = function (p, r, boy, tcp, kp, hp, konusma, temel) {
    var s = r.sorular[0] || r.cevaplar[0] || {}, self = this;
    var k = konusma || this.ikili(p, 'DNS', 53);
    var v = Object.assign({ ad: s.ad, kayit: s.kayit }, r.cevap ? { cevaplar: r.cevaplar.slice(0, 32).map(function (c) { return c.deger; }), kod: RKOD[r.kod] || 'RCODE ' + r.kod } : null,
      { kimlik: r.kimlik, boy: boy, kesildi: r.kesildi || undefined, yonlendirme: r.yonlendirme, tcp: tcp || undefined }, temel);
    k.uygulama = 'DNS';
    if (r.islem !== 0) { this.olay('diger', p, { aciklama: 'DNS işlem kodu ' + r.islem, boy: boy }, k); return; }
    if (!r.cevap) { this.olay('dns-soru', p, v, k); return; }
    if (kp === 53) {
      this.kanitla(p.kimden).dns = 'DNS sorusuna cevap verdi';
      if (r.kod === 0 && r.sorular[0]) {
        r.cevaplar.forEach(function (c) { if (c.kayit === 'A' || c.kayit === 'AAAA') self.adlandir('i:' + c.deger, r.sorular[0].ad, 'dns'); });
      }
    }
    if (r.kod === 0 && !r.cevaplar.length && r.kesildi) v.aciklama = 'Cevap UDP’ye sığmadı, TCP ile yeniden sorulmalı';
    this.olay(r.kod === 0 ? 'dns-cevap' : r.kod === 3 ? 'dns-yok' : 'dns-hata', p, v, k);
  };

  K.mdns = function (p, r, boy) {
    var s = (r.cevap ? r.cevaplar[0] : r.sorular[0]) || r.cevaplar[0] || {}, self = this;
    var v = { ad: s.ad, kayit: s.kayit, boy: boy };
    if (r.cevap) {
      v.cevaplar = r.cevaplar.slice(0, 16).map(function (c) { return c.deger; });
      r.cevaplar.forEach(function (c) {
        if ((c.kayit === 'A' || c.kayit === 'AAAA') && c.deger === p.kaynak) self.adlandir(p.kimden, c.ad, 'mdns');
        if (c.kayit === 'PTR' && /^_(ipps?|printer|pdl-datastream)\._tcp\.local$/i.test(c.ad)) self.kanitla(p.kimden).yazici = 'mDNS ile yazdırma hizmeti duyurdu';
      });
    } else if (r.sorular.length > 1) v.soruSayisi = r.sorular.length;
    this.olay(r.cevap ? 'mdns-cevap' : 'mdns-soru', p, v, this.ikili(p, 'mDNS', 5353));
  };

  // ---- TCP ----

  function fark(a, b) { return (a - b) | 0; }        // 32 bitlik sıra numarası farkı

  function yon() {
    return { taban: null, isn: null, sonraki: null, sonAck: null, pencere: null, olcek: null, cift: 0, canli: false, fin: false, delik: [], tls: null, dns: null, http: false };
  }

  K.tcp = function (p, o, son, boy) {
    var b = this.b;
    if (son - o < 20) { this.diger(p, 'Kesik TCP başlığı', boy, 'TCP'); return; }
    var bb = (b[o + 12] >> 4) * 4;
    if (bb < 20 || bb > boy) { this.diger(p, 'Bozuk TCP başlığı', boy, 'TCP'); return; }
    var kp = u16(b, o), hp = u16(b, o + 2), seq = u32(b, o + 4), ack = u32(b, o + 8), f = b[o + 13], ham = u16(b, o + 14);
    var FIN = f & 1, SYN = f & 2, RST = f & 4, ACK = f & 16, uz = boy - bb, i;
    var a = p.kaynak + '#' + kp, c = p.hedef + '#' + hp, ters = a > c;
    var ak = 'TCP|' + (ters ? c + '|' + a : a + '|' + c), ks = this.akislar.get(ak);
    var y = ks && ks.yon[ters ? 1 : 0];

    // Aynı uçlar arasında yeni bağlantı: port yeniden kullanılmış
    if (ks && SYN && !ACK && ((y.isn !== null && y.isn !== seq) || (y.isn === null && y.sonraki !== null))) { ks = null; this.akisNo = (this.akisNo || 0) + 1; }
    if (!ks) {
      ks = { yon: [yon(), yon()], anahtar: ak + '|' + (this.akisNo || 0), port: SYN ? (ACK ? kp : hp) : servisPortu(kp, hp) || Math.min(kp, hp) };
      this.akislar.set(ak, ks);
      y = ks.yon[ters ? 1 : 0];
    }
    var d = ks.yon[ters ? 0 : 1];
    var k = this.konusma(ks.anahtar, p, 'TCP', ks.port);
    if (k.paketSayisi === 1 && !(SYN && !ACK)) k.ortadan = true;

    if (SYN) {
      for (i = o + 20; i < Math.min(son, o + bb) && b[i] !== 0;) {
        if (b[i] === 1) { i++; continue; }
        var ob = b[i + 1];
        if (i + 1 >= son || ob < 2) break;
        if (b[i] === 3 && ob === 3 && i + 2 < son) y.olcekAday = Math.min(14, b[i + 2]);
        i += ob;
      }
    }
    var olcekli = !SYN && ks.olcekli && y.olcek !== null;
    var pencere = olcekli ? ham * Math.pow(2, y.olcek) : ham;

    var tekrarSyn = SYN && y.isn === seq;
    if (SYN && !tekrarSyn) { y.isn = y.taban = seq; y.sonraki = (seq + 1 + uz) >>> 0; y.delik = []; y.tls = y.dns = null; }
    if (SYN && y.olcekAday !== undefined) {
      y.olcek = y.olcekAday;
      if (ACK && d.olcek !== null) ks.olcekli = true;
    }
    if (y.taban === null) y.taban = (seq - 1) >>> 0;
    if (ACK && d.taban === null) d.taban = (ack - 1) >>> 0;

    var self = this, mutlak = this.s.mutlakSira;
    function veri(ek) {
      return Object.assign({
        port: ks.port, seq: mutlak ? seq : (seq - y.taban) >>> 0, ack: ACK ? (mutlak ? ack : (ack - d.taban) >>> 0) : undefined, boy: uz, pencere: pencere,
        kaynakPort: kp, hedefPort: hp, pencereHam: olcekli && y.olcek ? ham : undefined
      }, ek);
    }
    function yaz(tur, ek, gizli) { return self.olay(tur, p, veri(ek), k, gizli); }

    if (RST) {
      // Karşıdan yalnızca SYN geldiyse ret; iki uç da onay taşıyan paket yolladıysa kopma; kalanı belirsiz
      var ret = ACK && y.sonraki === null && d.isn !== null && d.sonAck === null && ack === d.sonraki;
      var kurulu = y.sonraki !== null && d.sonraki !== null && y.sonAck !== null && d.sonAck !== null && !(y.fin && d.fin);
      yaz('tcp-rst', { reddedildi: ret || undefined, kurulmustu: kurulu || undefined });
      if (ACK) y.sonAck = ack;
      return;
    }
    if (SYN) {
      if (tekrarSyn) yaz('tcp-tekrar', { tekrarlanan: ACK ? 'SYN-ACK' : 'SYN' });
      else yaz(ACK ? 'tcp-synack' : 'tcp-syn');
      if (ACK) this.kanitla(p.kimden).sunucu = 'bağlantı isteğini kabul etti';
      else this.kanitla(p.kimden).istemci = true;
      y.pencere = ham;
      if (ACK) y.sonAck = ack;
      return;
    }

    var bitis = (seq + uz + (FIN ? 1 : 0)) >>> 0, oncekiCanli = d.canli;
    d.canli = false;
    var fk = y.sonraki === null ? 0 : fark(seq, y.sonraki);

    // Canlılık yoklaması: gönderilmiş son baytı yeniden gösterir
    if (uz <= 1 && !FIN && fk === -1 && !y.fin && y.sonraki !== null && (uz === 0 || (d.sonAck !== null && fark(d.sonAck, y.sonraki) >= 0))) {
      yaz('tcp-canli-mi', { pencereYoklama: d.pencere === 0 || undefined });
      y.canli = true; y.pencere = ham;
      if (ACK) y.sonAck = ack;
      return;
    }

    if (uz > 0 || FIN) {
      var durum = 'yeni', ekler = {};
      if (y.sonraki === null || fk === 0) y.sonraki = bitis;
      else if (fk > 0) {
        if (y.delik.length < 64) y.delik.push({ bas: y.sonraki, son: seq, t: this.t });
        y.sonraki = bitis;
        y.tls = y.dns = null;
        ekler.oncesiEksik = true;
      } else {
        durum = 'tekrar';
        for (i = 0; i < y.delik.length; i++) {
          var dl = y.delik[i];
          if (fark(seq, dl.bas) >= 0 && fark(seq, dl.son) < 0) {
            // Kısa sürede geldiyse yolda yer değiştirmiştir; geç geldiyse yeniden gönderilmiştir
            if (this.t - dl.t <= 0.003 && d.cift < 3) { durum = 'sirasiz'; ekler.sirasiz = true; }
            if (fark(bitis, dl.son) >= 0) y.delik.splice(i, 1); else dl.bas = bitis;
            break;
          }
        }
        if (fark(bitis, y.sonraki) > 0) { y.sonraki = bitis; y.tls = y.dns = null; }
      }
      if (ACK) { if (y.sonAck === null || fark(ack, y.sonAck) > 0) { y.sonAck = ack; y.cift = 0; } }
      y.pencere = ham;
      if (durum === 'tekrar') { yaz('tcp-tekrar', { tekrarlanan: uz ? 'veri' : 'FIN' }); if (FIN) y.fin = true; return; }
      if (uz > 0) {
        if (d.pencere === 0 && uz === 1) ekler.pencereYoklama = true;
        var bas = o + bb, ucu = Math.min(son, bas + uz);
        if (durum === 'yeni' && ucu > bas) this.uygulama(p, ks, k, y, bas, ucu, ucu - bas < uz, yaz, ekler, uz, kp, hp);
        else yaz('tcp-veri', ekler);
      }
      if (FIN) { y.fin = true; yaz('tcp-fin', uz ? { seq: mutlak ? (seq + uz) >>> 0 : (seq + uz - y.taban) >>> 0, boy: 0 } : null); }
      return;
    }

    // Yük taşımayan paketler
    if (y.sonraki === null) y.sonraki = seq;
    if (!ACK) { this.olay('diger', p, veri({ aciklama: 'Bayrakları alışılmadık TCP paketi' }), k); return; }
    var ayni = y.sonAck === ack, oncekiPencere = y.pencere;
    y.pencere = ham;
    if (!ayni) { if (y.sonAck === null || fark(ack, y.sonAck) > 0) y.sonAck = ack; y.cift = 0; }
    if (ham === 0) { yaz('tcp-sifir-pencere'); return; }
    if (ayni && oncekiCanli) { yaz('tcp-ack', { canliCevabi: true }); return; }
    if (ayni && oncekiPencere !== null && oncekiPencere !== ham) { yaz('tcp-ack', { pencereGuncelleme: true, pencereAcildi: oncekiPencere === 0 || undefined }); return; }
    if (ayni && !y.fin && fk === 0 && d.sonraki !== null && fark(d.sonraki, ack) > 0) { y.cift++; yaz('tcp-cift-ack', { kacinci: y.cift }); return; }
    yaz('tcp-ack');
  };

  // Sırası doğru gelen yükü tanımaya çalışır
  K.uygulama = function (p, ks, k, y, o, son, kesik, yaz, ekler, uz, kp, hp) {
    var b = this.b, r;
    if (kp === 53 || hp === 53) {
      var t = y.dns ? birlestir(y.dns, b.subarray(o, son)) : b.subarray(o, son), q = 0, bulundu = 0;
      y.dns = null;
      while (t.length - q >= 2 && bulundu < 32) {
        var n = u16(t, q);
        if (n < 12) { q = t.length; break; }
        if (t.length - q - 2 < n) break;
        r = dnsCoz(t, q + 2, q + 2 + n);
        if (!r) { q = t.length; break; }
        this.dns(p, r, n, true, kp, hp, k, { port: 53, kaynakPort: kp, hedefPort: hp });
        bulundu++;
        q += 2 + n;
      }
      if (q < t.length && !kesik && t.length - q <= this.s.dnsTampon) y.dns = t.slice(q);
      if (!bulundu) yaz('tcp-veri', Object.assign(ekler, y.dns ? { aciklama: 'DNS iletisinin bir parçası' } : null));
      return;
    }
    if (!y.http && (y.tls || tlsBaslikMi(b, o, son))) {
      r = tlsCoz(y, b, o, son, this.s.tampon);
      if (r) {
        k.uygulama = 'TLS';
        var ol = yaz(r.tur, Object.assign(ekler, r.ek));
        if (r.yarim && y.tls && y.tls.merhaba) y.tls.merhaba.olay = ol;
        if (r.tur === 'tls-istemci') { this.kanitla(p.kimden).istemci = true; this.sniAdla(p.kime, ol); }
        if (r.tamam && r.tamam.tur === 'tls-istemci') this.sniAdla(p.kime, r.tamam);
        if (r.tur === 'tls-sunucu') this.kanitla(p.kimden).sunucu = 'TLS el sıkışmasında sunucuydu';
        if (kesik) y.tls = null;
        return;
      }
    }
    if ((r = httpCoz(b, o, son))) {
      y.http = true;
      k.uygulama = 'HTTP';
      if (r.istek) {
        var host = r.baslik['h-host'];
        yaz('http-istek', Object.assign(ekler, { yontem: r.yontem, yol: r.yol, sorgu: r.sorgu, sunucu: host, surum: r.surum, govde: r.govde }), ['yol', 'sorgu', 'govde']);
        if (host && r.yol.charAt(0) === '/') {
          host = host.replace(/:\d+$/, '');
          if (/[a-z]/i.test(host) && host.charAt(0) !== '[') this.adlandir(p.kime, host, 'http');
        }
        this.kanitla(p.kimden).istemci = true;
      } else {
        yaz('http-cevap', Object.assign(ekler, { kod: r.kod, surum: r.surum, icerikTuru: icerikTuru(r.baslik['h-content-type']), govde: r.govde }), ['govde']);
        this.kanitla(p.kimden).sunucu = 'HTTP cevabı verdi';
      }
      return;
    }
    yaz('tcp-veri', ekler);
  };

  K.sniAdla = function (kime, olay) {
    if (olay.veri.sni && !olay.veri.ech) this.adlandir(kime, olay.veri.sni, 'sni');  // ECH varsa görünen ad paravandır
  };

  // ---------- kişiler ve sonuç ----------

  var DURUM = {
    yonlendirici: 'Kapıdayım, herkes benden geçiyor', dns: 'Rehber açık, sorabilirsiniz', sunucu: 'Hizmette', yazici: 'Kâğıt meselesine girmeyelim',
    telefon: 'Çevrimiçi', laptop: 'Çevrimiçi', masaustu: 'Çevrimiçi', bilinmeyen: 'Durumunu belirtmemiş'
  };

  function addanCihaz(ad) {     // Yalnızca açıkça söyleyen adlar; "DESKTOP-..." dizüstünde de görülür
    if (/iphone/i.test(ad)) return 'telefon';
    if (/macbook|laptop/i.test(ad)) return 'laptop';
    if (/\bimac\b/i.test(ad)) return 'masaustu';
    return null;
  }

  K.kisilestir = function () {
    // MAC ile IP'leri tek kişide topla. Bir MAC birden çok IPv4 söylüyorsa (vekil ARP) ya da
    // bir IP'yi birden çok MAC sahipleniyorsa (çakışma) birleştirme.
    var macIp = new Map(), ipMac = new Map(), takma = new Map(), self = this;
    this.baglar.forEach(function (x) {
      if (!macIp.has(x[0])) macIp.set(x[0], []);
      macIp.get(x[0]).push(x[1]);
      ipMac.set(x[1], (ipMac.get(x[1]) || 0) + 1);
    });
    var macu = new Map();
    macIp.forEach(function (ipler, mac) {
      ipler = ipler.filter(function (ip) { return ipMac.get(ip) === 1; });
      var dort = ipler.filter(ip4Mu);
      if (dort.length > 1) ipler = ipler.filter(function (ip) { return !ip4Mu(ip); });
      if (!ipler.length) return;
      var ana = 'i:' + (dort.length === 1 ? dort[0] : ipler[0]);
      takma.set('m:' + mac, ana);
      macu.set(ana, mac);
      ipler.forEach(function (ip) { if ('i:' + ip !== ana) takma.set('i:' + ip, ana); });
    });
    this.uzak.forEach(function (u, mac) {
      var ana = takma.get('m:' + mac);
      if (u.length >= 2 && ana && yerelMi(ana.slice(2)) && macIp.get(mac).length) self.kanitla(ana).gecit = 'birden çok dış adresin paketleri bu cihazdan geldi';
    });
    // Takma anahtarların kanıtlarını asıl kişide birleştir
    takma.forEach(function (ana, a) {
      var k = self.kanit.get(a);
      if (!k) return;
      var h = self.kanitla(ana);
      ['gecit', 'dns', 'dhcp', 'sunucu', 'istemci', 'yazici'].forEach(function (x) { if (!h[x]) h[x] = k[x]; });
      k.adlar.forEach(function (ad) { self.adlandir(ana, ad, k.kaynak); });
    });

    var kisiler = new Map(), sayac = new Map();
    function kisi(anahtar) {
      if (anahtar === 'herkes') return 'herkes';
      var ana = takma.get(anahtar) || anahtar, x = kisiler.get(ana);
      if (!x) {
        var adres = ana === 'bilinmeyen' ? '' : ana.slice(2), k = self.kanit.get(ana) || { adlar: [] };
        var cihaz = 'bilinmeyen', neden, rol = null;
        if (k.gecit) { cihaz = 'yonlendirici'; neden = k.gecit; rol = 'Ağ geçidi'; }
        else if (k.dns) { cihaz = 'dns'; neden = k.dns; rol = 'DNS sunucusu'; }
        else if (k.yazici) { cihaz = 'yazici'; neden = k.yazici; }
        else if (k.dhcp) { cihaz = 'sunucu'; neden = 'DHCP ile adres dağıttı'; rol = 'DHCP sunucusu'; }
        else if (k.kaynak === 'dhcp' || k.kaynak === 'mdns') { cihaz = addanCihaz(k.adlar[0]) || cihaz; if (cihaz !== 'bilinmeyen') neden = 'kendi bildirdiği addan'; }
        if (cihaz === 'bilinmeyen' && k.sunucu && !k.istemci) { cihaz = 'sunucu'; neden = k.sunucu; }
        var ad = rol || k.adlar[0] || adres || 'Bilinmeyen';
        x = { id: 'kisi-' + (kisiler.size + 1), ad: ad, cihaz: cihaz, adres: adres, durum: DURUM[cihaz], adKaynak: rol ? 'rol' : k.adlar.length ? k.kaynak : 'adres' };
        if (k.adlar.length && (rol || k.adlar.length > 1)) x.digerAdlar = k.adlar.filter(function (a) { return a !== ad; });
        if (neden) x.cihazNedeni = neden;
        var mac = macu.get(ana);
        if (mac) x.mac = mac;
        var digerIp = mac ? macIp.get(mac).filter(function (ip) { return takma.get('i:' + ip) === ana; }) : [];
        if (digerIp.length) x.digerAdresler = digerIp;
        x.olaySayisi = 0;
        var n = (sayac.get(ad) || 0) + 1;
        sayac.set(ad, n);
        if (n > 1) x.ad = ad + ' (' + n + ')';
        kisiler.set(ana, x);
      }
      return x;
    }
    return { kisi: kisi, tablo: kisiler };
  };

  function konusmaBasligi(k, adlar) {
    var a = adlar.get(k.kisiler[0]) || 'Bilinmeyen';
    return k.kisiler[1] === 'herkes' ? a + ', herkese' : a + ' ile ' + (adlar.get(k.kisiler[1]) || 'Bilinmeyen');
  }

  var KATEGORI = { arp: 'tanisma', ndp: 'tanisma', dhcp: 'tanisma', dns: 'isim', mdns: 'isim', ssdp: 'ev', tcp: 'baglanti', tls: 'guvenlik', http: 'web', quic: 'web', ping: 'teshis', icmp: 'teshis' };

  K.sonuc = function () {
    if (!this.no) throw CozucuHatasi('paket-yok', 'Dosya geçerli ama içinde okunabilen paket yok. Kayıt sırasında kimse konuşmamış ya da dosya kesilmiş.');
    var uy = this.uyarilar, self = this;
    if (this.desteksiz.size) {
      var ad = Array.from(this.desteksiz.keys()).map(function (t) { return TUR_ADLARI[t] || 'tür ' + t; }).join(', ');
      if (!this.olaylar.length) {
        throw CozucuHatasi('baglanti-turu', 'Bu kaydın bağlantı türü desteklenmiyor: ' + ad + '. Kaydı normal Wi-Fi ya da Ethernet arayüzünden, izleme kipi kapalıyken al.');
      }
      uy.push('Desteklenmeyen bağlantı türündeki paketler atlandı: ' + ad + '.');
    }
    if (this.kesik) uy.push(this.kesik.toLocaleString('tr-TR') + ' paket kısaltılarak kaydedilmiş; ayrıntıları eksik olabilir.');
    if (this.bozuk) uy.push(this.bozuk.toLocaleString('tr-TR') + ' paket bozuk olduğu için atlandı.');

    var kb = this.kisilestir(), ol = this.olaylar, i, o, sayim = {}, sonT = 0;
    for (i = 0; i < ol.length; i++) {
      o = ol[i];
      if (this.enAz < 0) o.t = Math.round((o.t - this.enAz) * 1e9) / 1e9;
      if (o.t > sonT) sonT = o.t;
      var k = o.konusma, a = kb.kisi(o.kimden), c = kb.kisi(o.kime);
      o.konusma = k.id;
      k.olaySayisi++;
      if (k.baslangic === undefined || o.t < k.baslangic) k.baslangic = o.t;
      if (k.bitis === undefined || o.t > k.bitis) k.bitis = o.t;
      a.olaySayisi++; o.kimden = a.id;
      if (c === 'herkes') o.kime = c; else { if (c !== a) c.olaySayisi++; o.kime = c.id; }
      var kat = KATEGORI[o.tur.split('-')[0]];
      if (/tekrar|sifir|cift-ack|rst/.test(o.tur)) kat = 'ariza';
      if (kat) sayim[kat] = (sayim[kat] || 0) + 1;
    }
    if (!this.sirali) ol.sort(function (x, y) { return x.t - y.t || x.no - y.no; });
    var konusmalar = Array.from(this.konusmalar.values()).filter(function (k) { return k.olaySayisi; }).map(function (k) {
      var a = kb.kisi(k.a), b = kb.kisi(k.b);
      return { id: k.id, baslik: '', kisiler: [a.id || a, b.id || b], protokol: k.protokol, uygulama: k.uygulama, port: k.port, olaySayisi: k.olaySayisi,
        paketSayisi: k.paketSayisi, bayt: k.bayt, baslangic: k.baslangic, bitis: k.bitis, ortadan: k.ortadan };
    });
    var kisiler = Array.from(kb.tablo.values()), adlar = new Map(kisiler.map(function (x) { return [x.id, x.ad]; }));
    konusmalar.forEach(function (k) { k.baslik = konusmaBasligi(k, adlar); });
    var enCok = Object.keys(sayim).sort(function (x, y) { return sayim[y] - sayim[x]; })[0];
    if (!ol.length) uy.push('Paketler okundu ama hiçbiri çözülemedi.');
    return {
      id: 'kendi-kaydin',
      baslik: 'Kendi kaydın',
      kategori: enCok || 'ileri',
      seviye: 2,
      ozet: this.no.toLocaleString('tr-TR') + ' paket, ' + kisiler.length.toLocaleString('tr-TR') + ' kişi, ' + sonT.toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' saniye.',
      ders: 'Bu sohbet senin kaydından üretildi. Kayıt yalnızca dinlenen arayüzden geçen paketleri içerir; ağdaki her şeyi göstermez.',
      kisiler: kisiler,
      olaylar: ol,
      konusmalar: konusmalar,
      bilgi: {
        bicim: this.r.bicim, baglantiTurleri: Array.from(this.turler).map(function (t) { return DESTEK_ADI[t]; }), arayuzSayisi: this.r.arayuzler.length,
        paketSayisi: this.no, bayt: this.bayt, sure: sonT, kesikPaket: this.kesik, bozukPaket: this.bozuk, yarim: this.yarim,
        baslangicZamani: self.ilk ? (self.ilk.sn + self.ilk.kesir + self.enAz) * 1000 : null, uyarilar: uy
      }
    };
  };

  // ---------- dışa açılanlar ----------

  function coz(girdi, secenek) {
    var c = new Cekirdek(girdi, secenek);
    while (c.adim(100000));
    return c.sonuc();
  }

  // Ana iş parçacığını kilitlemeden çözer. secenek: { ilerleme(0..1, paketSayisi), sinyal: AbortSignal, dilimMs }
  function cozParcali(girdi, secenek) {
    secenek = secenek || {};
    var simdi = typeof performance !== 'undefined' ? function () { return performance.now(); } : Date.now;
    var dilim = secenek.dilimMs || 12, kanal = typeof MessageChannel !== 'undefined' ? new MessageChannel() : null;
    return new Promise(function (tamam, hata) {
      var c;
      function kapat() { if (kanal) { kanal.port1.onmessage = null; kanal.port1.close(); } }
      function sira() { if (kanal) kanal.port2.postMessage(0); else setTimeout(isle, 0); }
      function isle() {
        try {
          if (secenek.sinyal && secenek.sinyal.aborted) throw CozucuHatasi('iptal', 'Okuma iptal edildi.');
          if (!c) c = new Cekirdek(girdi, secenek);
          var bas = simdi(), devam = true;
          while (devam && simdi() - bas < dilim) devam = c.adim(200);
          if (secenek.ilerleme) secenek.ilerleme(devam ? c.r.o / c.b.length : 1, c.no);
          if (devam) { sira(); return; }
          var s = c.sonuc();
          kapat();
          tamam(s);
        } catch (e) { kapat(); hata(e); }
      }
      if (kanal) kanal.port1.onmessage = isle;
      sira();
    });
  }

  // Sohbetten yalnızca seçilen konuşma(lar)ı bırakır.
  function konusmaSec(sohbet, idler) {
    var s = new Set([].concat(idler)), ol = sohbet.olaylar.filter(function (o) { return s.has(o.konusma); }), kim = new Set();
    ol.forEach(function (o) { kim.add(o.kimden); kim.add(o.kime); });
    return Object.assign({}, sohbet, {
      olaylar: ol,
      kisiler: sohbet.kisiler.filter(function (k) { return kim.has(k.id); }),
      konusmalar: (sohbet.konusmalar || []).filter(function (k) { return s.has(k.id); })
    });
  }

  var TOPLANAN = { 'tcp-veri': 1, 'tls-veri': 1, 'quic': 1, 'udp': 1, 'tcp-ack': 1, 'tcp-cift-ack': 1, 'tcp-tekrar': 1 };

  // Aynı konuşmada aynı yönde art arda gelen paketleri tek olayda toplar; aradaki düz ACK'ler sayıya gömülür.
  function topla(olaylar, secenek) {
    var ara = (secenek && secenek.araSn) || 1, acik = new Map(), sonuc = [];
    olaylar.forEach(function (o) {
      var a = o.konusma || (o.kimden < o.kime ? o.kimden + '|' + o.kime : o.kime + '|' + o.kimden), g = acik.get(a);
      var duz = TOPLANAN[o.tur] && !o.soz && !(o.veri && (o.veri.canliCevabi || o.veri.pencereGuncelleme || o.veri.aciklama || o.veri.tekrarlanan === 'SYN' || o.veri.tekrarlanan === 'SYN-ACK' ||
        (o.veri.paketTuru && o.veri.paketTuru !== '1-RTT')));
      if (g && duz && o.t - g.tBitis <= ara) {
        if (g.tur === o.tur && g.kimden === o.kimden) {
          if (g.adet === 1) g.veri = Object.assign({}, g.veri);
          g.adet++;
          g.tBitis = o.t;
          if (o.veri && o.veri.boy) g.veri.boy = (g.veri.boy || 0) + o.veri.boy;
          return;
        }
        if (o.tur === 'tcp-ack' && g.tur !== 'tcp-ack' && g.tur !== 'tcp-cift-ack' && g.kimden === o.kime) { g.ackSayisi = (g.ackSayisi || 0) + 1; g.tBitis = o.t; return; }
      }
      var y = Object.assign({}, o, { adet: 1, tBitis: o.t });
      sonuc.push(y);
      if (duz) acik.set(a, y); else acik.delete(a);
    });
    return sonuc;
  }

  // Adres ve adları tutarlı takma adlara çevirir; gizli içeriği tümden siler. Girdiyi değiştirmez.
  // Maskeli kopyaya yalnızca burada adı geçen alanlar girer. Yeni bir alan eklenince, kuralı yazılana kadar gizli kalır.
  function kume(s) { return new Set(s.split(' ')); }
  var GIZLENDI = '(gizlendi)';
  var MASKE = {
    // Sayı ya da evet/hayır olan alanlar; bunlarda metin çıkarsa gizlenir
    sayi: kume('sure kod kimlik port kaynakPort hedefPort seq ack boy pencere pencereHam sira ttl mtu gecikmeMs vlan katman kacinci ilgiliPort parcaKaymasi sonParca ilkParca soruSayisi yoklama ' +
      'yenileme kesildi yonlendirme tcp ech yenidenDene sifreli tahmin sirasiz oncesiEksik pencereYoklama pencereGuncelleme pencereAcildi canliCevabi yonlendirici istenmeden reddedildi kurulmustu'),
    // Metnini paketin değil çözücünün yazdığı alanlar: değerleri sabit listelerden gelir
    sabit: kume('kayit kod surum uyari duzey yontem neden aciklama paketTuru tekrarlanan ilgiliProtokol'),
    adres: kume('ip mac sunucu soranIp agGecidi ilgiliHedef sni'),
    liste: kume('cevaplar dnsSunuculari'),
    olay: kume('t tBitis kimden kime tur konusma no adet ackSayisi gizli'),
    kisi: kume('id cihaz cihazNedeni adKaynak olaySayisi'),
    konusma: kume('id kisiler protokol uygulama port olaySayisi paketSayisi bayt baslangic bitis ortadan'),
    bilgi: kume('bicim baglantiTurleri arayuzSayisi paketSayisi bayt sure kesikPaket bozukPaket yarim uyarilar'),
    kok: kume('id kategori seviye ders')
  };
  // Pakette serbest metin olarak gelen ama bilinen değerleri kişisel olmayan alanlar
  var BILINEN = {
    durum: /^ssdp:(alive|byebye|update)$/i,
    alpn: /^(h2c?|h3(-\d\d)?|http\/(0\.9|1\.[01])|spdy\/[1-3](\.1)?|dot|doq|acme-tls\/1|webrtc|c-webrtc|stun\.turn|imap|pop3|ftp|mqtt|smb|irc|xmpp-(client|server)|postgresql|ntske\/1)$/,
    icerikTuru: new RegExp('^(text/(html|plain|css|csv|xml|javascript|markdown|event-stream)|image/(png|jpeg|gif|webp|avif|bmp|svg\\+xml|x-icon|vnd\\.microsoft\\.icon)|audio/(mpeg|mp4|aac|ogg|wav|webm)|' +
      'video/(mp4|mpeg|mp2t|ogg|webm)|font/(woff2?|ttf|otf)|multipart/(form-data|mixed|byteranges)|application/(json|xml|javascript|x-javascript|pdf|zip|gzip|octet-stream|x-www-form-urlencoded|ipp|wasm|' +
      'ocsp-request|ocsp-response|pkix-crl|pkix-cert|dns-message|ld\\+json|problem\\+json|manifest\\+json|soap\\+xml|dash\\+xml|vnd\\.apple\\.mpegurl|x-mpegurl|x-protobuf))$', 'i'),
    upnp: /^(ssdp:all|upnp:rootdevice|urn:(schemas-upnp-org:(device:(MediaRenderer|MediaServer|InternetGatewayDevice|WANDevice|WANConnectionDevice|Basic|Printer)|service:(AVTransport|RenderingControl|ConnectionManager|ContentDirectory|WANIPConnection|WANPPPConnection|WANCommonInterfaceConfig|Layer3Forwarding))|dial-multiscreen-org:(device|service):dial|schemas-wifialliance-org:device:WFADevice):\d+)$/i,
    hizmet: /^((_(ipps?|printer|pdl-datastream|uscans?|scanner|airplay|raop|googlecast|spotify-connect|hap|homekit|companion-link|sleep-proxy|rdlink|smb|afpovertcp|adisk|nfs|ftp|ssh|sftp-ssh|rfb|https?|device-info|workstation|services|dns-sd|matterc?|matterd|meshcop|daap|touch-able|androidtvremote2|mqtt|universal|sub|tcp|udp)\.)+)local$/i
  };

  var KAYIT_ADI = new Set(Object.keys(KAYIT).map(function (t) { return KAYIT[t]; }));

  function maskele(sohbet) {
    var harita = new Map(), say = { ip4: 0, ip6: 0, mac: 0, ad: 0, cihaz: 0 };
    function bul(tur, s, uret) {
      var a = s.toLowerCase(), m = harita.get(a);
      if (m === undefined) harita.set(a, m = uret(++say[tur]));
      return m;
    }
    function ip(s) {
      if (s === '0.0.0.0' || s === '::' || s === '255.255.255.255' || s === '127.0.0.1' || s === '::1' || /^(22[4-9]|23\d)\./.test(s)) return s;
      if (/^ff[0-9a-f]{2}:/i.test(s) && !/^ff02::1:ff/i.test(s)) return s;       // genel çoklu yayın; istenen düğüm adresi iz taşır
      if (ip4Mu(s)) return bul('ip4', s, function (n) { return n <= 762 ? ['192.0.2.', '198.51.100.', '203.0.113.'][Math.floor((n - 1) / 254)] + ((n - 1) % 254 + 1) : 'ip-' + n; });
      return bul('ip6', s, function (n) { return '2001:db8::' + n.toString(16); });
    }
    function mac(s) {
      if (/^(ff:ff:ff:ff:ff:ff|00:00:00:00:00:00|33:33:00:.*|01:.*)$/i.test(s)) return s;
      return bul('mac', s, function (n) { return n < 256 ? '00:00:5e:00:53:' + ONALTI[n] : 'mac-' + n; });
    }
    function ad(s) {
      if (s === '.' || BILINEN.hizmet.test(s)) return s;          // hizmet türü, kişiye ait değil
      var ek = /(?:^|\.)((?:_[^.]+\._(?:tcp|udp)\.)?local|in-addr\.arpa|ip6\.arpa)$/i.exec(s);
      if (ek && ek[1].charAt(0) === '_' && !BILINEN.hizmet.test(ek[1])) ek[1] = 'local';
      return bul('ad', s, function (n) { return 'ad-' + n + '.' + (ek ? ek[1].toLowerCase() : 'example'); });
    }
    function adres(s) {
      if (macMi(s)) return mac(s);
      if (ip4Mu(s) || ip6Mi(s)) return ip(s);
      var p = /^(.*):(\d+)$/.exec(s);
      if (p) return adres(p[1].replace(/^\[(.*)\]$/, '$1')) + ':' + p[2];
      return s ? ad(s) : s;
    }
    function metin(s) {                                                          // serbest metin: tanıdık adları ve adres biçimlerini değiştir
      return s.replace(/[0-9A-Za-z_\u00c0-\u024f][\w\u00c0-\u024f\-.:]*/g, function (x) {
        var son = /[.:]*$/.exec(x)[0], y = x.slice(0, x.length - son.length);
        if (macMi(y)) return mac(y) + son;
        if (ip4Mu(y) || ip6Mi(y)) return ip(y) + son;
        var m = harita.get(y.toLowerCase());
        return m !== undefined ? m + son : x;
      });
    }
    function cevap(s, kayit) {
      if (/^TXT: /.test(s)) return 'TXT: ' + GIZLENDI;
      var kt = /^(\S+) \(\d+ bayt\)$/.exec(s);
      if (kt && (/^TYPE\d+$/.test(kt[1]) || KAYIT_ADI.has(kt[1])) || s === 'bozuk kayıt') return s;
      var mx = /^(\d+) (\S+)$/.exec(s);
      return mx ? mx[1] + ' ' + ad(mx[2]) : adres(s);
    }
    function cihazAdi(s) { return bul('cihaz', s, function (n) { return 'Cihaz ' + n; }); }
    function bilinen(a, s) { return BILINEN[a].test(s) ? s : GIZLENDI; }
    function deger(a, d) {
      if (Array.isArray(d)) return MASKE.liste.has(a) ? d.map(function (x) { return typeof x === 'string' ? cevap(x) : GIZLENDI; }) : GIZLENDI;
      if (typeof d === 'number' || typeof d === 'boolean') return MASKE.sayi.has(a) ? d : GIZLENDI;
      if (typeof d !== 'string') return d === undefined || d === null ? d : GIZLENDI;
      if (MASKE.adres.has(a)) return adres(d);
      if (MASKE.sabit.has(a)) return metin(d);
      if (a === 'ad') return /^uuid:/i.test(d) ? 'uuid:' + GIZLENDI : /^(urn|ssdp|upnp):/i.test(d) ? bilinen('upnp', d) : adres(d);
      if (a === 'istemciAdi') return cihazAdi(d);
      if (a === 'durum' || a === 'icerikTuru') return bilinen(a, d);
      if (a === 'alpn') return d.split(', ').map(function (x) { return bilinen(a, x); }).join(', ');
      return GIZLENDI;
    }
    function al(x, izinli) {                                                     // yalnızca izin verilen alanları kopyalar
      var y = {};
      for (var a in x) if (izinli.has(a)) y[a] = x[a];
      return y;
    }
    function kisi(k) {
      var y = al(k, MASKE.kisi), ek = /^(.*?)( \(\d+\))$/.exec(k.ad), govde = ek ? ek[1] : k.ad, son = ek ? ek[2] : '';
      y.ad = k.ad;
      y.adres = k.adres && adres(k.adres);
      if (k.durum) y.durum = metin(k.durum);
      if (k.mac) y.mac = mac(k.mac);
      if (k.digerAdresler) y.digerAdresler = k.digerAdresler.map(adres);
      if (k.adKaynak === 'dhcp') y.ad = cihazAdi(govde) + son;
      else if (k.adKaynak && k.adKaynak !== 'rol' || !k.adKaynak && (ip4Mu(govde) || ip6Mi(govde) || macMi(govde) || /^[\w-]+(\.[\w-]+)+$/.test(govde))) y.ad = (govde === 'Bilinmeyen' ? govde : adres(govde)) + son;
      return y;
    }
    var kisiler = sohbet.kisiler.map(kisi), adlar = new Map(kisiler.map(function (k) { return [k.id, k.ad]; }));
    var olaylar = sohbet.olaylar.map(function (o) {
      var y = al(o, MASKE.olay), v = {};
      for (var a in o.veri) v[a] = (o.gizli && o.gizli.indexOf(a) >= 0) ? GIZLENDI : deger(a, o.veri[a]);
      y.veri = v;
      if (o.kaynak) y.kaynak = adres(o.kaynak);
      if (o.hedef) y.hedef = adres(o.hedef);
      if (o.soz) y.soz = o.soz;
      return y;
    });
    olaylar.forEach(function (o) { if (o.soz) o.soz = metin(o.soz); });
    var r = Object.assign(al(sohbet, MASKE.kok), { kisiler: kisiler, olaylar: olaylar, maskeli: true });
    if (sohbet.baslik) r.baslik = metin(sohbet.baslik);
    if (sohbet.ozet) r.ozet = metin(sohbet.ozet);
    if (sohbet.konusmalar) r.konusmalar = sohbet.konusmalar.map(function (k) { return Object.assign(al(k, MASKE.konusma), { baslik: konusmaBasligi(k, adlar) }); });
    if (sohbet.bilgi) r.bilgi = Object.assign(al(sohbet.bilgi, MASKE.bilgi), { baslangicZamani: null });
    return r;
  }

  var disa = { coz: coz, cozParcali: cozParcali, konusmaSec: konusmaSec, topla: topla, maskele: maskele, temiz: temiz, SINIRLAR: SINIRLAR };
  if (typeof module !== 'undefined' && module.exports) module.exports = disa;
  else kok.Cozucu = disa;
})(typeof window !== 'undefined' ? window : globalThis);
