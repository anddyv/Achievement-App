# The Arcane Ascent – step tracker (Goblin to Archmage)

## Files (keep ALL in one folder)
| File | What it does |
|---|---|
| Achieve.html | Page structure. The only file that links to the others. |
| Achieve.css | Colours and layout (edit the variables at the top). |
| Achieve.js | Ranks, achievements, stats, drawing the screen. |
| StepCounter.js | Counts steps with the phone's motion sensor. |
| Auth.js | Sign up / log in / saving, talks to server.js. |
| server.js | Backend: accounts, passwords, saved progress. |
| package.json | Lets hosts run it with `npm start`. |

## How the files link (inside Achieve.html)
    <link rel="stylesheet" href="Achieve.css">   <- in <head>
    <script src="Achieve.js"></script>           <- end of <body>, this order:
    <script src="StepCounter.js"></script>
    <script src="Auth.js"></script>
server.js is NOT linked. It runs separately.

## Run it
1. Install Node.js 18+ (nodejs.org).
2. In this folder run:  node server.js
3. Open http://localhost:3000   (do not double-click Achieve.html)
Data is stored in users.json. Back up users.json and secret.key.

## Add an achievement (Achieve.js, ACHIEVEMENTS list)
Copy the template block, give it a UNIQUE id (never rename later), write check():
    { id: "my-id", icon: "⭐", name: "Name", desc: "How to earn it",
      check: (stats, data) => stats.total >= 1000 },
stats you can use: today, total, bestDay, daysActive, goalDays, streak,
goalStreak, rankIndex. data has: goal, days, unlocked.

## Add a new stat
Add a line in calculateStats() (e.g. averagePerDay), use it as stats.averagePerDay
in a check(). To show it as a card, add an entry to STAT_CARDS.

## Change ranks
Edit RANKS at the top of Achieve.js: { name: "Wizard", at: 600000 }.

## Step counter
Press "Start auto-counting" on a phone. Needs https:// or localhost, a motion sensor,
and the page open with the screen on. It is an estimate. Tune STEP_SETTINGS.threshold
in StepCounter.js (lower = more sensitive).

## Put it online
Use a Node host (Render, Railway...). They give HTTPS, which the step counter needs.
Start command: npm start
