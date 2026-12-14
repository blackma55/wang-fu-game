"use strict";
/* 旺福接魚 — 單機小遊戲，無外部素材，全部用 Canvas 繪製 */

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const els = {
  score: document.getElementById("score"),
  hearts: document.getElementById("hearts"),
  best: document.getElementById("best"),
  time: document.getElementById("time"),
  combo: document.getElementById("combo"),
  overlay: document.getElementById("overlay"),
  pauseOverlay: document.getElementById("pauseOverlay"),
  overOverlay: document.getElementById("overOverlay"),
  statsLine: document.getElementById("statsLine"),
  overTitle: document.getElementById("overTitle"),
  finalScore: document.getElementById("finalScore"),
  finalStats: document.getElementById("finalStats"),
  soundBtn: document.getElementById("soundBtn"),
  pauseBtn: document.getElementById("pauseBtn"),
  installBtn: document.getElementById("installBtn"),
};

const ROUND_SECONDS = 45;
const STORAGE_KEY = "wangfu-fish-game-stats-v1";

function loadStats() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return Object.assign({ best: 0, games: 0, totalFish: 0, sound: true }, JSON.parse(raw));
  } catch (e) { /* localStorage 不可用時就用預設值 */ }
  return { best: 0, games: 0, totalFish: 0, sound: true };
}
function saveStats() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(stats)); } catch (e) { /* 忽略 */ }
}
const stats = loadStats();

let W = 0, H = 0, DPR = 1;
function resize() {
  const rect = canvas.getBoundingClientRect();
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = rect.width; H = rect.height;
  canvas.width = Math.round(W * DPR);
  canvas.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  seal.x = clamp(seal.x || W / 2, sealHalf(), W - sealHalf());
}
window.addEventListener("resize", resize);

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function sealWidth() { return clamp(W * 0.3, 96, 156); }
function sealHalf() { return sealWidth() / 2; }
function waterY() { return H * 0.84; }

const seal = { x: 0, targetX: null, tilt: 0 };
const keys = { left: false, right: false };

let state = "idle"; // idle | playing | paused | over
let score = 0, hearts = 3, combo = 0, fishCaught = 0;
let timeLeft = ROUND_SECONDS, elapsed = 0;
let items = [], floats = [], splashes = [];
let spawnTimer = 0, hurtTimer = 0, lastTs = 0, wavePhase = 0;

/* ---------- 音效（WebAudio 合成，不需音檔） ---------- */
let audioCtx = null;
function beep(freq, dur, type, gain, slideTo) {
  if (!stats.sound) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(t); osc.stop(t + dur);
  } catch (e) { /* 沒聲音也能玩 */ }
}
const sfx = {
  catchFish: () => beep(660, 0.12, "sine", 0.12, 990),
  golden: () => { beep(880, 0.12, "triangle", 0.14); setTimeout(() => beep(1320, 0.18, "triangle", 0.14), 70); },
  hurt: () => beep(220, 0.25, "sawtooth", 0.08, 110),
  over: () => { beep(523, 0.18, "triangle", 0.12); setTimeout(() => beep(392, 0.3, "triangle", 0.12), 160); },
};

/* ---------- HUD ---------- */
function multiplier() { return Math.min(4, 1 + Math.floor(combo / 6)); }
function updateHud() {
  els.score.textContent = String(score);
  els.best.textContent = String(Math.max(stats.best, score));
  els.time.textContent = String(Math.max(0, Math.ceil(timeLeft)));
  els.hearts.textContent = "♥".repeat(Math.max(0, hearts)) + "♡".repeat(Math.max(0, 3 - hearts));
  if (state === "playing" && combo >= 3) {
    els.combo.textContent = "🔥 連擊 " + combo + " · x" + multiplier();
    els.combo.classList.add("show");
  } else {
    els.combo.classList.remove("show");
  }
}
function statsText() {
  return "最高分 " + stats.best + "　·　玩過 " + stats.games + " 局　·　累計接了 " + stats.totalFish + " 條魚";
}
function refreshSoundBtn() { els.soundBtn.textContent = stats.sound ? "🔊" : "🔇"; }

