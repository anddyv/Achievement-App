/* =====================================================================
   StepCounter.js – counts steps with your phone's motion sensor
   ---------------------------------------------------------------------
   How it works: the phone's accelerometer measures how hard it shakes.
   Each footstep makes a small bump. We watch the movement strength and
   count a step each time it bumps above a threshold.

   LIMITS (these are browser rules, not bugs):
     - Needs a phone/tablet with a motion sensor (laptops have none).
     - Page must be on https:// or http://localhost.
     - The page must stay open and the screen on. Browsers stop sensors
       when the tab is hidden. (We ask the screen to stay awake.)
     - It is an ESTIMATE, not as exact as a watch or the Health app.
   ===================================================================== */

/* TUNING – change these if steps are missed or over-counted */
const STEP_SETTINGS = {
  threshold: 1.3,   // bump strength (m/s²). LOWER = more sensitive, HIGHER = stricter
  minGapMs: 300,    // ignore bumps closer together than this (nobody steps faster)
  flushMs: 3000,    // how often counted steps are added to your total
};

let counting = false;
let pending = 0;          // steps counted but not yet added to your total
let sessionSteps = 0;     // steps counted since you pressed Start
let lastStepAt = 0;
let baseline = 9.8;       // slow-moving average (gravity)
let smooth = 0;           // smoothed bump strength
let aboveThreshold = false;
let gotMotion = false;
let flushTimer = null;
let wakeLock = null;

const autoBtn = document.getElementById("auto-btn");
const autoStatus = document.getElementById("auto-status");
const autoBox = autoBtn.parentElement;

/* Runs many times a second with fresh sensor readings. */
function onMotion(e) {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x == null) return;
  gotMotion = true;

  const strength = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
  baseline = baseline * 0.95 + strength * 0.05;           // learn what "still" looks like
  smooth = smooth * 0.6 + (strength - baseline) * 0.4;    // smooth out jitter

  const now = Date.now();
  if (smooth > STEP_SETTINGS.threshold && !aboveThreshold) {
    aboveThreshold = true;
    if (now - lastStepAt > STEP_SETTINGS.minGapMs) {      // a real step
      lastStepAt = now;
      pending++;
      sessionSteps++;
      setStatus(`Counting… ${sessionSteps.toLocaleString()} steps this session`);
    }
  } else if (smooth < STEP_SETTINGS.threshold * 0.5) {
    aboveThreshold = false;                               // ready for the next step
  }
}

/* Adds counted steps to the app (ring, rank, feats and saving all update). */
function flushSteps() {
  if (pending > 0) {
    addSteps(pending);        // addSteps() is in Achieve.js
    pending = 0;
  }
}

function setStatus(text) { autoStatus.textContent = text; }

async function startCounting() {
  if (typeof DeviceMotionEvent === "undefined")
    return setStatus("This browser has no motion sensor. Try a phone.");
  if (!window.isSecureContext)
    return setStatus("Motion sensors need https:// or http://localhost.");

  // iPhones ask for permission. This must happen right after the tap.
  if (typeof DeviceMotionEvent.requestPermission === "function") {
    const answer = await DeviceMotionEvent.requestPermission();
    if (answer !== "granted")
      return setStatus("Permission denied. Allow motion access in Safari settings.");
  }

  sessionSteps = 0; pending = 0; gotMotion = false;
  window.addEventListener("devicemotion", onMotion);
  flushTimer = setInterval(flushSteps, STEP_SETTINGS.flushMs);
  counting = true;
  autoBox.classList.add("counting");
  autoBtn.textContent = "⏸ Stop counting";
  setStatus("Counting… walk with the phone in your pocket or hand.");
  keepScreenOn();

  setTimeout(() => {                        // no readings = no sensor (e.g. laptop)
    if (counting && !gotMotion) {
      stopCounting();
      setStatus("No motion detected. This device may not have a motion sensor.");
    }
  }, 3000);
}

function stopCounting() {
  window.removeEventListener("devicemotion", onMotion);
  clearInterval(flushTimer);
  flushSteps();
  counting = false;
  autoBox.classList.remove("counting");
  autoBtn.textContent = "👣 Start auto-counting";
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  setStatus(`Stopped. ${sessionSteps.toLocaleString()} steps counted this session.`);
}

/* Asks the phone not to sleep while counting (not supported everywhere). */
async function keepScreenOn() {
  try { wakeLock = await navigator.wakeLock.request("screen"); } catch (e) {}
}
document.addEventListener("visibilitychange", () => {
  if (counting && !document.hidden) keepScreenOn();       // wake lock drops when hidden
});

autoBtn.addEventListener("click", () => (counting ? stopCounting() : startCounting()));
