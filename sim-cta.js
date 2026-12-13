/* =====================================================================
   BAMBAM EXPLAINS – big "SIMULATE YOUR OWN" button (shared by every football results page)
   Shows only once /simulator/ is live (checks the page exists), so nothing links to a dead page.
   Add to a page with: <script src="/sim-cta.js" defer></script>
   ===================================================================== */
(function () {
  const URL = "/simulator/";
  fetch(URL, { method: "HEAD", cache: "no-store" }).then(r => { if (r.ok) show(); }).catch(() => {});
  function show() {
    const css = `.simcta{display:block;text-decoration:none;margin:18px auto 22px;max-width:720px;border-radius:18px;padding:18px 18px 16px;text-align:center;
background:linear-gradient(135deg,#ffcc00,#ff9f1a);color:#111;border:3px solid #111;box-shadow:0 6px 0 #111;font-family:Inter,system-ui,sans-serif;transition:transform .08s}
.simcta:hover{transform:translateY(-2px)}.simcta:active{transform:translateY(3px);box-shadow:0 3px 0 #111}
.simcta .k{font-family:Anton,Impact,sans-serif;font-size:30px;letter-spacing:.5px;line-height:1.05;text-transform:uppercase}
.simcta .s{font-size:15px;font-weight:700;margin-top:6px}
.simcta .b{display:inline-block;margin-top:12px;background:#111;color:#ffcc00;font-weight:900;border-radius:999px;padding:10px 22px;font-size:16px}`;
    const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    const a = document.createElement("a");
    a.className = "simcta"; a.href = URL;
    a.setAttribute("data-goatcounter-click", "simulator-cta" + location.pathname.replace(/\//g, "-"));
    a.innerHTML = '<div class="k">&#9917; Simulate your own</div><div class="s">Pick your team, pick a tournament, and play it out yourself.</div><span class="b">Open the Bambam Simulator &rarr;</span>';
    const h1 = document.querySelector("h1");
    let after = h1; if (h1) { const n = h1.nextElementSibling; if (n && n.tagName === "P") after = n; }
    if (h1 && h1.closest(".sign")) after = h1.closest(".sign");
    if (after) after.after(a); else document.body.prepend(a);
  }
})();

/* load ads (bottom banner) */
(function(){if(window.__bbAdsL)return;window.__bbAdsL=1;var s=document.createElement("script");s.src="/ads.js?v=3";s.async=true;document.body.appendChild(s);})();
