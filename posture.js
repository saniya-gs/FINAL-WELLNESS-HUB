// posture.js - MediaPipe Pose detection with dynamic login support

let running = false;
let webcam, canvas, ctx;
let score = 0, goodFrames = 0, totalFrames = 0, holdFrames = 0;
let sessionStart = null;
let caloriesSoFar = 0;

// --- API Base ---
const API_BASE = "http://localhost:9091"; // ✅ change for prod

// --- User profile from login ---
const profile = JSON.parse(sessionStorage.getItem("profile") || '{"userId":"Guest","weightKg":60}');
const userId = profile.userId;
const weightKg = profile.weightKg;

// --- MET values ---
const METS = {
  neutralSitting: 1.8,
  correctiveStretch: 3.0,
  yogaFlow: 5.0
};

// --- DOM helpers ---
const els = {};
function el(id) { return document.getElementById(id); }

// --- MediaPipe setup ---
const pose = new Pose({
  locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5/${file}`
});
pose.setOptions({
  modelComplexity: 1,
  smoothLandmarks: true,
  minDetectionConfidence: 0.5,
  minTrackingConfidence: 0.5
});
let camera = null;
pose.onResults(onPoseResults);

// --- Start & Stop ---
async function start() {
  if (running) return;

  try {
    webcam = el("webcam");
    canvas = el("output");
    ctx = canvas.getContext("2d");

    camera = new Camera(webcam, {
      onFrame: async () => await pose.send({ image: webcam }),
      width: 1280,
      height: 720,
    });
    await camera.start();

    // Bind UI elements
    els.score = el("score");
    els.goodPct = el("goodPct");
    els.timer = el("timer");
    els.calories = el("calories");
    els.suggestion = el("suggestion");
    els.holdBar = el("holdProgress");

    resetSession();
    running = true;
    el("startBtn").disabled = true;
    el("stopBtn").disabled = false;

  } catch (e) {
    console.error(e);
    alert("Failed to start posture detection with MediaPipe.");
  }
}

function stop() {
  running = false;
  if (camera) camera.stop();
  el("startBtn").disabled = false;
  el("stopBtn").disabled = true;
  persistSession(); // save session for current user
}

// --- Session Management ---
function resetSession() {
  score = 0; goodFrames = 0; totalFrames = 0; holdFrames = 0;
  caloriesSoFar = 0;
  sessionStart = Date.now();
  updateTimer();
  updateHUD();
}

function updateHUD(suggestionText = null, isGood = null) {
  els.score.textContent = String(score);
  const pct = totalFrames ? Math.round((goodFrames / totalFrames) * 100) : 0;
  els.goodPct.textContent = pct + "%";
  els.calories.textContent = caloriesSoFar.toFixed(1);
  if (suggestionText) els.suggestion.textContent = suggestionText;

  const holdPct = Math.min(holdFrames / 180, 1) * 100;
  els.holdBar.style.width = holdPct + "%";

  if (isGood !== null) {
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = isGood ? "#16a34a" : "#ef4444";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }
}

function updateTimer() {
  if (!sessionStart) { els.timer.textContent = "00:00"; return; }
  const sec = Math.max(0, Math.floor((Date.now() - sessionStart) / 1000));
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  els.timer.textContent = `${m}:${s}`;
}

// --- Calories ---
function kcalPerMinute(met, weightKg) {
  return (met * weightKg * 3.5) / 200;
}

function addCalories(met, dtSec) {
  const perMin = kcalPerMinute(met, weightKg);
  caloriesSoFar += perMin * (dtSec / 60);
}

// --- MediaPipe callback ---
function onPoseResults(results) {
  if (!running) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);

  if (results.poseLandmarks) {
    drawConnectors(ctx, results.poseLandmarks, POSE_CONNECTIONS, { color: '#3b82f6', lineWidth: 3 });
    drawLandmarks(ctx, results.poseLandmarks, { color: '#ef4444', lineWidth: 2 });

    totalFrames++;

    const analysis = analyzePostureFromMediaPipe(results.poseLandmarks);
    const yogaPose = classifyYogaPose(results.poseLandmarks);

    let suggestion = "";
    let isGood = false;

    if (yogaPose) {
      suggestion = `🧘 Pose Detected: ${yogaPose}`;
      isGood = true;
    } else if (analysis.tips.length) {
      suggestion = "⚠️ " + analysis.tips.join(" • ");
      isGood = false;
    } else {
      suggestion = "✅ Great! Keep holding good posture.";
      isGood = true;
    }

    if (isGood) {
      goodFrames++;
      holdFrames++;
      if (holdFrames % 60 === 0) score += 10;
    } else {
      holdFrames = 0;
      score = Math.max(0, score - 1);
    }

    let met = METS.neutralSitting;
    if (yogaPose) met = METS.yogaFlow;
    else if (!analysis.isGood && analysis.tips.length <= 2) met = METS.correctiveStretch;

    const dtSec = 1 / 30;
    addCalories(met, dtSec);

    updateTimer();
    updateHUD(suggestion, isGood);
  }
}

// --- Utilities ---
function mediaPipeToKeypoints(landmarks) {
  const mpNames = [
    'nose', 'left_eye_inner', 'left_eye', 'left_eye_outer', 'right_eye_inner', 'right_eye', 'right_eye_outer',
    'left_ear', 'right_ear', 'mouth_left', 'mouth_right', 'left_shoulder', 'right_shoulder',
    'left_elbow', 'right_elbow', 'left_wrist', 'right_wrist', 'left_pinky', 'right_pinky', 'left_index',
    'right_index', 'left_thumb', 'right_thumb', 'left_hip', 'right_hip', 'left_knee', 'right_knee',
    'left_ankle', 'right_ankle', 'left_heel', 'right_heel', 'left_foot_index', 'right_foot_index'
  ];

  return landmarks.map((lm, i) => ({
    name: mpNames[i],
    x: lm.x * canvas.width,
    y: lm.y * canvas.height,
    score: 1
  }));
}

function pick(name, kps) { return kps.find(k => k.name === name && k.score > 0.4); }

function angleDeg(a, b, c) {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const dot = v1.x * v2.x + v1.y * v2.y;
  const m1 = Math.hypot(v1.x, v1.y), m2 = Math.hypot(v2.x, v2.y);
  if (m1 === 0 || m2 === 0) return 180;
  const cos = Math.min(1, Math.max(-1, dot / (m1 * m2)));
  return Math.acos(cos) * 180 / Math.PI;
}

// --- Posture Analysis ---
function analyzePostureFromMediaPipe(mpLandmarks) {
  const kps = mediaPipeToKeypoints(mpLandmarks);
  const ls = pick('left_shoulder', kps), rs = pick('right_shoulder', kps);
  const lh = pick('left_hip', kps), rh = pick('right_hip', kps);
  const le = pick('left_ear', kps) || pick('left_eye', kps);
  const re = pick('right_ear', kps) || pick('right_eye', kps);

  const tips = [];
  let metCategory = "neutralSitting";

  if (!(ls && rs && lh && rh)) {
    tips.push("Move fully into frame");
    return { isGood: false, tips, metCategory };
  }

  const shoulderTilt = Math.abs(ls.y - rs.y);
  if (shoulderTilt > 25) tips.push("Level your shoulders");

  const hipTilt = Math.abs(lh.y - rh.y);
  if (hipTilt > 25) tips.push("Balance your hips");

  if (le && re) {
    const neckLeft = angleDeg(le, ls, lh);
    const neckRight = angleDeg(re, rs, rh);
    if (Math.min(neckLeft, neckRight) < 155) tips.push("Gently tuck chin");
  }

  const torsoLeanX = Math.min(Math.abs(ls.x - lh.x), Math.abs(rs.x - rh.x));
  if (torsoLeanX > 80) tips.push("Align shoulders above hips");

  const isGood = tips.length === 0;
  if (!isGood && tips.length <= 2) metCategory = "correctiveStretch";

  return { isGood, tips, metCategory };
}

// --- Yoga Pose Classification ---
// --- Yoga Pose Classification ---
function classifyYogaPose(landmarks) {
  const kps = mediaPipeToKeypoints(landmarks);
  function get(name) { return pick(name, kps); }

  const lh = get('left_hip'), rh = get('right_hip');
  const lk = get('left_knee'), rk = get('right_knee');
  const la = get('left_ankle'), ra = get('right_ankle');
  const ls = get('left_shoulder'), rs = get('right_shoulder');
  const le = get('left_elbow'), re = get('right_elbow');
  const lw = get('left_wrist'), rw = get('right_wrist');

  if (!(lh && rh && lk && rk && la && ra && ls && rs && le && re && lw && rw)) return null;

  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function angleBetween(a, b, c) { return angleDeg(a, b, c); }

  // --- Tree Pose ---
  if ((dist(la, rk) < 60) && (angleBetween(lh, lk, la) > 160)) return "Tree Pose (Left)";
  if ((dist(ra, lk) < 60) && (angleBetween(rh, rk, ra) > 160)) return "Tree Pose (Right)";

  // --- Warrior II ---
  const leftElbowAngle = angleBetween(ls, le, lw);
  const rightElbowAngle = angleBetween(rs, re, rw);
  const leftKneeAngle = angleBetween(lh, lk, la);
  const rightKneeAngle = angleBetween(rh, rk, ra);
  const armsExtended = leftElbowAngle > 150 && rightElbowAngle > 150;
  const leftKneeBent = leftKneeAngle > 70 && leftKneeAngle < 110;
  const rightKneeBent = rightKneeAngle > 70 && rightKneeAngle < 110;
  if (armsExtended && (leftKneeBent || rightKneeBent)) return "Warrior II Pose";

  // --- Downward Dog ---
  const leftHipShoulderAngle = angleBetween(ls, lh, la);
  const rightHipShoulderAngle = angleBetween(rs, rh, ra);
  const leftArmStraight = leftElbowAngle > 160;
  const rightArmStraight = rightElbowAngle > 160;
  const legsStraightDD = (angleBetween(lk, lh, la) > 160) && (angleBetween(rk, rh, ra) > 160);
  const hipsHigh = lh.y < lk.y && rh.y < rk.y;
  if (hipsHigh && legsStraightDD && leftArmStraight && rightArmStraight &&
      Math.abs(leftHipShoulderAngle - 90) < 30 &&
      Math.abs(rightHipShoulderAngle - 90) < 30) return "Downward Dog Pose";

  // --- Mountain Pose (Tadasana) ---
  if (leftElbowAngle > 160 && rightElbowAngle > 160 &&
      angleBetween(lh, lk, la) > 170 && angleBetween(rh, rk, ra) > 170 &&
      Math.abs(ls.y - rs.y) < 30 && Math.abs(lh.y - rh.y) < 30) {
    return "Mountain Pose";
  }

  // --- Chair Pose (Utkatasana) ---
  if (armsExtended &&
      leftKneeAngle > 70 && leftKneeAngle < 120 &&
      rightKneeAngle > 70 && rightKneeAngle < 120 &&
      lh.y < lk.y && rh.y < rk.y) {
    return "Chair Pose";
  }

  // --- Plank Pose ---
  if (leftElbowAngle > 160 && rightElbowAngle > 160 &&
      angleBetween(ls, lh, la) > 150 && angleBetween(rs, rh, ra) > 150 &&
      Math.abs(ls.y - lh.y) < 60 && Math.abs(rs.y - rh.y) < 60) {
    return "Plank Pose";
  }

  // --- Cobra Pose (Bhujangasana) ---
  if (angleBetween(lh, ls, le) < 100 && angleBetween(rh, rs, re) < 100 &&
      lh.y > lk.y && rh.y > rk.y) {
    return "Cobra Pose";
  }

  // =============================
  //        EASY POSES
  // =============================

  // --- Triangle Pose (Trikonasana) ---
  if (armsExtended &&
      ((leftKneeAngle > 160 && rightKneeAngle > 150) || (rightKneeAngle > 160 && leftKneeAngle > 150))) {
    return "Triangle Pose";
  }

  // --- Child's Pose (Balasana) ---
  if (lk.y < lh.y && rk.y < rh.y && ls.y > lh.y && rs.y > rh.y) {
    return "Child's Pose";
  }

  // --- Cat Pose (Marjaryasana) ---
  if (ls.y > lh.y && rs.y > rh.y && lh.y < lk.y && rh.y < rk.y) {
    return "Cat Pose";
  }

  // --- Cow Pose (Bitilasana) ---
  if (ls.y < lh.y && rs.y < rh.y && lh.y < lk.y && rh.y < rk.y) {
    return "Cow Pose";
  }

  return null;
}

// --- Persistence ---
async function persistSession() {
  if (!sessionStart) return;
  const durationSec = Math.floor((Date.now() - sessionStart) / 1000);
  if (durationSec < 5) return;

  const pct = totalFrames ? Math.round((goodFrames / totalFrames) * 100) : 0;
  const payload = {
    userId, 
    date: new Date().toISOString().split("T")[0],
    durationSec,
    score,
    goodPct: pct,
    calories: Number(caloriesSoFar.toFixed(1))
  };

  try {
    await fetch(`${API_BASE}/api/posture/log`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    renderWeekly();
  } catch (err) {
    console.error("Failed to save session:", err);
  }

  score = 0; goodFrames = 0; totalFrames = 0; holdFrames = 0;
  caloriesSoFar = 0; sessionStart = null;
}

// --- Weekly Logs ---
async function renderWeekly() {
  const grid = el("weeklyGrid");
  if (!grid) return;

  try {
    const resp = await fetch(`${API_BASE}/api/posture/weekly/${userId}`);
    const logs = await resp.json();

    grid.innerHTML = "";
    logs.forEach(l => {
      const div = document.createElement("div");
      div.className = "day-card";
      div.innerHTML = `
        <div><strong>${l.date.slice(5)}</strong></div>
        <div>${Math.round(l.durationSec / 60)} min</div>
        <div>Good ${l.goodPct}%</div>
        <div>${Math.round(l.calories)} kcal</div>
      `;
      grid.appendChild(div);
    });
  } catch (err) {
    console.error("Failed to fetch weekly logs:", err);
  }
}

// --- Buttons ---
window.addEventListener("DOMContentLoaded", () => {
  el("startBtn").addEventListener("click", start);
  el("stopBtn").addEventListener("click", stop);
  renderWeekly();
});
