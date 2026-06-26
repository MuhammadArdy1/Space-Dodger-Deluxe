/*
 * Space Dodger Deluxe — script.js
 * Game logic: loop, kontrol, spawn, skor, partikel, visual
 */

"use strict";

// ─── Canvas Setup ──────────────────────────────────────────────
const canvas = document.getElementById("gameCanvas");
const ctx    = canvas.getContext("2d");

let W = window.innerWidth;
let H = window.innerHeight;
canvas.width  = W;
canvas.height = H;

// ─── Game State ────────────────────────────────────────────────
let gameState = "loading"; // loading | menu | running | paused | gameover

// ─── Score ─────────────────────────────────────────────────────
let score          = 0;
let coinsCollected = 0;
let highScore      = Number(localStorage.getItem("sdx-highscore")) || 0;

// ─── Stars (background) ────────────────────────────────────────
const STAR_COUNT = 120;
let stars = [];

function initStars() {
  stars = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    stars.push({
      x:     Math.random() * W,
      y:     Math.random() * H,
      r:     Math.random() * 1.4 + 0.2,
      speed: Math.random() * 30 + 10,
      alpha: Math.random() * 0.7 + 0.3,
    });
  }
}

function updateStars(dt) {
  for (const s of stars) {
    s.y += s.speed * dt;
    if (s.y > H + 2) {
      s.y = -2;
      s.x = Math.random() * W;
    }
  }
}

