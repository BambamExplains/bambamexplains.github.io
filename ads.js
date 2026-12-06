/* Bambam Explains – Adsterra ads (banner under results + native above footer) */
(function () {
  var HOST = "https://bauval.org";
  var BANNERS = {
    wide: { key: "99c3625c0c32f1c3a2bedb47d5c890f8", w: 728, h: 90 },
    box:  { key: "4d2f4be4a3ecf30a7250fd4e57011a7f", w: 300, h: 250 },
    thin: { key: "300c9b993c2cf73b98b89530a8af9d3f", w: 320, h: 50 }
  };
  var NATIVE = "a1b6cde11de1d6cbc394ad6fde4eeccd";

  var css = document.createElement("style");
  css.textContent =
    ".bb-ad{margin:18px auto;text-align:center;max-width:100%;overflow:hidden}" +
    ".bb-ad-l{font:11px/1.4 system-ui,sans-serif;opacity:.55;letter-spacing:.04em;text-transform:uppercase;margin-bottom:4px}" +
    ".bb-ad iframe{border:0;display:block;margin:0 auto;max-width:100%}";
  document.head.appendChild(css);

  function pick() { return window.innerWidth >= 760 ? BANNERS.wide : BANNERS.box; }

  function bannerFrame(b) {
    var f = document.createElement("iframe");
    f.width = b.w; f.height = b.h; f.scrolling = "no"; f.loading = "lazy";
    f.title = "Advertisement";
    f.srcdoc = "<!doctype html><html><body style='margin:0'><script>atOptions={'key':'" + b.key +
      "','format':'iframe','height':" + b.h + ",'width':" + b.w + ",'params':{}};<\/script>" +
      "<script data-cfasync='false' src='" + HOST + "/22/" + b.key + "'><\/script></body></html>";
    return f;
  }

  function slot() {
    var s = document.createElement("div");
    s.className = "bb-ad";
    s.innerHTML = '<div class="bb-ad-l">Advertisement</div>';
    return s;
  }

  var res = document.getElementById("res");
  var banner = null, last = 0;

  function renderBanner() {
    if (!banner) return;
    var old = banner.querySelector("iframe");
    if (old) old.remove();
    banner.appendChild(bannerFrame(pick()));
    last = Date.now();
  }

  // Banner: directly under the results area
  if (res && res.parentNode) {
    banner = slot();
    res.parentNode.insertBefore(banner, res.nextSibling);
    renderBanner();
    // New ad when a visitor searches another team (user action, max every 20s)
    new MutationObserver(function () {
      if (res.innerHTML.trim() && Date.now() - last > 20000) renderBanner();
    }).observe(res, { childList: true });
  }

  // Native banner: just above the footer / subscribe button
  var foot = document.querySelector(".foot") || document.querySelector("footer");
  if (foot && foot.parentNode) {
    var n = slot();
    n.innerHTML += '<div id="container-' + NATIVE + '"></div>';
    foot.parentNode.insertBefore(n, foot);
    var sc = document.createElement("script");
    sc.async = true; sc.setAttribute("data-cfasync", "false");
    sc.src = HOST + "/21/" + NATIVE;
    n.appendChild(sc);
  }
})();