/* ---------- 遊戲流程 ---------- */
function startGame() {
  score = 0; hearts = 3; combo = 0; fishCaught = 0;
  timeLeft = ROUND_SECONDS; elapsed = 0;
  items = []; floats = []; splashes = [];
  spawnTimer = 0.35; hurtTimer = 0;
  seal.x = W / 2; seal.targetX = null;
  state = "playing";
  els.overlay.hidden = true;
  els.pauseOverlay.hidden = true;
  els.overOverlay.hidden = true;
  updateHud();
}
function pauseGame() {
  if (state !== "playing") return;
  state = "paused";
  els.pauseOverlay.hidden = false;
}
function resumeGame() {
  if (state !== "paused") return;
  state = "playing";
  els.pauseOverlay.hidden = true;
}
function endGame(reason) {
  state = "over";
  stats.games += 1;
  stats.totalFish += fishCaught;
  const isRecord = score > stats.best;
  if (isRecord) stats.best = score;
  saveStats();
  els.overTitle.textContent = reason === "hearts" ? "愛心用完了！" : "時間到！";
  els.finalScore.textContent = "這局 " + score + " 分" + (isRecord ? "，新紀錄！🎉" : "");
  els.finalStats.textContent = "接了 " + fishCaught + " 條魚　·　" + statsText();
  els.overOverlay.hidden = false;
  sfx.over();
  updateHud();
}
function goHome() {
  state = "idle";
  items = []; floats = [];
  score = 0; hearts = 3; combo = 0; timeLeft = ROUND_SECONDS;
  els.overOverlay.hidden = true;
  els.pauseOverlay.hidden = true;
  els.overlay.hidden = false;
  els.statsLine.textContent = statsText();
  updateHud();
}

function spawnItem() {
  const progress = elapsed / ROUND_SECONDS; // 0 → 1，越後面越快、越密
  const roll = Math.random();
  const jellyChance = 0.13 + progress * 0.1;
  let type = "fish";
  if (roll < jellyChance) type = "jelly";
  else if (roll < jellyChance + 0.1) type = "golden";
  const r = type === "jelly" ? 22 : 19;
  items.push({
    type, r,
    x: r + Math.random() * Math.max(10, W - r * 2),
    y: -30,
    vy: (150 + progress * 190) * (0.85 + Math.random() * 0.4),
    sway: Math.random() * Math.PI * 2,
    swaySpeed: 1.5 + Math.random() * 2,
    rot: (Math.random() - 0.5) * 0.6,
  });
}

function addFloat(x, y, text, color) {
  floats.push({ x, y, text, color, life: 0.9 });
}
function addSplash(x, y) {
  for (let i = 0; i < 10; i++) {
    splashes.push({
      x, y,
      vx: (Math.random() - 0.5) * 160,
      vy: -60 - Math.random() * 140,
      life: 0.45 + Math.random() * 0.25,
    });
  }
}

function catchItem(item) {
  if (item.type === "jelly") {
    hearts -= 1;
    combo = 0;
    hurtTimer = 0.5;
    addFloat(item.x, item.y - 10, "💔 -1 愛心", "#d6336c");
    sfx.hurt();
    if (hearts <= 0) { updateHud(); endGame("hearts"); }
    return;
  }
  combo += 1;
  fishCaught += 1;
  const base = item.type === "golden" ? 30 : 10;
  const gained = base * multiplier();
  score += gained;
  addFloat(item.x, item.y - 10, "+" + gained, item.type === "golden" ? "#e8a100" : "#14657f");
  if (item.type === "golden") sfx.golden(); else sfx.catchFish();
}

function update(dt) {
  wavePhase += dt * 2;
  if (hurtTimer > 0) hurtTimer -= dt;

  // 旺福移動：鍵盤
  const keySpeed = W * 1.15;
  if (keys.left) { seal.x -= keySpeed * dt; seal.targetX = null; }
  if (keys.right) { seal.x += keySpeed * dt; seal.targetX = null; }
  // 旺福移動：拖動
  if (seal.targetX !== null) {
    const diff = seal.targetX - seal.x;
    seal.x += diff * Math.min(1, dt * 18);
    seal.tilt = clamp(diff * 0.0016, -0.22, 0.22);
  } else {
    seal.tilt *= Math.pow(0.001, dt);
    if (keys.left) seal.tilt = -0.16;
    if (keys.right) seal.tilt = 0.16;
  }
  seal.x = clamp(seal.x, sealHalf() * 0.8, W - sealHalf() * 0.8);

  // 浮字與水花
  floats = floats.filter(f => (f.life -= dt) > 0 && (f.y -= 46 * dt, true));
  splashes = splashes.filter(s => {
    s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 520 * dt;
    return s.life > 0;
  });

  if (state !== "playing") return;

  elapsed += dt;
  timeLeft -= dt;
  if (timeLeft <= 0) { timeLeft = 0; updateHud(); endGame("time"); return; }

  const progress = elapsed / ROUND_SECONDS;
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnItem();
    spawnTimer = Math.max(0.34, 0.85 - progress * 0.5) * (0.75 + Math.random() * 0.5);
  }

  const wy = waterY();
  const catchTop = wy - sealWidth() * 0.92;
  items = items.filter(item => {
    item.y += item.vy * dt;
    item.sway += item.swaySpeed * dt;
    item.x += Math.sin(item.sway) * 26 * dt;
    item.x = clamp(item.x, item.r, W - item.r);

    const caught = item.y + item.r * 0.4 >= catchTop &&
                   item.y <= wy + 6 &&
                   Math.abs(item.x - seal.x) <= sealHalf() * 0.92;
    if (caught) { catchItem(item); return false; }

    if (item.y - item.r > wy + 8) {
      addSplash(item.x, wy + 6);
      if (item.type !== "jelly") combo = 0; // 漏接魚，連擊中斷
      return false;
    }
    return true;
  });

  updateHud();
}