function drawStars() {
  for (const s of stars) {
    ctx.save();
    ctx.globalAlpha = s.alpha;
    ctx.fillStyle   = "#c8eeff";
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ─── Player (Spaceship) ────────────────────────────────────────
const SHIP_W    = 42;
const SHIP_H    = 52;
const SHIP_SPEED = 340; // px/s

const ship = {
  x:     0,
  y:     0,
  vx:    0,
  trail: [], // engine trail particles
  reset() {
    this.x     = W / 2;
    this.y     = H - 90;
    this.vx    = 0;
    this.trail = [];
  },
  update(dt) {
    // Horizontal input
    if (keys.left)  this.vx = -1;
    else if (keys.right) this.vx = 1;
    else this.vx = 0;

    this.x += this.vx * SHIP_SPEED * dt;
    this.x = Math.max(SHIP_W / 2, Math.min(W - SHIP_W / 2, this.x));

    // Spawn engine trail
    this.trail.push({
      x: this.x + (Math.random() - 0.5) * 10,
      y: this.y + SHIP_H / 2 - 4,
      r: Math.random() * 5 + 3,
      alpha: 0.9,
      vx: (Math.random() - 0.5) * 20,
      vy: Math.random() * 60 + 30,
      color: Math.random() > 0.5 ? "#00ffff" : "#0080ff",
    });
    if (this.trail.length > 30) this.trail.shift();

    for (let i = this.trail.length - 1; i >= 0; i--) {
      const t = this.trail[i];
      t.x     += t.vx * dt;
      t.y     += t.vy * dt;
      t.alpha -= dt * 3;
      t.r     -= dt * 6;
      if (t.alpha <= 0 || t.r <= 0) this.trail.splice(i, 1);
    }
  },
  draw() {
    // Engine trail
    for (const t of this.trail) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, t.alpha);
      ctx.fillStyle   = t.color;
      ctx.shadowColor = t.color;
      ctx.shadowBlur  = 8;
      ctx.beginPath();
      ctx.arc(t.x, t.y, Math.max(0, t.r), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const x = this.x;
    const y = this.y;

    // Glow under ship
    const glowGrad = ctx.createRadialGradient(x, y + 10, 2, x, y + 10, 36);
    glowGrad.addColorStop(0, "rgba(0,255,255,0.25)");
    glowGrad.addColorStop(1, "rgba(0,255,255,0)");
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(x, y + 10, 36, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.shadowColor = "#00ffff";
    ctx.shadowBlur  = 16;

    // Main body
    ctx.fillStyle = "#00c8cc";
    ctx.beginPath();
    ctx.moveTo(x, y - SHIP_H / 2);               // nose
    ctx.lineTo(x - SHIP_W / 2 + 4, y + SHIP_H / 2 - 12); // left wing base
    ctx.lineTo(x - SHIP_W / 2 - 6, y + SHIP_H / 2);      // left wing tip
    ctx.lineTo(x - SHIP_W / 4, y + SHIP_H / 2 - 4);
    ctx.lineTo(x, y + SHIP_H / 2 + 2);           // engine center
    ctx.lineTo(x + SHIP_W / 4, y + SHIP_H / 2 - 4);
    ctx.lineTo(x + SHIP_W / 2 + 6, y + SHIP_H / 2);      // right wing tip
    ctx.lineTo(x + SHIP_W / 2 - 4, y + SHIP_H / 2 - 12); // right wing base
    ctx.closePath();
    ctx.fill();

    // Cockpit
    ctx.fillStyle = "#00ffff";
    ctx.beginPath();
    ctx.ellipse(x, y - SHIP_H / 4 + 4, 9, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cockpit reflection
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.beginPath();
    ctx.ellipse(x - 3, y - SHIP_H / 4 + 2, 3.5, 5, -0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  },
  // Collision radius
  radius: SHIP_W / 2 - 6,
};

// ─── Meteors ───────────────────────────────────────────────────
const METEOR_POOL_SIZE = 40;
let meteors     = [];
let spawnTimer  = 0;
let spawnInterval  = 1.4;
let meteorBaseSpeed = 140;

function spawnMeteor() {
  const r    = 14 + Math.random() * 22;
  const x    = r + Math.random() * (W - r * 2);
  const spd  = meteorBaseSpeed + Math.random() * 120;
  const rot  = Math.random() * Math.PI * 2;
  const rotV = (Math.random() - 0.5) * 2.5;
  const sides = Math.floor(Math.random() * 4) + 6; // 6–9 sided polygon
  meteors.push({ x, y: -r, r, speed: spd, rot, rotV, sides, passed: false });
}

function drawRockShape(x, y, r, rot, sides) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const angle   = rot + (i / sides) * Math.PI * 2;
    const jitter  = r * (0.72 + Math.random() * 0.28);
    const px      = x + Math.cos(angle) * jitter;
    const py      = y + Math.sin(angle) * jitter;
    if (i === 0) ctx.moveTo(px, py);
    else         ctx.lineTo(px, py);
  }
  ctx.closePath();
}

// Pre-generate rock shapes per meteor (stable per instance)
function spawnMeteorStable() {
  const r     = 14 + Math.random() * 22;
  const x     = r + Math.random() * (W - r * 2);
  const spd   = meteorBaseSpeed + Math.random() * 120;
  const rotV  = (Math.random() - 0.5) * 2.5;
  const sides = Math.floor(Math.random() * 4) + 6;
  // Pre-compute vertex offsets
  const verts = [];
  for (let i = 0; i < sides; i++) {
    verts.push(0.72 + Math.random() * 0.28);
  }
  meteors.push({ x, y: -r, r, speed: spd, rot: Math.random() * Math.PI * 2, rotV, sides, verts, passed: false });
}

function updateMeteors(dt) {
  for (let i = meteors.length - 1; i >= 0; i--) {
    const m = meteors[i];
    m.y   += m.speed * dt;
    m.rot += m.rotV * dt;

    if (m.y - m.r > H) {
      if (!m.passed) {
        score += 1;
        updateHUD();
      }
      meteors.splice(i, 1);
      continue;
    }

    // Collision with ship
    const dx = ship.x - m.x;
    const dy = ship.y - m.y;
    if (Math.hypot(dx, dy) < ship.radius + m.r * 0.78) {
      spawnExplosion(m.x, m.y, "#ff6633", 18);
      endGame();
      return;
    }
  }
}

function drawMeteors() {
  for (const m of meteors) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.rot);

    // Shadow glow
    ctx.shadowColor = "rgba(255,100,50,0.4)";
    ctx.shadowBlur  = 10;

    // Rock body
    const grad = ctx.createRadialGradient(-m.r * 0.3, -m.r * 0.3, 0, 0, 0, m.r);
    grad.addColorStop(0, "#b0a090");
    grad.addColorStop(0.6, "#706050");
    grad.addColorStop(1, "#3a2c20");
    ctx.fillStyle = grad;

    ctx.beginPath();
    const s = m.sides;
    for (let i = 0; i < s; i++) {
      const angle = (i / s) * Math.PI * 2;
      const fac   = m.verts ? m.verts[i] : (0.75 + Math.random() * 0.25);
      const px    = Math.cos(angle) * m.r * fac;
      const py    = Math.sin(angle) * m.r * fac;
      if (i === 0) ctx.moveTo(px, py);
      else         ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Highlight
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath();
    ctx.ellipse(-m.r * 0.25, -m.r * 0.25, m.r * 0.35, m.r * 0.2, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

// ─── Coins ─────────────────────────────────────────────────────
let coins     = [];
let coinTimer = 0;
let coinInterval = 2.8;

function spawnCoin() {
  const r   = 10 + Math.random() * 6;
  const x   = r + Math.random() * (W - r * 2);
  const spd = 90 + Math.random() * 80;
  coins.push({ x, y: -r, r, speed: spd, glow: 0 });
}

function updateCoins(dt) {
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.y    += c.speed * dt;
    c.glow  = (c.glow + dt * 4) % (Math.PI * 2);

    if (c.y - c.r > H) {
      coins.splice(i, 1);
      continue;
    }

    // Collect
    const dx = ship.x - c.x;
    const dy = ship.y - c.y;
    if (Math.hypot(dx, dy) < ship.radius + c.r) {
      spawnExplosion(c.x, c.y, "#ffd700", 8);
      coins.splice(i, 1);
      coinsCollected += 1;
      score          += 5;
      updateHUD();
    }
  }
}

function drawCoins() {
  for (const c of coins) {
    const pulse = 0.7 + Math.sin(c.glow) * 0.3;
    ctx.save();
    ctx.shadowColor = "#ffd700";
    ctx.shadowBlur  = 10 + 6 * pulse;

    // Outer ring
    const grad = ctx.createRadialGradient(c.x - c.r * 0.3, c.y - c.r * 0.3, 0, c.x, c.y, c.r);
    grad.addColorStop(0, "#fff4a0");
    grad.addColorStop(0.5, "#ffd700");
    grad.addColorStop(1, "#c8830a");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fill();

    // Inner symbol
    ctx.fillStyle = "rgba(255,200,0,0.4)";
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r * 0.5, 0, Math.PI * 2);
    ctx.fill();

    // Shine
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.beginPath();
    ctx.ellipse(c.x - c.r * 0.28, c.y - c.r * 0.28, c.r * 0.22, c.r * 0.13, -0.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

// ─── Particles (Explosions) ────────────────────────────────────
let particles = [];

function spawnExplosion(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd   = 40 + Math.random() * 200;
    particles.push({
      x, y,
      vx:    Math.cos(angle) * spd,
      vy:    Math.sin(angle) * spd,
      r:     1.5 + Math.random() * 4,
      alpha: 1,
      color,
    });
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x    += p.vx * dt;
    p.y    += p.vy * dt;
    p.vy   += 40 * dt; // slight gravity
    p.alpha -= dt * 2.5;
    p.r    -= dt * 3;
    if (p.alpha <= 0 || p.r <= 0) particles.splice(i, 1);
  }
}

function drawParticles() {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha);
    ctx.fillStyle   = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur  = 6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0, p.r), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// ─── Controls ──────────────────────────────────────────────────
const keys = { left: false, right: false };

document.addEventListener("keydown", (e) => {
  if (e.code === "ArrowLeft"  || e.code === "KeyA") keys.left  = true;
  if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;
  if (e.code === "Space" || e.code === "Escape") {
    e.preventDefault();
    handlePauseToggle();
  }
});

document.addEventListener("keyup", (e) => {
  if (e.code === "ArrowLeft"  || e.code === "KeyA") keys.left  = false;
  if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
});

function handlePauseToggle() {
  if (gameState === "running") pauseGame();
  else if (gameState === "paused") resumeGame();
}

// Touch controls
const leftBtn  = document.getElementById("btn-left");
const rightBtn = document.getElementById("btn-right");
const pauseBtn = document.getElementById("btn-pause");

function addTouchBtn(btn, keyName) {
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    keys[keyName] = true;
    btn.classList.add("pressed");
  });
  const release = (e) => {
    e.preventDefault();
    keys[keyName] = false;
    btn.classList.remove("pressed");
  };
  btn.addEventListener("pointerup",     release);
  btn.addEventListener("pointercancel", release);
  btn.addEventListener("pointerleave",  release);
}

addTouchBtn(leftBtn,  "left");
addTouchBtn(rightBtn, "right");
pauseBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  handlePauseToggle();
});

