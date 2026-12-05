/* =====================================================================
   THE ARCANE ASCENT – Achieve.js
   Sections:
     1. RANKS         <-- change titles or how many steps each needs
     2. ACHIEVEMENTS  <-- add your own feats here (most edits happen here)
     3. STATS         <-- add new numbers you want to measure
     4. Saving (sent to the server by Auth.js) and date helpers
     5. Drawing the screen
     6. Button actions (steps are added by hand here, or by StepCounter.js)
   ===================================================================== */


/* =====================================================================
   1. RANKS  (based on TOTAL steps ever walked)
   Keep them in order, lowest first. The first one must be at 0.
   ===================================================================== */
const RANKS = [
  { name: "Goblin",     at: 0 },
  { name: "Squire",     at: 5000 },
  { name: "Apprentice", at: 20000 },
  { name: "Conjurer",   at: 50000 },
  { name: "Enchanter",  at: 100000 },
  { name: "Sorcerer",   at: 200000 },
  { name: "Warlock",    at: 350000 },
  { name: "Wizard",     at: 600000 },
  { name: "Archmage",   at: 1000000 },
];

/* Works out which rank a step total earns. */
function getRankIndex(total) {
  let index = 0;
  RANKS.forEach((r, i) => { if (total >= r.at) index = i; });
  return index;
}


/* =====================================================================
   2. ACHIEVEMENTS
   ---------------------------------------------------------------------
   Each feat is one { ... } block. To add one:
     - copy a block, paste it before the closing ]
     - give it a UNIQUE id (never rename an id later, or the unlock is lost)
     - write a check() that returns true when it should unlock

   check(stats, data) receives:
     stats -> numbers from section 3 (stats.total, stats.today, ...)
     data  -> raw saved data (data.days, data.goal, data.unlocked)
   ===================================================================== */
const ACHIEVEMENTS = [
  {
    id: "first-spark",
    icon: "✨",
    name: "First Spark",
    desc: "Channel your very first steps.",
    check: (stats) => stats.total > 0,
  },
  {
    id: "5k-day",
    icon: "🧪",
    name: "Potion Brewer",
    desc: "Gather 5,000 mana in one day.",
    check: (stats) => stats.bestDay >= 5000,
  },
  {
    id: "10k-day",
    icon: "🔮",
    name: "Crystal Gazer",
    desc: "Gather 10,000 mana in one day.",
    check: (stats) => stats.bestDay >= 10000,
  },
  {
    id: "goal-hit",
    icon: "🎯",
    name: "True Aim",
    desc: "Reach your daily goal.",
    check: (stats) => stats.goalDays >= 1,
  },
  {
    id: "streak-3",
    icon: "🕯️",
    name: "Candle Keeper",
    desc: "Cast steps 3 days in a row.",
    check: (stats) => stats.streak >= 3,
  },
  {
    id: "streak-7",
    icon: "🌙",
    name: "Moon Cycle",
    desc: "Cast steps 7 days in a row.",
    check: (stats) => stats.streak >= 7,
  },
  {
    id: "goal-streak-3",
    icon: "⚡",
    name: "Stormcaller",
    desc: "Hit your goal 3 days in a row.",
    check: (stats) => stats.goalStreak >= 3,
  },
  {
    id: "double-goal",
    icon: "🐉",
    name: "Dragon's Surge",
    desc: "Gather double your daily goal in one day.",
    check: (stats, data) => stats.bestDay >= data.goal * 2,
  },
  {
    id: "rank-apprentice",
    icon: "📜",
    name: "Robed at Last",
    desc: "Reach the rank of Apprentice.",
    check: (stats) => stats.rankIndex >= 2,
  },
  {
    id: "rank-archmage",
    icon: "👑",
    name: "Archmage Ascendant",
    desc: "Reach the rank of Archmage.",
    check: (stats) => stats.rankIndex >= RANKS.length - 1,
  },

  /* ---- TEMPLATE: copy this block to make your own ----
  {
    id: "my-unique-id",
    icon: "⭐",
    name: "Name shown on the badge",
    desc: "Short explanation shown under the name.",
    check: (stats, data) => stats.total >= 1000,   // true = unlocked
  },
  ---------------------------------------------------- */
];


/* =====================================================================
   3. STATS
   ---------------------------------------------------------------------
   calculateStats() turns raw data into handy numbers that achievements
   and the stat cards use. Need a new number? Add a line to the returned
   object, then use it as stats.yourName in an achievement.
   ===================================================================== */
function calculateStats(data) {
  const dates = Object.keys(data.days).sort();
  const counts = dates.map((d) => data.days[d]);

  const total = counts.reduce((a, b) => a + b, 0);
  const bestDay = counts.length ? Math.max(...counts) : 0;

  return {
    today: data.days[todayKey()] || 0,
    total: total,
    bestDay: bestDay,
    daysActive: dates.filter((d) => data.days[d] > 0).length,
    goalDays: counts.filter((c) => c >= data.goal).length,
    streak: countStreak(data, (steps) => steps > 0),
    goalStreak: countStreak(data, (steps) => steps >= data.goal),
    rankIndex: getRankIndex(total),
    // EXAMPLE of adding your own stat:
    // averagePerDay: dates.length ? Math.round(total / dates.length) : 0,
  };
}

