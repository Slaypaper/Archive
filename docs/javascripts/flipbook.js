// Flipbook viewer for newspapers: realistic page flip (StPageFlip), arrows, keyboard, zoom, fullscreen.
(function () {
  var PAGE_W = 750, PAGE_H = 1002;   // matches the scanned page shape (1500 x 2005)

  // Pages are encrypted scans (.enc). They are decrypted in the browser after sign-in into blob: URLs.
  function build(host) {
    var srcs = (host.getAttribute("data-pages") || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean);
    if (!srcs.length || !window.St || !window.ArchiveLock) return;
    host.innerHTML = '<p class="fb__loading">Unlocking the newspaper...</p>';
    Promise.all(srcs.map(function (s) { return window.ArchiveLock.imageUrl(new URL(s, location.href).href); }))
      .then(function (urls) { render(host, srcs, urls); })
      .catch(function () { host.innerHTML = '<p class="fb__loading">Could not open this newspaper. Try signing in again.</p>'; });
  }

  function render(host, srcs, urls) {
    var title = host.getAttribute("data-title") || "Newspaper";

    host.innerHTML =
      '<div class="fb__stage">' +
        '<button type="button" class="fb__arrow fb__arrow--prev" aria-label="Previous page">&#10094;</button>' +
        '<div class="fb__book"><div class="fb__pages"></div></div>' +
        '<button type="button" class="fb__arrow fb__arrow--next" aria-label="Next page">&#10095;</button>' +
      '</div>' +
      '<div class="fb__bar">' +
        '<button type="button" class="fb__btn fb__first">&#10094;&#10094; First</button>' +
        '<span class="fb__count" aria-live="polite"></span>' +
        '<button type="button" class="fb__btn fb__zoom">Zoom</button>' +
        '<button type="button" class="fb__btn fb__full">Fullscreen</button>' +
      '</div>';

    var pagesEl = host.querySelector(".fb__pages");
    var count = host.querySelector(".fb__count");
    var prev = host.querySelector(".fb__arrow--prev");
    var next = host.querySelector(".fb__arrow--next");

    // One big page at a time (easier to read handwriting): a minimum page width just over half the
    // available width keeps the viewer in single-page mode at every screen size.
    // Keep the whole page on screen: its height may not exceed the window height (minus the buttons).
    var maxW = Math.max(380, Math.min(1000, Math.floor((window.innerHeight - 290) * PAGE_W / PAGE_H)));
    host.style.maxWidth = (maxW + 28 + 2 * 56) + "px";
    var avail = Math.max(200, pagesEl.clientWidth || 600);
    var minW = Math.floor(avail / 2) + 1;
    var flip = new St.PageFlip(pagesEl, {
      width: PAGE_W, height: PAGE_H, size: "stretch",
      minWidth: minW, maxWidth: Math.max(maxW, minW), minHeight: Math.round(minW * PAGE_H / PAGE_W), maxHeight: 1400,
      showCover: true, usePortrait: true, drawShadow: true, maxShadowOpacity: 0.45,
      flippingTime: 800, mobileScrollSupport: false, swipeDistance: 20, showPageCorners: true
    });
    var imgs = urls.map(function (u, i) {
      var img = new Image(); img.src = u; img.alt = title + ", page " + (i + 1);
      img.draggable = false; img.className = "fb__img"; return img;
    });
    flip.loadFromImages(urls);

    function cur() { return flip.getCurrentPageIndex(); }
    function update() {
      var i = cur(), n = srcs.length;
      count.textContent = "Page " + (i + 1) + " of " + n;
      prev.disabled = i <= 0;
      next.disabled = i >= n - 1;
    }
    flip.on("flip", update);
    flip.on("init", update);
    update();

    prev.addEventListener("click", function () { flip.flipPrev("top"); });
    next.addEventListener("click", function () { flip.flipNext("top"); });
    host.querySelector(".fb__first").addEventListener("click", function () { flip.flip(0, "top"); });
    host.tabIndex = 0;
    host.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { flip.flipNext("top"); e.preventDefault(); }
      if (e.key === "ArrowLeft") { flip.flipPrev("top"); e.preventDefault(); }
    });

    host.querySelector(".fb__full").addEventListener("click", function () {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (host.requestFullscreen) host.requestFullscreen();
    });

    // Zoom: shows the current page large in a scrollable window; click the page to toggle fit / big.
    host.querySelector(".fb__zoom").addEventListener("click", function () {
      var i = cur();
      var ov = document.createElement("div");
      ov.className = "fb__zoomwin";
      ov.innerHTML =
        '<div class="fb__zoombar">' +
          '<button type="button" class="fb__btn fb__zprev">&#10094; Prev</button>' +
          '<span class="fb__zcount"></span>' +
          '<button type="button" class="fb__btn fb__znext">Next &#10095;</button>' +
          '<button type="button" class="fb__btn fb__zbig">Bigger</button>' +
          '<button type="button" class="fb__btn fb__zclose">Close</button>' +
        '</div>' +
        '<div class="fb__zoomscroll"><img class="fb__zoomimg" alt=""></div>';
      (document.fullscreenElement || document.body).appendChild(ov);
      var im = ov.querySelector(".fb__zoomimg"), zc = ov.querySelector(".fb__zcount");
      var big = false;
      function show() {
        im.src = urls[i]; im.alt = title + ", page " + (i + 1);
        zc.textContent = "Page " + (i + 1) + " of " + srcs.length;
        ov.querySelector(".fb__zprev").disabled = i <= 0;
        ov.querySelector(".fb__znext").disabled = i >= srcs.length - 1;
      }
      function setBig(b) { big = b; im.classList.toggle("fb__zoomimg--big", big); ov.querySelector(".fb__zbig").textContent = big ? "Fit" : "Bigger"; }
      function close() { document.removeEventListener("keydown", onKey, true); ov.remove(); flip.turnToPage(i); update(); }
      function onKey(e) {
        if (e.key === "Escape") { close(); e.stopPropagation(); }
        if (e.key === "ArrowRight" && i < srcs.length - 1) { i++; show(); }
        if (e.key === "ArrowLeft" && i > 0) { i--; show(); }
      }
      document.addEventListener("keydown", onKey, true);
      ov.querySelector(".fb__zprev").addEventListener("click", function () { if (i > 0) { i--; show(); } });
      ov.querySelector(".fb__znext").addEventListener("click", function () { if (i < srcs.length - 1) { i++; show(); } });
      ov.querySelector(".fb__zbig").addEventListener("click", function () { setBig(!big); });
      ov.querySelector(".fb__zclose").addEventListener("click", close);
      im.addEventListener("click", function () { setBig(!big); });
      show();
    });
  }

  function init() { Array.prototype.forEach.call(document.querySelectorAll(".flipbook"), build); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
