/* =====================================================================
   BAMBAM EXPLAINS – "WATCH NEXT" LINKS (shared by every page on the site)
   ---------------------------------------------------------------------
   HOW TO UPDATE WHEN A NEW VIDEO GOES UP (standing rule from Benson):
   1. Add the video to VIDEOS below (id = the YouTube video ID).
   2. If it is about specific clubs, add each club to CLUBS, spelled
      exactly as on the knockout page (e.g. "Arsenal", "Real Madrid").
   3. If it is about specific countries, add them to COUNTRIES.
   4. Upload this file to the repo root. Every page picks it up.
   Clubs/countries without their own video fall back to DEFAULT.
   Clicks are counted in GoatCounter as watch/<videoId>/<club or country>.
   ===================================================================== */

const VIDEOS = {
  "rMPmBRF13v4": "What If Every Club in the World Played in the Champions League?",
  "5OfVLTI4KKo": "We Simulated the Champions League 20,000 Times. Here's Who Wins",
  "TtiUK9gZ10g": "What If Only Countries That Never Won Played the World Cup?",
  "nCQL97bCn20": "Invincibles vs Today's Arsenal: Who Wins?",
  "8LPKx5SnDMM": "What If Every Country Was in the World Cup?",
  "wqo_PasQi2Q": "What If Every Continent Sent ONE Team to the World Cup?",
  "BvINHwFqI3I": "Who Wins the World Cup If Everyone Plays for the Country They Were Born In?",
  "pkrpRkPZQuQ": "4,096 Clubs. One Knockout. Who Wins?",
  "cASqCc4-UdQ": "We Released One Zombie in Every Country. Only One Survives",
  "R3HP4xPSYyE": "Would a United Kingdom Team Win the World Cup?",
  "L5PImpvRJ1A": "Could Morocco Become the First African World Champions?",
  "scUvZ8xiLMI": "Israel Qualified for the World Cup Without Playing a Single Match",
  "gU_opAsZBww": "Could Vatican City Win the World Cup?"
};

/* club name -> [videoId, line shown to the viewer]  (newest first) */
const CLUBS = {
  "Union Saint-Gilloise": ["rMPmBRF13v4", "See how Union Saint-Gilloise did in the Global Champions League"],
  "Manchester United": ["rMPmBRF13v4", "See how Manchester United did in the Global Champions League"],
  "Bayern Munich": ["rMPmBRF13v4", "Bayern won all 8 games and still went out. Watch how"],
  "Liverpool": ["rMPmBRF13v4", "See how Liverpool did in the Global Champions League"],
  "Charlotte": ["rMPmBRF13v4", "See how Charlotte did in the Global Champions League"],
  "Kashiwa Reysol": ["rMPmBRF13v4", "Kashiwa Reysol finished 1st of 4,096. Watch what happened next"],
  "Hardrock": ["rMPmBRF13v4", "See how Hardrock did in the Global Champions League"],
  "Real Madrid": ["rMPmBRF13v4", "See how Real Madrid did in the Global Champions League"],
  "Manchester City": ["rMPmBRF13v4", "See how Manchester City did in the Global Champions League"],
  "Barcelona": ["rMPmBRF13v4", "See how Barcelona did in the Global Champions League"],
  "Arsenal": ["nCQL97bCn20", "Watch the Invincibles take on today's Arsenal"],
  // "Arsenal": ["VIDEO_ID", "Watch Arsenal take on England"],
};

/* country name -> [videoId, line shown to the viewer] */
const COUNTRIES = {
  "England": ["R3HP4xPSYyE", "Would a United Kingdom team win the World Cup?"],
  "Scotland": ["R3HP4xPSYyE", "Would a United Kingdom team win the World Cup?"],
  "Wales": ["R3HP4xPSYyE", "Would a United Kingdom team win the World Cup?"],
  "Northern Ireland": ["R3HP4xPSYyE", "Would a United Kingdom team win the World Cup?"],
  "United Kingdom": ["R3HP4xPSYyE", "Would a United Kingdom team win the World Cup?"],
  "Morocco": ["L5PImpvRJ1A", "Could Morocco become the first African world champions?"],
  "Israel": ["scUvZ8xiLMI", "How Israel qualified without playing a match"],
  "Vatican City": ["gU_opAsZBww", "Could Vatican City win the World Cup?"]
};

