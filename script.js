/* GoalZone — automatically selectable daily fixtures */
"use strict";

const LEAGUES = [
  { id: "eng.1", name: "Premier League", country: "Angliya" },
  { id: "esp.1", name: "La Liga", country: "Ispaniya" },
  { id: "ita.1", name: "Serie A", country: "Italiya" },
  { id: "ger.1", name: "Bundesliga", country: "Germaniya" },
  { id: "fra.1", name: "Ligue 1", country: "Fransiya" },
  { id: "uefa.champions", name: "Champions League", country: "Yevropa" },
  { id: "fifa.world", name: "Jahon chempionati", country: "Xalqaro" }
];

const state = { date: startOfToday(), league: "all", requestId: 0 };

document.addEventListener("DOMContentLoaded", () => {
  initAOS();
  initNavigation();
  initDatePicker();
  initDayStrip();
  initLeagueFilters();
  initBackToTop();
  loadMatches();
});

function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function initAOS() {
  if (window.AOS) AOS.init({ duration: 750, easing: "ease-out-cubic", once: true, offset: 70 });
}

function dateToInputValue(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function inputValueToDate(value) {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function dateKey(date) {
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
}

function formatDate(date) {
  return new Intl.DateTimeFormat("uz-UZ", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  }).format(date);
}

function initDatePicker() {
  const picker = document.getElementById("matchDate");
  picker.value = dateToInputValue(state.date);
  picker.addEventListener("change", () => {
    if (!picker.value) return;
    state.date = inputValueToDate(picker.value);
    renderDayStrip();
    loadMatches();
  });
}

function initDayStrip() {
  renderDayStrip();
}

function renderDayStrip() {
  const strip = document.getElementById("dayStrip");
  const start = new Date(state.date);
  start.setDate(start.getDate() - 3);

  strip.innerHTML = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    const active = dateToInputValue(day) === dateToInputValue(state.date);
    const weekday = new Intl.DateTimeFormat("uz-UZ", { weekday: "short" }).format(day);
    return `<button class="day-button${active ? " active" : ""}" data-date="${dateToInputValue(day)}">
      <span>${escapeHTML(weekday)}</span><strong>${day.getDate()}</strong>
    </button>`;
  }).join("");

  strip.querySelectorAll(".day-button").forEach((button) => {
    button.addEventListener("click", () => {
      state.date = inputValueToDate(button.dataset.date);
      document.getElementById("matchDate").value = dateToInputValue(state.date);
      renderDayStrip();
      loadMatches();
    });
  });
}

function initLeagueFilters() {
  const select = document.getElementById("leagueFilter");
  select.addEventListener("change", () => {
    state.league = select.value;
    updateLeagueCards();
    loadMatches();
  });

  document.querySelectorAll(".league-card").forEach((card) => {
    card.addEventListener("click", () => {
      state.league = card.dataset.league;
      select.value = state.league;
      updateLeagueCards();
      document.getElementById("matches").scrollIntoView({ behavior: "smooth" });
      loadMatches();
    });
  });

  document.getElementById("refreshBtn").addEventListener("click", loadMatches);
}

function updateLeagueCards() {
  document.querySelectorAll(".league-card").forEach((card) => {
    card.classList.toggle("active", card.dataset.league === state.league);
  });
}

function initNavigation() {
  const toggle = document.getElementById("menuToggle");
  const links = document.getElementById("navLinks");
  toggle.addEventListener("click", () => {
    const open = links.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
  });
  links.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
    links.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
  }));
}

function initBackToTop() {
  const button = document.getElementById("backToTop");
  window.addEventListener("scroll", () => button.classList.toggle("visible", window.scrollY > 400), { passive: true });
  button.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
}

function selectedLeagueIds() {
  return state.league === "all" ? LEAGUES.map((league) => league.id) : [state.league];
}

