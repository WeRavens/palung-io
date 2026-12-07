/* ============================================================================
 * PALUNG.IO — OCEAN-FX ENGINE (Canvas Bioluminescence, God-Rays & Game Feel)
 * Automatically pauses when body.theme-lite is active.
 * ============================================================================ */
(function () {
  const canvas = document.createElement("canvas");
  canvas.id = "ocean-fx-canvas";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);

  const ctx = canvas.getContext("2d", { alpha: true });
  let width = 0;
  let height = 0;
  let dpr = 1;
  let depthRatio = 0.15; // 0 = surface, 1 = abyssal trench
  let targetDepthRatio = 0.15;
  let urgentActive = false;
  let mouseX = 0.5;
  let mouseY = 0.5;
  let rafId = null;
  let lastTime = 0;

  const plankton = [];
  const bursts = [];
  const shockwaves = [];

  function isLiteMode() {
    return (
      document.body.classList.contains("theme-lite") ||
      document.body.classList.contains("graphics-ultra-lite")
    );
  }

  function resize() {
    dpr = window.Perf ? window.Perf.dprCap() : Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initPlankton() {
    plankton.length = 0;
    const perfScale = window.Perf && typeof window.Perf.particleScale === "function"
      ? window.Perf.particleScale()
      : window.Perf ? (window.Perf.isLow() ? 0.35 : window.Perf.isMed() ? 0.65 : 1) : 1;
    const count = Math.round(Math.min(55, Math.max(24, Math.floor((window.innerWidth * window.innerHeight) / 26000))) * perfScale);
    for (let i = 0; i < count; i++) {
      plankton.push({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        r: 1 + Math.random() * 2.4,
        vx: (Math.random() - 0.5) * 0.22,
        vy: -0.12 - Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        hue: Math.random() > 0.35 ? 190 + Math.random() * 25 : 42 + Math.random() * 14 // cyan or gold
      });
    }
  }

  if (window.Perf) window.Perf.onChange(() => { resize(); initPlankton(); });

  function drawGodRays(t) {
    if (window.Perf && typeof window.Perf.lightingEnabled === "function" && !window.Perf.lightingEnabled()) return;
    const rayAlpha = Math.max(0.015, 0.085 * (1 - depthRatio * 0.85));
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const sway = Math.sin(t * 0.00035 + i * 1.6) * 60;
      const xTop = width * (0.15 + i * 0.24) + sway + (mouseX - 0.5) * 30;
      const wTop = 40 + i * 15;
      const wBot = 170 + i * 40;
      const grad = ctx.createLinearGradient(xTop, 0, xTop, height * 0.82);
      grad.addColorStop(0, `rgba(56, 189, 248, ${rayAlpha})`);
      grad.addColorStop(0.55, `rgba(14, 165, 233, ${rayAlpha * 0.35})`);
      grad.addColorStop(1, "rgba(2, 132, 199, 0)");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(xTop - wTop * 0.5, 0);
      ctx.lineTo(xTop + wTop * 0.5, 0);
      ctx.lineTo(xTop + wBot * 0.5 + 70, height * 0.85);
      ctx.lineTo(xTop - wBot * 0.5 + 70, height * 0.85);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTrenchSilhouette() {
    const baseY = height;
    const parallaxX = (mouseX - 0.5) * 18;
    ctx.save();
    ctx.fillStyle = `rgba(2, 10, 20, ${0.42 + depthRatio * 0.35})`;
    ctx.beginPath();
    ctx.moveTo(-40, baseY);
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const px = (i / steps) * (width + 80) - 40 + parallaxX;
      const ridge = Math.sin(i * 1.15) * 26 + Math.cos(i * 2.3) * 14;
      const py = baseY - 38 - ridge - (i === 0 || i === steps ? 45 : 0);
      ctx.lineTo(px, py);
    }
    ctx.lineTo(width + 40, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    if (isLiteMode() || document.hidden) return;
    if (window.Perf && window.Perf.skipFrame(now, "fx")) return;

    const dt = Math.min(48, now - (lastTime || now));
    lastTime = now;

    depthRatio += (targetDepthRatio - depthRatio) * 0.04;

    ctx.clearRect(0, 0, width, height);

    // Dynamic depth tint overlay
    const abyssAlpha = 0.08 + depthRatio * 0.36;
    ctx.fillStyle = `rgba(2, 8, 18, ${abyssAlpha})`;
    ctx.fillRect(0, 0, width, height);

    drawGodRays(now);
    drawTrenchSilhouette();

    // Bioluminescent plankton
    for (let i = 0; i < plankton.length; i++) {
      const p = plankton[i];
      p.phase += 0.025 * (dt / 16);
      p.x += p.vx * (dt / 16) + Math.sin(p.phase) * 0.15;
      p.y += p.vy * (dt / 16);

      if (p.y < -10) {
        p.y = height + 10;
        p.x = Math.random() * width;
      }
      if (p.x < -10) p.x = width + 10;
      if (p.x > width + 10) p.x = -10;

      const glow = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(p.phase));
      const boost = 0.6 + depthRatio * 0.6;
      ctx.fillStyle = `hsla(${p.hue}, 95%, 72%, ${Math.min(0.9, glow * boost)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sonar shockwaves
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.radius += sw.speed * (dt / 16);
      sw.alpha -= 0.022 * (dt / 16);
      if (sw.alpha <= 0) {
        shockwaves.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = Math.max(0, sw.alpha);
      ctx.lineWidth = sw.lineWidth;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Bubble / spark bursts
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.x += b.vx * (dt / 16);
      b.y += b.vy * (dt / 16);
      b.vy -= 0.04 * (dt / 16); // gentle buoyancy
      b.vx *= 0.97;
      b.alpha -= 0.02 * (dt / 16);
      if (b.alpha <= 0) {
        bursts.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, b.alpha);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Urgent pressure vignette
    if (urgentActive) {
      const pulse = 0.16 + 0.12 * Math.sin(now * 0.01);
      const vig = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.25,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.72
      );
      vig.addColorStop(0, "rgba(239, 68, 68, 0)");
      vig.addColorStop(1, `rgba(220, 38, 38, ${pulse})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }
  }

  window.addEventListener("resize", () => {
    resize();
    initPlankton();
  });

  window.addEventListener(
    "pointermove",
    (e) => {
      if (width > 0 && height > 0) {
        mouseX = e.clientX / width;
        mouseY = e.clientY / height;
      }
    },
    { passive: true }
  );

  resize();
  initPlankton();
  rafId = requestAnimationFrame(frame);

  // Public API for app.js
  window.OceanFX = {
    setDepth(ratio) {
      targetDepthRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
    },
    setUrgent(active) {
      urgentActive = Boolean(active);
    },
    spawnSonarBurst(x, y, color = "#38bdf8", isRare = false) {
      if (isLiteMode()) return;
      const cx = typeof x === "number" ? x : width * 0.5;
      const cy = typeof y === "number" ? y : height * 0.45;
      shockwaves.push({
        x: cx,
        y: cy,
        radius: 10,
        speed: isRare ? 6.5 : 4.5,
        alpha: isRare ? 0.9 : 0.65,
        lineWidth: isRare ? 3.5 : 2,
        color
      });
      if (isRare) {
        shockwaves.push({
          x: cx,
          y: cy,
          radius: 4,
          speed: 4.2,
          alpha: 0.7,
          lineWidth: 2,
          color: "#fbbf24"
        });
      }
      const count = isRare ? 26 : 14;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.35;
        const spd = (isRare ? 2.5 : 1.6) + Math.random() * (isRare ? 4.2 : 2.5);
        bursts.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          r: 2 + Math.random() * (isRare ? 3.8 : 2.5),
          alpha: 0.95,
          color: isRare && i % 3 === 0 ? "#fbbf24" : color
        });
      }
    },
    spawnFloatingPopup(text, x, y, color = "#38bdf8") {
      if (isLiteMode()) return;
      const el = document.createElement("div");
      el.className = "ocean-fx-popup";
      el.textContent = text;
      el.style.left = `${typeof x === "number" ? x : window.innerWidth * 0.5}px`;
      el.style.top = `${typeof y === "number" ? y : window.innerHeight * 0.42}px`;
      el.style.color = color;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 1150);
    },
    triggerShake() {
      if (isLiteMode()) return;
      document.body.classList.remove("ocean-fx-shake");
      void document.body.offsetWidth;
      document.body.classList.add("ocean-fx-shake");
      setTimeout(() => document.body.classList.remove("ocean-fx-shake"), 360);
    }
  };
})();