/* fallback for everyone else */
const DEFAULT = ["8LPKx5SnDMM", c => `See how ${c} did when every country entered the World Cup`];

/* extra "more videos" links per page (the page's own video is never shown) */
const MORE = ["rMPmBRF13v4", "TtiUK9gZ10g", "pkrpRkPZQuQ", "wqo_PasQi2Q", "cASqCc4-UdQ", "BvINHwFqI3I"];

/* --------------------------------------------------------------------- */
(function () {
  const css = `.wn{margin:28px 0 8px;text-align:left}
.wn-h{font-family:Anton,Impact,sans-serif;font-size:18px;text-transform:uppercase;letter-spacing:.5px;margin-bottom:10px}
.wn-card{display:flex;gap:12px;align-items:center;text-decoration:none;color:#111;border:2px solid #111;border-radius:14px;padding:10px;background:#fff}
.wn-card:hover{background:#fff6d6}
.wn-th{position:relative;flex:none;width:132px;aspect-ratio:16/9;border-radius:8px;overflow:hidden;background:#222}
.wn-th img{width:100%;height:100%;object-fit:cover;display:block}
.wn-th:after{content:"▶";position:absolute;inset:0;margin:auto;width:36px;height:26px;border-radius:7px;background:#ff0000;color:#fff;font-size:13px;display:flex;align-items:center;justify-content:center}
.wn-t{font-weight:800;font-size:16px;line-height:1.25}
.wn-s{font-size:13px;color:#777;margin-top:4px}
.wn-more{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.wn-more a{font-size:13px;font-weight:700;color:#111;text-decoration:none;border:1.5px solid #ccc;border-radius:999px;padding:6px 12px}
.wn-more a:hover{border-color:#111}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  const e = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const url = id => "https://www.youtube.com/watch?v=" + id;
  const short = t => t.length > 44 ? t.slice(0, 42) + "…" : t;

  /* pageVideo = the page's own video ID, so it is never suggested */
  window.watchNext = function (club, country, pageVideo) {
    let pick = (club && CLUBS[club]) || (country && COUNTRIES[country]);
    if (!pick || pick[0] === pageVideo) pick = [DEFAULT[0], DEFAULT[1](country || club)];
    const [id, line] = pick, key = club ? `${club} (${country})` : country;
    const more = MORE.filter(v => v !== id && v !== pageVideo).slice(0, 3);
    return `<div class="wn" data-key="${e(key)}"><div class="wn-h">▶ Watch next</div>
<a class="wn-card" href="${url(id)}" target="_blank" rel="noopener" data-v="${id}">
<div class="wn-th"><img src="https://i.ytimg.com/vi/${id}/mqdefault.jpg" alt="" loading="lazy"></div>
<div><div class="wn-t">${e(line)}</div><div class="wn-s">Bambam Explains · YouTube</div></div></a>
<div class="wn-more">${more.map(v => `<a href="${url(v)}" target="_blank" rel="noopener" data-v="${v}">${e(short(VIDEOS[v]))}</a>`).join("")}</div></div>`;
  };

  document.addEventListener("click", ev => {
    const a = ev.target.closest(".wn a"); if (!a) return;
    const k = a.closest(".wn").dataset.key;
    try { window.goatcounter && window.goatcounter.count && window.goatcounter.count({path: "watch/" + a.dataset.v + "/" + k, title: "Watch click: " + (VIDEOS[a.dataset.v] || a.dataset.v) + " – " + k, event: true}); } catch (_) {}
  });
})();

/* load ads */
(function(){if(/covert64/.test(location.pathname))return;var s=document.createElement("script");s.src="/ads.js?v=2";s.async=true;document.body.appendChild(s);})();