async function loadMatches() {
  const list = document.getElementById("matchList");
  const count = document.getElementById("matchCount");
  document.getElementById("scheduleDate").textContent = formatDate(state.date);
  count.textContent = "O'yinlar yuklanmoqda...";
  list.innerHTML = '<div class="loading-state"><span class="loader"></span><p>O‘yinlar yuklanmoqda...</p></div>';

  const requestId = ++state.requestId;
  const key = dateKey(state.date);

  try {
    const results = await Promise.all(selectedLeagueIds().map(async (id) => {
      const endpoint = `https://site.api.espn.com/apis/site/v2/sports/soccer/${id}/scoreboard?dates=${key}`;
      const response = await fetch(endpoint);
      if (!response.ok) throw new Error("Jadval xizmati hozir javob bermayapti.");
      return { id, payload: await response.json() };
    }));

    if (requestId !== state.requestId) return;

    const fixtures = results.flatMap(({ id, payload }) =>
      (payload.events || []).map((event) => ({ ...event, leagueId: id }))
    ).sort((a, b) => new Date(a.date) - new Date(b.date));

    count.textContent = `${fixtures.length} ta uchrashuv topildi`;
    if (!fixtures.length) {
      list.innerHTML = '<div class="empty-state"><strong>Bu sanada o‘yinlar topilmadi.</strong><p>Boshqa kunni tanlang yoki barcha ligalarni ko‘ring.</p></div>';
      return;
    }
    list.innerHTML = fixtures.map(renderFixture).filter(Boolean).join("");
  } catch (error) {
    if (requestId !== state.requestId) return;
    count.textContent = "Jadvalni yuklashda xatolik";
    list.innerHTML = '<div class="error-state"><strong>O‘yinlar jadvalini yuklab bo‘lmadi.</strong><p>Internet aloqasini tekshirib, qayta urinib ko‘ring.</p><button class="retry-btn" id="retryBtn">Qayta urinish</button></div>';
    document.getElementById("retryBtn").addEventListener("click", loadMatches);
  }
}

function renderFixture(event) {
  const competition = event.competitions?.[0];
  const teams = competition?.competitors || [];
  const home = teams.find((team) => team.homeAway === "home") || teams[0];
  const away = teams.find((team) => team.homeAway === "away") || teams[1];
  if (!home || !away) return "";

  const status = competition?.status?.type || event.status?.type || {};
  const live = status.state === "in";
  const played = Boolean(status.completed) || live;
  const time = new Intl.DateTimeFormat("uz-UZ", {
    timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit", hour12: false
  }).format(new Date(event.date));

  const league = LEAGUES.find((item) => item.id === event.leagueId);
  const homeLogo = home.team?.logo ? `<img src="${escapeHTML(home.team.logo)}" alt="" loading="lazy">` : "";
  const awayLogo = away.team?.logo ? `<img src="${escapeHTML(away.team.logo)}" alt="" loading="lazy">` : "";
  const center = played ? `${escapeHTML(home.score ?? "0")} : ${escapeHTML(away.score ?? "0")}` : "VS";
  const stateText = live ? "Jonli" : status.completed ? "Yakunlandi" : status.shortDetail || "Boshlanmagan";

  return `<article class="match-card">
    <div class="match-league">${escapeHTML(league?.name || "Futbol")}<small>${escapeHTML(league?.country || "Musobaqa")}</small></div>
    <div class="teams">
      <div class="team">${homeLogo}<span class="team-name">${escapeHTML(home.team?.displayName || home.team?.name || "Uy jamoasi")}</span></div>
      <div class="score">${center}</div>
      <div class="team away"><span class="team-name">${escapeHTML(away.team?.displayName || away.team?.name || "Mehmon jamoa")}</span>${awayLogo}</div>
    </div>
    <div class="match-time"><strong>${time}</strong><span class="${live ? "live" : ""}">${escapeHTML(stateText)}</span></div>
  </article>`;
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}