// ─── HUD ───────────────────────────────────────────────────────
const hudEl        = document.getElementById("hud");
const scoreEl      = document.getElementById("scoreValue");
const coinsEl      = document.getElementById("coinsValue");
const hudHighEl    = document.getElementById("hudHighScore");

function updateHUD() {
  scoreEl.textContent   = score;
  coinsEl.textContent   = coinsCollected;
  hudHighEl.textContent = highScore;
}

// ─── Difficulty ────────────────────────────────────────────────
let diffTimer = 0;

function tickDifficulty(dt) {
  diffTimer += dt;
  if (diffTimer >= 30) {
    spawnInterval    = Math.max(0.35, spawnInterval - 0.12);
    meteorBaseSpeed += 10;
    coinInterval     = Math.max(1.6, coinInterval - 0.15);
    diffTimer        = 0;
  }
}

// ─── Game Flow ─────────────────────────────────────────────────
function resetGame() {
  meteors        = [];
  coins          = [];
  particles      = [];
  score          = 0;
  coinsCollected = 0;
  spawnTimer     = 0;
  coinTimer      = 0;
  diffTimer      = 0;
  spawnInterval  = 1.4;
  meteorBaseSpeed = 140;
  coinInterval   = 2.8;
  ship.reset();
  updateHUD();
}

