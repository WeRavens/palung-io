/* ============================================================================
 * PALUNG.IO — PERF & PENGATURAN GRAFIS ADVANCED (Klasik Canvas 2D)
 * Mendukung Preset (Auto / Tinggi / Sedang / Rendah / Kustom) + kontrol manual:
 *  - Batas FPS (0 = Tanpa Batas, 60, 45, 30, 24)
 *  - Skala Resolusi Kanvas / DPR (0.75, 1, 1.25, 2)
 *  - Kepadatan Partikel & Biota (0, 0.4, 0.7, 1)
 *  - Pencahayaan & Glow, Efek Kaca (Blur), Animasi UI & Getar, Live FPS Counter
 * ============================================================================ */
(function () {
  "use strict";
  const CFG_KEY = "palung_perf_cfg_v1";
  const AUTO_KEY = "palung_perf_auto_level";
  const LEVELS = ["high", "med", "low"];

  const PRESETS = {
    high: { fps: 0, dpr: 2, particles: 1, lighting: true, blur: true, anim: true },
    med: { fps: 45, dpr: 1.25, particles: 0.7, lighting: false, blur: false, anim: true },
    low: { fps: 30, dpr: 1, particles: 0, lighting: false, blur: false, anim: false }
  };

  const PRESET_LABEL_ID = { auto: "⚡ Auto", high: "⚡ Tinggi", med: "⚡ Sedang", low: "⚡ Rendah", custom: "⚡ Kustom" };
  const PRESET_LABEL_EN = { auto: "⚡ Auto", high: "⚡ High", med: "⚡ Med", low: "⚡ Low", custom: "⚡ Custom" };
  function getPresetLabels() {
    return document.documentElement && document.documentElement.lang === "en" ? PRESET_LABEL_EN : PRESET_LABEL_ID;
  }

  function readLS(k) {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }
  function writeLS(k, v) {
    try { localStorage.setItem(k, v); } catch (e) { /* abaikan */ }
  }

  function guessLevel() {
    const nav = navigator;
    const cores = nav.hardwareConcurrency || 8;
    const mem = nav.deviceMemory || 8;
    const conn = nav.connection || {};
    let reducedMotion = false;
    try { reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* abaikan */ }
    if (reducedMotion || mem <= 1 || cores <= 2) return "low";
    if (mem <= 2 || cores <= 4 || conn.saveData) return "med";
    return "high";
  }

  let autoLevel = LEVELS.includes(readLS(AUTO_KEY)) ? readLS(AUTO_KEY) : guessLevel();
  let cfg = { preset: "auto", ...PRESETS[autoLevel], showFps: false };

  // Muat konfigurasi tersimpan
  try {
    const saved = JSON.parse(readLS(CFG_KEY) || "null");
    if (saved && typeof saved === "object") {
      const p = ["auto", "high", "med", "low", "custom"].includes(saved.preset) ? saved.preset : "auto";
      const base = p === "auto" ? PRESETS[autoLevel] : PRESETS[p] || PRESETS.high;
      cfg = {
        preset: p,
        fps: typeof saved.fps === "number" ? saved.fps : base.fps,
        dpr: typeof saved.dpr === "number" ? saved.dpr : base.dpr,
        particles: typeof saved.particles === "number" ? saved.particles : base.particles,
        lighting: typeof saved.lighting === "boolean" ? saved.lighting : base.lighting,
        blur: typeof saved.blur === "boolean" ? saved.blur : base.blur,
        anim: typeof saved.anim === "boolean" ? saved.anim : base.anim,
        showFps: Boolean(saved.showFps)
      };
    }
  } catch (e) { /* gunakan default */ }

  const listeners = [];
  let currentFps = 0;

  function saveCfg() {
    writeLS(CFG_KEY, JSON.stringify(cfg));
  }

  // Kembalikan nilai efektif (kalau preset === "auto", ikuti autoLevel)
  function effective() {
    if (cfg.preset === "auto") {
      return { ...PRESETS[autoLevel], showFps: cfg.showFps };
    }
    return cfg;
  }

  function level() {
    if (cfg.preset === "auto") return autoLevel;
    if (cfg.preset === "high" || cfg.preset === "med" || cfg.preset === "low") return cfg.preset;
    // Untuk custom, petakan secara kasar agar kode lama tetap kompatibel
    if (cfg.particles <= 0 && !cfg.lighting && !cfg.anim) return "low";
    if (!cfg.lighting || cfg.particles < 0.85 || (cfg.fps > 0 && cfg.fps <= 45)) return "med";
    return "high";
  }

  let fpsHudEl = null;
  function syncFpsHud() {
    if (!document.body) return;
    if (cfg.showFps) {
      if (!fpsHudEl) {
        fpsHudEl = document.createElement("div");
        fpsHudEl.id = "gfx-fps-hud-badge";
        fpsHudEl.className = "gfx-fps-hud-badge";
        document.body.appendChild(fpsHudEl);
      }
      fpsHudEl.classList.remove("hidden");
      const eff = effective();
      const capStr = eff.fps > 0 ? `/${eff.fps}` : "";
      fpsHudEl.textContent = `${currentFps || "--"} FPS${capStr}`;
    } else if (fpsHudEl) {
      fpsHudEl.classList.add("hidden");
    }
  }

  function apply(notifyListeners) {
    const eff = effective();
    const lv = level();
    const cl = document.body ? document.body.classList : null;
    if (cl) {
      cl.toggle("perf-med", lv === "med");
      cl.toggle("perf-low", lv === "low");
      cl.toggle("perf-no-blur", !eff.blur);
      cl.toggle("perf-no-glow", !eff.lighting);
      cl.toggle("perf-no-anim", !eff.anim);
    }
    updateButtons();
    syncModalUI();
    syncFpsHud();
    if (notifyListeners) listeners.forEach((fn) => { try { fn(lv, eff); } catch (e) { /* abaikan */ } });
  }

  function updateButtons() {
    const isEn = document.documentElement && document.documentElement.lang === "en";
    const lvChar = level() === "high" ? (isEn ? "H" : "T") : level() === "med" ? (isEn ? "M" : "S") : (isEn ? "L" : "R");
    const labels = getPresetLabels();
    const txt = labels[cfg.preset] + (cfg.preset === "auto" ? ` (${lvChar})` : "");
    const b = document.getElementById("btn-perf");
    if (b) b.textContent = txt;
    const q = document.getElementById("qs-val-perf");
    if (q) q.textContent = txt;
  }

  function dprCap() {
    const eff = effective();
    const raw = window.devicePixelRatio || 1;
    // Izinkan downscale 0.75x bila dipilih secara manual
    if (eff.dpr < 1) return eff.dpr;
    return Math.min(raw, eff.dpr);
  }

  function frameInterval() {
    const eff = effective();
    if (!eff.fps || eff.fps <= 0) return 0;
    return Math.floor(1000 / eff.fps);
  }

  function skipFrame(now, key) {
    if (document.hidden) return true;
    const iv = frameInterval();
    if (!iv) return false;
    const store = skipFrame._s || (skipFrame._s = {});
    const last = store[key || "d"] || 0;
    if (now - last < iv) return true;
    store[key || "d"] = now;
    return false;
  }

  // ---------------------------------------------------------- Monitor FPS
  let acc = 0, frames = 0, lowWindows = 0, prev = 0, warm = 0;
  function monitor(now) {
    requestAnimationFrame(monitor);
    if (document.hidden) { prev = 0; return; }
    if (prev) {
      const dt = now - prev;
      if (dt < 250) { acc += dt; frames++; }
    }
    prev = now;
    if (acc >= 1000) {
      currentFps = Math.round((frames * 1000) / acc);
      const livePill = document.getElementById("gfx-live-fps-pill");
      if (livePill) livePill.innerHTML = `FPS: <strong>${currentFps}</strong>`;
      syncFpsHud();

      acc = 0; frames = 0;
      if (warm < 2) { warm++; return; }
      if (cfg.preset === "auto") {
        if (currentFps < 38) lowWindows++; else lowWindows = 0;
        if (lowWindows >= 3 && autoLevel !== "low") {
          autoLevel = LEVELS[LEVELS.indexOf(autoLevel) + 1];
          lowWindows = 0;
          writeLS(AUTO_KEY, autoLevel);
          apply(true);
          if (typeof window.showToast === "function") {
            window.showToast(`⚡ Grafis diturunkan otomatis ke ${autoLevel === "med" ? "Sedang" : "Rendah"} agar lancar`);
          }
        }
      }
    }
  }

  function applyPreset(presetName, notifyToast) {
    const p = ["auto", "high", "med", "low", "custom"].includes(presetName) ? presetName : "auto";
    cfg.preset = p;
    if (p === "auto") {
      lowWindows = 0; warm = 0;
      autoLevel = guessLevel();
      writeLS(AUTO_KEY, autoLevel);
      Object.assign(cfg, PRESETS[autoLevel]);
    } else if (PRESETS[p]) {
      Object.assign(cfg, PRESETS[p]);
    }
    saveCfg();
    apply(true);
    if (notifyToast && typeof window.showToast === "function") {
      const labels = getPresetLabels();
      const prefix = document.documentElement && document.documentElement.lang === "en" ? "⚡ Graphics Preset:" : "⚡ Preset Grafis:";
      window.showToast(`${prefix} ${labels[p].replace("⚡ ", "")}`);
    }
  }

  function updateCustomField(key, val) {
    if (key !== "showFps") {
      // Kalau sedang di mode auto/preset lain, salin dulu nilai efektif lalu ubah ke kustom
      if (cfg.preset === "auto") Object.assign(cfg, PRESETS[autoLevel]);
      cfg.preset = "custom";
    }
    cfg[key] = val;
    saveCfg();
    apply(true);
  }

  function syncModalUI() {
    const modal = document.getElementById("modal-graphics-settings");
    if (!modal) return;
    const eff = effective();
    modal.querySelectorAll(".gfx-preset-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.preset === cfg.preset);
    });
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
    const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };
    setVal("gfx-fps", eff.fps);
    setVal("gfx-dpr", eff.dpr);
    setVal("gfx-particles", eff.particles);
    setChk("gfx-lighting", eff.lighting);
    setChk("gfx-blur", eff.blur);
    setChk("gfx-anim", eff.anim);
    setChk("gfx-fps-hud", cfg.showFps);
  }

  function openModal() {
    const modal = document.getElementById("modal-graphics-settings");
    if (!modal) return;
    const mobileModal = document.getElementById("modal-mobile-settings");
    if (mobileModal) mobileModal.classList.add("hidden");
    syncModalUI();
    modal.classList.remove("hidden");
  }

  function closeModal() {
    const modal = document.getElementById("modal-graphics-settings");
    if (modal) modal.classList.add("hidden");
  }

  window.Perf = {
    level,
    mode: () => cfg.preset,
    setMode: (m) => { applyPreset(m, false); return cfg.preset; },
    cycleMode: () => {
      const order = ["auto", "high", "med", "low"];
      const next = order[(order.indexOf(cfg.preset) + 1) % order.length];
      applyPreset(next, false);
      return next;
    },
    getConfig: () => effective(),
    dprCap,
    frameInterval,
    skipFrame,
    particleScale: () => effective().particles,
    lightingEnabled: () => effective().lighting,
    blurEnabled: () => effective().blur,
    animEnabled: () => effective().anim,
    isLow: () => level() === "low",
    isMed: () => level() === "med",
    isWeak: () => level() !== "high",
    openModal,
    closeModal,
    onChange: (fn) => listeners.push(fn),
    meta: () => {
      const labels = getPresetLabels();
      return { btn: labels[cfg.preset], toast: `⚡ ${labels[cfg.preset]}` };
    }
  };

  function bindModal() {
    ["btn-perf", "qs-btn-perf"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", openModal);
    });
    const modal = document.getElementById("modal-graphics-settings");
    if (!modal) return;
    const closeBtn = document.getElementById("btn-close-graphics");
    const doneBtn = document.getElementById("btn-gfx-done");
    const resetBtn = document.getElementById("btn-gfx-reset");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    if (doneBtn) doneBtn.addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        cfg.showFps = false;
        applyPreset("auto", true);
      });
    }
    modal.querySelectorAll(".gfx-preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => applyPreset(btn.dataset.preset, true));
    });
    const bindSel = (id, key) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("change", () => updateCustomField(key, Number(el.value)));
    };
    const bindChk = (id, key) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("change", () => updateCustomField(key, Boolean(el.checked)));
    };
    bindSel("gfx-fps", "fps");
    bindSel("gfx-dpr", "dpr");
    bindSel("gfx-particles", "particles");
    bindChk("gfx-lighting", "lighting");
    bindChk("gfx-blur", "blur");
    bindChk("gfx-anim", "anim");
    bindChk("gfx-fps-hud", "showFps");
  }

  function init() {
    apply(false);
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => { bindModal(); apply(false); });
    } else {
      bindModal();
      apply(false);
    }
    requestAnimationFrame(monitor);
  }
  window.addEventListener("palung:langchange", updateButtons);
  if (document.body) init();
  else document.addEventListener("DOMContentLoaded", init);
})();
