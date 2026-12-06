/* =====================================================================
   Ilova interfeysi: kirish, pitak, xarita, garaj, reyting, do'kon, profil
   va trassadagi o'yinni boshqarish.
   ===================================================================== */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const fmt = (n) => Math.round(n || 0).toLocaleString("ru-RU").replace(/,/g, " ");
  const som = (n) => `${fmt(n)} so'm`;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const WEATHER = {
    ochiq: "☀️ Ochiq havo", yomgir: "🌧️ Yomg'ir", qor: "❄️ Qor", muzlama: "🧊 Muzlama",
    jazirama: "🔥 Jazirama", tuman: "🌫️ Tuman", chang: "🌪️ Chang bo'roni",
  };
  const ROAD = { oddiy: "🛣️ Asfalt trassa", dovon: "⛰️ Dovon", chol: "🏜️ Cho'l", tog: "🏔️ Tog' yo'li", shahar: "🏙️ Shahar" };
  const FUEL = { metan: "Metan", propan: "Propan", benzin: "Benzin", elektr: "Elektr" };
  const CATEGORY = { ekonom: "Ekonom", komfort: "Komfort", biznes: "Biznes", vip: "VIP", yuk: "Yuk-yo'lovchi" };

  const state = { user: null, routes: [], regions: [], game: null, trip: null };
  if (location.hostname === "localhost" || location.hostname === "127.0.0.1") window.vtDebug = state;

  // ---------------------------------------------------------------- yordamchilar
  let toastTimer;
  function toast(msg, type = "", ms = 2600) {
    const el = $("#toast");
    el.textContent = msg;
    el.className = `toast show ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), ms);
  }
  function loading(on) { $("#loader").classList.toggle("hidden", !on); }
  async function call(fn, okMsg) {
    loading(true);
    try {
      const r = await fn();
      if (okMsg) toast(okMsg, "ok");
      return r;
    } catch (e) {
      toast(e.message, "error", 3800);
      if (e.status === 401) showAuth();
      throw e;
    } finally { loading(false); }
  }
  function modal(html, { onClose, closable = true } = {}) {
    $("#modal-body").innerHTML = html;
    $("#modal").classList.remove("hidden");
    $("#modal-close").classList.toggle("hidden", !closable);
    modal.onClose = onClose;
    modal.closable = closable;
    return $("#modal-body");
  }
  function closeModal() {
    $("#modal").classList.add("hidden");
    const cb = modal.onClose; modal.onClose = null;
    if (cb) cb();
  }
  $("#modal-close").onclick = closeModal;
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal" && modal.closable) closeModal(); });

  function showScreen(id) {
    $$(".screen").forEach(s => s.classList.toggle("active", s.id === `screen-${id}`));
  }
  function bar(value, color) {
    const v = Math.max(0, Math.min(100, value));
    const c = color || (v > 60 ? "var(--green)" : v > 30 ? "var(--orange)" : "var(--red)");
    return `<div class="bar"><i style="width:${v}%;background:${c}"></i></div>`;
  }
  function setUser(u) {
    if (!u) return;
    state.user = u;
    $("#hud-balance").textContent = fmt(u.balance);
    $("#hud-diamonds").textContent = fmt(u.diamonds);
    $("#hud-level").textContent = u.level;
    $("#hud-xp").style.width = `${Math.min(100, u.xp / u.xp_next * 100)}%`;
    $("#hud-energy").textContent = u.energy;
    $("#hud-rating").textContent = u.rating.toFixed(1);
    Sound.enabled = u.settings?.sound !== false;
  }
  async function refreshUser() { setUser(await API.get("/auth/me")); }

  // ---------------------------------------------------------------- kirish
  function showAuth() { API.setToken(null); showScreen("auth"); }
  $$("#auth-tabs .tab").forEach(t => t.onclick = () => {
    $$("#auth-tabs .tab").forEach(x => x.classList.toggle("active", x === t));
    $("#form-login").classList.toggle("hidden", t.dataset.tab !== "login");
    $("#form-register").classList.toggle("hidden", t.dataset.tab !== "register");
  });
  async function afterLogin(res) {
    API.setToken(res.access_token);
    setUser(res.user);
    route();
  }
  $("#btn-guest").onclick = async () => afterLogin(await call(() => API.post("/auth/guest", { device_id: API.deviceId() })));
  $("#form-login").onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    afterLogin(await call(() => API.post("/auth/login", f)));
  };
  $("#form-register").onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    afterLogin(await call(() => API.post("/auth/register", f), "Xush kelibsiz, " + f.display_name + "!"));
  };

  function route() {
    if (!state.user.has_car) return showStarter();
    showScreen("main");
    openTab(currentTab || "pitak");
  }

  // ---------------------------------------------------------------- boshlang'ich mashina
  async function showStarter() {
    showScreen("starter");
    const cars = (await call(() => API.get("/garage/catalog"))).filter(c => c.is_starter);
    $("#starter-list").innerHTML = cars.map(c => `
      <div class="card car-card">
        <canvas class="pv" data-id="${c.id}" style="width:100%;height:90px"></canvas>
        <h4>${esc(c.brand)} ${esc(c.name)}</h4>
        <p class="muted tiny">${esc(c.description)}</p>
        <div class="specs">
          <span>Yo'lovchi: <b>${c.seats}</b></span><span>Yoqilg'i: <b>${FUEL[c.fuel_type]}</b></span>
          <span>Tezlik: <b>${c.max_speed} km/soat</b></span><span>Zapas: <b>${c.range_km} km</b></span>
          <span>Pochta: <b>${c.max_parcel_kg} kg</b></span><span>Bagaj: <b>${c.trunk_volume} l</b></span>
        </div>
        <button class="btn btn-primary" data-pick="${c.id}">Shuni tanlayman</button>
      </div>`).join("");
    cars.forEach(c => drawCarPreview($(`canvas[data-id="${c.id}"]`), c));
    $$("[data-pick]").forEach(b => b.onclick = async () => {
      const r = await call(() => API.post("/garage/starter", { car_id: +b.dataset.pick }), "Mashina garajingizda! Oq yo'l!");
      setUser(r.user);
      route();
    });
  }

  // ---------------------------------------------------------------- tablar
  let currentTab = null;
  const TAB_RENDER = { pitak: renderPitak, map: renderMap, garage: renderGarage, rating: renderRating, shop: renderShop, profile: renderProfile };
  function openTab(name) {
    currentTab = name;
    $$(".nav").forEach(n => n.classList.toggle("active", n.dataset.tab === name));
    $$(".tab-page").forEach(p => p.classList.toggle("active", p.id === `tab-${name}`));
    $(".content").scrollTop = 0;
    TAB_RENDER[name]().catch(() => {});
  }
  $$(".nav").forEach(n => n.onclick = () => openTab(n.dataset.tab));

  // ---------------------------------------------------------------- PITAK
  async function renderPitak() {
    const [me, routes] = await Promise.all([API.get("/auth/me"), API.get("/game/routes")]);
    setUser(me);
    state.routes = routes;
    const reg = me.current_region;
    const full = await API.get(`/game/regions/${reg.id}`);
    $("#pitak-hero").style.setProperty("--c", full.color);
    $("#pitak-hero").innerHTML = `
      <span class="plate plate-badge">${esc(full.plate_code)}</span>
      <div class="muted tiny">Siz hozir shu yerdasiz</div>
      <h2>${esc(full.center_city)}</h2>
      <div class="pitak">📍 ${esc(full.pitak_name)}</div>
      <p>${esc(full.greeting)}</p>`;
    const car = me.active_car;
    $("#pitak-car").innerHTML = car ? `
      <canvas id="mini-car" style="width:90px;height:56px"></canvas>
      <div class="bars">
        <div class="row" style="justify-content:space-between"><b>${esc(car.car.name)}</b><span class="plate">${esc(car.plate_number)}</span></div>
        <div class="meter">⛽ ${bar(car.fuel_level / car.car.fuel_capacity * 100)} ${car.fuel_level.toFixed(1)}/${car.car.fuel_capacity} ${car.car.fuel_unit}</div>
        <div class="meter">🔧 ${bar(car.condition)} ${Math.round(car.condition)}%</div>
        <div class="meter">⚡ ${bar(me.energy, "var(--yellow)")} ${me.energy}</div>
      </div>` : "";
    if (car) drawCarPreview($("#mini-car"), car.car, car.color);
    $("#btn-rest").textContent = `🍲 ${full.specialty_food} (${fmt(full.specialty_food_price)})`;

    $("#route-list").innerHTML = routes.length ? routes.map((r, i) => {
      const chips = [
        `<span class="chip">${ROAD[r.road_type]}</span>`,
        `<span class="chip">${r.distance_km} km</span>`,
        `<span class="chip">${"⭐".repeat(r.difficulty)}</span>`,
        r.requires_winter_tires ? `<span class="chip warn">❄️ Qishki balon</span>` : "",
        r.requires_ac ? `<span class="chip warn">🔥 +${r.temperature_c}°C</span>` : "",
        r.pass_name ? `<span class="chip">⛰️ ${esc(r.pass_name)}</span>` : "",
        `<span class="chip">📸 ${r.radar_count} · 👮 ${r.ypx_posts}</span>`,
        !r.unlocked ? `<span class="chip danger">🔒 Litsenziya kerak</span>` : "",
      ].join("");
      return `<div class="route ${r.unlocked ? "" : "locked"}" data-i="${i}">
        <div class="r-head"><span class="r-name">→ ${esc(r.to_region.short_name)} <small class="muted">(${esc(r.highway)})</small></span>
        <span class="r-fare">${som(r.fare_per_seat)}<small class="muted">/o'rin</small></span></div>
        <div class="chips">${chips}</div></div>`;
    }).join("") : `<p class="muted">Bu pitakdan yo'nalish yo'q.</p>`;
    $$("#route-list .route").forEach(el => el.onclick = () => openRouteModal(state.routes[+el.dataset.i]));
  }

  $("#btn-rest").onclick = async () => {
    const r = await call(() => API.post("/game/rest"));
    setUser(r.user);
    toast(`😋 ${r.food} — mazali! Energiya: ${r.user.energy}`, "ok");
    renderPitak();
  };
  $("#btn-practice").onclick = () => practiceQuiz();

  function openRouteModal(r) {
    const u = state.user, uc = u.active_car;
    if (!r.unlocked) {
      const body = modal(`<h2>🔒 ${esc(r.to_region.short_name)}</h2>
        <p>Bu viloyatga reys qilish uchun litsenziya kerak. Xaritadan sotib oling.</p>
        <button class="btn btn-primary btn-lg" id="go-map">🗺️ Xaritaga o'tish</button>`);
      $("#go-map", body).onclick = () => { closeModal(); openTab("map"); };
      return;
    }
    const car = uc.car;
    const fuelNeed = car.fuel_consumption * r.distance_km / 100;
    const stopsNeeded = Math.max(0, Math.ceil((fuelNeed - uc.fuel_level) / car.fuel_capacity));
    const warn = [];
    if (r.requires_winter_tires && !uc.has_winter_tires) warn.push(`<span class="chip danger">❄️ Qor yoki muzlama bo'lsa, qishki balonsiz yo'lga chiqib bo'lmaydi</span>`);
    if (r.requires_ac && !uc.ac_working) warn.push(`<span class="chip danger">🔥 Konditsioner buzilgan — reyting tushadi</span>`);
    if (r.requires_ac && uc.ac_working) warn.push(`<span class="chip warn">🔥 Issiq yo'l — konditsionerni yoqing (C tugmasi)</span>`);
    if (stopsNeeded > 0) warn.push(`<span class="chip warn">⛽ Yo'lda kamida ${stopsNeeded} marta zapravkaga kiring</span>`);
    if (!r.level_ok) warn.push(`<span class="chip danger">Bu marshrut ${r.required_level}-darajadan</span>`);
    if (u.energy < 15) warn.push(`<span class="chip danger">⚡ Charchadingiz — choyxonada dam oling</span>`);
    const weather = Object.entries(r.weather_pool).map(([k, v]) => `${WEATHER[k]} ${v}%`).join(" · ");
    const maxKg = uc.parcel_capacity_kg;
    const body = modal(`
      <h2>${esc(r.from_region.short_name)} → ${esc(r.to_region.short_name)}</h2>
      <p class="muted tiny">${esc(r.description)}</p>
      <div class="chips">${warn.join("")}</div>
      <p class="tiny muted">Ob-havo ehtimoli: ${weather}</p>
      <div class="field"><label>Yo'lovchilar <b id="m-pass-v">${car.seats}</b></label>
        <input type="range" id="m-pass" min="0" max="${car.seats}" value="${car.seats}"></div>
      <label class="check"><input type="checkbox" id="m-front" checked> Oldingi o'rindiq (+${som(r.front_seat_extra)})</label>
      <div class="field"><label>Pochta / yuk (${esc(r.to_region.short_name)}ga) <b id="m-kg-v">${Math.round(maxKg / 2)} kg</b></label>
        <input type="range" id="m-kg" min="0" max="${maxKg}" step="5" value="${Math.round(maxKg / 2 / 5) * 5}"></div>
      ${u.vip ? `<label class="check"><input type="checkbox" id="m-vip"> 👑 VIP mijoz (narx ×${r.vip_multiplier})</label>` : ""}
      <div class="summary" id="m-sum"></div>
      <button class="btn btn-primary btn-lg" id="m-go">🚖 Yo'lga chiqish</button>
      <p class="muted tiny center">Boshqaruv: ⬆️ gaz, ⬇️ tormoz, ⬅️➡️ rul, C — konditsioner, V — kamera, P — pauza</p>`);
    const calc = () => {
      const pass = +$("#m-pass", body).value, kg = +$("#m-kg", body).value;
      const front = $("#m-front", body).checked && pass > 0, vip = $("#m-vip", body)?.checked;
      $("#m-pass-v", body).textContent = pass;
      $("#m-kg-v", body).textContent = `${kg} kg`;
      let inc = r.fare_per_seat * pass + (front ? r.front_seat_extra : 0);
      if (vip) inc *= r.vip_multiplier;
      inc = Math.floor(inc * car.fare_multiplier * (u.vip ? 1.2 : 1));
      const parcel = r.parcel_rate_per_kg * kg;
      const fuelCost = Math.max(0, fuelNeed - uc.fuel_level) * car.fuel_unit_price * 1.1;
      $("#m-sum", body).innerHTML = `
        <div class="line"><span>Yo'lovchilar (${pass} × ${som(r.fare_per_seat)}${car.fare_multiplier !== 1 ? ` × ${car.fare_multiplier}` : ""})</span><b>${som(inc)}</b></div>
        <div class="line"><span>Pochta (${kg} kg × ${fmt(r.parcel_rate_per_kg)})</span><b>${som(parcel)}</b></div>
        ${fuelCost > 0 ? `<div class="line"><span>Yo'lda yoqilg'i (taxminan)</span><b class="red">−${som(fuelCost)}</b></div>` : ""}
        <div class="line total"><span>Taxminiy foyda</span><b class="green">${som(inc + parcel - fuelCost)}</b></div>
        <div class="tiny muted">+ toza haydasangiz choychaqa. Radar jarimasi: ${som(100000)}</div>`;
    };
    $$("input", body).forEach(i => i.oninput = calc);
    calc();
    $("#m-go", body).onclick = async () => {
      const payload = {
        route_id: r.id, reverse: r.reverse, passengers: +$("#m-pass", body).value,
        front_seat: $("#m-front", body).checked, parcel_kg: +$("#m-kg", body).value, vip: !!$("#m-vip", body)?.checked,
      };
      const trip = await call(() => API.post("/game/trips/start", payload));
      closeModal();
      startGame(trip);
    };
  }

  // ---------------------------------------------------------------- O'YIN
  let hudInterval, bubbleTimer, gtoastTimer;
  function gToast(msg, ms = 1800) {
    const el = $("#g-toast");
    el.innerHTML = msg;
    el.classList.add("show");
    clearTimeout(gtoastTimer);
    gtoastTimer = setTimeout(() => el.classList.remove("show"), ms);
  }

  function startGame(cfg) {
    state.trip = cfg;
    showScreen("game");
    $("#g-route").textContent = `${cfg.route_name} · ${cfg.distance_km} km`;
    $("#g-weather").textContent = `${WEATHER[cfg.weather]} ${cfg.temperature_c}°C`;
    $("#g-ac").classList.remove("on");
    $("#g-ac").textContent = cfg.car.has_ac ? "❄️ Konditsioner: o'chiq" : "❄️ Konditsioner buzilgan";
    const o = cfg.objects, L = cfg.game_length_m;
    $("#g-markers").innerHTML = [
      ...o.gas_stations.map(p => `<span style="left:${p / L * 100}%">⛽</span>`),
      ...o.ypx.map(p => `<span style="left:${p / L * 100}%">👮</span>`),
    ].join("");

    const game = new Game($("#game-canvas"), cfg, {
      onToast: (m, ms) => gToast(m, ms),
      onSound: (s) => Sound[s] && Sound[s](),
      onBubble: (name, text) => {
        const b = $("#g-bubble");
        b.innerHTML = `<b>${esc(name)}:</b> ${esc(text)}`;
        b.classList.remove("hidden");
        clearTimeout(bubbleTimer);
        bubbleTimer = setTimeout(() => b.classList.add("hidden"), 4500);
      },
      onACToggle: toggleAC,
      onPauseRequest: pauseMenu,
      onQuiz: (offences) => ypxQuiz(offences),
      onFinish: (result) => finishGame(result),
    });
    state.game = game;
    game.start();
    if (cfg.weather !== "ochiq") setTimeout(() => gToast(weatherTip(cfg), 3200), 2700);
    Sound.engineStart();
    hudInterval = setInterval(updateHud, 100);
  }

  function weatherTip(cfg) {
    return {
      yomgir: "🌧️ Yo'l sirpanchiq — tormoz masofasi uzayadi",
      qor: "❄️ Qor! Sekin va ehtiyot bo'lib haydang",
      muzlama: "🧊 Muzlama! Keskin rul burmang — mashina sirpanadi",
      tuman: "🌫️ Tuman — oldinni yaxshi ko'rmaysiz, tezlikni kamaytiring",
      chang: "🌪️ Chang bo'roni — ko'rinish yomon",
      jazirama: `🔥 +${cfg.temperature_c}°C — konditsionerni yoqing!`,
    }[cfg.weather] || "";
  }

  function updateHud() {
    const g = state.game; if (!g) return;
    const h = g.hud();
    $("#g-speed").textContent = h.speed;
    $(".speedo").classList.toggle("over", h.over);
    $("#g-limit").textContent = h.limit;
    $("#g-progress").style.width = `${h.progress * 100}%`;
    $("#g-km").textContent = `🏁 ${h.kmLeft.toFixed(1)} km`;
    const f = $("#g-fuel");
    f.style.width = `${h.fuel * 100}%`;
    f.style.background = h.fuel > 0.3 ? "var(--green)" : h.fuel > 0.12 ? "var(--orange)" : "var(--red)";
    const t = Math.floor(h.time);
    $("#g-time").textContent = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
    $("#g-radars").textContent = `📸 ${h.radarHits}`;
    $("#g-hits").textContent = `💥 ${h.collisions}`;
    $("#g-next").innerHTML = h.next.join("<br>") + (h.fuel < 0.15 ? `<br><b class="red">⛽ Yoqilg'i kam! Zapravkada to'xtang (o'ng qatorda)</b>` : "");
    Sound.engineSet(h.speed);
  }

  function toggleAC() {
    const on = state.game.toggleAC();
    $("#g-ac").classList.toggle("on", on);
    if (state.trip.car.has_ac) $("#g-ac").textContent = `❄️ Konditsioner: ${on ? "yoqiq" : "o'chiq"}`;
  }
  $("#g-ac").onclick = toggleAC;
  $("#g-cam").onclick = () => state.game?.toggleCamera();
  $("#g-pause").onclick = () => pauseMenu();

  // sensorli boshqaruv
  $$(".tc").forEach(btn => {
    const k = btn.dataset.key;
    const on = (e) => { e.preventDefault(); btn.classList.add("pressed"); state.game?.setKey(k, true); };
    const off = (e) => { e.preventDefault(); btn.classList.remove("pressed"); state.game?.setKey(k, false); };
    btn.addEventListener("pointerdown", on);
    btn.addEventListener("pointerup", off);
    btn.addEventListener("pointerleave", off);
    btn.addEventListener("pointercancel", off);
  });

  function pauseMenu() {
    const g = state.game; if (!g || g.ended || g.paused) return;
    g.pause();
    const body = modal(`<h2>⏸ Pauza</h2>
      <p class="muted">${esc(state.trip.route_name)}</p>
      <button class="btn btn-primary btn-lg" id="p-cont">▶ Davom etish</button>
      <p></p>
      <button class="btn btn-red btn-lg" id="p-quit">Reysni tashlab ketish</button>
      <p class="muted tiny">Tashlab ketsangiz, yo'lovchilar pul to'lamaydi va reytingingiz tushadi.</p>`,
      { onClose: () => state.game && !state.game.ended && state.game.resume() });
    $("#p-cont", body).onclick = closeModal;
    $("#p-quit", body).onclick = () => { modal.onClose = null; $("#modal").classList.add("hidden"); g.resume(); g.abort(); };
  }

  async function ypxQuiz(offences) {
    const g = state.game;
    g.pause();
    let q;
    try { q = await API.get("/quiz/random"); } catch (e) { g.resume(); return; }
    const intro = offences > 0
      ? `Inspektor: "Assalomu alaykum! Qoidabuzarlik qayd etilgan. Savolga to'g'ri javob bersangiz, jarima 50% kamayadi."`
      : `Inspektor: "Assalomu alaykum! Hujjatlar joyida. Kichik savol — YHQni bilasizmi?"`;
    const body = modal(`<div class="big-emoji">👮‍♂️</div><h2>YPX posti</h2>
      <p class="muted tiny">${intro}</p>
      <p><b>${esc(q.text)}</b></p>
      <div id="q-opts">${q.options.map((o, i) => `<button class="quiz-opt" data-i="${i}">${esc(o)}</button>`).join("")}</div>
      <div id="q-res"></div>`, { closable: false });
    $$(".quiz-opt", body).forEach(b => b.onclick = async () => {
      $$(".quiz-opt", body).forEach(x => x.disabled = true);
      let r;
      try { r = await API.post(`/quiz/${q.id}/answer`, { answer_index: +b.dataset.i, trip_id: state.trip.trip_id }); }
      catch (e) { toast(e.message, "error"); closeModal(); g.resume(); return; }
      $$(".quiz-opt", body)[r.correct_index].classList.add("correct");
      if (!r.correct) b.classList.add("wrong");
      (r.correct ? Sound.ok : Sound.bad)();
      $("#q-res", body).innerHTML = `
        <div class="fact"><h4>${r.correct ? "✅ To'g'ri!" : "❌ Noto'g'ri"}</h4>${esc(r.explanation)}
        ${r.knowledge_points ? `<p class="yellow">+${r.knowledge_points} bilim bali</p>` : ""}</div>
        <button class="btn btn-primary btn-lg" id="q-go">${r.correct ? "Rahmat, oq yo'l!" : "Tushundim, davom etamiz"}</button>`;
      $("#q-go", body).onclick = () => { closeModal(); g.resume(); };
    });
  }

  async function practiceQuiz() {
    const q = await call(() => API.get("/quiz/random"));
    const body = modal(`<div class="big-emoji">📘</div><h2>YHQ mashq</h2>
      <p><b>${esc(q.text)}</b></p>
      <div>${q.options.map((o, i) => `<button class="quiz-opt" data-i="${i}">${esc(o)}</button>`).join("")}</div>
      <div id="q-res"></div>`);
    $$(".quiz-opt", body).forEach(b => b.onclick = async () => {
      $$(".quiz-opt", body).forEach(x => x.disabled = true);
      const r = await call(() => API.post(`/quiz/${q.id}/answer`, { answer_index: +b.dataset.i }));
      $$(".quiz-opt", body)[r.correct_index].classList.add("correct");
      if (!r.correct) b.classList.add("wrong");
      (r.correct ? Sound.ok : Sound.bad)();
      $("#q-res", body).innerHTML = `<div class="fact"><h4>${r.correct ? "✅ To'g'ri!" : "❌ Noto'g'ri"}</h4>${esc(r.explanation)}</div>
        <button class="btn btn-primary btn-lg" id="q-next">Keyingi savol ➜</button>`;
      $("#q-next", body).onclick = practiceQuiz;
    });
  }

  async function finishGame(result) {
    clearInterval(hudInterval);
    Sound.engineStop();
    const cfg = state.trip;
    let res;
    try {
      res = await call(() => API.post(`/game/trips/${cfg.trip_id}/finish`, result));
    } catch (e) {
      exitGame();
      return;
    }
    setUser(res.user);
    if (res.completed) Sound.coin();
    const stars = "★".repeat(Math.round(res.rating)) + "☆".repeat(5 - Math.round(res.rating));
    const line = (label, v, cls = "") => v ? `<div class="line"><span>${label}</span><b class="${cls}">${v > 0 && cls !== "red" ? "+" : ""}${cls === "red" ? "−" : ""}${som(Math.abs(v))}</b></div>` : "";
    const body = modal(`
      <div class="big-emoji">${res.completed ? (res.clean ? "🏆" : "🏁") : "😞"}</div>
      <h2 class="center">${res.completed ? `${esc(res.destination.short_name)}ga yetib keldingiz!` : "Reys muvaffaqiyatsiz"}</h2>
      ${!res.completed && result.reason ? `<p class="center muted">${esc(result.reason)}</p>` : ""}
      ${res.completed ? `<p class="center muted tiny">${esc(res.destination.greeting)}</p>` : ""}
      <p class="center"><span class="stars" style="font-size:1.4rem">${stars}</span><br><small class="muted">Yo'lovchilar bahosi ${res.rating}</small></p>
      ${res.ac_problem ? `<p class="center red tiny">Yo'lovchilar issiqdan shikoyat qilishdi (konditsioner).</p>` : ""}
      <div class="summary">
        ${line(res.picked_up ? `Yo'lovchilar (🚏 bekatdan +${res.picked_up} kishi)` : "Yo'lovchilar", res.income_passengers)}
        ${line("Pochta / yuk", res.income_parcels)}
        ${line("Choychaqa 😊", res.tips)}
        ${line(`Yo'lda yoqilg'i (${res.fuel_refueled} birlik)`, res.fuel_cost, "red")}
        ${line(`Jarimalar (YHQ to'g'ri javoblar: ${res.quiz_correct}/${res.quiz_total})`, res.fines, "red")}
        ${line("Lizing to'lovi (bank)", res.loan_deduction, "red")}
        <div class="line total"><span>Sof daromad</span><b class="${res.net_income >= 0 ? "green" : "red"}">${som(res.net_income)}</b></div>
      </div>
      <p class="center">+${res.xp_gained} XP ${res.levels_gained ? `<br><b class="yellow">🎉 Yangi daraja: ${res.new_level}!</b>` : ""}
      ${res.clean ? `<br><span class="green">✨ Toza reys — qoidabuzarliksiz!</span>` : ""}</p>
      ${res.fact ? `<div class="fact"><h4>📚 Bilasizmi? ${esc(res.fact.title)}</h4>${esc(res.fact.text)}
        ${res.fact.knowledge_points ? `<p class="yellow tiny">+${res.fact.knowledge_points} bilim bali (yangi viloyat!)</p>` : ""}</div>` : ""}
      <button class="btn btn-primary btn-lg" id="r-ok">Pitakka qaytish</button>`, { onClose: exitGame });
    $("#r-ok", body).onclick = closeModal;
  }

  function exitGame() {
    if (state.game) { state.game.destroy(); state.game = null; }
    clearInterval(hudInterval);
    Sound.engineStop();
    $("#g-bubble").classList.add("hidden");
    showScreen("main");
    openTab("pitak");
  }

  // ---------------------------------------------------------------- XARITA
  // O'zbekiston konturi (soddalashtirilgan), hududlar bilan bir xil 0..100 koordinatada
  const UZ_POINTS = [[2, 22], [20, 12], [35, 10], [45, 20], [52, 30], [60, 36], [68, 34], [74, 28], [80, 30], [84, 36],
    [92, 38], [99, 44], [98, 50], [92, 56], [84, 57], [78, 55], [74, 60], [72, 66], [70, 80], [68, 94], [62, 96], [60, 86],
    [54, 78], [48, 72], [40, 68], [34, 62], [28, 56], [20, 52], [12, 46], [4, 40]];
  async function renderMap() {
    const [regions, routes, me] = await Promise.all([API.get("/game/regions"), API.get("/game/routes"), API.get("/auth/me")]);
    setUser(me);
    state.regions = regions;
    const cur = me.current_region_id;
    const pos = (r) => [r.map_x, r.map_y * 0.72];
    const byId = Object.fromEntries(regions.map(r => [r.id, r]));
    const lines = routes.map(rt => {
      const a = byId[rt.from_region.id], b = byId[rt.to_region.id];
      const [x1, y1] = pos(a), [x2, y2] = pos(b);
      return `<line class="route-line" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    }).join("");
    const dots = regions.map(r => {
      const [x, y] = pos(r);
      const color = r.id === cur ? "var(--yellow)" : r.unlocked ? "var(--green)" : "#64748b";
      return `<g class="reg" data-id="${r.id}">
        ${r.id === cur ? `<circle class="pulse" cx="${x}" cy="${y}" r="3"/>` : ""}
        <circle cx="${x}" cy="${y}" r="${r.id === cur ? 2.4 : 1.9}" fill="${color}"/>
        <text x="${x}" y="${y - 3}">${esc(r.short_name)}</text></g>`;
    }).join("");
    const outline = "M" + UZ_POINTS.map(([x, y]) => `${x},${(y * 0.72).toFixed(1)}`).join(" L") + " Z";
    $("#map").innerHTML = `<path class="country" d="${outline}"/>${lines}${dots}`;
    $$("#map .reg").forEach(g => g.onclick = () => openRegion(+g.dataset.id));
    $("#region-list").innerHTML = regions.map(r => `
      <div class="route" data-id="${r.id}">
        <div class="r-head"><span class="r-name">${r.id === cur ? "📍 " : r.unlocked ? "✅ " : "🔒 "}${esc(r.name)}</span>
        <span class="${r.unlocked ? "green" : "yellow"} tiny">${r.unlocked ? "Ochiq" : `${som(r.license_price)} · ${r.required_level}-daraja`}</span></div>
        <div class="chips"><span class="chip">🏙️ ${esc(r.center_city)}</span><span class="chip">🍲 ${esc(r.specialty_food)}</span><span class="chip">📦 ${esc(r.parcel_goods)}</span></div>
      </div>`).join("");
    $$("#region-list .route").forEach(el => el.onclick = () => openRegion(+el.dataset.id));
  }

  async function openRegion(id) {
    const r = await call(() => API.get(`/game/regions/${id}`));
    const u = state.user;
    const canBuy = !r.unlocked && u.level >= r.required_level && u.balance >= r.license_price;
    const body = modal(`
      <h2>${esc(r.name)}</h2>
      <p class="muted">${esc(r.greeting)}</p>
      <div class="chips"><span class="chip">🏙️ Markaz: ${esc(r.center_city)}</span><span class="chip">🚏 ${esc(r.pitak_name)}</span>
        <span class="chip">🚗 Raqam kodi: ${esc(r.plate_code)}</span></div>
      <div class="chips" style="margin-top:6px"><span class="chip">🍲 ${esc(r.specialty_food)} (+${r.specialty_food_energy} energiya)</span>
        <span class="chip">📦 ${esc(r.parcel_goods)}</span></div>
      ${r.unlocked ? `<p class="green">✅ Litsenziya bor — bu viloyatga reys qila olasiz.</p>` : `
        <div class="summary"><div class="line"><span>Litsenziya narxi</span><b>${som(r.license_price)}</b></div>
        <div class="line"><span>Kerakli daraja</span><b class="${u.level >= r.required_level ? "green" : "red"}">${r.required_level} (sizda ${u.level})</b></div></div>
        <button class="btn btn-primary btn-lg" id="buy-lic" ${canBuy ? "" : "disabled"}>🔓 Litsenziya sotib olish</button>`}
      <h3>📚 Ta'limiy faktlar</h3>
      ${r.facts.map(f => `<div class="fact"><h4>${esc(f.title)}</h4>${esc(f.text)}</div>`).join("")}`);
    const btn = $("#buy-lic", body);
    if (btn) btn.onclick = async () => {
      const res = await call(() => API.post(`/game/regions/${id}/unlock`), `${r.short_name} litsenziyasi olindi! 🎉`);
      setUser(res.user);
      closeModal();
      renderMap();
    };
  }

  // ---------------------------------------------------------------- GARAJ
  $$("#garage-tabs .tab").forEach(t => t.onclick = () => {
    $$("#garage-tabs .tab").forEach(x => x.classList.toggle("active", x === t));
    $("#garage-mine").classList.toggle("hidden", t.dataset.tab !== "mine");
    $("#garage-salon").classList.toggle("hidden", t.dataset.tab !== "salon");
    if (t.dataset.tab === "salon") renderSalon(); else renderGarage();
  });

  async function renderGarage() {
    const g = await API.get("/garage");
    state.garage = g;
    const passive = g.cars.some(c => c.hired_driver_name);
    $("#garage-mine").innerHTML = `
      ${passive ? `<div class="card row gap"><div class="flex1"><b>🚕 Avtopark daromadi</b><br><small class="muted">Yollangan haydovchilardan yig'ilgan</small></div>
        <b class="green">${som(g.passive_pending)}</b><button class="btn btn-green btn-sm" id="collect">Yig'ish</button></div>` : ""}
      ${g.loans.filter(l => l.status !== "paid").map(l => `
        <div class="card"><b>🏦 ${esc(l.bank_name)} — lizing</b>
        <div class="meter">${bar(l.progress_pct, "var(--blue)")} ${l.progress_pct}%</div>
        <div class="specs"><span>Qarz: <b>${som(l.total_due)}</b></span><span>Qoldi: <b>${som(l.remaining)}</b></span>
        <span>Har reysdan: <b>${l.deduction_pct}%</b></span><span>Ustama: <b>${l.interest_pct}%</b></span></div>
        <div class="row gap" style="margin-top:8px"><input type="number" class="flex1" id="loan-amt-${l.id}" value="${Math.min(l.remaining, Math.max(0, g.balance))}">
        <button class="btn btn-secondary btn-sm" data-loan="${l.id}">Muddatidan oldin to'lash</button></div></div>`).join("")}
      ${g.cars.map(c => carCard(c, g)).join("")}
      <p class="muted tiny center">Maslahat: 2+ mashinangiz bo'lsa, birini haydovchiga topshirib passiv daromad oling.</p>`;
    g.cars.forEach(c => drawCarPreview($(`#pv-${c.id}`), c.car, c.color));
    $("#collect") && ($("#collect").onclick = async () => {
      const r = await call(() => API.post("/garage/collect"));
      Sound.coin(); toast(`+${som(r.collected)} avtoparkdan`, "ok"); refreshUser(); renderGarage();
    });
    $$("[data-loan]").forEach(b => b.onclick = async () => {
      const amount = +$(`#loan-amt-${b.dataset.loan}`).value;
      await call(() => API.post(`/garage/loans/${b.dataset.loan}/pay`, { amount }), "To'lov qabul qilindi");
      refreshUser(); renderGarage();
    });
    $$("[data-act]").forEach(b => b.onclick = () => carAction(+b.dataset.id, b.dataset.act));
  }

  function carCard(c, g) {
    const car = c.car;
    const up = g.upgrades;
    const repairCost = Math.round((100 - c.condition) * g.prices.repair_per_pct * (0.5 + car.price / 40000000));
    const fuelCost = Math.round((car.fuel_capacity - c.fuel_level) * car.fuel_unit_price);
    const btn = (act, label, cond = true) => cond ? `<button class="btn btn-secondary btn-sm" data-id="${c.id}" data-act="${act}">${label}</button>` : "";
    return `<div class="card car-card">
      <div class="car-top"><canvas id="pv-${c.id}" style="width:96px;height:60px"></canvas>
        <div class="flex1"><h4>${esc(car.brand)} ${esc(car.name)} ${c.is_active ? `<span class="badge">Haydayapsiz</span>` : ""}
        ${c.is_leased ? `<span class="badge blue">Lizing</span>` : ""}</h4>
        <span class="plate">${esc(c.plate_number)}</span> <small class="muted">${fmt(c.mileage_km)} km</small></div></div>
      <div class="meter">⛽ ${bar(c.fuel_level / car.fuel_capacity * 100)} ${c.fuel_level.toFixed(1)} ${car.fuel_unit}</div>
      <div class="meter">🔧 ${bar(c.condition)} ${Math.round(c.condition)}%</div>
      <div class="meter">🛢️ ${bar(c.oil_health)} moy ${c.oil_health}%</div>
      <div class="chips">
        ${c.has_winter_tires ? `<span class="chip ok">❄️ Qishki balon</span>` : ""}
        ${c.engine_upgrade ? `<span class="chip ok">🔥 Motor +${c.engine_upgrade}</span>` : ""}
        ${c.has_roof_rack ? `<span class="chip ok">📦 Tom bagajnik</span>` : ""}
        ${c.has_tinted_windows ? `<span class="chip ok">🕶️ Tonirovka</span>` : ""}
        ${c.has_dvr ? `<span class="chip ok">📹 DVR</span>` : ""}
        ${!c.ac_working ? `<span class="chip danger">❄️ Konditsioner buzuq</span>` : ""}
        ${c.hired_driver_name ? `<span class="chip warn">👨‍✈️ ${esc(c.hired_driver_name)} (${"★".repeat(c.hired_driver_skill)}) · ${som(c.daily_passive_income)}/kun</span>` : ""}
      </div>
      <div class="actions">
        ${btn("activate", "🚖 Haydash", !c.is_active && !c.hired_driver_name)}
        ${btn("refuel", `⛽ To'ldirish (${fmt(fuelCost)})`, fuelCost > 0)}
        ${btn("repair", `🔧 Ta'mir (${fmt(repairCost)})`, c.condition < 99.5)}
        ${btn("oil", `🛢️ Moy (${fmt(g.prices.oil_change)})`, c.oil_health < 70)}
        ${btn("upgrade", "⚙️ Tyuning")}
        ${btn("plate", "🔢 Raqam")}
        ${btn("hire", "👨‍✈️ Haydovchi yollash", !c.is_active && !c.hired_driver_name && g.cars.length > 1)}
        ${btn("fire", "Haydovchini bo'shatish", !!c.hired_driver_name)}
        ${btn("sell", "💸 Sotish", !c.is_leased && g.cars.length > 1 && !c.hired_driver_name)}
      </div></div>`;
  }

  async function carAction(id, act) {
    const g = state.garage, c = g.cars.find(x => x.id === id);
    const done = async (p, msg) => { await call(() => p, msg); await refreshUser(); renderGarage(); };
    if (act === "activate") return done(API.post(`/garage/${id}/activate`), `${c.car.name} — endi shuni haydaysiz`);
    if (act === "refuel") return done(API.post(`/garage/${id}/refuel`), "⛽ Yoqilg'i quyildi");
    if (act === "repair") return done(API.post(`/garage/${id}/repair`), "🔧 Mashina ta'mirlandi");
    if (act === "oil") return done(API.post(`/garage/${id}/oil`), "🛢️ Moy almashtirildi");
    if (act === "fire") return done(API.post(`/garage/${id}/fire`), "Haydovchi bo'shatildi");
    if (act === "sell") {
      const value = Math.round((c.purchase_price || c.car.price) * 0.6 * c.condition / 100);
      if (!confirm(`${c.car.name} ni ${som(value)} ga sotasizmi?`)) return;
      return done(API.post(`/garage/${id}/sell`), `Sotildi: +${som(value)}`);
    }
    if (act === "upgrade") {
      const items = Object.entries(g.upgrades).map(([k, u]) => {
        const price = u.price * (k === "engine" ? c.engine_upgrade + 1 : 1);
        const owned = (k === "winter_tires" && c.has_winter_tires) || (k === "roof_rack" && c.has_roof_rack)
          || (k === "ac_fix" && c.ac_working) || (k === "tint" && c.has_tinted_windows) || (k === "dvr" && c.has_dvr)
          || (k === "engine" && c.engine_upgrade >= 3);
        return `<div class="card row gap"><div class="flex1"><b>${esc(u.title)}</b>${k === "engine" ? ` <small class="muted">(${c.engine_upgrade}/3)</small>` : ""}</div>
          <button class="btn ${owned ? "btn-secondary" : "btn-primary"} btn-sm" data-up="${k}" ${owned ? "disabled" : ""}>${owned ? "✓ Bor" : som(price)}</button></div>`;
      }).join("");
      const body = modal(`<h2>⚙️ Tyuning — ${esc(c.car.name)}</h2>
        <p class="muted tiny">Qishki balon — dovonlar uchun shart. Konditsioner — cho'lda reyting. Tom bagajnik — ko'proq pochta.</p>${items}`);
      $$("[data-up]", body).forEach(b => b.onclick = async () => {
        await call(() => API.post(`/garage/${id}/upgrade`, { item: b.dataset.up }), "O'rnatildi!");
        closeModal(); await refreshUser(); renderGarage();
      });
      return;
    }
    if (act === "plate") {
      const code = state.user.current_region ? "" : "01";
      const body = modal(`<h2>🔢 Chiroyli davlat raqami</h2>
        <p class="muted tiny">Format: 01 A 777 AA. Takrorlanuvchi raqamlar (777, 001) va bir xil harflar qimmatroq.</p>
        <input id="pl-in" placeholder="01 A 777 AA" value="${esc(code || c.plate_number)}" style="text-transform:uppercase">
        <div class="summary" id="pl-info">Raqamni kiriting...</div>
        <button class="btn btn-primary btn-lg" id="pl-buy" disabled>Sotib olish</button>`);
      let timer;
      $("#pl-in", body).oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          try {
            const r = await API.get(`/garage/plate-price?plate=${encodeURIComponent($("#pl-in", body).value)}`);
            $("#pl-info", body).innerHTML = `<span class="plate">${esc(r.plate)}</span> — <b>${som(r.price)}</b> ${r.taken ? `<span class="red">(band)</span>` : ""}`;
            $("#pl-buy", body).disabled = r.taken;
          } catch (e) { $("#pl-info", body).textContent = e.message; $("#pl-buy", body).disabled = true; }
        }, 300);
      };
      $("#pl-buy", body).onclick = async () => {
        await call(() => API.post(`/garage/${id}/plate`, { plate: $("#pl-in", body).value }), "Yangi raqam o'rnatildi!");
        closeModal(); await refreshUser(); renderGarage();
      };
      return;
    }
    if (act === "hire") {
      const body = modal(`<h2>👨‍✈️ Haydovchi yollash</h2>
        <p class="muted tiny">Haydovchi ${esc(c.car.name)} da ishlaydi va kuniga daromad olib keladi (siz o'yinda bo'lmasangiz ham, 3 kungacha yig'iladi).
        Tajribali haydovchi ko'proq ishlaydi, lekin ulushi ham katta.</p>
        ${[1, 2, 3, 4, 5].map(s => {
          const gross = c.car.daily_rent_income * (0.8 + 0.1 * s);
          const net = Math.round(gross * (100 - g.prices.hire_salary_pct[s]) / 100);
          return `<div class="card row gap"><div class="flex1"><b>${"★".repeat(s)}${"☆".repeat(5 - s)}</b><br>
            <small class="muted">Ulushi ${g.prices.hire_salary_pct[s]}% · sizga ~${som(net)}/kun</small></div>
            <button class="btn btn-primary btn-sm" data-skill="${s}">${som(g.prices.hire_per_skill * s)}</button></div>`;
        }).join("")}`);
      $$("[data-skill]", body).forEach(b => b.onclick = async () => {
        await call(() => API.post(`/garage/${id}/hire`, { skill: +b.dataset.skill }), "Haydovchi ishga tushdi!");
        closeModal(); await refreshUser(); renderGarage();
      });
    }
  }

  async function renderSalon() {
    const cars = await API.get("/garage/catalog");
    const u = state.user;
    $("#garage-salon").innerHTML = `<p class="muted tiny">💡 Lizing: ${20}% boshlang'ich to'lov, qolgani har reys tushumidan 30% ushlanadi (ustama 25%). Bir vaqtda bitta lizing.</p>
      <div class="card-grid">${cars.map(c => `
      <div class="card car-card">
        <canvas id="sc-${c.id}" style="width:100%;height:80px"></canvas>
        <h4>${esc(c.brand)} ${esc(c.name)} ${c.owned ? `<span class="badge gray">Bor</span>` : ""} ${c.is_exclusive ? `<span class="badge">Eksklyuziv</span>` : ""}</h4>
        <span class="chip">${CATEGORY[c.category]}</span>
        <p class="muted tiny">${esc(c.description)}</p>
        <div class="specs">
          <span>Yo'lovchi: <b>${c.seats}</b></span><span>${FUEL[c.fuel_type]}: <b>${c.fuel_consumption}/100km</b></span>
          <span>Tezlik: <b>${c.max_speed}</b></span><span>Zapas: <b>${c.range_km} km</b></span>
          <span>Tarif: <b>×${c.fare_multiplier}</b></span><span>Pochta: <b>${c.max_parcel_kg} kg</b></span>
          <span>Avtopark: <b>${fmt(c.daily_rent_income)}/kun</b></span><span>Daraja: <b class="${c.level_ok ? "" : "red"}">${c.required_level}</b></span>
        </div>
        ${c.diamond_price ? `<button class="btn btn-primary" data-buy="${c.id}" data-mode="diamonds" ${c.level_ok && u.diamonds >= c.diamond_price ? "" : "disabled"}>💎 ${fmt(c.diamond_price)} olmos</button>`
          : `<div class="actions">
            <button class="btn btn-primary btn-sm flex1" data-buy="${c.id}" data-mode="cash" ${c.level_ok && u.balance >= c.price ? "" : "disabled"}>💰 ${som(c.price)}</button>
            ${c.leasable ? `<button class="btn btn-secondary btn-sm flex1" data-buy="${c.id}" data-mode="lease" ${c.level_ok && u.balance >= c.price * 0.2 ? "" : "disabled"}>🏦 Lizing (${som(c.price * 0.2)})</button>` : ""}
          </div>`}
        ${c.vip_only ? `<p class="tiny yellow">👑 Faqat VIP litsenziya bilan</p>` : ""}
      </div>`).join("")}</div>`;
    cars.forEach(c => drawCarPreview($(`#sc-${c.id}`), c));
    $$("[data-buy]").forEach(b => b.onclick = async () => {
      const mode = b.dataset.mode;
      const car = cars.find(c => c.id === +b.dataset.buy);
      const what = mode === "lease" ? `lizingga (boshlang'ich ${som(car.price * 0.2)})` : mode === "diamonds" ? `${car.diamond_price} olmosga` : `${som(car.price)} ga`;
      if (!confirm(`${car.name} ni ${what} olasizmi?`)) return;
      const r = await call(() => API.post("/garage/buy", { car_id: car.id, lease: mode === "lease", use_diamonds: mode === "diamonds" }),
        `🎉 ${car.name} garajingizda! Raqam: ${""}`);
      setUser(r.user);
      toast(`🎉 ${car.name} garajingizda! Raqam: ${r.user_car.plate_number}`, "ok");
      renderSalon();
    });
  }

  // ---------------------------------------------------------------- REYTING
  let lbPeriod = "weekly";
  $$("#lb-tabs .tab").forEach(t => t.onclick = () => {
    $$("#lb-tabs .tab").forEach(x => x.classList.toggle("active", x === t));
    lbPeriod = t.dataset.tab; renderRating();
  });
  async function renderRating() {
    const lb = await API.get(`/leaderboard?period=${lbPeriod}`);
    const medal = (r) => ({ 1: "🥇", 2: "🥈", 3: "🥉" }[r] || r);
    const row = (e, me) => `<div class="lb-row ${me ? "me" : ""}">
      <div class="lb-rank">${medal(e.rank)}</div>
      <div class="lb-name"><b>${esc(e.display_name)}</b><small>${esc(e.title)} · ${e.regions_visited} viloyat · ${e.trips} reys · ${fmt(e.distance_km)} km</small></div>
      <div class="lb-score">${fmt(e.score)}</div></div>`;
    $("#lb-me").innerHTML = lb.me ? `<p class="muted tiny">Sizning o'rningiz:</p>${row(lb.me, true)}` : `<p class="muted">Reyting uchun reys qiling! 🚖</p>`;
    $("#lb-list").innerHTML = lb.top.length ? lb.top.map(e => row(e, state.user && e.user_id === state.user.id)).join("") : `<p class="muted center">Hali hech kim yo'q — birinchi bo'ling!</p>`;
  }

  // ---------------------------------------------------------------- DO'KON
  async function renderShop() {
    const s = await API.get("/shop/products");
    $("#shop-note").innerHTML = s.test_mode
      ? "🧪 Test rejimi: xaridlar bepul sinov uchun. Haqiqiy Click / Payme to'lovlari hali ulanmagan."
      : "Click / Payme orqali to'lov tez orada ishga tushadi.";
    $("#exchange-rate").textContent = `1 💎 = ${fmt(s.diamond_to_coins)} so'm`;
    $("#shop-list").innerHTML = s.products.map(p => `
      <div class="card">
        ${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ""}
        <h4>${{ diamonds: "💎", coins: "💰", vip_license: "👑", exclusive_car: "🚘", plate: "🔢" }[p.product_type] || ""} ${esc(p.title)}</h4>
        <p class="muted tiny">${esc(p.description || (p.car ? p.car.description : ""))}</p>
        <button class="btn btn-primary" style="width:100%" data-sku="${p.sku}" ${s.test_mode ? "" : "disabled"}>${fmt(p.price_uzs)} so'm ${s.test_mode ? "(test)" : ""}</button>
      </div>`).join("");
    $$("[data-sku]").forEach(b => b.onclick = async () => {
      const r = await call(() => API.post(`/shop/test-purchase/${b.dataset.sku}`));
      setUser(r.user); Sound.coin(); toast(`✅ ${r.message}`, "ok");
    });
  }
  $("#btn-exchange").onclick = async () => {
    const r = await call(() => API.post("/shop/exchange", { diamonds: +$("#exchange-amount").value }));
    setUser(r.user); toast(`+${som(r.coins)}`, "ok");
  };

  // ---------------------------------------------------------------- PROFIL
  async function renderProfile() {
    const u = await API.get("/auth/me");
    setUser(u);
    const s = u.stats;
    const trips = await API.get("/game/trips?limit=10");
    $("#profile-box").innerHTML = `
      <div class="card">
        <h2 style="margin:0">${esc(u.display_name)} ${u.vip ? `<span class="badge">👑 VIP</span>` : ""}</h2>
        <p class="muted tiny">@${esc(u.username)} · ${u.level}-daraja · ⭐ ${u.rating} · 📚 ${u.knowledge_points} bilim bali</p>
        <div class="specs">
          <span>Reyslar: <b>${s.total_trips}</b></span><span>Toza reyslar: <b>${s.clean_trips}</b></span>
          <span>Masofa: <b>${fmt(s.total_km)} km</b></span><span>Yo'lovchilar: <b>${s.total_passengers}</b></span>
          <span>Daromad: <b>${som(s.total_earned)}</b></span><span>Jarimalar: <b>${som(s.fines_paid)}</b></span>
          <span>Eng uzun toza seriya: <b>${s.best_clean_streak}</b></span><span>YHQ: <b>${s.quiz_correct}/${s.quiz_total}</b></span>
          <span>Avtopark daromadi: <b>${som(s.passive_income_total)}</b></span><span>Qoidabuzarlik: <b>${s.violations}</b></span>
        </div>
      </div>
      ${u.is_guest ? `<div class="card"><h4>💾 Akkauntni saqlash</h4>
        <p class="muted tiny">Siz mehmon sifatida o'ynayapsiz. Login va parol qo'ysangiz, progress boshqa qurilmada ham saqlanadi.</p>
        <form id="upg" class="form"><input name="display_name" placeholder="Ismingiz" value="${esc(u.display_name)}">
        <input name="username" placeholder="Login" required><input name="password" type="password" placeholder="Parol (6+ belgi)" required minlength="6">
        <button class="btn btn-primary" type="submit">Saqlash</button></form></div>` : ""}
      <div class="card">
        <h4>⚙️ Sozlamalar</h4>
        <label class="check"><input type="checkbox" id="set-sound" ${u.settings.sound !== false ? "checked" : ""}> Ovoz effektlari</label>
        <div class="row gap"><input id="set-name" value="${esc(u.display_name)}" class="flex1"><button class="btn btn-secondary btn-sm" id="set-save">Ismni saqlash</button></div>
      </div>
      <h3>🧾 Oxirgi reyslar</h3>
      <div class="list">${trips.length ? trips.map(t => `<div class="lb-row">
        <div class="lb-name"><b>${esc(t.route_name || "—")}</b><small>${{ completed: "✅", failed: "❌", cancelled: "⏹", in_progress: "🚗" }[t.status]} ${WEATHER[t.weather] || ""} · ${t.distance_km} km · ⭐ ${t.rating_given}</small></div>
        <div class="lb-score ${t.net_income >= 0 ? "green" : "red"}">${fmt(t.net_income)}</div></div>`).join("") : `<p class="muted">Hali reys yo'q</p>`}</div>
      ${u.is_admin ? `<p><a class="btn btn-secondary" href="/admin" style="display:block;text-align:center;text-decoration:none">🛠 Admin panel</a></p>` : ""}
      <p><button class="btn btn-red btn-lg" id="logout">Chiqish</button></p>`;
    const upg = $("#upg");
    if (upg) upg.onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(upg));
      const r = await call(() => API.post("/auth/upgrade", f), "Akkaunt saqlandi! 🎉");
      API.setToken(r.access_token); setUser(r.user); renderProfile();
    };
    $("#set-sound").onchange = async (e) => setUser(await call(() => API.patch("/auth/me", { settings: { sound: e.target.checked } })));
    $("#set-save").onclick = async () => setUser(await call(() => API.patch("/auth/me", { display_name: $("#set-name").value }), "Saqlandi"));
    $("#logout").onclick = () => {
      if (u.is_guest && !confirm("Mehmon akkauntidan chiqsangiz, shu qurilmada qayta 'Mehmon' bosib davom etasiz. Chiqasizmi?")) return;
      API.setToken(null); state.user = null; currentTab = null; showScreen("auth");
    };
  }

  // ---------------------------------------------------------------- ishga tushirish
  async function boot() {
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    if (!API.token) return showScreen("auth");
    try {
      setUser(await API.get("/auth/me"));
      route();
    } catch (_) { showScreen("auth"); }
  }
  boot();
})();
