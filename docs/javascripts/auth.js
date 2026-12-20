/* Sign-in gate for the Archive: password + secret word.
   Nothing about the password is stored. Signing in unlocks an encrypted private key (lock-data.js);
   a wrong password or secret word simply fails to decrypt it. The same key opens the encrypted newspaper scans. */
(function () {
  var SCRIPT_SRC = document.currentScript && document.currentScript.src;   // used to find assets/logo.svg
  var KEY = "archive_session";
  var IDLE_MS = 3 * 60 * 1000;   // locks after 3 minutes with no activity (mouse, keys, touch, scroll) or 3 minutes away from the page
  var MIN_LOADING_MS = 1500;
  var root = document.documentElement;
  var LOCK = window.ARCHIVE_LOCK || {};
  var priv = null;
  var mem = null;   // in-memory copy of the session {k, last}, used if the browser blocks sessionStorage
  var resolveReady;
  var ready = new Promise(function (r) { resolveReady = r; });

  function fromB64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function toB64(buf) { var u = new Uint8Array(buf), s = ""; for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); }

  // Must match derive() in tools/lock.py.
  async function unwrap(password, secret) {
    var enc = new TextEncoder();
    var base = await crypto.subtle.importKey("raw", enc.encode(password + "\u0000" + secret), "PBKDF2", false, ["deriveKey"]);
    var aes = await crypto.subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", salt: fromB64(LOCK.salt), iterations: LOCK.iterations },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    return crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(LOCK.iv) }, aes, fromB64(LOCK.wrapped));   // throws if wrong
  }
  function importPrivate(pkcs8) {
    return crypto.subtle.importKey("pkcs8", pkcs8, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["decrypt"]);
  }

  // Decrypts one encrypted scan and returns a blob: URL for it.
  async function imageUrl(url) {
    await ready;
    var u = new Uint8Array(await (await fetch(url)).arrayBuffer());
    var n = LOCK.keyBytes;
    var cek = await crypto.subtle.decrypt({ name: "RSA-OAEP" }, priv, u.slice(0, n));
    var key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
    var plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.slice(n, n + 12) }, key, u.slice(n + 12));
    return URL.createObjectURL(new Blob([plain], { type: "image/webp" }));
  }
  window.ArchiveLock = { ready: ready, imageUrl: imageUrl };

  function lockNow() {
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    location.reload();
  }

  // A session is valid while the last activity was less than 3 minutes ago.
  function readSession() {
    try {
      var o = JSON.parse(sessionStorage.getItem(KEY) || "null");
      if (o && o.k && o.last && Date.now() - o.last < IDLE_MS) return o;
    } catch (e) {}
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    if (mem && Date.now() - mem.last < IDLE_MS) return mem;
    return null;
  }

  // Records activity (at most once a second) so the 3 minutes start counting again from now.
  function noteActivity() {
    var now = Date.now();
    if (!mem || now - mem.last < 1000) return;
    mem.last = now;
    try { sessionStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {}
  }

  function watchIdle() {
    ["mousemove", "mousedown", "keydown", "wheel", "scroll", "touchstart", "touchmove", "click", "pointerdown"].forEach(function (ev) {
      window.addEventListener(ev, noteActivity, { passive: true, capture: true });
    });
    function check() { if (!readSession()) lockNow(); }
    setInterval(check, 1000);                                 // no on-screen countdown; this only checks quietly
    document.addEventListener("visibilitychange", function () { if (!document.hidden) check(); });   // coming back after 3+ minutes locks
    window.addEventListener("pageshow", check);
    window.addEventListener("focus", check);
  }

  function addSignOutButton() {
    var header = document.querySelector(".md-header__inner");
    if (!header || document.getElementById("archive-signout")) return;
    var btn = document.createElement("button");
    btn.id = "archive-signout";
    btn.type = "button";
    btn.title = "Lock the archive now";
    btn.addEventListener("click", lockNow);
    header.appendChild(btn);
    btn.textContent = "\uD83D\uDD12 Lock";
    watchIdle();
    if (window.ArchiveSettings) window.ArchiveSettings.mount(header);
  }

  function showSite() {
    root.classList.add("archive-authed");
    var overlay = document.getElementById("archive-login");
    if (overlay) overlay.remove();
    addSignOutButton();
    resolveReady(true);
  }

  var STEPS = [[0, "Checking credentials..."], [0.4, "Unlocking the archive..."], [0.8, "Almost there..."]];
  function showProgress(card, done) {
    card.innerHTML =
      (SCRIPT_SRC ? '<img class="archive-login__logo" src="' + new URL("../assets/logo.svg", SCRIPT_SRC).href + '" alt="">' : '') +
      '<h1>Authorizing</h1>' +
      '<p class="archive-login__status">' + STEPS[0][1] + '</p>' +
      '<div class="archive-login__bar"><div class="archive-login__fill"></div></div>';
    var fill = card.querySelector(".archive-login__fill"), status = card.querySelector(".archive-login__status");
    var start = Date.now();
    (function tick() {
      var t = Math.min((Date.now() - start) / MIN_LOADING_MS, 1);
      fill.style.width = (t * 100) + "%";
      for (var i = STEPS.length - 1; i >= 0; i--) { if (t >= STEPS[i][0]) { status.textContent = STEPS[i][1]; break; } }
      if (t < 1) { requestAnimationFrame(tick); return; }
      status.textContent = "Unlocked! Welcome to the Slaypaper Archive.";
      setTimeout(done, 600);
    })();
  }

  function buildLogin() {
    var overlay = document.createElement("div");
    overlay.id = "archive-login";
    overlay.innerHTML =
      '<form class="archive-login__card" autocomplete="off">' +
      (SCRIPT_SRC ? '<img class="archive-login__logo" src="' + new URL("../assets/logo.svg", SCRIPT_SRC).href + '" alt="">' : '') +
      '<h1>Slaypaper Archive</h1>' +
      '<p>Enter the password and the secret word to open the archive.</p>' +
      '<label>Password<input name="password" type="password" autocomplete="current-password" required autofocus></label>' +
      '<label>Secret word<input name="secret" type="password" autocomplete="off" required></label>' +
      '<div class="archive-login__error" role="alert"></div>' +
      '<button type="submit">Sign in</button>' +
      '</form>';
    document.body.appendChild(overlay);
    var form = overlay.querySelector("form"), error = overlay.querySelector(".archive-login__error");
    var submit = form.querySelector("button[type=submit]");

    form.addEventListener("submit", async function (ev) {
      ev.preventDefault();
      error.textContent = "";
      submit.disabled = true;
      var pkcs8;
      try {
        pkcs8 = await unwrap(form.password.value, form.secret.value);
      } catch (e) {
        if (!(window.crypto && crypto.subtle)) { error.textContent = "Sign-in needs a secure (https) connection."; submit.disabled = false; return; }
        error.textContent = "Incorrect login details.";
        form.password.value = ""; form.secret.value = "";
        setTimeout(function () { submit.disabled = false; }, 1000);
        return;
      }
      priv = await importPrivate(pkcs8);
      showProgress(form, function () {
        mem = { k: toB64(pkcs8), last: Date.now() };
        try { sessionStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {}
        showSite();
      });
    });
  }

  async function start() {
    var saved = readSession();
    if (saved) {
      try { priv = await importPrivate(fromB64(saved.k)); mem = saved; noteActivity(); showSite(); return; }
      catch (e) { try { sessionStorage.removeItem(KEY); } catch (e2) {} }
    }
    buildLogin();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