/* Which cards appear in the stats row. */
const STAT_CARDS = [
  { label: "Total mana",    value: (s) => s.total.toLocaleString() },
  { label: "Best day",      value: (s) => s.bestDay.toLocaleString() },
  { label: "Day streak",    value: (s) => s.streak },
  { label: "Goal streak",   value: (s) => s.goalStreak },
  { label: "Days hit goal", value: (s) => s.goalDays },
];

/* Counts consecutive days (ending today, or yesterday if today is empty)
   where test(steps) is true. */
function countStreak(data, test) {
  let streak = 0;
  const day = new Date();
  if (!test(data.days[dateKey(day)] || 0)) day.setDate(day.getDate() - 1);
  while (test(data.days[dateKey(day)] || 0)) {
    streak++;
    day.setDate(day.getDate() - 1);
  }
  return streak;
}


/* =====================================================================
   4. SAVING (to the server, see Auth.js) AND DATE HELPERS
   ===================================================================== */

function dateKey(date) {                       // e.g. "2026-12-03"
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function todayKey() { return dateKey(new Date()); }

function freshData() { return { goal: 10000, days: {}, unlocked: {}, lastRank: 0 }; }

/* Saving goes to the server. pushData() lives in Auth.js. */
function saveData() { pushData(data); }

let data = freshData();


/* =====================================================================
   5. DRAWING THE SCREEN
   ===================================================================== */
const $ = (id) => document.getElementById(id);

/* Checks ranks and achievements; announces anything new. */
function checkProgress() {
  const stats = calculateStats(data);
  const messages = [];

  if (stats.rankIndex > data.lastRank) {
    messages.push(`Rank up! You are now ${RANKS[stats.rankIndex].name}`);
    data.lastRank = stats.rankIndex;
  }

  ACHIEVEMENTS.forEach((a) => {
    if (!data.unlocked[a.id] && a.check(stats, data)) {
      data.unlocked[a.id] = todayKey();
      messages.push(`${a.icon} ${a.name} unlocked`);
    }
  });

  if (messages.length) {
    saveData();
    showToast(messages.join("  •  "));
  }
}

function render() {
  const stats = calculateStats(data);
  const rank = RANKS[stats.rankIndex];
  const next = RANKS[stats.rankIndex + 1];

  // Rank card + progress bar toward the next rank
  $("rank-name").textContent = rank.name;
  if (next) {
    const pct = ((stats.total - rank.at) / (next.at - rank.at)) * 100;
    $("rank-bar").style.width = pct + "%";
    $("rank-sub").textContent =
      `${(next.at - stats.total).toLocaleString()} more mana to become ${next.name}`;
  } else {
    $("rank-bar").style.width = "100%";
    $("rank-sub").textContent = "You have reached the summit of the arcane.";
  }

  $("ladder").innerHTML = RANKS.map((r, i) =>
    `<li class="${i < stats.rankIndex ? "done" : i === stats.rankIndex ? "current" : ""}">${r.name}</li>`
  ).join("");

  // Today
  $("today-label").textContent = new Date().toLocaleDateString(undefined,
    { weekday: "long", month: "long", day: "numeric" });
  $("today-steps").textContent = stats.today.toLocaleString();
  $("goal-label").textContent = data.goal.toLocaleString();
  $("ring").style.setProperty("--pct", Math.min(100, (stats.today / data.goal) * 100));

  // Stats
  $("stats").innerHTML = STAT_CARDS.map((c) =>
    `<div class="stat"><b>${c.value(stats)}</b><span>${c.label}</span></div>`).join("");

  // Achievements
  $("badges").innerHTML = ACHIEVEMENTS.map((a) => {
    const when = data.unlocked[a.id];
    return `<div class="badge ${when ? "unlocked" : ""}">
      <div class="icon">${a.icon}</div>
      <div><h3>${a.name}</h3><p>${when ? "Unlocked " + when : a.desc}</p></div>
    </div>`;
  }).join("");

  $("ach-count").textContent =
    `${Object.keys(data.unlocked).length} of ${ACHIEVEMENTS.length}`;
}

let toastTimer;
function showToast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 4000);
}


/* =====================================================================
   6. BUTTON ACTIONS
   ===================================================================== */
function addSteps(amount) {
  if (!Number.isFinite(amount) || amount <= 0) {
    showToast("Enter a number of steps above 0.");
    return;
  }
  const key = todayKey();
  data.days[key] = (data.days[key] || 0) + Math.round(amount);
  saveData();
  checkProgress();
  render();
}

$("add-btn").addEventListener("click", () => {
  addSteps(Number($("step-input").value));
  $("step-input").value = "";
});
$("step-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") $("add-btn").click();
});
document.querySelectorAll("[data-add]").forEach((btn) =>
  btn.addEventListener("click", () => addSteps(Number(btn.dataset.add))));

$("goal-btn").addEventListener("click", () => {
  const goal = Math.round(Number($("goal-input").value));
  if (goal >= 100) {
    data.goal = goal;
    saveData();
    checkProgress();
    render();
    $("goal-input").value = "";
  } else {
    showToast("Goal must be at least 100 steps.");
  }
});

$("reset-btn").addEventListener("click", () => {
  if (confirm("Reset everything and return to Goblin? This can't be undone.")) {
    data = freshData();
    saveData();
    render();
  }
});

/* Start-up: Auth.js calls this after someone logs in.
   Each user gets their own save slot, so progress never mixes. */
function startApp(serverData) {
  data = { ...freshData(), ...serverData };   // data loaded from the server
  checkProgress();
  render();
}
