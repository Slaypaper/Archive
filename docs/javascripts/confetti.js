// Small confetti burst for pages with a .confetti-burst element (also on click). Skipped if the visitor prefers reduced motion.
(function () {
  var COLORS = ["#1a73e8", "#f5a623", "#e94f8a", "#2fa66a", "#8e5bd9", "#ffd400"];
  function burst() {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var c = document.createElement("canvas");
    c.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999";
    var w = c.width = innerWidth, h = c.height = innerHeight, g = c.getContext("2d");
    document.body.appendChild(c);
    var bits = [];
    for (var i = 0; i < 140; i++) {
      bits.push({ x: w / 2 + (Math.random() - .5) * w * .3, y: h * .25, vx: (Math.random() - .5) * 14, vy: -Math.random() * 10 - 2,
        s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .4, col: COLORS[i % COLORS.length] });
    }
    var t0 = null;
    function frame(t) {
      if (!t0) t0 = t;
      g.clearRect(0, 0, w, h);
      bits.forEach(function (b) {
        b.vy += .28; b.x += b.vx; b.y += b.vy; b.vx *= .99; b.r += b.vr;
        g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.col; g.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * .6); g.restore();
      });
      if (t - t0 < 3200) requestAnimationFrame(frame); else c.remove();
    }
    requestAnimationFrame(frame);
  }
  function init() {
    var el = document.querySelector(".confetti-burst");
    if (!el) return;
    setTimeout(burst, 300);
    el.addEventListener("click", burst);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
