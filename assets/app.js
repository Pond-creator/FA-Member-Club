/* FA Member Club — หน้าสมาชิก */
(function () {
  'use strict';
  var F = window.FA, el = F.el, esc = F.esc, show = F.show, say = F.say;

  var me = null;

  // ---------------- สลับหน้าจอ ----------------
  var SCREENS = ['scLogin', 'scSelf', 'scApp'];
  function screen(id) {
    SCREENS.forEach(function (s) { show(el(s), s === id); });
    show(el('waWho'), id === 'scApp');
    window.scrollTo(0, 0);

    // แท็บที่เลือกอยู่อาจอยู่ขวาสุดของแถบ — เลื่อให้เห็นเต็มปุ่ม ไม่งั้นโดนขอบจอตัด
    if (id === 'scApp') {
      var on = document.querySelector('.tab.is-on');
      if (on && on.scrollIntoView) {
        try { on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
      }
    }
  }

  // ---------------- กฎรหัสผ่าน ----------------
  function passProblem(p) {
    if (/\s/.test(p))              return 'รหัสผ่านห้ามมีเว้นวรรค';
    if (p.length < 8)              return 'รหัสผ่านต้องยาว 8 ตัวขึ้นไป';
    if (!/^[A-Za-z0-9]+$/.test(p)) return 'รหัสผ่านใช้ได้แค่ตัวอักษรอังกฤษและตัวเลข';
    // ไม่บังคับตัวอักษรอังกฤษ -> ใส่ตัวเลขล้วนได้ (ต้องตรงกับ checkPassRule_ ใน Code.gs)
    if (!/[0-9]/.test(p))          return 'ต้องมีตัวเลขอย่างน้อย 1 ตัว';
    return '';
  }

  function paintRules() {
    var p = el('inNew1').value;
    var pass = {
      len: p.length >= 8,
      num: /[0-9]/.test(p),
      sp:  p.length > 0 && /^[A-Za-z0-9]+$/.test(p)
    };
    el('ruleList').querySelectorAll('li').forEach(function (li) {
      li.classList.toggle('is-ok', !!pass[li.dataset.rule]);
    });
  }

  // ---------------- วาดโปรไฟล์ ----------------
  function paintAvatar(img, member, big) {
    if (member.pic) {
      img.src = member.pic;
      img.classList.remove('avatar--empty');
      img.alt = member.name;
      img.onerror = function () { img.onerror = null; fallbackAvatar(img, member, big); };
    } else {
      fallbackAvatar(img, member, big);
    }
  }
  function fallbackAvatar(img, member, big) {
    // ไม่มีรูป -> วาดตัวอักษรย่อเป็นรูปแทน (ไม่ต้องโหลดอะไรเพิ่ม)
    var size = big ? 208 : 88;
    var cv = document.createElement('canvas');
    cv.width = cv.height = size;
    var cx = cv.getContext('2d');
    cx.fillStyle = '#fdf8ec';
    cx.fillRect(0, 0, size, size);
    cx.fillStyle = '#b08d3f';
    cx.font = '600 ' + Math.round(size * 0.34) + 'px Sarabun, sans-serif';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.fillText(F.initials(member.name), size / 2, size / 2 + size * 0.02);
    img.src = cv.toDataURL('image/png');
  }

  function paintMe() {
    el('waName').textContent = me.name;
    el('waMeta').textContent = me.phone || me.old_user;
    paintAvatar(el('waPic'), me, false);

    el('meName').textContent = me.name;
    el('mePhone').textContent = me.phone ? 'เบอร์ ' + me.phone : 'ชื่อเดิม ' + me.old_user;
    paintAvatar(el('mePic'), me, true);

    // ระดับสมาชิก — ใส่ data-tier ให้ทั้งป้ายและกรอบรูป ที่เหลือ CSS จัดการสีกับประกายเอง
    var tier = me.tier || 'ทั่วไป';
    var tg = el('meTier');
    tg.textContent = tier;
    tg.setAttribute('data-tier', tier);
    el('meRing').setAttribute('data-tier', tier);

    var role = el('meRole');
    var ROLE_TH = { Admin: 'แอดมิน', Support: 'ผู้ดูแลเนื้อหา' };
    role.textContent = ROLE_TH[me.status] || 'สมาชิก';
    role.className = 'badge' + (ROLE_TH[me.status] ? '' : ' badge--ok');
    // ผู้ดูแลเนื้อหา (Support) ก็ต้องเข้าหลังบ้านได้ แต่เข้าได้แค่ ข่าวสาร + แกลลอรี่
    var staff = me.status === 'Admin' || me.status === 'Support';
    show(el('lnAdmin'), staff);
    if (staff) {
      el('lnAdmin').textContent = me.status === 'Support'
        ? 'ไปหน้าจัดการเนื้อหา' : 'ไปหน้าแอดมิน';
    }
  }

  // ---------------- ผลงานของฉัน ----------------
  var FLAT = [];       // รูปผลงานทุกใบเรียงต่อกัน ใช้เลื่อนดูซ้าย-ขวาตอนเปิดเต็มจอ
  var NEWSFLAT = [];   // รูปข่าว — แยกกองกัน จะได้เลื่อนดูอยู่ในข่าวไม่ปนกับผลงาน

  /** คีย์เรียงกิจกรรม : แปลง dd/MM/yyyy เป็นตัวเลข yyyymmdd เทียบง่าย ไม่มีวันที่ = 0 */
  function evKey(ev) {
    var m = String(ev.event_date || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? (Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1])) : 0;
  }

  /**
   * url รูปจาก Drive ตามความกว้างที่ขอ — ขอให้พอดีกับที่แสดงจริง
   * มือถือจะได้โหลดไฟล์เล็ก ส่วนคอม/จอ retina ได้ไฟล์ใหญ่ที่คมชัด
   */
  function driveImg(id, w) {
    return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w' + w;
  }

  /** srcset ให้เบราว์เซอร์เลือกขนาดเองตามความกว้างจริงบนจอ */
  function driveSrcset(id) {
    return [600, 1000, 1600, 2048]
      .map(function (w) { return driveImg(id, w) + ' ' + w + 'w'; }).join(', ');
  }

  /** ข้อความธรรมดา -> HTML : คงการขึ้นบรรทัดไว้ด้วย CSS ส่วนลิงก์ทำให้กดได้ */
  function textHtml(t) {
    return esc(String(t || '')).replace(
      /(https?:\/\/[^\s<]+)/g,
      '<a href="$1" target="_blank" rel="noopener">$1</a>'
    );
  }

  function paintNews(news) {
    var box = el('newsList');
    NEWSFLAT = [];

    if (!news || !news.length) {
      box.innerHTML = '<div class="card"><div class="empty">' +
        'ยังไม่มีข่าวสารครับ<br><span class="field-note">' +
        'เมื่อมีประกาศหรือภาพกิจกรรมใหม่ จะขึ้นที่หน้านี้</span></div></div>';
      return;
    }

    box.innerHTML = news.map(function (n) {
      // sizes ต้องตรงกับความกว้างจริงใน CSS ไม่งั้นเบราว์เซอร์เลือกไฟล์ผิดขนาด
      var one = n.pics.length === 1;
      var sz  = one ? '(min-width: 700px) 652px, calc(100vw - 32px)'
                    : '(min-width: 700px) 320px, calc(50vw - 22px)';

      var pics = n.pics.map(function (id) {
        var i = NEWSFLAT.length;
        NEWSFLAT.push({ f: { file_id: id, url: '' }, event: n.title });
        return '<button class="npic" data-zoom="' + i + '" aria-label="ดูรูปเต็มจอ">' +
          '<img src="' + esc(driveImg(id, 1000)) + '"' +
            ' srcset="' + esc(driveSrcset(id)) + '"' +
            ' sizes="' + sz + '"' +
            ' alt="' + esc(n.title) + '" loading="lazy">' +
        '</button>';
      }).join('');

      return '<article class="card news">' +
        '<div class="news__head">' +
          (n.pinned ? '<span class="news__pin">ปักหมุด</span>' : '') +
          '<h2 class="news__title">' + esc(n.title) + '</h2>' +
          (n.date ? '<div class="news__date">' + esc(n.date) + '</div>' : '') +
        '</div>' +
        // รูปอยู่บนข้อความ — เห็นภาพก่อนแล้วค่อยอ่าน เหมือนโพสต์ทั่วไป
        (pics ? '<div class="npics" data-n="' + Math.min(n.pics.length, 2) + '">' + pics + '</div>' : '') +
        (n.body ? '<div class="news__body is-clamp">' + textHtml(n.body) + '</div>' +
                  '<button class="news__more hide">ดูเพิ่มเติม</button>' : '') +
      '</article>';
    }).join('');

    box.querySelectorAll('[data-zoom]').forEach(function (b) {
      b.onclick = function () { lbOpen(Number(b.dataset.zoom), NEWSFLAT); };
    });

    clampNews();
    // ฟอนต์โหลดทีหลังทำให้ความสูงเปลี่ยน -> วัดซ้ำ ไม่งั้นปุ่มโผล่/ไม่โผล่ผิด
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(clampNews);
  }

  /** ข่าวยาวๆ ย่อไว้ 5 บรรทัดก่อน แล้วให้กดดูเต็ม — ปุ่มโผล่เฉพาะข่าวที่ยาวจริง */
  function clampNews() {
    el('newsList').querySelectorAll('.news__body').forEach(function (b) {
      var btn = b.nextElementSibling;
      if (!btn || btn.className.indexOf('news__more') < 0) return;

      var over = b.scrollHeight - b.clientHeight > 4;
      if (!over && b.classList.contains('is-clamp')) { show(btn, false); return; }
      if (btn.dataset.ready === '1') return;        // ผูกปุ่มไปแล้ว ไม่ต้องผูกซ้ำ

      btn.dataset.ready = '1';
      show(btn, true);
      btn.onclick = function () {
        var clamped = b.classList.toggle('is-clamp');
        btn.textContent = clamped ? 'ดูเพิ่มเติม' : 'ย่อลง';
      };
    });
  }

  function paintWork(events) {
    var box = el('workList');
    FLAT = [];

    if (!events || !events.length) {
      box.innerHTML = '<div class="card"><div class="empty">' +
        'ยังไม่มีประกาศนียบัตรในระบบครับ<br><span class="field-note">' +
        'เมื่อแอดมินอัปโหลดประกาศนียบัตรให้คุณ จะขึ้นที่หน้านี้</span></div></div>';
      return;
    }

    // กิจกรรมล่าสุดขึ้นก่อนเสมอ — เรียงตามวันที่จัด ถ้าไม่มีวันที่ใช้รหัสกิจกรรมแทน (EV9 ใหม่กว่า EV2)
    var sorted = events.slice().sort(function (a, b) {
      var d = evKey(b) - evKey(a);
      if (d) return d;
      return String(b.event_id).localeCompare(String(a.event_id), 'en', { numeric: true });
    });

    // รวมทุกกิจกรรมเป็นแกลเลอรีเดียว ไม่แยกการ์ด — แต่ละชิ้นมีป้ายบอกว่ามาจากกิจกรรมไหน
    var cells = [];
    sorted.forEach(function (ev, iEv) {
      ev.files.forEach(function (f) {
        var idx = FLAT.length;
        FLAT.push({ f: f, event: ev.event_name });
        cells.push(shotHtml(f, idx, ev, iEv % 6));
      });
    });

    box.innerHTML =
      '<div class="card">' +
        '<div class="event__head">' +
          '<span class="event__name">ประกาศนียบัตรทั้งหมด</span>' +
          '<span class="event__meta">' + cells.length + ' ไฟล์ จาก ' + sorted.length + ' กิจกรรม</span>' +
          '<span class="event__meta">เรียงกิจกรรมล่าสุดก่อน</span>' +
        '</div>' +
        '<div class="grid" data-n="' + Math.min(cells.length, 3) + '">' + cells.join('') + '</div>' +
      '</div>';
  }


  /** โหลดข่าว — ถ้า bootstrap แนบมาให้แล้วก็ใช้ของนั้นเลย ไม่ต้องยิงซ้ำ */
  function loadNews(preloaded) {
    if (preloaded) { paintNews(preloaded); return Promise.resolve(); }

    var box = el('newsList');
    box.innerHTML = '<div class="empty">กำลังโหลดข่าวสาร...</div>';
    return F.auth('news').then(function (r) {
      paintNews(r.news || []);
    }).catch(function (err) {
      // หลังบ้านยังไม่ได้ deploy รุ่นที่มีข่าว -> ไม่ต้องขึ้น error ให้สมาชิกงง
      if (String(err.message).indexOf('ไม่รู้จักคำสั่ง') >= 0) { paintNews([]); return; }
      box.innerHTML = '<div class="card"><div class="note note--err">' + esc(err.message) + '</div></div>';
    });
  }

  // ---------------- Folio Art Gallery ----------------
  var GALFLAT   = [];      // รูปแกลลอรี่ทุกใบเรียงต่อกัน ใช้เลื่อนดูซ้าย-ขวาตอนเปิดเต็มจอ
  var galLoaded = false;   // โหลดแล้วไม่ต้องยิงซ้ำทุกครั้งที่สลับแท็บ

  function paintGallery(list) {
    var box = el('galList');
    GALFLAT = [];

    if (!list || !list.length) {
      box.innerHTML = '<div class="card"><div class="empty">' +
        'ยังไม่มีแกลลอรี่ครับ<br><span class="field-note">' +
        'เมื่อมีงานประกวดใหม่ ภาพผลงานทั้งหมดจะมาขึ้นที่หน้านี้</span></div></div>';
      return;
    }

    // sizes ต้องตรงกับความกว้างจริงใน CSS ไม่งั้นเบราว์เซอร์เลือกไฟล์ผิดขนาด
    var sz = '(min-width: 700px) 210px, calc(50vw - 26px)';

    box.innerHTML = list.map(function (g) {
      var topics = g.topics.map(function (t) {
        var cells = t.pics.map(function (p) {
          var i = GALFLAT.length;
          GALFLAT.push({
            f: { file_id: p.file_id, url: '' },
            dl: p.dl === true,
            event: g.name + ' · ' + t.topic +
                   (p.person ? ' · ' + p.person : '') +
                   (p.caption ? '\n' + p.caption : '')
          });

          var medal = '';
          if (p.rank) {
            var mk = p.rank === 1 ? '\ud83e\udd47' : p.rank === 2 ? '\ud83e\udd48'
                   : p.rank === 3 ? '\ud83e\udd49' : '';
            medal = '<span class="gpic__rank' + (mk ? ' gpic__rank--top' : '') + '">' +
                      (mk || '#' + p.rank) + '</span>';
          }

          var cap = '';
          if (p.person || p.prize || p.caption) {
            cap = '<div class="gpic__cap">' +
              (p.prize   ? '<span class="gpic__prize">' + esc(p.prize) + '</span>' : '') +
              (p.person  ? '<span class="gpic__who">'  + esc(p.person) + '</span>' : '') +
              (p.caption ? '<p class="gpic__note">'    + esc(p.caption) + '</p>' : '') +
            '</div>';
          }

          return '<figure class="gpic">' +
            '<button class="gpic__btn" data-gzoom="' + i + '" aria-label="ดูรูปเต็มจอ">' +
              '<img src="' + esc(driveImg(p.file_id, 600)) + '"' +
                ' srcset="' + esc(driveSrcset(p.file_id)) + '"' +
                ' sizes="' + sz + '"' +
                ' alt="' + esc(p.person || t.topic) + '" loading="lazy">' +
            '</button>' + medal + cap +
          '</figure>';
        }).join('');

        return '<div class="gtopic">' +
          '<h3 class="gtopic__h">' + esc(t.topic) +
            '<span class="gtopic__n">' + t.pics.length + ' ภาพ</span>' +
          '</h3>' +
          '<div class="gpics">' + cells + '</div>' +
        '</div>';
      }).join('');

      return '<section class="card gal">' +
        '<div class="gal__head">' +
          '<h2 class="gal__title">' + esc(g.name) + '</h2>' +
          '<div class="gal__meta">' +
            (g.date ? esc(g.date) + ' · ' : '') +
            g.topics.length + ' หัวข้อ · ' + g.count + ' ภาพ' +
          '</div>' +
        '</div>' +
        (topics || '<div class="empty">ยังไม่มีภาพในแกลลอรี่นี้</div>') +
      '</section>';
    }).join('');

    box.querySelectorAll('[data-gzoom]').forEach(function (b) {
      b.onclick = function () { lbOpen(Number(b.dataset.gzoom), GALFLAT); };
    });
  }

  /** โหลดแกลลอรี่ — ยิงตอนกดเข้าแท็บครั้งแรกเท่านั้น (รูปเยอะ ไม่เอามาพ่วงตอนล็อกอิน) */
  function loadGallery(force) {
    if (galLoaded && !force) return Promise.resolve();

    var box = el('galList');
    box.innerHTML = '<div class="empty">กำลังโหลดแกลลอรี่...</div>';
    return F.auth('gallery').then(function (r) {
      galLoaded = true;
      paintGallery(r.gallery || []);
    }).catch(function (err) {
      // หลังบ้านยังไม่ได้ deploy รุ่นที่มีแกลลอรี่ -> ไม่ต้องขึ้น error ให้สมาชิกงง
      if (String(err.message).indexOf('ไม่รู้จักคำสั่ง') >= 0) { galLoaded = true; paintGallery([]); return; }
      box.innerHTML = '<div class="card"><div class="note note--err">' + esc(err.message) + '</div></div>';
    });
  }

  function loadWork() {
    var box = el('workList');
    box.innerHTML = '<div class="empty">กำลังโหลดประกาศนียบัตร...</div>';
    return F.auth('myFiles').then(function (r) {
      paintWork(r.events);
    }).catch(function (err) {
      box.innerHTML = '<div class="card"><div class="note note--err">' + esc(err.message) + '</div></div>';
    });
  }

  function shotHtml(f, idx, ev, color) {
    // รูปโหลดตรงจาก Drive ไม่ผ่านหลังบ้าน -> เร็วและไม่กินโควต้า
    var thumb = f.thumb || '';
    return '<div class="shot" data-c="' + color + '">' +
      '<div class="shot__pic">' +
        (thumb
          ? '<img loading="lazy" src="' + esc(thumb) + '" alt="" data-open="' + idx +
            '" data-big="' + esc(F.thumbUrl(f.file_id, 900)) + '">'
          : '<img alt="" src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=">') +
      '</div>' +
      '<div class="shot__ev" title="' + esc(ev.event_name) + '">' + esc(ev.event_name) +
        (ev.event_date ? ' <span class="shot__date">' + esc(ev.event_date) + '</span>' : '') +
      '</div>' +
      '<div class="shot__act">' +
        '<button type="button" class="shot__zoom" data-open="' + idx + '" aria-label="ดูเต็มจอ"></button>' +
        '<a href="' + esc(F.dlUrl(f.file_id, f.url)) + '" target="_blank" rel="noopener">บันทึก</a>' +
      '</div>' +
    '</div>';
  }

  // ---------------- ดูรูปเต็มจอ ----------------
  var lbAt = -1;

  /**
   * Drive ไม่ยอมส่งรูปย่อทุกขนาดเสมอไป (ขนาดใหญ่บางขนาดถูกปฏิเสธ)
   * จึงไล่ลองจากใหญ่ไปเล็ก ถ้าอันไหนโหลดไม่ได้ก็ขยับไปอันถัดไปเอง
   */
  // เริ่มที่ w1000 — พอมองออกชัดเจน ไม่ต้องใหญ่กว่านี้ โหลดเร็วและ Drive ยอมส่งง่ายกว่า
  function bigCandidates(f) {
    var id = f.file_id;
    if (!id) return [f.url];
    return [
      F.thumbUrl(id, 2048),
      F.thumbUrl(id, 1600),
      'https://lh3.googleusercontent.com/d/' + id + '=w2048',
      F.thumbUrl(id, 1000),
      F.thumbUrl(id, 400),
      'https://drive.google.com/uc?export=view&id=' + id
    ];
  }

  function lbLoad(list, n) {
    var img = el('lbImg');
    if (n >= list.length) {                       // ลองครบแล้วยังไม่ได้
      img.removeAttribute('src');
      el('lbNote').textContent = 'แสดงรูปตัวอย่างไม่ได้ แต่กดปุ่มบันทึกด้านล่างเพื่อโหลดไฟล์ได้ปกติ';
      show(el('lbNote'), true);
      return;
    }
    el('lbNote').textContent = 'กำลังโหลดรูป...';
    show(el('lbNote'), true);
    img.onload  = function () { show(el('lbNote'), false); };
    img.onerror = function () { lbLoad(list, n + 1); };
    img.src = list[n];
  }

  var lbList = FLAT;        // กองรูปที่กำลังเปิดดูอยู่ (ผลงาน หรือ ข่าว)

  function lbOpen(i, list) {
    if (list) lbList = list;
    if (i < 0 || i >= lbList.length) return;
    lbAt = i;
    var it = lbList[i];
    el('lbInfo').textContent = it.event + '  ·  รูปที่ ' + (i + 1) + ' จาก ' + lbList.length;

    // ปุ่มบันทึก : รูปในแกลลอรี่โหลดได้เฉพาะเจ้าของผลงานกับแอดมิน
    // รูปข่าวสารและใบประกาศของตัวเอง ไม่มีธง dl — โหลดได้เหมือนเดิม
    var canDl = (it.dl === undefined) || it.dl === true;
    show(el('lbDl'), canDl);
    if (canDl) el('lbDl').href = F.dlUrl(it.f.file_id, it.f.url);
    else       el('lbDl').removeAttribute('href');
    el('lbPrev').disabled = (i === 0);
    el('lbNext').disabled = (i === lbList.length - 1);
    show(el('lb'), true);
    hideZoom();
    document.body.style.overflow = 'hidden';
    lbLoad(bigCandidates(it.f), 0);
  }

  function lbClose() {
    show(el('lb'), false);
    var img = el('lbImg');
    img.onload = img.onerror = null;
    img.removeAttribute('src');
    document.body.style.overflow = '';
  }

  // ---------------- เมาส์ชี้ดูรูปโต (คอมเท่านั้น) ----------------
  var canHover = window.matchMedia && window.matchMedia('(hover: hover)').matches;

  function showZoom(src) {
    var z = el('zoom');
    z.querySelector('img').src = src;
    show(z, true);
  }
  function hideZoom() { show(el('zoom'), false); }

  function moveZoom(e) {
    var z = el('zoom');
    if (z.classList.contains('hide')) return;
    var w = z.offsetWidth || 316, h = z.offsetHeight || 316;
    var x = e.clientX + 18, y = e.clientY - h / 2;
    // ถ้าล้นขวา ให้ไปอยู่ซ้ายของเมาส์ แล้วบีบให้อยู่ในจอเสมอ (หน้าต่างแคบก็ไม่หลุด)
    if (x + w > window.innerWidth - 8) x = e.clientX - w - 18;
    x = Math.max(8, Math.min(x, window.innerWidth - w - 8));
    y = Math.max(8, Math.min(y, window.innerHeight - h - 8));
    z.style.left = x + 'px';
    z.style.top  = y + 'px';
  }

  // ---------------- เข้าสู่ระบบ ----------------
  function doLogin() {
    var user = el('inUser').value.replace(/[^0-9]/g, '');
    var pass = el('inPass').value;
    say(el('msLogin'), '', '');
    if (!user || !pass) { say(el('msLogin'), 'err', 'กรอกให้ครบทั้ง 2 ช่องก่อนนะครับ'); return; }

    F.busy(true, ['กำลังตรวจสอบ...', 'เกือบเสร็จแล้ว...']);
    F.call('login', { user: user, pass: pass }).then(function (r) {
      F.setToken(r.token);
      me = r.member;
      el('inPass').value = '';
      paintMe(); screen('scApp'); loadNews(); loadWork();
    }).catch(function (err) {
      say(el('msLogin'), 'err', err.message);
    }).then(function () { F.busy(false); });
  }

  // ---------------- ตั้งรหัสผ่านเอง (ไม่ต้อง login ก่อน) ----------------
  // ใช้ได้เฉพาะบัญชีที่แอดมินเปิดสิทธิ์ไว้ ตั้งเสร็จระบบปิดสิทธิ์ทันที
  function goSelf(on) {
    screen(on ? 'scSelf' : 'scLogin');
    if (on) {
      ['inSelfPhone', 'inNew1', 'inNew2'].forEach(function (i) { el(i).value = ''; });
      say(el('msSelf'), '', '');
      paintRules();
      el('inSelfPhone').focus();
    } else {
      say(el('msLogin'), '', '');
    }
  }

  function doSelfSetup() {
    var phone = el('inSelfPhone').value.replace(/[^0-9]/g, '');
    var p1 = el('inNew1').value, p2 = el('inNew2').value;
    say(el('msSelf'), '', '');

    if (!/^0[0-9]{9}$/.test(phone)) { say(el('msSelf'), 'err', 'เบอร์โทรต้องเป็นเลข 10 หลัก เริ่มด้วย 0'); return; }
    var bad = passProblem(p1);
    if (bad)       { say(el('msSelf'), 'err', bad); return; }
    if (p1 !== p2) { say(el('msSelf'), 'err', 'รหัสผ่าน 2 ช่องไม่เหมือนกัน'); return; }

    F.busy(true, ['กำลังบันทึก...']);
    F.call('selfSetup', { phone: phone, password: p1 }).then(function (r) {
      F.setToken(r.token);
      me = r.member;
      ['inSelfPhone', 'inNew1', 'inNew2'].forEach(function (i) { el(i).value = ''; });
      paintMe(); screen('scApp'); loadNews(); loadWork();
    }).catch(function (err) {
      say(el('msSelf'), 'err', err.message);
    }).then(function () { F.busy(false); });
  }

  // ---------------- ป็อบอัพเปลี่ยนรหัส ----------------
  function openPass(on) {
    show(el('mdPass'), on);
    if (on) {
      ['inOld', 'inCh1', 'inCh2'].forEach(function (i) { el(i).value = ''; });
      say(el('msPass'), '', '');
      say(el('msChange'), '', '');
      el('inOld').focus();
    }
  }

  function doChange() {
    var old = el('inOld').value, p1 = el('inCh1').value, p2 = el('inCh2').value;
    say(el('msPass'), '', '');
    if (!old)      { say(el('msPass'), 'err', 'กรอกรหัสผ่านเดิมก่อนนะครับ'); return; }
    var bad = passProblem(p1);
    if (bad)       { say(el('msPass'), 'err', bad); return; }
    if (p1 !== p2) { say(el('msPass'), 'err', 'รหัสผ่านใหม่ 2 ช่องไม่เหมือนกัน'); return; }

    F.busy(true, ['กำลังบันทึก...']);
    F.auth('changePassword', { oldPassword: old, newPassword: p1 }).then(function (r) {
      // หลังบ้านผูกเซสชันไว้กับรหัสปัจจุบัน พอเปลี่ยนรหัสต้องรับบัตรผ่านใบใหม่มาเก็บ
      // ไม่งั้นเครื่องตัวเองจะโดนเตะออกทันทีที่กดบันทึก
      if (r.token) F.setToken(r.token);
      openPass(false);
      say(el('msChange'), 'ok', r.msg);
    }).catch(function (err) {
      say(el('msPass'), 'err', err.message);
    }).then(function () { F.busy(false); });
  }

  // ---------------- เปลี่ยนรูปโปรไฟล์ ----------------
  function doPic(file) {
    say(el('msPic'), '', '');
    F.busy(true, ['กำลังย่อรูป...', 'กำลังอัปโหลด...', 'ใกล้เสร็จแล้ว...']);
    F.shrink(file, 800).then(function (img) {
      return F.auth('uploadProfile', img);
    }).then(function (r) {
      me.pic = r.pic; me.pic_id = r.pic_id;
      paintMe();
      say(el('msPic'), 'ok', r.msg);
    }).catch(function (err) {
      say(el('msPic'), 'err', err.message);
    }).then(function () {
      F.busy(false);
      el('filePic').value = '';
    });
  }

  // ---------------- ผูกปุ่ม ----------------
  function bind() {
    el('btLogin').onclick     = doLogin;
    el('btSelf').onclick      = doSelfSetup;
    el('btGoSelf').onclick    = function () { goSelf(true); };
    el('btBackLogin').onclick = function () { goSelf(false); };
    el('btChange').onclick    = doChange;

    el('inPass').onkeydown = function (e) { if (e.key === 'Enter') doLogin(); };
    el('inUser').onkeydown = function (e) { if (e.key === 'Enter') el('inPass').focus(); };
    el('inNew1').oninput   = paintRules;
    el('inNew2').onkeydown = function (e) { if (e.key === 'Enter') doSelfSetup(); };

    ['inUser', 'inSelfPhone'].forEach(function (id) {
      el(id).oninput = function () {
        this.value = this.value.replace(/[^0-9]/g, '').substring(0, 10);
      };
    });

    el('btPickPic').onclick = function () { el('filePic').click(); };
    el('filePic').onchange  = function () { if (this.files[0]) doPic(this.files[0]); };

    // ---- รูปผลงาน: กดดูเต็มจอ / เมาส์ชี้พรีวิว ----
    var list = el('workList');
    list.addEventListener('click', function (e) {
      var t = e.target.closest('[data-open]');
      if (t) lbOpen(Number(t.dataset.open), FLAT);
    });
    if (canHover) {
      list.addEventListener('mouseover', function (e) {
        var img = e.target.closest('img[data-big]');
        if (img) { showZoom(img.dataset.big); moveZoom(e); }
      });
      list.addEventListener('mousemove', moveZoom);
      list.addEventListener('mouseout', function (e) {
        if (e.target.closest('img[data-big]')) hideZoom();
      });
      window.addEventListener('scroll', hideZoom, { passive: true });
    }

    el('lbX').onclick    = lbClose;
    el('lbPrev').onclick = function () { lbOpen(lbAt - 1); };
    el('lbNext').onclick = function () { lbOpen(lbAt + 1); };
    el('lb').onclick     = function (e) {
      if (e.target === el('lb') || e.target.classList.contains('lb__stage')) lbClose();
    };
    document.addEventListener('keydown', function (e) {
      if (el('lb').classList.contains('hide')) return;
      if (e.key === 'Escape')     lbClose();
      if (e.key === 'ArrowLeft')  lbOpen(lbAt - 1);
      if (e.key === 'ArrowRight') lbOpen(lbAt + 1);
    });

    el('btOpenPass').onclick  = function () { openPass(true); };
    el('btClosePass').onclick = function () { openPass(false); };
    el('inCh2').onkeydown     = function (e) { if (e.key === 'Enter') doChange(); };
    el('mdPass').onclick      = function (e) { if (e.target === el('mdPass')) openPass(false); };
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !el('mdPass').classList.contains('hide')) openPass(false);
    });

    el('btOut').onclick = function () {
      F.setToken('');
      me = null;
      galLoaded = false;              // คนถัดไปที่ล็อกอินจะได้ของใหม่ ไม่ใช่ของค้างจอ
      el('inUser').value = ''; el('inPass').value = '';
      screen('scLogin');
    };

    document.querySelectorAll('.tab').forEach(function (t) {
      t.onclick = function () {
        document.querySelectorAll('.tab').forEach(function (x) { x.classList.remove('is-on'); });
        t.classList.add('is-on');
        // วนทุกแท็บ ไม่เขียนทีละอัน -> เพิ่มแท็บใหม่แล้วไม่ลืมแก้ตรงนี้อีก
        ['paneNews', 'paneGal', 'paneWork', 'paneMe'].forEach(function (p) {
          show(el(p), p === t.dataset.pane);
        });
        if (t.dataset.pane === 'paneGal') loadGallery();   // โหลดตอนกดดูจริงเท่านั้น
        window.scrollTo(0, 0);
      };
    });
  }

  // ---------------- ติดตั้งเป็นแอป (PWA) ----------------
  var deferredPrompt = null;

  function isStandalone() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
           window.navigator.standalone === true;
  }
  function isIos() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
           (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function isSafari() {
    var ua = navigator.userAgent;
    return /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|Line|FBAN|FBAV/.test(ua);
  }
  function dismissed() {
    try { return localStorage.getItem('fa_ins_off') === '1'; } catch (e) { return false; }
  }

  function setupInstall() {
    // ลงทะเบียน service worker (ต้องมีเพื่อให้ติดตั้งได้ และเปิดครั้งต่อไปไวขึ้น)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(function () { /* ไม่ได้ก็ไม่เป็นไร */ });
    }

    // ติดตั้งอยู่แล้ว หรือกดปิดไปแล้ว -> ไม่ต้องกวน
    if (isStandalone() || dismissed()) return;

    // Android / Chrome : เบราว์เซอร์จะบอกเองว่าติดตั้งได้
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredPrompt = e;
      show(el('insBar'), true);
    });

    // iOS : Apple ไม่ยอมให้เว็บเด้งปุ่มติดตั้ง -> แนะนำขั้นตอนให้แทน
    if (isIos() && isSafari()) {
      setTimeout(function () { show(el('insBar'), true); }, 1200);
    }

    window.addEventListener('appinstalled', function () {
      show(el('insBar'), false);
      deferredPrompt = null;
    });
  }

  function doInstall() {
    if (deferredPrompt) {                 // เบราว์เซอร์เสนอติดตั้งได้ -> เด้งของจริงเลย
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function () {
        deferredPrompt = null;
        show(el('insBar'), false);
      });
      return;
    }
    openInstallHelp();                    // ไม่เสนอ -> สอนวิธีทำเองตามเครื่อง
  }

  // ---------------- สอนติดตั้งตามเครื่องที่ใช้ ----------------
  function isAndroid() { return /Android/i.test(navigator.userAgent); }
  function isEdge()    { return /Edg\//.test(navigator.userAgent); }
  function isFirefox() { return /Firefox|FxiOS/i.test(navigator.userAgent); }
  function isChromium(){ return /Chrome|CriOS|Chromium/i.test(navigator.userAgent); }
  function inApp()     { return /Line|FBAN|FBAV|Instagram|Messenger/i.test(navigator.userAgent); }

  function openInstallHelp() {
    var title = 'ติดตั้งเป็นแอป';
    var lead  = 'ทำครั้งเดียว แล้วจะมีไอคอนอยู่บนหน้าจอเหมือนแอปทั่วไป เปิดได้เร็วกว่าและไม่ต้องพิมพ์ลิงก์';
    var steps = [];
    var note  = '';
    var copy  = false;          // โชว์ปุ่มคัดลอกลิงก์ไหม (เคสที่ต้องเอาลิงก์ไปเปิดที่อื่น)

    if (isStandalone()) {
      title = 'ติดตั้งเรียบร้อยแล้ว';
      lead  = 'ตอนนี้คุณกำลังเปิดจากแอปที่ติดตั้งไว้อยู่แล้วครับ ไม่ต้องทำอะไรเพิ่ม';

    } else if (inApp()) {
      title = 'เปิดในเบราว์เซอร์ก่อน';
      lead  = 'ตอนนี้กำลังเปิดอยู่ในแอปอื่น (เช่น LINE หรือ Facebook) ซึ่งติดตั้งไม่ได้';
      // ตำแหน่งปุ่มเมนูของ LINE ไม่เหมือนกันทุกเครื่อง — Android อยู่แถบล่างขวา iOS มักอยู่ขวาบน
      steps = ['กดปุ่ม <b>⋮</b> (จุด 3 จุด) ที่<b>แถบล่างขวา</b> หรือ <b>⋯</b> มุมขวาบน',
               'เลือก <b>เปิดในเบราว์เซอร์</b> (Open in browser / เปิดด้วยเบราว์เซอร์อื่น)',
               'แล้วกดปุ่ม <b>ติดตั้งเป็นแอป</b> ในหน้าโปรไฟล์อีกครั้ง'];
      note  = 'ไม่อยากหาเมนู? กดปุ่มข้างล่างคัดลอกลิงก์ แล้วเปิด Chrome เองแล้ววางได้เลย';
      copy  = true;

    } else if (isIos()) {
      if (!isSafari()) {
        title = 'เปิดด้วย Safari ก่อน';
        lead  = 'บน iPhone/iPad ติดตั้งได้จาก Safari เท่านั้น (ข้อกำหนดของ Apple)';
        steps = ['กดปุ่ม <b>คัดลอกลิงก์</b> ข้างล่าง', 'เปิดแอป <b>Safari</b> แล้ววางลิงก์',
                 'กดปุ่ม <b>ติดตั้งเป็นแอป</b> ในหน้าโปรไฟล์อีกครั้ง'];
        copy  = true;
      } else {
        title = 'ติดตั้งบน iPhone / iPad';
        steps = ['กดปุ่ม <b>แชร์</b> ด้านล่างของ Safari (รูปสี่เหลี่ยมมีลูกศรชี้ขึ้น)',
                 'เลื่อนหาแล้วกด <b>เพิ่มไปที่หน้าจอโฮม</b> (Add to Home Screen)',
                 'กด <b>เพิ่ม</b> มุมขวาบน',
                 'เสร็จแล้ว จะเห็นไอคอน <b>FA Member</b> บนหน้าจอ กดเปิดใช้ได้เลย'];
      }

    } else if (isAndroid()) {
      title = 'ติดตั้งบน Android';
      steps = ['กดปุ่มเมนู <b>⋮</b> มุมขวาบนของ Chrome',
               'กด <b>ติดตั้งแอป</b> หรือ <b>เพิ่มลงในหน้าจอหลัก</b>',
               'กด <b>ติดตั้ง</b> ยืนยัน'];
      note  = 'ถ้าหาเมนูไม่เจอ ลองใช้ <b>Chrome</b> เปิดหน้านี้นะครับ';

    } else if (isEdge()) {
      title = 'ติดตั้งบนคอม (Edge)';
      steps = ['กดเมนู <b>⋯</b> มุมขวาบน', 'เลือก <b>แอป</b>', 'กด <b>ติดตั้งไซต์นี้เป็นแอป</b>'];

    } else if (isFirefox()) {
      title = 'เบราว์เซอร์นี้ติดตั้งไม่ได้';
      lead  = 'Firefox บนคอมยังไม่รองรับการติดตั้งเว็บเป็นแอปครับ';
      steps = ['ใช้งานผ่านหน้าเว็บได้ตามปกติ ไม่ต้องติดตั้งก็ใช้ได้ครบทุกอย่าง',
               'ถ้าอยากได้ไอคอนบนหน้าจอ ให้เปิดด้วย <b>Chrome</b> หรือ <b>Edge</b> แทน'];

    } else if (isChromium()) {
      title = 'ติดตั้งบนคอม (Chrome)';
      steps = ['มองที่ช่องที่อยู่เว็บด้านบน ขวาสุด จะมี <b>ไอคอนจอมีลูกศรลง</b> กดได้เลย',
               'ถ้าไม่เห็นไอคอน ให้กดเมนู <b>⋮</b> → <b>แคสต์ บันทึก และแชร์</b> → <b>ติดตั้งหน้านี้เป็นแอป</b>'];
      note  = 'บางครั้ง Chrome จะเสนอให้ติดตั้งเองหลังใช้งานไปสักพักครับ';

    } else {
      title = 'ติดตั้งเป็นแอป';
      lead  = 'เบราว์เซอร์ที่ใช้อยู่อาจไม่รองรับการติดตั้ง แต่ใช้งานผ่านหน้าเว็บได้ครบทุกอย่างครับ';
      steps = ['บนมือถือ Android ให้ใช้ <b>Chrome</b>', 'บน iPhone ให้ใช้ <b>Safari</b>'];
    }

    el('insTitle').textContent = title;
    el('insLead').textContent  = lead;
    el('insSteps').innerHTML   = steps.map(function (t) { return '<li>' + t + '</li>'; }).join('');
    show(el('insSteps'), steps.length > 0);
    el('insNote').innerHTML = note;
    show(el('insNote'), !!note);
    show(el('insCopyRow'), copy);
    el('insCopy').textContent = 'คัดลอกลิงก์หน้านี้';
    show(el('mdIos'), true);
  }

  /** คัดลอกลิงก์หน้านี้ — ตัดพารามิเตอร์ท้าย URL ออก จะได้ลิงก์สะอาด */
  function copyAppLink() {
    var url = location.origin + location.pathname;
    var btn = el('insCopy');
    var ok  = function () {
      btn.textContent = 'คัดลอกแล้ว ✓';
      setTimeout(function () { btn.textContent = 'คัดลอกลิงก์หน้านี้'; }, 2000);
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(ok, manual);
    } else { manual(); }

    function manual() {
      var ta = document.createElement('textarea');
      ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); ok(); }
      catch (e) { btn.textContent = url; }     // คัดลอกไม่ได้ -> โชว์ลิงก์ให้ลากคัดลอกเอง
      document.body.removeChild(ta);
    }
  }

  function bindInstall() {
    el('btInstall').onclick = doInstall;
    el('insClose').onclick  = function () {
      show(el('insBar'), false);
      try { localStorage.setItem('fa_ins_off', '1'); } catch (e) {}
    };
    el('iosClose').onclick = function () { show(el('mdIos'), false); };
    el('btHowInstall').onclick = doInstall;      // ปุ่มถาวรในหน้าโปรไฟล์
    el('insCopy').onclick = copyAppLink;
    el('mdIos').onclick    = function (e) { if (e.target === el('mdIos')) show(el('mdIos'), false); };
  }

  // ---------------- เริ่มทำงาน ----------------
  function start() {
    bind();
    bindInstall();
    setupInstall();
    if (!F.getToken()) { screen('scLogin'); return; }

    // มี token อยู่แล้ว -> เข้าใช้งานต่อได้เลยไม่ต้อง login ซ้ำ
    // ใช้ bootstrap เพื่อขอข้อมูลตัวเอง + รายการผลงาน ในรอบเดียว
    F.busy(true, ['กำลังเข้าสู่ระบบ...', 'กำลังโหลดประกาศนียบัตร...']);
    F.auth('bootstrap').catch(function (err) {
      // ถ้าหลังบ้านยังไม่ได้ deploy รุ่นใหม่ ให้ถอยไปใช้วิธีเดิม 2 รอบ ไม่ให้เว็บพัง
      if (String(err.message).indexOf('ไม่รู้จักคำสั่ง') < 0) throw err;
      return F.auth('me').then(function (m) {
        if (m.member.must !== 'FALSE') return m;
        return F.auth('myFiles').then(function (w) {
          return { member: m.member, events: w.events };
        });
      });
    }).then(function (r) {
      me = r.member;
      // must = TRUE/RESET แปลว่าแอดมินเปิดสิทธิ์ให้ตั้งรหัสใหม่ -> token เดิมใช้ต่อไม่ได้
      if (me.must === 'TRUE' || me.must === 'RESET') { F.setToken(''); goSelf(true); }
      else { paintMe(); screen('scApp'); loadNews(r.news); paintWork(r.events || []); }
    }).catch(function () {
      F.setToken('');
      screen('scLogin');
    }).then(function () { F.busy(false); });
  }

  document.addEventListener('DOMContentLoaded', start);
})();
