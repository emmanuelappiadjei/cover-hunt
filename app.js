(() => {
const COVERS = window.COVERS || [];
const K_SPOTS = "coverhunt.spots.v1";
try { const o = JSON.parse(localStorage.getItem(K_SPOTS) || "{}"); COVERS.forEach(c => { if (o[c.id]) Object.assign(c, o[c.id]); }); } catch (e) {}
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const K_KEY = "coverhunt.apiKey", K_RES = "coverhunt.results.v1", K_STATE = "coverhunt.state.v1";

// ---------- storage ----------
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
let results = ls.get(K_RES, {});
let S = ls.get(K_STATE, { view: "shelf", coverId: null, drop: null, start: 0 });
const saveState = () => ls.set(K_STATE, S);
const saveResults = () => ls.set(K_RES, results);
const K_PRAC = "coverhunt.practice";
const practice = () => ls.get(K_PRAC, false);
const resOf = id => practice() ? (S.practiceRes && S.practiceRes.coverId === id ? S.practiceRes : null) : results[id];
const apiKey = () => { try { return localStorage.getItem(K_KEY) || ""; } catch (e) { return ""; } };

// cover art in IndexedDB (stays in this browser)
const artUrls = {};
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open("coverhunt", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("art");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function artPut(id, blob) {
  const db = await idb();
  await new Promise((res, rej) => { const t = db.transaction("art", "readwrite"); t.objectStore("art").put(blob, id); t.oncomplete = res; t.onerror = () => rej(t.error); });
  if (artUrls[id]) URL.revokeObjectURL(artUrls[id]);
  artUrls[id] = URL.createObjectURL(blob);
}
async function artLoadAll() {
  try {
    const db = await idb();
    await Promise.all(COVERS.map(c => new Promise(res => {
      const g = db.transaction("art").objectStore("art").get(c.id);
      g.onsuccess = () => { if (g.result) artUrls[c.id] = URL.createObjectURL(g.result); res(); };
      g.onerror = () => res();
    })));
  } catch (e) {}
}

// ---------- geo ----------
const rad = d => d * Math.PI / 180;
function dist(a, b, c, d) { const R = 6371000, p = rad(c - a), q = rad(d - b), x = Math.sin(p / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(q / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); }
function offset(lat, lng, m, br) { const R = 6371000, d = m / R, l1 = rad(lat), g1 = rad(lng), l2 = Math.asin(Math.sin(l1) * Math.cos(d) + Math.cos(l1) * Math.sin(d) * Math.cos(br)), g2 = g1 + Math.atan2(Math.sin(br) * Math.sin(d) * Math.cos(l1), Math.cos(d) - Math.sin(l1) * Math.sin(l2)); return [l2 * 180 / Math.PI, g2 * 180 / Math.PI]; }
const brg = (a, b, c, d) => (Math.atan2(Math.sin(rad(d - b)) * Math.cos(rad(c)), Math.cos(rad(a)) * Math.sin(rad(c)) - Math.sin(rad(a)) * Math.cos(rad(c)) * Math.cos(rad(d - b))) * 180 / Math.PI + 360) % 360;
const score = m => m <= 15 ? 5000 : Math.round(5000 * Math.exp(-(m - 15) / 180));
const TIERS = [
  { max: 10, name: "Perfect", color: "#c9a227" },
  { max: 30, name: "Spectacular", color: "#e4002b" },
  { max: 75, name: "Great", color: "#ff6a1f" },
  { max: 150, name: "Good", color: "#1f9a5c" },
  { max: 300, name: "Decent", color: "#2f6fe4" },
  { max: 600, name: "Off", color: "#6f6a60" },
  { max: Infinity, name: "Lost", color: "#2a2926" }
];
const tierOf = r => r.gaveUp ? { name: "Gave up", color: "#2a2926" } : TIERS.find(t => r.meters <= t.max);
const fmtD = m => m < 1000 ? Math.round(m) + " m" : (m / 1000).toFixed(2) + " km";
const fmtT = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const embed = (lat, lng, heading) => "https://www.google.com/maps/embed/v1/streetview?key=" + encodeURIComponent(apiKey()) + "&location=" + lat.toFixed(6) + "," + lng.toFixed(6) + "&heading=" + Math.round(heading || 0) + "&pitch=0&fov=90";
const gmaps = (lat, lng) => "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=" + lat.toFixed(6) + "," + lng.toFixed(6);

// Snap a random point to the nearest Street View photo (free metadata lookup; needs Street View Static API enabled).
async function snap(lat, lng) {
  try {
    const r = await fetch("https://maps.googleapis.com/maps/api/streetview/metadata?location=" + lat + "," + lng + "&radius=120&source=outdoor&key=" + encodeURIComponent(apiKey()));
    const j = await r.json();
    if (j.status === "OK" && j.location) return [j.location.lat, j.location.lng];
    return j.status === "ZERO_RESULTS" ? null : "unavailable";
  } catch (e) { return "unavailable"; }
}
// Preferred: ask the Maps JavaScript API for an official Google, outdoor-only panorama (no shops, no user photos).
async function snapJS(lat, lng) {
  const svc = new google.maps.StreetViewService();
  try {
    const r = await svc.getPanorama({ location: { lat, lng }, radius: 150, preference: "nearest", sources: ["google", "outdoor"] });
    const d = r.data; if (!d?.location?.latLng) return null;
    return { point: [d.location.latLng.lat(), d.location.latLng.lng()], panoId: d.location.pano };
  } catch (e) { return null; }
}
async function pickDrop(c, minM, maxM) {
  let jsOk = false;
  try { await loadMaps(); jsOk = !mapsFailed && !!google.maps.StreetViewService; } catch (e) {}
  if (jsOk) {
    for (let i = 0; i < 12; i++) {
      const p = offset(c.lat, c.lng, minM + Math.random() * (maxM - minM), Math.random() * 2 * Math.PI);
      const s = await snapJS(p[0], p[1]);
      if (s) return { point: s.point, panoId: s.panoId, snapped: true };
    }
  }
  let fallback = null;
  for (let i = 0; i < 8; i++) {
    const p = offset(c.lat, c.lng, minM + Math.random() * (maxM - minM), Math.random() * 2 * Math.PI);
    fallback = fallback || p;
    const s = await snap(p[0], p[1]);
    if (s === "unavailable") return { point: p, snapped: false };
    if (s) return { point: s, snapped: true };
  }
  return { point: fallback, snapped: false };
}

// ---------- address lookup (Google Geocoding, cached in this browser) ----------
const K_GEO = "coverhunt.geo.v1";
const geoCache = ls.get(K_GEO, {});
COVERS.forEach(c => { if (c.lat == null && geoCache[c.id] && geoCache[c.id].address === c.address) { c.lat = geoCache[c.id].lat; c.lng = geoCache[c.id].lng; } });
async function ensureCoords(c) {
  if (c.lat != null && c.lng != null) return true;
  if (!c.address) return false;
  await loadMaps();
  const res = await new google.maps.Geocoder().geocode({ address: c.address });
  const loc = res && res.results && res.results[0] && res.results[0].geometry.location;
  if (!loc) return false;
  c.lat = loc.lat(); c.lng = loc.lng();
  geoCache[c.id] = { address: c.address, lat: c.lat, lng: c.lng }; ls.set(K_GEO, geoCache);
  return true;
}

// ---------- views ----------
const cov = () => COVERS.find(c => c.id === S.coverId);
const views = ["shelf", "intro", "play", "result"];
function show(v) { S.view = v; saveState(); views.forEach(x => $(x).hidden = x !== v); document.body.style.overflow = v === "play" ? "hidden" : ""; window.scrollTo(0, 0); }
function artHTML(id, title, opts = {}) {
  const u = artUrls[id];
  if (u) return '<img alt="' + esc(title) + ' cover" src="' + esc(u) + '">' + (opts.swap ? '<button class="swap" data-art>Change cover</button>' : "");
  if (opts.big) return '<div><div class="ph">' + esc(title) + '</div><button class="alt" style="color:#ece6d9;border-color:#ece6d9" data-art>Add cover art</button><p style="margin:10px 0 0;color:#a39d91;font-size:14px">or paste / drop an image here</p></div>';
  return opts.ph ? '<div class="ph">' + esc(title) + '</div>' : "";
}

function ranked() { return COVERS.filter(c => results[c.id]).sort((a, b) => results[b.id].score - results[a.id].score || results[a.id].seconds - results[b.id].seconds); }
function renderShelf() {
  const order = ranked(), list = [...order, ...COVERS.filter(c => !results[c.id])];
  $("grid").innerHTML = list.map(c => {
    const r = results[c.id], rk = r ? order.indexOf(c) + 1 : 0;
    return '<button class="tile" data-id="' + esc(c.id) + '"><div class="art">' + artHTML(c.id, c.title, { ph: true }) +
      (rk ? '<div class="rank">#' + rk + '</div>' : '<div class="stamp">Not played</div>') + '</div><h3>' + esc(c.title) + '</h3><div class="meta">' + esc(c.artist) + ' · ' + esc(c.year) + '</div>' +
      (r ? '<div class="res"><span class="tier-chip" style="background:' + tierOf(r).color + '">' + esc(tierOf(r).name) + '</span>' + (r.gaveUp ? "" : esc(fmtD(r.meters)) + " · " + esc(r.score.toLocaleString()) + " pts") + "</div>" : "") + "</button>";
  }).join("");
  $("tally").textContent = order.length + " / " + COVERS.length;
  const tot = order.reduce((s, c) => s + results[c.id].score, 0);
  $("tallyNote").textContent = order.length ? tot.toLocaleString() + " total points" : "covers found";
}
function goShelf() { renderShelf(); show("shelf"); }
$("grid").addEventListener("click", e => { const t = e.target.closest(".tile"); if (!t) return; S.coverId = t.dataset.id; !practice() && results[S.coverId] ? openResult() : openIntro(); });
document.addEventListener("click", e => { if (e.target.closest("[data-home]")) goShelf(); });
$("home").onclick = () => { if (S.view !== "play") goShelf(); };

function openIntro() {
  const c = cov();
  $("iTitle").textContent = c.title; $("iArtist").textContent = c.artist + " · " + c.year; $("iClue").textContent = c.clue;
  $("bigArt").innerHTML = artHTML(c.id, c.title, { big: true, swap: true });
  const prev = !practice() && results[c.id];
  $("introNote").textContent = !apiKey() ? "Add your Google Maps API key in Settings first." : practice() ? "Practice mode: this round won't be saved." : prev ? "New take. Your last take (" + (prev.gaveUp ? "gave up" : fmtD(prev.meters)) + ") stays saved unless you finish this one." : "Your finished round is what counts on the shelf.";
  $("dropBtn").disabled = false; $("dropBtn").textContent = "Drop me in";
  show("intro");
}

// ---------- Google Maps JavaScript API (full Street View that reports where you are) ----------
let mapsPromise = null, mapsFailed = false;
window.gm_authFailure = () => { mapsFailed = true; svError("Google refused the key for Street View. In Google Cloud, enable the Maps JavaScript API for this key and allow this site's address."); };
function loadMaps() {
  if (window.google?.maps?.StreetViewPanorama) return Promise.resolve();
  if (mapsPromise) return mapsPromise;
  mapsPromise = new Promise((res, rej) => {
    window.__chMapsReady = () => res();
    const s = document.createElement("script");
    s.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(apiKey()) + "&v=weekly&callback=__chMapsReady";
    s.async = true; s.onerror = () => { mapsPromise = null; rej(new Error("load")); };
    document.head.appendChild(s);
  });
  return mapsPromise;
}
function svError(msg) { $("svErr").textContent = msg; $("svErr").hidden = false; }

// ---------- play ----------
let gmap = null, pin = null, tick = null, pano = null;
function startTimer() { clearInterval(tick); const up = () => $("timer").textContent = fmtT((Date.now() - S.start) / 1000); up(); tick = setInterval(up, 1000); }
function setupGuessMap(c) {
  if (!gmap) {
    gmap = L.map("guessMap", { zoomControl: true, attributionControl: true });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(gmap);
    gmap.on("click", e => {
      if (pin) pin.setLatLng(e.latlng); else pin = L.circleMarker(e.latlng, { radius: 9, color: "#111", weight: 3, fillColor: "#e4002b", fillOpacity: 1 }).addTo(gmap);
      S.pin = [e.latlng.lat, e.latlng.lng]; saveState();
      $("guessBtn").disabled = false; $("guessBtn").textContent = "Guess at the red pin";
    });
    $("guessBox").addEventListener("transitionend", () => gmap.invalidateSize());
  }
  if (pin) { pin.remove(); pin = null; }
  if (youDot) { youDot.remove(); youDot = null; }
  if (zone) { zone.remove(); zone = null; }
  if (boundRing) { boundRing.remove(); boundRing = null; }
  gmap.setView(S.pos || S.drop, 16); drawBound();
  setTimeout(() => { gmap.invalidateSize(); updateYou(); renderHints(); }, 60);
  if (S.pin) { pin = L.circleMarker(S.pin, { radius: 9, color: "#111", weight: 3, fillColor: "#e4002b", fillOpacity: 1 }).addTo(gmap); $("guessBtn").disabled = false; $("guessBtn").textContent = "Guess at the red pin"; }
  else { $("guessBtn").disabled = true; $("guessBtn").textContent = "Click the map to guess there"; }
  setTimeout(() => gmap.invalidateSize(), 50);
}
function setPano(pos, heading, panoId) {
  S.pos = pos; saveState();
  if (pano) { if (panoId) pano.setPano(panoId); else pano.setPosition({ lat: pos[0], lng: pos[1] }); pano.setPov({ heading: heading ?? 0, pitch: 0 }); return; }
  if (mapsFailed) { $("svFrame").hidden = false; $("svFrame").src = embed(pos[0], pos[1], heading); return; }
  loadMaps().then(() => {
    if (mapsFailed) return;
    pano = new google.maps.StreetViewPanorama($("svPano"), {
      ...(panoId ? { pano: panoId } : { position: { lat: S.pos[0], lng: S.pos[1] } }), pov: { heading: heading ?? 0, pitch: 0 },
      addressControl: false, showRoadLabels: false, fullscreenControl: false, motionTracking: false, motionTrackingControl: false, enableCloseButton: false
    });
    pano.addListener("position_changed", () => {
      const p = pano.getPosition(); if (!p) return;
      const here = [p.lat(), p.lng()];
      if (!inBounds(here) && lastOk) { toast("Out of bounds. Head back toward the dashed circle."); if (S.curPano) pano.setPano(S.curPano); else pano.setPosition({ lat: lastOk[0], lng: lastOk[1] }); return; }
      lastOk = here; S.pos = here; S.curPano = pano.getPano(); saveState(); updateYou(); updateCompass(); hcStep();
    });
    pano.addListener("pov_changed", updateCompass);
    pano.addListener("links_changed", () => { updateCompass(); if ((S.hints || 0) >= 1) renderHints(); });
    pano.addListener("status_changed", () => { $("noSv").hidden = pano.getStatus() === "OK"; });
    $("lockBtn").disabled = false;
  }).catch(() => {
    mapsFailed = true;
    svError("Couldn't load full Street View, so \"Lock in here\" is off. In Google Cloud, enable the Maps JavaScript API for your key. You can still guess on the map.");
    $("lockBtn").disabled = true; $("svFrame").hidden = false; $("svFrame").src = embed(pos[0], pos[1], heading);
  });
}
function enterPlay() {
  const c = cov();
  $("chipTitle").textContent = c.title; $("chipArtist").textContent = c.artist;
  $("chipArt").innerHTML = artHTML(c.id, c.title);
  $("svErr").hidden = true; $("noSv").hidden = true; $("lockBtn").disabled = !pano;
  ensureBound(); lastOk = S.pos || S.drop; setCompare(false); hcResume();
  $("setSpotBtn").hidden = !practice(); if ($("spotBox")) $("spotBox").hidden = true;
  renderHints();
  show("play"); setupGuessMap(c); setPano(S.pos || S.drop, S.heading ?? Math.random() * 360); startTimer();
}
$("mapSize").onclick = () => { const o = $("guessBox").classList.toggle("open"); $("mapSize").textContent = o ? "Smaller" : "Bigger"; setTimeout(() => { gmap.invalidateSize(); if (S.pos) gmap.panTo(S.pos); }, 30); };

// boundary: centred on the drop, always contains the real spot
let boundRing = null, lastOk = null, toastT = null;
function ensureBound() {
  const c = cov();
  if (!S.bound && S.drop) { const m = dist(c.lat, c.lng, S.drop[0], S.drop[1]); S.bound = { c: S.drop, r: Math.round(Math.max(m * 1.5, m + 250)) }; saveState(); }
}
function inBounds(p) { return !S.bound || dist(p[0], p[1], S.bound.c[0], S.bound.c[1]) <= S.bound.r; }
function toast(msg) { let t = $("toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; $("play").appendChild(t); } t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2200); }
function drawBound() {
  if (!gmap || !S.bound) return;
  if (boundRing) boundRing.remove();
  boundRing = L.circle(S.bound.c, { radius: S.bound.r, color: "#111", weight: 2, dashArray: "6 6", fill: false, interactive: false }).addTo(gmap);
}

// live "you are here" dot
let youDot = null;
function updateYou() {
  if (!gmap || !S.pos) return;
  if (youDot) youDot.setLatLng(S.pos);
  else youDot = L.circleMarker(S.pos, { radius: 7, color: "#fff", weight: 3, fillColor: "#2f7bff", fillOpacity: 1, interactive: false }).addTo(gmap);
  if (!gmap.getBounds().pad(-0.15).contains(S.pos)) gmap.panTo(S.pos);
  if (S.hints >= 1) renderHints();
}

// ---------- compass ----------
const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const dirName = h => DIRS[Math.round((((h % 360) + 360) % 360) / 45) % 8];
const angDiff = (a, b) => { const d = (((a - b) % 360) + 540) % 360 - 180; return Math.abs(d); };
const spin = (id, deg) => { $(id).style.transform = "rotate(" + deg + "deg)"; };
// Best walkable direction: of the street links Street View offers from here, the one closest to the spot.
function bestWay() {
  const c = cov(), here = S.pos || S.drop; if (!c || !here) return null;
  const crow = brg(here[0], here[1], c.lat, c.lng);
  const links = (pano && pano.getLinks && pano.getLinks()) || [];
  let best = null;
  for (const l of links) { if (l && typeof l.heading === "number" && (!best || angDiff(l.heading, crow) < angDiff(best.heading, crow))) best = l; }
  return { crow, walk: best ? best.heading : crow, hasLinks: !!best };
}
function updateCompass() {
  const h = pano ? (pano.getPov().heading || 0) : (S.heading || 0);
  spin("dial", -h);
  $("facing").textContent = "Facing " + dirName(h);
  const w = (S.hints || 0) >= 1 ? bestWay() : null;
  if (w) {
    spin("needle", w.walk - h); spin("crow", w.crow - h);
    $("needle").setAttribute("visibility", "visible");
    $("crow").setAttribute("visibility", w.hasLinks && angDiff(w.walk, w.crow) > 10 ? "visible" : "hidden");
  } else { $("needle").setAttribute("visibility", "hidden"); $("crow").setAttribute("visibility", "hidden"); }
}

// ---------- hot / cold meter ----------
const HC_COST = 150, HC_SECS = 20;
let hcTimer = null;
const hcCostOf = n => n * HC_COST;
let hcPrev = null, hcTrendT = 0;
function hcRead() {
  const c = cov(), here = S.pos || S.drop; if (!c || !here) return;
  const d = dist(here[0], here[1], c.lat, c.lng), far = Math.max(dist(S.drop[0], S.drop[1], c.lat, c.lng) * 1.3, 300);
  // log scale: the last 100 m take up most of the bar, so small moves near the spot still show
  const heat = Math.max(0, Math.min(1, 1 - Math.log(Math.max(d, 15) / 15) / Math.log(far / 15)));
  const word = d <= 25 ? "On fire" : d <= 60 ? "Burning" : d <= 120 ? "Hot" : d <= 220 ? "Warm" : d <= 400 ? "Cool" : "Freezing";
  $("hcFill").style.left = (heat * 100) + "%"; $("hcWord").textContent = word;
  $("hcWord").style.color = d <= 220 ? "#ff7a2f" : "#8fb4ff";
}
function hcStep() {
  if (!((S.hcUntil || 0) > Date.now())) { hcPrev = null; return; }
  const c = cov(), here = S.pos; if (!c || !here) return;
  const d = dist(here[0], here[1], c.lat, c.lng);
  if (hcPrev != null && Math.abs(d - hcPrev) >= 4) {
    $("hcTrend").textContent = d < hcPrev ? "▲ Getting warmer" : "▼ Getting colder";
    $("hcTrend").style.color = d < hcPrev ? "#ff7a2f" : "#8fb4ff";
    hcTrendT = Date.now();
  }
  hcPrev = d;
}
function hcTick() {
  const left = Math.max(0, (S.hcUntil || 0) - Date.now());
  if (!left) { $("hc").hidden = true; clearInterval(hcTimer); hcTimer = null; return; }
  $("hc").hidden = false; hcRead();
  if (Date.now() - hcTrendT > 4000) $("hcTrend").textContent = "";
  $("hcTime").textContent = Math.ceil(left / 1000) + "s";
  $("hcClock").style.width = (left / (HC_SECS * 1000) * 100) + "%";
  $("hc").style.opacity = left < 4000 ? Math.max(.25, left / 4000) : 1;
}
function hcResume() { clearInterval(hcTimer); hcTimer = null; if ((S.hcUntil || 0) > Date.now()) { hcTick(); hcTimer = setInterval(hcTick, 250); } else $("hc").hidden = true; }
$("hcBtn").onclick = () => {
  if ((S.hcUntil || 0) > Date.now()) return;
  const b = $("hcBtn");
  if (!b.classList.contains("sure")) { b.classList.add("sure"); b.textContent = "Use it? (−" + HC_COST + ")"; setTimeout(() => { b.classList.remove("sure"); b.textContent = "Hot / Cold (−" + HC_COST + ")"; }, 3000); return; }
  b.classList.remove("sure"); b.textContent = "Hot / Cold (−" + HC_COST + ")";
  S.hc = (S.hc || 0) + 1; S.hcUntil = Date.now() + HC_SECS * 1000; saveState();
  hcPrev = S.pos ? dist(S.pos[0], S.pos[1], cov().lat, cov().lng) : null; $("hcTrend").textContent = ""; hcResume();
};

// ---------- compare overlay ----------
function setCompare(on) {
  const u = artUrls[S.coverId];
  if (on && !u) { toast("Add cover art to this cover first to use Compare."); on = false; }
  $("ghost").hidden = !on; $("ghostCtl").hidden = !on;
  $("cmpBtn").setAttribute("aria-pressed", on ? "true" : "false");
  if (on) { $("ghost").src = u; $("ghost").style.opacity = $("ghostOp").value / 100; }
}
$("cmpBtn").onclick = () => setCompare($("ghost").hidden);
$("ghostOp").oninput = e => { $("ghost").style.opacity = e.target.value / 100; };

// ---------- set real spot (practice mode) ----------
$("setSpotBtn").onclick = () => {
  if (!pano || !S.pos) { toast("Full Street View isn't loaded yet."); return; }
  const c = cov(), p = pano.getPosition(), h = Math.round(pano.getPov().heading || 0);
  const spot = { lat: +p.lat().toFixed(6), lng: +p.lng().toFixed(6), heading: (h + 360) % 360 };
  let box = $("spotBox"); if (!box) { box = document.createElement("div"); box.id = "spotBox"; box.className = "spot-box"; $("play").appendChild(box); }
  box.innerHTML = '<b>Save this as the real spot for ' + esc(c.title) + '?</b><p class="note" style="color:#a39d91">Stand where the photographer stood and face the cover\'s view first. Saved in this browser; send me the line below to make it permanent.</p><code>lat: ' + spot.lat + ', lng: ' + spot.lng + ', heading: ' + spot.heading + '</code><div class="row"><button class="red" id="spotYes">Save spot</button><button class="alt dark" id="spotNo">Cancel</button></div>';
  box.hidden = false;
  $("spotNo").onclick = () => box.hidden = true;
  $("spotYes").onclick = () => {
    try { const o = JSON.parse(localStorage.getItem(K_SPOTS) || "{}"); o[c.id] = spot; localStorage.setItem(K_SPOTS, JSON.stringify(o)); } catch (e) {}
    Object.assign(c, spot); box.hidden = true; toast("Real spot saved for " + c.title + ".");
  };
};

// ---------- exit ----------
$("exitBtn").onclick = () => {
  const b = $("exitBtn");
  if (!b.classList.contains("sure")) { b.classList.add("sure"); b.textContent = "Leave? Round won't save"; setTimeout(() => { b.classList.remove("sure"); b.textContent = "← Exit"; }, 3000); return; }
  b.classList.remove("sure"); b.textContent = "← Exit";
  clearInterval(tick); clearInterval(hcTimer); hcTimer = null; setCompare(false);
  Object.assign(S, { pin: null, pos: null, hints: 0, hc: 0, hcUntil: 0, zoneCtr: null, bound: null, dropPano: null, curPano: null }); saveState();
  goShelf();
};

// hints: each one costs points
const HINTS = [
  { cost: 500, name: "Direction" },
  { cost: 750, name: "Distance" },
  { cost: 1000, name: "Zone" }
];
const hintCost = n => HINTS.slice(0, n).reduce((a, h) => a + h.cost, 0);
const compass = deg => ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
let zone = null;
function renderHints() {
  const n = S.hints || 0, c = cov(), here = S.pos || S.drop;
  const next = HINTS[n];
  $("hintBtn").textContent = next ? "Hint (−" + next.cost.toLocaleString() + ")" : "No hints left";
  $("hintBtn").disabled = !next;
  if (!n) { $("hints").hidden = true; if (zone) { zone.remove(); zone = null; } return; }
  const br = brg(here[0], here[1], c.lat, c.lng);
  updateCompass();
  const d = dist(here[0], here[1], c.lat, c.lng), rounded = d < 100 ? "under 100 m" : "about " + fmtD(Math.round(d / 50) * 50);
  const w = bestWay();
  const lines = [w && w.hasLinks ? "Head " + compass(w.walk) + " along this street (red arrow). The spot itself is " + compass(br) + "." : "It's to the " + compass(br) + " of you (red arrow on the compass)"];
  if (n >= 2) lines.push("You're " + rounded + " away");
  if (n >= 3) lines.push("It's inside the circle on the map");
  $("hints").innerHTML = lines.map((l, i) => "<div>" + esc(l) + "<span>−" + HINTS[i].cost.toLocaleString() + "</span></div>").join("");
  $("hints").hidden = false;
  if (n >= 3 && gmap && !zone) {
    if (!S.zoneCtr) { S.zoneCtr = offset(c.lat, c.lng, Math.random() * 90, Math.random() * 2 * Math.PI); saveState(); }
    zone = L.circle(S.zoneCtr, { radius: 150, color: "#e4002b", weight: 2, fillColor: "#e4002b", fillOpacity: 0.12, interactive: false }).addTo(gmap);
  }
}
$("hintBtn").onclick = () => {
  if ((S.hints || 0) >= HINTS.length) return;
  if (!$("hintBtn").dataset.sure) { $("hintBtn").dataset.sure = "1"; $("hintBtn").textContent = "Use it? (−" + HINTS[S.hints || 0].cost.toLocaleString() + ")"; setTimeout(() => { delete $("hintBtn").dataset.sure; renderHints(); }, 3000); return; }
  delete $("hintBtn").dataset.sure;
  S.hints = (S.hints || 0) + 1; saveState(); renderHints();
};
$("lockBtn").onclick = () => { if (S.pos) finish(false, S.pos, "lock"); };
$("dropBtn").onclick = async () => {
  if (!apiKey()) { $("settings").showModal(); return; }
  const c = cov(), [a, b] = $("radius").value.split(",").map(Number);
  $("dropBtn").disabled = true; $("dropBtn").textContent = "Finding a street…";
  let ok = false;
  try { ok = await ensureCoords(c); } catch (e) { ok = false; }
  if (!ok) { $("dropBtn").disabled = false; $("dropBtn").textContent = "Drop me in"; $("introNote").textContent = "Couldn't look up this cover's address. In Google Cloud, enable the Geocoding API for your key, then try again."; return; }
  const d = await pickDrop(c, a, b);
  Object.assign(S, { drop: d.point, dropPano: d.panoId || null, curPano: null, snapped: d.snapped, start: Date.now(), pin: null, pos: null, mapCtr: null, hints: 0, hc: 0, hcUntil: 0, zoneCtr: null, bound: null, heading: Math.random() * 360 });
  enterPlay();
};
$("redropBtn").onclick = async () => {
  const c = cov(), [a, b] = $("radius").value.split(",").map(Number);
  $("redropBtn").disabled = true;
  const d = await pickDrop(c, a, b); S.drop = d.point; S.dropPano = d.panoId || null; S.curPano = null; S.snapped = d.snapped; S.bound = null; ensureBound(); lastOk = S.drop; saveState();
  $("redropBtn").disabled = false;
  drawBound(); setPano(S.drop, Math.random() * 360, S.dropPano);
};
function finish(gaveUp, guess, mode) {
  clearInterval(tick);
  const c = cov(), r = { at: Date.now(), seconds: Math.round((Date.now() - S.start) / 1000), drop: S.drop, startMeters: Math.round(dist(c.lat, c.lng, S.drop[0], S.drop[1])), gaveUp: !!gaveUp, score: 0, mode: mode || null };
  clearInterval(hcTimer); hcTimer = null; $("hc").hidden = true; setCompare(false);
  r.hints = S.hints || 0; r.hc = S.hc || 0; r.hintCost = hintCost(r.hints) + hcCostOf(r.hc);
  if (!gaveUp) { r.guess = guess; r.meters = Math.round(dist(c.lat, c.lng, guess[0], guess[1])); r.score = Math.max(0, score(r.meters) - r.hintCost); }
  r.coverId = c.id;
  if (practice()) S.practiceRes = r; else { results[c.id] = r; saveResults(); }
  Object.assign(S, { pin: null, pos: null, mapCtr: null, hints: 0, hc: 0, hcUntil: 0, zoneCtr: null, bound: null, dropPano: null, curPano: null }); saveState(); $("svFrame").src = "about:blank";
  openResult();
}
$("guessBtn").onclick = () => { if (S.pin) finish(false, S.pin, "pin"); };
$("quitBtn").onclick = () => {
  if ($("quitBtn").dataset.sure) { finish(true); return; }
  $("quitBtn").dataset.sure = "1"; $("quitBtn").textContent = "Sure?";
  setTimeout(() => { delete $("quitBtn").dataset.sure; $("quitBtn").textContent = "Give up"; }, 3000);
};

// ---------- result ----------
let rmap = null;
function openResult() {
  const c = cov(), r = resOf(c.id);
  if (!r) { openIntro(); return; }
  $("againBtn").hidden = false; $("redoBox").hidden = true;
  $("miniArt").innerHTML = artHTML(c.id, c.title);
  $("resTitle").textContent = (practice() ? "Practice · " : "") + c.title + " · " + c.artist;
  const t = tierOf(r); $("rTier").textContent = t.name; $("rTier").style.background = t.color;
  $("rStats").innerHTML = "<div><span>Score</span>" + esc(r.score.toLocaleString()) + "</div><div><span>Time</span>" + esc(fmtT(r.seconds)) + "</div><div><span>Started</span>" + esc(fmtD(r.startMeters)) + " out</div>" + (r.hints ? "<div><span>Hints</span>" + r.hints + " (−" + esc(hintCost(r.hints).toLocaleString()) + ")</div>" : "") + (r.hc ? "<div><span>Hot/Cold</span>" + r.hc + "× (−" + esc(hcCostOf(r.hc).toLocaleString()) + ")</div>" : "");
  const g = r.gaveUp ? r.drop : r.guess;
  $("guessTag").textContent = r.gaveUp ? "Where I gave up" : r.mode === "lock" ? "Where I locked in" : "My guess";
  $("guessFrame").src = apiKey() ? embed(g[0], g[1], 0) : "about:blank";
  $("realFrame").src = apiKey() ? embed(c.lat, c.lng, c.heading) : "about:blank";
  $("realLink").href = gmaps(c.lat, c.lng);
  $("redoBox").innerHTML = '<button class="redo" id="redoBtn">Redo this cover</button>';
  show("result");
  playReveal(r);
  if (!rmap) {
    rmap = L.map("resMap", { scrollWheelZoom: false });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(rmap);
  }
  rmap.eachLayer(l => { if (!(l instanceof L.TileLayer)) rmap.removeLayer(l); });
  const real = [c.lat, c.lng], pts = [real, r.drop];
  L.circleMarker(r.drop, { radius: 6, color: "#111", weight: 2, fillColor: "#ece6d9", fillOpacity: 1 }).addTo(rmap).bindTooltip("Start");
  if (!r.gaveUp) {
    L.polyline([r.guess, real], { color: "#e4002b", weight: 4, dashArray: "8 6" }).addTo(rmap);
    L.circleMarker(r.guess, { radius: 8, color: "#111", weight: 3, fillColor: "#111", fillOpacity: 1 }).addTo(rmap).bindTooltip("My guess", { permanent: true, direction: "top" });
    pts.push(r.guess);
  }
  L.circleMarker(real, { radius: 9, color: "#111", weight: 3, fillColor: "#e4002b", fillOpacity: 1 }).addTo(rmap).bindTooltip("Real spot", { permanent: true, direction: "bottom" });
  setTimeout(() => { rmap.invalidateSize(); rmap.fitBounds(L.latLngBounds(pts).pad(0.25)); }, 60);
}
// ---------- vertical reveal ----------
const reduced = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
function verdict(r) {
  if (r.gaveUp) return "Gave up";
  const m = r.meters;
  return m <= 15 ? "Dead on" : m <= 50 ? "So close" : m <= 150 ? "Right area" : m <= 400 ? "Not quite" : "Way off";
}
let revealTimers = [];
function playReveal(r) {
  revealTimers.forEach(clearTimeout); revealTimers = [];
  const reel = $("reel"), at = (ms, fn) => revealTimers.push(setTimeout(fn, ms));
  const finalDist = () => { $("rDist").innerHTML = r.gaveUp ? "Gave up" : esc(fmtD(r.meters)) + " <small>away</small>"; };
  const slam = () => { const el = $("rTier"); el.hidden = false; el.classList.remove("slam"); void el.offsetWidth; el.classList.add("slam"); };
  $("rTier").hidden = true;
  if (reduced()) { reel.className = "reel s1 s2 s3 s4 s5 s6"; finalDist(); $("rTier").hidden = false; return; }
  reel.className = "reel hide";
  $("rDist").innerHTML = r.gaveUp ? "" : "0 m <small>away</small>";
  at(150, () => reel.classList.add("s1"));
  if (r.gaveUp) { at(400, finalDist); at(900, slam); }
  else at(400, () => {
    const t0 = performance.now(), dur = 1700, end = r.meters;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3), v = end * e;
      $("rDist").innerHTML = esc(fmtD(v)) + " <small>away</small>";
      if (k < 1) requestAnimationFrame(step); else { finalDist(); at(250, slam); }
    };
    requestAnimationFrame(step);
  });
  at(2700, () => reel.classList.add("s2"));
  at(3300, () => reel.classList.add("s3"));
  at(4100, () => { reel.classList.add("s4"); $("reel").querySelector(".vs-mid").classList.remove("pop"); void $("reel").offsetWidth; $("reel").querySelector(".vs-mid").classList.add("pop"); });
  at(4500, () => reel.classList.add("s5"));
  at(5400, () => { reel.classList.add("s6"); if (rmap) rmap.invalidateSize(); });
}
$("replayBtn").onclick = () => { const r = resOf(S.coverId); if (r) { window.scrollTo(0, 0); playReveal(r); } };

$("redoBox").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.id === "redoBtn") $("redoBox").innerHTML = '<p class="note" style="margin:10px 0 6px">Erase this result and play the cover again?</p><div class="row" style="margin-top:0"><button class="red" id="redoYes">Erase and replay</button><button class="alt" id="redoNo">Keep it</button></div>';
  else if (b.id === "redoYes") { delete results[S.coverId]; saveResults(); openIntro(); }
  else if (b.id === "redoNo") $("redoBox").innerHTML = '<button class="redo" id="redoBtn">Redo this cover</button>';
});

$("againBtn").onclick = () => openIntro();

// ---------- cover art ----------
async function addArt(file) {
  if (!file || !/^image\//.test(file.type) || !S.coverId) return;
  try { await artPut(S.coverId, file); } catch (e) { $("introNote").textContent = "Couldn't save that image in this browser."; return; }
  openIntro();
}
$("bigArt").addEventListener("click", e => { if (e.target.closest("[data-art]")) { $("artIn").value = ""; $("artIn").click(); } });
$("artIn").onchange = e => addArt(e.target.files[0]);
$("bigArt").addEventListener("dragover", e => { e.preventDefault(); $("bigArt").classList.add("drag"); });
$("bigArt").addEventListener("dragleave", () => $("bigArt").classList.remove("drag"));
$("bigArt").addEventListener("drop", e => { e.preventDefault(); $("bigArt").classList.remove("drag"); addArt(e.dataTransfer.files[0]); });
document.addEventListener("paste", e => {
  if (S.view !== "intro" || e.target.closest("input")) return;
  const f = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith("image/"))?.getAsFile();
  if (f) { e.preventDefault(); addArt(f); }
});

// ---------- settings ----------
function syncPractice() { $("pracBadge").hidden = !practice(); }
$("practiceIn").onchange = e => { ls.set(K_PRAC, e.target.checked); syncPractice(); if (S.view === "intro") openIntro(); else if (S.view === "shelf" || S.view === "result") goShelf(); };
$("settingsBtn").onclick = () => { $("practiceIn").checked = practice(); $("keyIn").value = apiKey(); $("setMsg").textContent = ""; $("settings").showModal(); };
$("saveKey").onclick = () => { try { localStorage.setItem(K_KEY, $("keyIn").value.trim()); } catch (e) {} if (S.view === "intro") openIntro(); };
$("exportBtn").onclick = () => {
  const blob = new Blob([JSON.stringify({ results }, null, 2)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "cover-hunt-results.json"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$("importIn").onchange = async e => {
  try { const j = JSON.parse(await e.target.files[0].text()); if (j && j.results) { results = j.results; saveResults(); renderShelf(); $("setMsg").textContent = "Imported."; } }
  catch (err) { $("setMsg").textContent = "That file couldn't be read."; }
};

// ---------- boot ----------
(async () => {
  await artLoadAll();
  syncPractice();
  renderShelf();
  if (S.view === "play" && cov() && S.drop) enterPlay();
  else if (S.view === "result" && cov() && resOf(S.coverId)) openResult();
  else if (S.view === "intro" && cov()) openIntro();
  else goShelf();
  if (!apiKey()) $("settings").showModal();
})();
})();
