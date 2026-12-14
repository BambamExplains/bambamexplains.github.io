/* Bambam Explains – Adsterra ads: one quiet banner at the bottom of each page */
(function () {
  if (window.__bbAds) return; window.__bbAds = 1;
  var HOST = "https://bauval.org";
  var BANNERS = {
    wide: { key: "99c3625c0c32f1c3a2bedb47d5c890f8", w: 728, h: 90 },
    box:  { key: "4d2f4be4a3ecf30a7250fd4e57011a7f", w: 300, h: 250 },
    thin: { key: "300c9b993c2cf73b98b89530a8af9d3f", w: 320, h: 50 }
  };
  // Simulator = paid app: smallest banner only, never the big box
  var APP = /\/simulator/.test(location.pathname);

  var css = document.createElement("style");
  css.textContent =
    ".bb-ad{clear:both;margin:28px auto 90px;padding:0 8px;text-align:center;max-width:100%;overflow:hidden;position:relative;z-index:0}" +
    ".bb-ad-res{margin:18px auto}" +
    ".bb-ad-l{font:10px/1.4 system-ui,sans-serif;opacity:.45;letter-spacing:.06em;text-transform:uppercase;margin-bottom:4px}" +
    ".bb-ad iframe{border:0;display:block;margin:0 auto;max-width:100%}";
  document.head.appendChild(css);

  function pick() {
    if (window.innerWidth >= 760) return BANNERS.wide;
    return APP ? BANNERS.thin : BANNERS.box;
  }

  function frame(b) {
    var f = document.createElement("iframe");
    f.width = b.w; f.height = b.h; f.scrolling = "no"; 
    f.title = "Advertisement";
    // Locked box: ad can run and open a new tab when the banner itself is tapped,
    // but can never redirect or take over the page.
    f.setAttribute("sandbox", "allow-scripts allow-popups allow-popups-to-escape-sandbox");
    f.setAttribute("referrerpolicy", "no-referrer-when-downgrade");
    f.src = "/adframe.html?k=" + b.key + "&w=" + b.w + "&h=" + b.h;
    return f;
  }

  function place() {
    var s = document.createElement("div");
    s.className = "bb-ad";
    s.innerHTML = '<div class="bb-ad-l">Advertisement</div>';
    s.appendChild(frame(pick()));
    var foot = document.querySelector("footer");
    if (foot && foot.parentNode) foot.parentNode.insertBefore(s, foot);
    else document.body.appendChild(s);
  }

  // Second banner: under the search results, only once a result is showing.
  // New ad when the visitor searches another team (max once every 20s).
  function results() {
    var res = document.getElementById("res");
    if (!res || APP) return;
    var s = null, last = 0;
    function show() {
      if (!res.innerHTML.trim() || Date.now() - last < 20000) return;
      if (!s) {
        s = document.createElement("div");
        s.className = "bb-ad bb-ad-res";
        s.innerHTML = '<div class="bb-ad-l">Advertisement</div>';
        res.parentNode.insertBefore(s, res.nextSibling);
      }
      var old = s.querySelector("iframe"); if (old) old.remove();
      s.appendChild(frame(pick()));
      last = Date.now();
    }
    show();
    new MutationObserver(show).observe(res, { childList: true });
  }

  function start() { place(); results(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