/* ---------- 繪圖 ---------- */
function drawBackground() {
  const sky = ctx.createLinearGradient(0, 0, 0, waterY());
  sky.addColorStop(0, "#a8ddf2");
  sky.addColorStop(1, "#e6f6fb");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // 太陽
  ctx.fillStyle = "#ffd93d";
  ctx.beginPath(); ctx.arc(W - 52, 54, 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,217,61,0.3)";
  ctx.beginPath(); ctx.arc(W - 52, 54, 38, 0, Math.PI * 2); ctx.fill();

  // 雲
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  const clouds = [[0.16, 52, 1], [0.55, 34, 0.75], [0.8, 96, 0.6]];
  for (const [fx, cy, s] of clouds) {
    const cx = ((fx * W + wavePhase * 6 * s) % (W + 140)) - 70;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 34 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 24 * s, cy + 3 * s, 26 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 26 * s, cy + 4 * s, 24 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 水面
  const wy = waterY();
  const sea = ctx.createLinearGradient(0, wy, 0, H);
  sea.addColorStop(0, "#2b9dbd");
  sea.addColorStop(1, "#166b87");
  ctx.fillStyle = sea;
  ctx.beginPath();
  ctx.moveTo(0, wy);
  for (let x = 0; x <= W; x += 8) {
    ctx.lineTo(x, wy + Math.sin(x * 0.045 + wavePhase * 2.2) * 4);
  }
  ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 2;
  for (let row = 0; row < 3; row++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const y = wy + 16 + row * 22 + Math.sin(x * 0.05 + wavePhase * 2 + row) * 3;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function drawSeal() {
  const w = sealWidth();
  const bob = Math.sin(wavePhase * 1.6) * 4;
  const cx = seal.x;
  const baseY = waterY() + 14 + bob;
  const bodyH = w * 0.98;
  const hurt = hurtTimer > 0;

  ctx.save();
  ctx.translate(cx, baseY);
  ctx.rotate(seal.tilt);

  // 尾巴鰭
  ctx.fillStyle = "#74828e";
  ctx.beginPath();
  ctx.ellipse(-w * 0.44, -bodyH * 0.06, w * 0.17, w * 0.09, -0.5, 0, Math.PI * 2);
  ctx.ellipse(w * 0.44, -bodyH * 0.06, w * 0.17, w * 0.09, 0.5, 0, Math.PI * 2);
  ctx.fill();

  // 身體（灰色、胖胖的）
  const bodyGrad = ctx.createLinearGradient(0, -bodyH, 0, 0);
  bodyGrad.addColorStop(0, hurt ? "#b08a92" : "#97a5b1");
  bodyGrad.addColorStop(1, hurt ? "#8f6a72" : "#74828e");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(0, -bodyH / 2, w / 2, bodyH / 2, 0, 0, Math.PI * 2);
  ctx.fill();

  // 身上的斑點
  ctx.fillStyle = "rgba(90,105,118,0.5)";
  const spots = [[-0.3, 0.68, 0.055], [0.32, 0.6, 0.045], [-0.36, 0.42, 0.04], [0.27, 0.82, 0.04]];
  for (const [fx, fy, fr] of spots) {
    ctx.beginPath();
    ctx.ellipse(fx * w, -fy * bodyH, fr * w, fr * w * 0.75, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // 奶油色肚皮
  ctx.fillStyle = "#f6ecd9";
  ctx.beginPath();
  ctx.ellipse(0, -bodyH * 0.34, w * 0.31, bodyH * 0.33, 0, 0, Math.PI * 2);
  ctx.fill();

  // 前鰭
  ctx.fillStyle = "#74828e";
  ctx.beginPath();
  ctx.ellipse(-w * 0.47, -bodyH * 0.4, w * 0.1, w * 0.2, 0.55, 0, Math.PI * 2);
  ctx.ellipse(w * 0.47, -bodyH * 0.4, w * 0.1, w * 0.2, -0.55, 0, Math.PI * 2);
  ctx.fill();

  // 頭
  const headR = w * 0.3;
  const headY = -bodyH * 0.94;
  ctx.fillStyle = hurt ? "#b08a92" : "#9fb0bc";
  ctx.beginPath(); ctx.arc(0, headY, headR, 0, Math.PI * 2); ctx.fill();

  // 口鼻部
  ctx.fillStyle = "#f6ecd9";
  ctx.beginPath();
  ctx.ellipse(0, headY + headR * 0.38, headR * 0.52, headR * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // 鼻子與嘴
  ctx.fillStyle = "#33414d";
  ctx.beginPath();
  ctx.ellipse(0, headY + headR * 0.2, headR * 0.16, headR * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#33414d";
  ctx.lineWidth = Math.max(2, w * 0.016);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(-headR * 0.13, headY + headR * 0.34, headR * 0.14, 0.15 * Math.PI, 0.95 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(headR * 0.13, headY + headR * 0.34, headR * 0.14, 0.05 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // 眼睛
  ctx.fillStyle = "#1d2831";
  const eyeY = headY - headR * 0.18;
  if (hurt) {
    ctx.strokeStyle = "#1d2831";
    ctx.lineWidth = Math.max(2.5, w * 0.02);
    for (const s of [-1, 1]) {
      const ex = s * headR * 0.42, r = headR * 0.13;
      ctx.beginPath();
      ctx.moveTo(ex - r, eyeY - r); ctx.lineTo(ex + r, eyeY + r);
      ctx.moveTo(ex + r, eyeY - r); ctx.lineTo(ex - r, eyeY + r);
      ctx.stroke();
    }
  } else {
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.arc(s * headR * 0.42, eyeY, headR * 0.11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(s * headR * 0.42 + headR * 0.04, eyeY - headR * 0.04, headR * 0.04, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#1d2831";
    }
  }

  // 腮紅
  ctx.fillStyle = "rgba(244,164,184,0.65)";
  ctx.beginPath(); ctx.ellipse(-headR * 0.68, headY + headR * 0.28, headR * 0.17, headR * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(headR * 0.68, headY + headR * 0.28, headR * 0.17, headR * 0.1, 0, 0, Math.PI * 2); ctx.fill();

  // 鬍鬚
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = Math.max(1.6, w * 0.013);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const y0 = headY + headR * (0.24 + i * 0.13);
      ctx.beginPath();
      ctx.moveTo(s * headR * 0.3, y0);
      ctx.quadraticCurveTo(
        s * headR * 0.85, y0 - headR * 0.06 + i * headR * 0.05,
        s * headR * 1.35, y0 - headR * 0.14 + i * headR * 0.16
      );
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawFish(item) {
  const golden = item.type === "golden";
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(Math.PI / 2 + Math.sin(item.sway) * 0.25 + item.rot * 0.3); // 頭朝下掉
  const r = item.r;
  if (golden) {
    ctx.shadowColor = "rgba(255,190,0,0.9)";
    ctx.shadowBlur = 16;
  }
  // 尾巴
  ctx.fillStyle = golden ? "#f2a007" : "#3d8fa8";
  ctx.beginPath();
  ctx.moveTo(-r * 0.85, 0);
  ctx.lineTo(-r * 1.45, -r * 0.62);
  ctx.lineTo(-r * 1.45, r * 0.62);
  ctx.closePath(); ctx.fill();
  // 身體
  const grad = ctx.createLinearGradient(0, -r, 0, r);
  grad.addColorStop(0, golden ? "#ffd93d" : "#7fc8db");
  grad.addColorStop(1, golden ? "#f2a007" : "#2b7d99");
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.ellipse(0, 0, r * 1.05, r * 0.68, 0, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  // 肚皮
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath(); ctx.ellipse(r * 0.1, r * 0.28, r * 0.7, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
  // 眼睛
  ctx.fillStyle = "#173042";
  ctx.beginPath(); ctx.arc(r * 0.55, -r * 0.16, r * 0.13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.beginPath(); ctx.arc(r * 0.59, -r * 0.2, r * 0.05, 0, Math.PI * 2); ctx.fill();
  if (golden) {
    ctx.fillStyle = "#fff3bf";
    ctx.font = "bold " + Math.round(r * 0.9) + "px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("✦", -r * 0.15, r * 0.32);
  }
  ctx.restore();
}

function drawJelly(item) {
  ctx.save();
  ctx.translate(item.x, item.y);
  const r = item.r;
  const pulse = 1 + Math.sin(item.sway * 2.4) * 0.08;
  ctx.scale(pulse, 2 - pulse > 1.12 ? 1 : 1 / pulse);
  // 觸手
  ctx.strokeStyle = "rgba(231,84,128,0.85)";
  ctx.lineWidth = 3.5;
  ctx.lineCap = "round";
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * r * 0.34, r * 0.25);
    ctx.quadraticCurveTo(
      i * r * 0.34 + Math.sin(item.sway * 3 + i) * 6, r * 0.75,
      i * r * 0.3 + Math.cos(item.sway * 3 + i) * 5, r * 1.25
    );
    ctx.stroke();
  }
  // 傘蓋
  const grad = ctx.createLinearGradient(0, -r, 0, r * 0.4);
  grad.addColorStop(0, "#ffb3c9");
  grad.addColorStop(1, "#f06a96");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, r * 0.15, r, Math.PI, 0);
  ctx.quadraticCurveTo(r * 0.6, r * 0.48, 0, r * 0.34);
  ctx.quadraticCurveTo(-r * 0.6, r * 0.48, -r, r * 0.15);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.26, r * 0.14, -0.5, 0, Math.PI * 2); ctx.fill();
  // 眼睛（看起來有點壞）
  ctx.fillStyle = "#7a1f3d";
  ctx.beginPath(); ctx.arc(-r * 0.34, -r * 0.05, r * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(r * 0.34, -r * 0.05, r * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  drawBackground();
  for (const item of items) {
    if (item.type === "jelly") drawJelly(item); else drawFish(item);
  }
  drawSeal();
  // 水花
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (const s of splashes) {
    ctx.beginPath(); ctx.arc(s.x, s.y, 3, 0, Math.PI * 2); ctx.fill();
  }
  // 浮字
  ctx.textAlign = "center";
  ctx.font = "800 21px 'PingFang TC','Microsoft JhengHei',sans-serif";
  for (const f of floats) {
    ctx.globalAlpha = Math.min(1, f.life * 1.8);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function loop(ts) {
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  if (state !== "paused") update(dt);
  draw();
  requestAnimationFrame(loop);
}

/* ---------- 操作 ---------- */
function pointerX(e) {
  const rect = canvas.getBoundingClientRect();
  return e.clientX - rect.left;
}
canvas.addEventListener("pointerdown", e => {
  seal.targetX = pointerX(e);
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", e => {
  if (e.buttons > 0 || e.pointerType === "touch") seal.targetX = pointerX(e);
});
canvas.addEventListener("pointerup", () => { /* 放開後停在原地 */ });

window.addEventListener("keydown", e => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { keys.left = true; e.preventDefault(); }
  if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { keys.right = true; e.preventDefault(); }
  if (e.key === " ") {
    e.preventDefault();
    if (state === "idle" || state === "over") startGame();
    else if (state === "playing") pauseGame();
    else if (state === "paused") resumeGame();
  }
  if (e.key === "Enter") {
    if (state === "idle" || state === "over") startGame();
    else if (state === "paused") resumeGame();
  }
  if (e.key === "p" || e.key === "P" || e.key === "Escape") {
    if (state === "playing") pauseGame();
    else if (state === "paused") resumeGame();
  }
});
window.addEventListener("keyup", e => {
  if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
  if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseGame();
});

document.getElementById("startBtn").addEventListener("click", startGame);
document.getElementById("againBtn").addEventListener("click", startGame);
document.getElementById("restartBtn").addEventListener("click", startGame);
document.getElementById("resumeBtn").addEventListener("click", resumeGame);
document.getElementById("homeBtn").addEventListener("click", goHome);
els.pauseBtn.addEventListener("click", () => {
  if (state === "playing") pauseGame();
  else if (state === "paused") resumeGame();
});
els.soundBtn.addEventListener("click", () => {
  stats.sound = !stats.sound;
  saveStats();
  refreshSoundBtn();
  if (stats.sound) sfx.catchFish();
});

/* ---------- PWA：安裝提示與離線 ---------- */
let deferredInstall = null;
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  deferredInstall = e;
  els.installBtn.hidden = false;
});
els.installBtn.addEventListener("click", async () => {
  if (!deferredInstall) return;
  deferredInstall.prompt();
  await deferredInstall.userChoice;
  deferredInstall = null;
  els.installBtn.hidden = true;
});
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => { /* 離線功能失敗不影響遊戲 */ });
  });
}

/* ---------- 啟動 ---------- */
resize();
seal.x = W / 2;
els.statsLine.textContent = statsText();
refreshSoundBtn();
updateHud();
requestAnimationFrame(loop);
