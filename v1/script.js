/* ============================================================
   Portofolio pribadi — perilaku halaman
   ============================================================ */

(function () {
  'use strict';

  /* ---------- Tahun di footer ---------- */
  var tahun = document.getElementById('tahun');
  if (tahun) {
    tahun.textContent = new Date().getFullYear();
  }

  /* ---------- Tema terang / gelap ---------- */
  var root = document.documentElement;
  var tombol = document.querySelector('.theme-toggle');
  var meta = document.querySelector('meta[name="theme-color"]');

  function terapkan(tema) {
    root.setAttribute('data-theme', tema);
    if (meta) {
      meta.setAttribute('content', tema === 'dark' ? '#12110e' : '#f7f5f1');
    }
    if (tombol) {
      tombol.setAttribute(
        'aria-label',
        tema === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'
      );
    }
  }

  if (tombol) {
    tombol.addEventListener('click', function () {
      var baru = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      terapkan(baru);
      try {
        localStorage.setItem('tema', baru === 'dark' ? 'gelap' : 'terang');
      } catch (e) {}
    });
  }

  /* ---------- Garis bawah header saat digulir ---------- */
  var header = document.querySelector('.site-header');
  if (header) {
    var cekGulir = function () {
      header.classList.toggle('is-stuck', window.scrollY > 8);
    };
    cekGulir();
    window.addEventListener('scroll', cekGulir, { passive: true });
  }

  /* ---------- Animasi masuk saat bagian terlihat ---------- */
  var elemen = document.querySelectorAll('.reveal');

  if ('IntersectionObserver' in window) {
    var pengamat = new IntersectionObserver(
      function (entri) {
        entri.forEach(function (e) {
          if (e.isIntersecting) {
            e.target.classList.add('is-visible');
            pengamat.unobserve(e.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );

    elemen.forEach(function (el) {
      pengamat.observe(el);
    });
  } else {
    elemen.forEach(function (el) {
      el.classList.add('is-visible');
    });
  }
})();
