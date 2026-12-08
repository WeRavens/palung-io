/* ============================================================================
 * PALUNG.IO — GAMEPLAY FX
 * Zona kedalaman (makhluk + parallax), senter kapal selam, vignette tekanan waktu,
 * intro ronde, efek hasil jawaban, kombo, animasi kartu hasil.
 * Semua murni Canvas 2D / DOM (tanpa 3D).
 * ============================================================================ */
(function () {
  "use strict";

  const TAU = Math.PI * 2;
  const rnd = (i, k = 1) => {
    const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // Zona kedalaman (meter): [mulai, selesai]
  const ZONES = {
    plankton: [0, 700],
    karang: [350, 1700],
    abisal: [1200, 4200],
    legenda: [3000, 99999]
  };
  function zoneAlpha(camD, z) {
    const [a, b] = z;
    const fade = Math.max(200, (b - a) * 0.28);
    if (camD < a - fade || camD > b + fade) return 0;
    if (camD < a) return (camD - (a - fade)) / fade;
    if (camD > b) return 1 - (camD - b) / fade;
    return 1;
  }

  // ---------------------------------------------------------------- PARTIKEL
  function drawParticles(ctx, W, H, camD, now, P, ppm, density) {
    const layers = [
      { n: 14, f: 0.35, r: 1, a: 0.28 },
      { n: 10, f: 0.7, r: 1.6, a: 0.4 },
      { n: 6, f: 1.2, r: 2.6, a: 0.5 }
    ];
    layers.forEach((L, li) => {
      const n = Math.round(L.n * density);
      for (let i = 0; i < n; i++) {
        const seed = li * 100 + i;
        const bx = rnd(seed, 1) * W;
        const by = rnd(seed, 2) * H;
        const x = (bx + Math.sin(now * 0.0004 + seed) * 18 + W) % W;
        const y = (((by - camD * ppm * L.f) % H) + H) % H;
        ctx.globalAlpha = L.a * (0.6 + 0.4 * Math.sin(now * 0.002 + seed));
        ctx.fillStyle = i % 3 === 0 ? P.accent : "#e2e8f0";
        ctx.beginPath();
        ctx.arc(x, y, L.r, 0, TAU);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------- ZONA PLANKTON: kawanan ikan kecil
  function drawFishSchool(ctx, W, H, camD, now, color, alpha, count, size) {
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const grp = Math.floor(i / 6);
      const dir = rnd(grp, 3) > 0.5 ? 1 : -1;
      const speed = 0.02 + rnd(grp, 4) * 0.03;
      const baseY = rnd(grp, 5) * H * 0.9 + 20;
      const t = (now * speed * dir + rnd(grp, 6) * W + i * 14 * dir) % (W + 120);
      const x = dir > 0 ? t - 60 : W + 60 - ((t + W + 120) % (W + 120));
      const y = (((baseY - camD * 0.3) % H) + H) % H + Math.sin(now * 0.004 + i) * 6;
      ctx.globalAlpha = alpha * 0.75;
      ctx.beginPath();
      ctx.ellipse(x, y, size, size * 0.42, 0, 0, TAU);
      ctx.fill();
      ctx.beginPath(); // ekor
      ctx.moveTo(x - dir * size * 0.8, y);
      ctx.lineTo(x - dir * size * 1.5, y - size * 0.45);
      ctx.lineTo(x - dir * size * 1.5, y + size * 0.45);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------- ZONA KARANG: rumput laut & karang tepi
  function drawKelp(ctx, W, H, camD, now, color, alpha) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.globalAlpha = alpha * 0.55;
    for (let side = 0; side < 2; side++) {
      for (let i = 0; i < 5; i++) {
        const x0 = side === 0 ? 10 + i * 16 : W - 10 - i * 16;
        const yOff = (((rnd(i + side * 9, 7) * H - camD * 0.9) % (H + 160)) + H + 160) % (H + 160) - 80;
        ctx.beginPath();
        ctx.moveTo(x0, yOff + 70);
        for (let s = 1; s <= 6; s++) {
          ctx.lineTo(x0 + Math.sin(now * 0.002 + s * 0.8 + i) * (5 + s * 2), yOff + 70 - s * 14);
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------- ZONA ABISAL: ubur-ubur bercahaya
  const glowCache = {};
  function glowSprite(color) {
    if (glowCache[color]) return glowCache[color];
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    const gr = g.createRadialGradient(32, 32, 1, 32, 32, 32);
    gr.addColorStop(0, color);
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
    return (glowCache[color] = c);
  }
  function drawJellies(ctx, W, H, camD, now, color, alpha, count) {
    for (let i = 0; i < count; i++) {
      const x = ((rnd(i, 8) * W + Math.sin(now * 0.0005 + i * 2) * 40) + W) % W;
      const y = (((rnd(i, 9) * H - camD * 0.5 + Math.sin(now * 0.0012 + i) * 18) % (H + 100)) + H + 100) % (H + 100) - 50;
      const r = 12 + rnd(i, 10) * 14;
      const pulse = 1 + Math.sin(now * 0.004 + i) * 0.12;
      ctx.globalAlpha = alpha * 0.4;
      ctx.drawImage(glowSprite(color), x - r * 2.4, y - r * 2.4, r * 4.8, r * 4.8);
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, y, r * pulse, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 1.5;
      for (let t = -2; t <= 2; t++) {
        ctx.beginPath();
        ctx.moveTo(x + t * r * 0.4, y);
        ctx.quadraticCurveTo(x + t * r * 0.4 + Math.sin(now * 0.004 + t + i) * 6, y + r, x + t * r * 0.4, y + r * 1.8);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------- ZONA LEGENDA: siluet raksasa & mata menyala
  function drawGiant(ctx, W, H, camD, now, color, alpha) {
    const cycle = 26000;
    const t = (now % cycle) / cycle;
    const x = -300 + t * (W + 600);
    const y = H * 0.32 + Math.sin(now * 0.0004) * 14 - ((camD * 0.15) % 40);
    ctx.save();
    ctx.globalAlpha = alpha * 0.32;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.ellipse(x, y, 190, 44, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath(); // ekor
    ctx.moveTo(x - 170, y);
    ctx.lineTo(x - 260, y - 40 + Math.sin(now * 0.002) * 12);
    ctx.lineTo(x - 260, y + 40 + Math.sin(now * 0.002) * 12);
    ctx.fill();
    ctx.restore();
    // pasangan mata menyala di kegelapan
    for (let i = 0; i < 3; i++) {
      const ex = rnd(i, 11) * W, ey = rnd(i, 12) * H * 0.8;
      const blink = Math.sin(now * 0.0015 + i * 3) > 0.65 ? 0 : 1;
      ctx.globalAlpha = alpha * 0.8 * blink;
      ctx.fillStyle = color;
      ctx.fillRect(ex, ey, 3, 3);
      ctx.fillRect(ex + 11, ey, 3, 3);
    }
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------- ATMOSFER TEROR MEGALODON
  let megaGradCache = null;
  function drawMegalodonAtmosphere(ctx, W, H, now, dangerRatio, med) {
    const key = W + "x" + H;
    if (!megaGradCache || megaGradCache.key !== key) {
      const g = ctx.createRadialGradient(W * 0.5, H * 0.55, H * 0.14, W * 0.5, H * 0.55, H * 0.8);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(0.65, "rgba(32,4,14,0.42)");
      g.addColorStop(1, "rgba(8,0,6,0.82)");
      megaGradCache = { key, g };
    }
    const pulse = dangerRatio > 0.5 ? 0.65 + 0.35 * Math.sin(now * 0.008) : 0.55;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = megaGradCache.g;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;

    if (!med) {
      // Cincin sonar samar di kegelapan palung
      const cx = W * 0.5;
      const cy = H * 0.58;
      const maxR = Math.min(W, H) * 0.46;
      const wave = (now * 0.00035) % 1;
      const r = 24 + wave * maxR;
      ctx.strokeStyle = dangerRatio > 0.65
        ? `rgba(244, 63, 94, ${(1 - wave) * 0.38})`
        : `rgba(251, 113, 133, ${(1 - wave) * 0.2})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.stroke();
    }
  }

  let gradCache = null;
  // ---------------------------------------------------------------- DUNIA
  function drawWorld(ctx, W, H, camD, now, ppm, P, opts) {
    opts = opts || {};
    const pScale = window.Perf && typeof window.Perf.particleScale === "function" ? window.Perf.particleScale() : 1;
    const lightingOn = window.Perf && typeof window.Perf.lightingEnabled === "function" ? window.Perf.lightingEnabled() : true;
    const lv = window.Perf ? window.Perf.level() : "high";
    if (pScale <= 0 && !lightingOn) return;
    const med = !lightingOn || pScale < 0.85 || lv === "med";
    const isMega = Boolean(opts.isMegalodon);
    const density = (W < 520 ? 0.6 : 1) * pScale;
    const waterTopY = Math.max(0, Math.round(H * 0.22) - camD * ppm);
    ctx.save();
    if (waterTopY > 0) {
      // Pastikan partikel & ikan hanya muncul di bawah permukaan air, bukan di langit
      ctx.beginPath();
      ctx.rect(0, waterTopY, W, H - waterTopY);
      ctx.clip();
    }
    if (density > 0.05) {
      drawParticles(ctx, W, H, camD, now, isMega ? { accent: "#fb7185" } : P, ppm, isMega ? density * 0.7 : density);
    }

    if (isMega) {
      // Mode Teror Megalodon: tanpa ikan seliweran, tanpa ubur-ubur, tanpa ikan besar kompetitif
      if (lightingOn || pScale > 0) drawMegalodonAtmosphere(ctx, W, H, now, opts.dangerRatio || 0, med);
      ctx.restore();
      return;
    }

    if (density > 0.05) {
      const aP = zoneAlpha(camD, ZONES.plankton);
      if (aP > 0.02 && !med) drawFishSchool(ctx, W, H, camD, now, "#fde68a", aP, Math.round(12 * density), 6);
      const aK = zoneAlpha(camD, ZONES.karang);
      if (aK > 0.02) {
        drawKelp(ctx, W, H, camD, now, P.accent, aK);
        if (!med) drawFishSchool(ctx, W, H, camD + 500, now, P.accent2, aK, Math.round(12 * density), 8);
      }
      const aA = zoneAlpha(camD, ZONES.abisal);
      if (aA > 0.02 && !med) drawJellies(ctx, W, H, camD, now, P.accent, aA, Math.round(6 * density));
      const aL = zoneAlpha(camD, ZONES.legenda);
      if (aL > 0.02) drawGiant(ctx, W, H, camD, now, P.accent2, aL);
    }

    // Kegelapan makin dalam + senter kapal selam (gradien di-cache; ikut pengaturan Pencahayaan)
    const dark = Math.max(0, Math.min(0.72, (camD - 500) / 3800));
    if (dark > 0.02 && lightingOn) {
      const key = W + "x" + H;
      if (!gradCache || gradCache.key !== key) {
        const cx = W * 0.5;
        const cy = H * 0.62;
        const g = ctx.createRadialGradient(cx, cy, H * 0.08, cx, cy, H * 0.75);
        g.addColorStop(0, "rgba(0,0,0,0)");
        g.addColorStop(1, "rgba(0,0,6,1)");
        const beam = ctx.createRadialGradient(cx, cy + 10, 4, cx, cy + 10, H * 0.34);
        beam.addColorStop(0, "rgba(255,255,255,0.16)");
        beam.addColorStop(1, "rgba(255,255,255,0)");
        gradCache = { key, g, beam };
      }
      ctx.globalAlpha = dark;
      ctx.fillStyle = gradCache.g;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = gradCache.beam;
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.restore();
  }

  // ------------------------------------------------- OVERLAY EFEK (canvas)
  let stageEl = null;
  let fxCanvas = null;
  let fxCtx = null;
  let fxRaf = null;
  const bursts = [];
  const texts = [];
  let flash = null;

  function getStage() {
    stageEl = document.getElementById("ocean-stage-container");
    return stageEl;
  }
  function ensureOverlay() {
    if (!getStage()) return false;
    if (!fxCanvas || fxCanvas.parentElement !== stageEl) {
      fxCanvas = document.createElement("canvas");
      fxCanvas.className = "gfx-canvas";
      stageEl.appendChild(fxCanvas);
      fxCtx = fxCanvas.getContext("2d");
    }
    const r = stageEl.getBoundingClientRect();
    const w = Math.max(200, Math.round(r.width)), h = Math.max(200, Math.round(r.height));
    if (fxCanvas.width !== w || fxCanvas.height !== h) {
      fxCanvas.width = w;
      fxCanvas.height = h;
    }
    return true;
  }

  function loopFx(now) {
    fxRaf = null;
    if (!fxCtx) return;
    const W = fxCanvas.width, H = fxCanvas.height;
    fxCtx.clearRect(0, 0, W, H);

    if (flash) {
      const p = (now - flash.t0) / flash.dur;
      if (p >= 1) flash = null;
      else {
        fxCtx.globalAlpha = (1 - p) * flash.alpha;
        fxCtx.fillStyle = flash.color;
        fxCtx.fillRect(0, 0, W, H);
        fxCtx.globalAlpha = 1;
      }
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      const age = now - b.t0;
      if (age > b.life) { bursts.splice(i, 1); continue; }
      const p = age / b.life;
      const x = b.x + b.vx * age * 0.06;
      const y = b.y + b.vy * age * 0.06 - (b.rise ? p * 40 : 0);
      fxCtx.globalAlpha = (1 - p) * 0.9;
      fxCtx.strokeStyle = b.color;
      fxCtx.fillStyle = b.fill ? b.color : "rgba(255,255,255,0.12)";
      fxCtx.lineWidth = 1.5;
      fxCtx.beginPath();
      fxCtx.arc(x, y, b.r * (0.6 + p * 0.5), 0, TAU);
      if (b.fill) fxCtx.fill(); else { fxCtx.fill(); fxCtx.stroke(); }
    }
    fxCtx.globalAlpha = 1;
    for (let i = texts.length - 1; i >= 0; i--) {
      const t = texts[i];
      const age = now - t.t0;
      if (age > t.life) { texts.splice(i, 1); continue; }
      const p = age / t.life;
      const scale = p < 0.15 ? 0.6 + (p / 0.15) * 0.6 : 1.2 - Math.min(0.2, (p - 0.15) * 0.3);
      fxCtx.save();
      fxCtx.globalAlpha = p > 0.7 ? 1 - (p - 0.7) / 0.3 : 1;
      fxCtx.translate(t.x, t.y - p * 60);
      fxCtx.scale(scale, scale);
      fxCtx.textAlign = "center";
      fxCtx.font = `800 ${t.size}px Outfit, system-ui, sans-serif`;
      fxCtx.lineWidth = 5;
      fxCtx.strokeStyle = "rgba(0,0,0,0.65)";
      fxCtx.strokeText(t.text, 0, 0);
      fxCtx.fillStyle = t.color;
      fxCtx.shadowColor = t.color;
      fxCtx.shadowBlur = 16;
      fxCtx.fillText(t.text, 0, 0);
      fxCtx.restore();
    }
    if (bursts.length || texts.length || flash) fxRaf = requestAnimationFrame(loopFx);
    else fxCtx.clearRect(0, 0, W, H);
  }
  function kick() {
    if (!fxRaf) fxRaf = requestAnimationFrame(loopFx);
  }

  function bubbleBurst(x, y, color, n, fill) {
    const now = performance.now();
    const pScale = window.Perf && typeof window.Perf.particleScale === "function" ? window.Perf.particleScale() : 1;
    if (pScale <= 0) return;
    n = Math.max(4, Math.ceil(n * pScale));
    for (let i = 0; i < n; i++) {
      const a = rnd(i + now, 3) * TAU;
      const sp = 0.4 + rnd(i + now, 4) * 1.6;
      bursts.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.6, r: 3 + rnd(i, 5) * 8,
        color, fill: !!fill, rise: true, t0: now, life: 900 + rnd(i, 6) * 700
      });
    }
  }

  // ------------------------------------------------------------ DOM HELPERS
  function el(cls, html) {
    const d = document.createElement("div");
    d.className = cls;
    if (html) d.innerHTML = html;
    return d;
  }

  // Vignette tekanan waktu
  let vignette = null;
  function setPressure(sec) {
    if (!getStage()) return;
    if (!vignette || vignette.parentElement !== stageEl) {
      vignette = el("gfx-pressure");
      stageEl.appendChild(vignette);
    }
    if (sec > 0 && sec <= 7) {
      const lvl = sec <= 3 ? 3 : sec <= 5 ? 2 : 1;
      vignette.dataset.level = String(lvl);
    } else {
      vignette.dataset.level = "0";
    }
  }

  // Intro ronde (selalu terpusat di viewport terlihat meski keyboard HP muncul)
  let introUntil = 0;
  let introCleanup = null;
  function roundIntro(round, total, zoneText, zoneColor) {
    if (introCleanup) { introCleanup(); introCleanup = null; }
    const old = document.querySelector(".gfx-intro");
    if (old) old.remove();
    const noAnim = Boolean(window.Perf && typeof window.Perf.animEnabled === "function" && !window.Perf.animEnabled());
    const dur = noAnim ? 1200 : 2100;
    introUntil = performance.now() + dur - 220;

    const isEn = document.documentElement.lang === "en";
    const d = el(
      "gfx-intro",
      `<div class="gfx-intro-round">${isEn ? "ROUND" : "RONDE"} ${round}<span>/${total || "?"}</span></div>` +
        `<div class="gfx-intro-zone" style="color:${zoneColor || "#38bdf8"}">${zoneText || ""}</div>`
    );
    const syncViewport = () => {
      const vv = window.visualViewport;
      const top = vv ? vv.offsetTop : 0;
      const left = vv ? vv.offsetLeft : 0;
      const w = vv ? vv.width : window.innerWidth;
      const h = vv ? vv.height : window.innerHeight;
      d.style.top = `${Math.round(top)}px`;
      d.style.left = `${Math.round(left)}px`;
      d.style.width = `${Math.round(w)}px`;
      d.style.height = `${Math.round(h)}px`;
    };
    syncViewport();
    document.body.appendChild(d);

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener("resize", syncViewport);
      vv.addEventListener("scroll", syncViewport);
    }
    window.addEventListener("resize", syncViewport);

    const timer = setTimeout(() => {
      if (introCleanup) { introCleanup(); introCleanup = null; }
    }, dur);

    introCleanup = () => {
      clearTimeout(timer);
      if (vv) {
        vv.removeEventListener("resize", syncViewport);
        vv.removeEventListener("scroll", syncViewport);
      }
      window.removeEventListener("resize", syncViewport);
      d.remove();
    };

    if (ensureOverlay()) {
      const W = fxCanvas.width, H = fxCanvas.height;
      for (let i = 0; i < 3; i++) {
        bursts.push({ x: W / 2, y: H * 0.45, vx: 0, vy: 0, r: 30 + i * 40, color: zoneColor || "#38bdf8", fill: false, rise: false, t0: performance.now() + i * 220, life: 1100 });
      }
      kick();
    }
  }

  // Kombo
  let combo = 0;
  let comboEl = null;
  function resetCombo() {
    combo = 0;
    renderCombo();
  }
  function renderCombo(pop) {
    if (!getStage()) return;
    if (!comboEl || comboEl.parentElement !== stageEl) {
      comboEl = el("gfx-combo hidden");
      stageEl.appendChild(comboEl);
    }
    if (combo >= 2) {
      const isEn = document.documentElement.lang === "en";
      comboEl.textContent = `🔥 ${isEn ? "COMBO" : "KOMBO"} ×${combo}`;
      comboEl.classList.remove("hidden");
      if (pop) {
        comboEl.classList.remove("pop");
        void comboEl.offsetWidth;
        comboEl.classList.add("pop");
      }
    } else {
      comboEl.classList.add("hidden");
    }
  }

  // Jawaban terkunci
  function answerLocked(color) {
    if (!ensureOverlay()) return;
    const W = fxCanvas.width, H = fxCanvas.height;
    bubbleBurst(W / 2, H * 0.82, color || "#22d3ee", 16, false);
    kick();
  }

  // Hasil ronde milik pemain
  function roundResult(myResult, shakeFn) {
    if (!myResult || !ensureOverlay()) return;
    const W = fxCanvas.width, H = fxCanvas.height;
    const id = myResult.tier && myResult.tier.id;
    const bad = id === "MISSED" || myResult.isCollision;
    const color = (myResult.tier && myResult.tier.color) || "#38bdf8";
    if (bad) {
      combo = 0;
      const isEn = document.documentElement.lang === "en";
      flash = { t0: performance.now(), dur: 650, alpha: 0.38, color: "#ef4444" };
      texts.push({ text: id === "MISSED" ? (isEn ? "TIME'S UP" : "KEHABISAN WAKTU") : (isEn ? "💥 COLLISION!" : "💥 TABRAKAN!"), x: W / 2, y: H * 0.4, size: 30, color: "#fb7185", t0: performance.now(), life: 1700 });
      bubbleBurst(W / 2, H * 0.55, "#ef4444", 14, false);
      if (typeof shakeFn === "function") shakeFn();
    } else {
      combo += 1;
      flash = { t0: performance.now(), dur: 700, alpha: 0.22, color };
      texts.push({ text: `+${myResult.depthGained}m`, x: W / 2, y: H * 0.4, size: 40, color, t0: performance.now(), life: 1900 });
      texts.push({ text: `${myResult.tier.emoji} ${myResult.tier.name}`, x: W / 2, y: H * 0.4 + 36, size: 18, color: "#f8fafc", t0: performance.now(), life: 1900 });
      bubbleBurst(W / 2, H * 0.55, color, id === "LEGENDA" ? 40 : 24, true);
      bubbleBurst(W / 2, H * 0.55, "#ffffff", 14, false);
    }
    renderCombo(true);
    kick();
  }

  // Animasi kartu hasil: stagger + hitung naik + mahkota
  function animateReveal(listEl) {
    if (!listEl) return;
    const rows = Array.from(listEl.querySelectorAll(".reveal-row"));
    let top = null, topGain = -Infinity;
    rows.forEach((r, i) => {
      r.style.animationDelay = `${i * 110}ms`;
      r.classList.add("gfx-row-in");
      const g = Number(r.dataset.gain || 0);
      if (g > topGain) { topGain = g; top = r; }
      const big = r.querySelector(".depth-gain-big");
      if (big && g > 0) countUp(big, g, 700 + i * 110);
    });
    if (top && rows.length > 1 && topGain > 0) top.classList.add("reveal-top");
  }
  function countUp(node, target, delay) {
    const t0 = performance.now() + delay;
    const fmt = (v) => (typeof window.formatMeters === "function" ? window.formatMeters(v) : v + "m");
    node.textContent = "+0m";
    function step(now) {
      const p = Math.min(1, Math.max(0, (now - t0) / 800));
      if (now < t0) return requestAnimationFrame(step);
      node.textContent = "+" + fmt(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  // Efek teror saat Megalodon menerjang / meledak
  function megalodonStrike(label) {
    if (!ensureOverlay()) return;
    const W = fxCanvas.width, H = fxCanvas.height;
    const now = performance.now();
    flash = { t0: now, dur: 700, alpha: 0.42, color: "#e11d48" };
    bubbleBurst(W * 0.5, H * 0.55, "#f43f5e", 22, true);
    bubbleBurst(W * 0.5, H * 0.55, "#fecdd3", 12, false);
    if (label) {
      texts.push({ text: label, x: W * 0.5, y: H * 0.34, size: 26, color: "#fb7185", t0: now, life: 1600 });
    }
    kick();
  }

  window.GameFX = {
    drawWorld, setPressure, roundIntro, resetCombo, answerLocked, roundResult, animateReveal, megalodonStrike,
    isIntroActive: () => performance.now() < introUntil,
    getIntroEnd: () => introUntil,
    getCombo: () => combo
  };
})();