function showOnlyOverlay(id) {
  ["menu", "pauseOverlay", "gameOverOverlay", "loadingScreen"].forEach(n => {
    const el = document.getElementById(n);
    el.style.display = (n === id) ? "flex" : "none";
  });
}

function startGame() {
  resetGame();
  gameState = "running";
  showOnlyOverlay(null); // hide all
  hudEl.style.display = "flex";
  lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

function pauseGame() {
  if (gameState !== "running") return;
  gameState = "paused";
  document.getElementById("pauseScore").textContent = score;
  document.getElementById("pauseOverlay").style.display = "flex";
}

function resumeGame() {
  if (gameState !== "paused") return;
  document.getElementById("pauseOverlay").style.display = "none";
  gameState = "running";
  lastTime  = performance.now();
  requestAnimationFrame(gameLoop);
}

function goToMenu() {
  gameState = "menu";
  hudEl.style.display = "none";
  document.getElementById("menuHighScore").textContent = highScore;
  showOnlyOverlay("menu");
}

function endGame() {
  gameState = "gameover";

  const isNewRecord = score > highScore;
  if (isNewRecord) {
    highScore = score;
    localStorage.setItem("sdx-highscore", highScore);
  }

  document.getElementById("scoreValue2").textContent  = score;
  document.getElementById("coinsValue2").textContent  = coinsCollected;
  document.getElementById("highScoreValue").textContent = highScore;
  document.getElementById("newRecordRow").style.display = isNewRecord ? "flex" : "none";
  document.getElementById("gameOverOverlay").style.display = "flex";
  hudHighEl.textContent = highScore;
}

// ─── Game Loop ─────────────────────────────────────────────────
let lastTime = 0;

function gameLoop(ts) {
  const dt = Math.min((ts - lastTime) / 1000, 0.05); // cap at 50ms
  lastTime = ts;

  if (gameState === "running") {
    update(dt);
    draw();
    requestAnimationFrame(gameLoop);
  } else if (gameState === "paused") {
    // Still draw but no update
    draw();
  }
}

function update(dt) {
  updateStars(dt);
  ship.update(dt);
  tickDifficulty(dt);

  spawnTimer += dt;
  if (spawnTimer >= spawnInterval) {
    spawnMeteorStable();
    spawnTimer = 0;
  }

  coinTimer += dt;
  if (coinTimer >= coinInterval) {
    spawnCoin();
    coinTimer = 0;
  }

  updateMeteors(dt);
  if (gameState !== "running") return; // endGame may have been called
  updateCoins(dt);
  updateParticles(dt);
}

function draw() {
  ctx.clearRect(0, 0, W, H);

  // Deep space gradient
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#000408");
  bg.addColorStop(1, "#000c18");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Distant nebula glow
  const nebula = ctx.createRadialGradient(W * 0.7, H * 0.3, 0, W * 0.7, H * 0.3, W * 0.6);
  nebula.addColorStop(0, "rgba(0,40,80,0.25)");
  nebula.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = nebula;
  ctx.fillRect(0, 0, W, H);

  const nebula2 = ctx.createRadialGradient(W * 0.2, H * 0.6, 0, W * 0.2, H * 0.6, W * 0.5);
  nebula2.addColorStop(0, "rgba(20,0,60,0.2)");
  nebula2.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = nebula2;
  ctx.fillRect(0, 0, W, H);

  drawStars();
  drawParticles();
  drawCoins();
  drawMeteors();
  if (gameState === "running" || gameState === "paused") {
    ship.draw();
  }
}

// ─── Resize ────────────────────────────────────────────────────
window.addEventListener("resize", () => {
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width  = W;
  canvas.height = H;
  ship.x = W / 2;
  ship.y = H - 90;
  initStars();
});

// ─── Init (Loading Screen) ─────────────────────────────────────
function bootGame() {
  initStars();
  document.getElementById("menuHighScore").textContent = highScore;

  // Simulate loading progress
  const bar    = document.getElementById("loadingBar");
  let progress = 0;
  const iv     = setInterval(() => {
    progress += Math.random() * 18 + 5;
    if (progress >= 100) {
      progress = 100;
      bar.style.width = "100%";
      clearInterval(iv);
      // Transition to menu
      setTimeout(() => {
        goToMenu();
        // Draw background behind menu
        draw();
      }, 400);
    } else {
      bar.style.width = progress + "%";
    }
  }, 100);
}

// Show loading overlay first, then start
showOnlyOverlay("loadingScreen");
// Start draw loop just for background (no update)
(function drawIdle(ts) {
  if (gameState === "loading") {
    const dt = Math.min((ts - lastTime) / 1000, 0.05);
    lastTime = ts;
    updateStars(dt);
    draw();
    requestAnimationFrame(drawIdle);
  }
})(performance.now());

bootGame();
