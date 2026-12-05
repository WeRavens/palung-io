/* ============================================================================
 * PALUNG.IO — DEEP-SEA WEBGL ENGINE SWITCHER (3D Three.js <-> 2D PixiJS <-> Klasik)
 * Keeps all UI themes (Asli / Flat / Pixel / Ringan) intact & pauses in theme-lite.
 * ============================================================================ */
(function () {
  const ENGINES = ["three", "pixi", "classic", "lite"];
  const STORAGE_KEY = "palung_ocean_engine";

  const ENGINE_META = {
    three: { btn: "🌌 3D", toast: "🌌 Mesin Samudra: Three.js 3D Palung Mariana" },
    pixi: { btn: "✨ 2D", toast: "✨ Mesin Samudra: PixiJS 2D WebGL" },
    classic: { btn: "🌊 Klasik", toast: "🌊 Mesin Samudra: Canvas Klasik" },
    lite: { btn: "⚡ Ringan", toast: "⚡ Grafik Paling Ringan: Tanpa Animasi Latar (Hemat Baterai)" }
  };

  function detectDefaultEngine() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (ENGINES.includes(saved)) return saved;
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    return isMobile ? "pixi" : "three";
  }

  let stageEl = document.getElementById("ocean-engine-stage");
  if (!stageEl) {
    stageEl = document.createElement("div");
    stageEl.id = "ocean-engine-stage";
    stageEl.setAttribute("aria-hidden", "true");
    document.body.prepend(stageEl);
  }

  let activeEngine = detectDefaultEngine();
  let instance = null;
  let depthRatio = 0.08;
  let urgentActive = false;

  function isLiteThemeActive() {
    return document.body.classList.contains("theme-lite");
  }

  // ==========================================================================
  // ENGINE 1: THREE.JS 3D MARIANA TRENCH
  // ==========================================================================
  class ThreeDeepSeaEngine {
    constructor(container) {
      this.container = container;
      this.disposed = false;
      this.depth = depthRatio;
      this.targetDepth = depthRatio;
      this.urgent = urgentActive;
      this.shakeTime = 0;
      this.pointerX = 0;
      this.pointerY = 0;
      this.bursts = [];
      this.waves = [];

      this._init();
      this._bind();
      this.lastTime = performance.now();
      this._loop(this.lastTime);
    }

    _makeGlowTex(c0, c1) {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext("2d");
      const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
      g.addColorStop(0, c0);
      g.addColorStop(0.4, c1);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      return new THREE.CanvasTexture(c);
    }

    _init() {
      this.scene = new THREE.Scene();
      this.scene.fog = new THREE.FogExp2(0x04162c, 0.036);

      this.camera = new THREE.PerspectiveCamera(
        58,
        window.innerWidth / Math.max(1, window.innerHeight),
        0.1,
        140
      );
      this.camera.position.set(0, 1.5, 14);

      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setClearColor(0x031124, 1);
      this.container.innerHTML = "";
      this.container.appendChild(this.renderer.domElement);

      this.glowTex = this._makeGlowTex("rgba(255,255,255,1)", "rgba(56,189,248,0.42)");

      // Underwater lighting
      const amb = new THREE.AmbientLight(0x38bdf8, 0.45);
      this.sunLight = new THREE.DirectionalLight(0x7dd3fc, 1.4);
      this.sunLight.position.set(2, 18, 8);
      this.subBeacon = new THREE.PointLight(0x22d3ee, 2.2, 28);
      this.subBeacon.position.set(0, 0, 6);
      this.scene.add(amb, this.sunLight, this.subBeacon);

      // Left & Right 3D Trench Canyon Walls
      this.canyonRocks = [];
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0x07192c,
        roughness: 0.9,
        metalness: 0.15,
        flatShading: true
      });
      for (let i = 0; i < 28; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const size = 2.4 + Math.random() * 3.4;
        const geo = new THREE.DodecahedronGeometry(size, 1);
        const mesh = new THREE.Mesh(geo, rockMat);
        mesh.scale.set(1.2, 2.2 + Math.random() * 1.8, 1.4);
        mesh.position.set(
          side * (8.5 + Math.random() * 5.5),
          (Math.random() - 0.5) * 34,
          -6 - Math.random() * 18
        );
        mesh.rotation.set(Math.random() * 2, Math.random() * 2, Math.random() * 2);
        this.scene.add(mesh);
        this.canyonRocks.push(mesh);
      }

      // Volumetric Surface God-Ray Cones
      this.rayCones = [];
      for (let i = 0; i < 4; i++) {
        const geo = new THREE.ConeGeometry(2.8 + i * 0.5, 22, 16, 1, true);
        const mat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.06,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const cone = new THREE.Mesh(geo, mat);
        cone.position.set((i - 1.5) * 4.2, 7, -4 - i * 1.8);
        cone.rotation.z = -0.15 + i * 0.05;
        this.scene.add(cone);
        this.rayCones.push(cone);
      }

      // 850 Bioluminescent Plankton & Marine Snow
      const pCount = 850;
      const pGeo = new THREE.BufferGeometry();
      const pPos = new Float32Array(pCount * 3);
      const pCol = new Float32Array(pCount * 3);
      const cCyan = new THREE.Color(0x38bdf8);
      const cBio = new THREE.Color(0x2dd4bf);
      const cGold = new THREE.Color(0xfbbf24);

      for (let i = 0; i < pCount; i++) {
        pPos[i * 3] = (Math.random() - 0.5) * 32;
        pPos[i * 3 + 1] = (Math.random() - 0.5) * 26;
        pPos[i * 3 + 2] = (Math.random() - 0.5) * 26;
        const c = i % 9 === 0 ? cGold : i % 3 === 0 ? cBio : cCyan;
        pCol[i * 3] = c.r;
        pCol[i * 3 + 1] = c.g;
        pCol[i * 3 + 2] = c.b;
      }
      pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
      pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
      const pMat = new THREE.PointsMaterial({
        size: 0.24,
        map: this.glowTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      this.planktonPoints = new THREE.Points(pGeo, pMat);
      this.scene.add(this.planktonPoints);

      // Ambient 3D Mini Research Submarine cruising in trench background
      this.subGroup = new THREE.Group();
      const hullMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.5, roughness: 0.3 });
      const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.95, 8, 16), hullMat);
      hull.rotation.z = Math.PI * 0.5;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.24), hullMat);
      tower.position.set(-0.08, 0.42, 0);
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(1.4, 4.8, 18, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0x67e8f9,
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      beam.rotation.z = -Math.PI * 0.5;
      beam.position.set(2.9, 0, 0);
      this.subGroup.add(hull, tower, beam);
      this.subGroup.position.set(-4.5, -1.2, -3.5);
      this.scene.add(this.subGroup);
    }

    setDepth(ratio) {
      this.targetDepth = Math.max(0, Math.min(1, Number(ratio) || 0));
    }

    setUrgent(active) {
      this.urgent = Boolean(active);
    }

    triggerShake() {
      this.shakeTime = 0.45;
    }

    spawnSonarBurst(x, y, hexColor = "#38bdf8", isRare = false) {
      const color = new THREE.Color(hexColor);
      const nx = ((x / Math.max(1, window.innerWidth)) - 0.5) * 14;
      const ny = -((y / Math.max(1, window.innerHeight)) - 0.5) * 9;
      const origin = new THREE.Vector3(nx, ny, 2);

      const wave = new THREE.Mesh(
        new THREE.TorusGeometry(0.35, isRare ? 0.08 : 0.04, 10, 42),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending
        })
      );
      wave.position.copy(origin);
      this.scene.add(wave);
      this.waves.push({ mesh: wave, scale: 1, alpha: 0.9, grow: isRare ? 15 : 9 });

      const count = isRare ? 36 : 18;
      for (let i = 0; i < count; i++) {
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        sp.position.copy(origin);
        sp.scale.set(0.28, 0.28, 1);
        const vel = new THREE.Vector3(
          (Math.random() - 0.5) * (isRare ? 7 : 4.5),
          Math.random() * 4.5 + 1.2,
          (Math.random() - 0.5) * 4
        );
        this.scene.add(sp);
        this.bursts.push({ sprite: sp, vel, alpha: 0.95 });
      }
    }

    _bind() {
      this._onResize = () => {
        if (this.disposed) return;
        this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
      };
      this._onPointer = (e) => {
        this.pointerX = (e.clientX / window.innerWidth - 0.5) * 2;
        this.pointerY = (e.clientY / window.innerHeight - 0.5) * 2;
      };
      window.addEventListener("resize", this._onResize);
      window.addEventListener("pointermove", this._onPointer, { passive: true });
    }

    _loop(now) {
      if (this.disposed) return;
      requestAnimationFrame((t) => this._loop(t));
      if (document.hidden) return;

      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.depth += (this.targetDepth - this.depth) * 0.04;

      // Dynamic water depth colors: Twilight Turquoise -> Deep Navy -> Abyssal Black
      const cShallow = new THREE.Color(0x06294a);
      const cAbyss = new THREE.Color(0x010712);
      const waterCol = cShallow.clone().lerp(cAbyss, this.depth);
      if (this.urgent) {
        waterCol.lerp(new THREE.Color(0x3a0613), 0.3 + 0.2 * Math.sin(now * 0.01));
      }
      this.renderer.setClearColor(waterCol, 1);
      this.scene.fog.color.copy(waterCol);
      this.scene.fog.density = 0.028 + this.depth * 0.032;

      // God-rays fade in deep trench
      const rayOpacity = Math.max(0.008, (1 - this.depth * 0.88) * 0.065);
      this.rayCones.forEach((cone, idx) => {
        cone.material.opacity = rayOpacity;
        cone.rotation.z = -0.14 + Math.sin(now * 0.0004 + idx) * 0.08;
      });

      // Scroll canyon walls & marine snow upward to give diving sensation
      const diveDrift = 0.45 + this.depth * 0.8;
      for (const r of this.canyonRocks) {
        r.position.y += diveDrift * dt;
        if (r.position.y > 18) r.position.y = -18;
      }

      const posArr = this.planktonPoints.geometry.attributes.position.array;
      for (let i = 1; i < posArr.length; i += 3) {
        posArr[i] += (0.55 + this.depth * 0.9) * dt;
        if (posArr[i] > 13) posArr[i] = -13;
      }
      this.planktonPoints.geometry.attributes.position.needsUpdate = true;

      // Gentle cruising sub
      this.subGroup.position.x = Math.sin(now * 0.00035) * 4.8;
      this.subGroup.position.y = -1.2 + Math.cos(now * 0.0007) * 0.65;
      this.subGroup.rotation.y = Math.cos(now * 0.00035) >= 0 ? 0 : Math.PI;

      // Camera parallax & shake
      const sx = this.shakeTime > 0 ? (Math.random() - 0.5) * 0.42 : 0;
      const sy = this.shakeTime > 0 ? (Math.random() - 0.5) * 0.42 : 0;
      if (this.shakeTime > 0) this.shakeTime -= dt;
      this.camera.position.x += (this.pointerX * 1.1 - this.camera.position.x) * 0.04 + sx;
      this.camera.position.y += (1.5 - this.pointerY * 0.7 - this.camera.position.y) * 0.04 + sy;
      this.camera.lookAt(0, 0, -4);

      for (let i = this.waves.length - 1; i >= 0; i--) {
        const w = this.waves[i];
        w.scale += w.grow * dt;
        w.alpha -= dt * 1.5;
        w.mesh.scale.setScalar(w.scale);
        w.mesh.material.opacity = Math.max(0, w.alpha);
        if (w.alpha <= 0) {
          this.scene.remove(w.mesh);
          w.mesh.geometry.dispose();
          w.mesh.material.dispose();
          this.waves.splice(i, 1);
        }
      }
      for (let i = this.bursts.length - 1; i >= 0; i--) {
        const b = this.bursts[i];
        b.sprite.position.addScaledVector(b.vel, dt);
        b.alpha -= dt * 1.3;
        b.sprite.material.opacity = Math.max(0, b.alpha);
        if (b.alpha <= 0) {
          this.scene.remove(b.sprite);
          b.sprite.material.dispose();
          this.bursts.splice(i, 1);
        }
      }

      this.renderer.render(this.scene, this.camera);
    }

    destroy() {
      this.disposed = true;
      window.removeEventListener("resize", this._onResize);
      window.removeEventListener("pointermove", this._onPointer);
      if (this.renderer) {
        this.renderer.dispose();
        if (this.renderer.domElement && this.renderer.domElement.parentNode) {
          this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
        }
      }
    }
  }

  // ==========================================================================
  // ENGINE 2: PIXIJS 2D WEBGL DEEP SEA
  // ==========================================================================
  class PixiDeepSeaEngine {
    constructor(container) {
      this.container = container;
      this.disposed = false;
      this.depth = depthRatio;
      this.targetDepth = depthRatio;
      this.urgent = urgentActive;
      this.shakeTime = 0;
      this.pointerX = 0;
      this.waves = [];
      this.particles = [];
      this._init();
    }

    _makeRadialTex(size, c0, c1) {
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const ctx = c.getContext("2d");
      const r = size * 0.5;
      const g = ctx.createRadialGradient(r, r, 1, r, r, r);
      g.addColorStop(0, c0);
      g.addColorStop(0.4, c1);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
      return PIXI.Texture.from(c);
    }

    _init() {
      this.container.innerHTML = "";
      this.app = new PIXI.Application({
        resizeTo: window,
        backgroundColor: 0x041529,
        antialias: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        autoDensity: true
      });
      this.container.appendChild(this.app.view);

      this.root = new PIXI.Container();
      this.app.stage.addChild(this.root);

      this.bgOverlay = new PIXI.Graphics();
      this.rayLayer = new PIXI.Container();
      this.planktonLayer = new PIXI.Container();
      this.fxLayer = new PIXI.Container();
      this.root.addChild(this.bgOverlay, this.rayLayer, this.planktonLayer, this.fxLayer);

      this.glowTex = this._makeRadialTex(128, "rgba(255,255,255,1)", "rgba(56,189,248,0.45)");

      // God-Ray Sprites
      this.rays = [];
      for (let i = 0; i < 4; i++) {
        const g = new PIXI.Graphics();
        g.blendMode = PIXI.BLEND_MODES.ADD;
        g.beginFill(0x38bdf8, 0.08);
        g.moveTo(-35, 0);
        g.lineTo(35, 0);
        g.lineTo(135, 900);
        g.lineTo(-135, 900);
        g.endFill();
        g.y = -20;
        this.rayLayer.addChild(g);
        this.rays.push({ g, baseFrac: 0.16 + i * 0.22, phase: i * 1.4 });
      }

      // 140 Bioluminescent Plankton
      this.plankton = [];
      for (let i = 0; i < 140; i++) {
        const sp = new PIXI.Sprite(this.glowTex);
        sp.anchor.set(0.5);
        sp.blendMode = PIXI.BLEND_MODES.ADD;
        sp.tint = i % 5 === 0 ? 0xfbbf24 : i % 2 === 0 ? 0x2dd4bf : 0x38bdf8;
        const sc = 0.04 + Math.random() * 0.09;
        sp.scale.set(sc);
        sp.x = Math.random() * window.innerWidth;
        sp.y = Math.random() * window.innerHeight;
        this.planktonLayer.addChild(sp);
        this.plankton.push({
          sp,
          vy: 14 + Math.random() * 28,
          vx: (Math.random() - 0.5) * 10,
          phase: Math.random() * Math.PI * 2
        });
      }

      this._onPointer = (e) => {
        this.pointerX = (e.clientX / window.innerWidth - 0.5) * 2;
      };
      window.addEventListener("pointermove", this._onPointer, { passive: true });
      this.app.ticker.add((delta) => this._tick(delta / 60));
    }

    setDepth(ratio) {
      this.targetDepth = Math.max(0, Math.min(1, Number(ratio) || 0));
    }

    setUrgent(active) {
      this.urgent = Boolean(active);
    }

    triggerShake() {
      this.shakeTime = 0.45;
    }

    spawnSonarBurst(x, y, hexColor = "#38bdf8", isRare = false) {
      const hex = parseInt(String(hexColor).replace("#", ""), 16) || 0x38bdf8;
      const ring = new PIXI.Graphics();
      ring.blendMode = PIXI.BLEND_MODES.ADD;
      ring.lineStyle(isRare ? 4 : 2.5, hex, 0.95);
      ring.drawCircle(0, 0, 14);
      ring.x = x;
      ring.y = y;
      this.fxLayer.addChild(ring);
      this.waves.push({ g: ring, scale: 1, alpha: 0.95, speed: isRare ? 15 : 9 });

      const count = isRare ? 28 : 15;
      for (let i = 0; i < count; i++) {
        const sp = new PIXI.Sprite(this.glowTex);
        sp.anchor.set(0.5);
        sp.blendMode = PIXI.BLEND_MODES.ADD;
        sp.tint = isRare && i % 3 === 0 ? 0xfbbf24 : hex;
        sp.scale.set(isRare ? 0.16 : 0.11);
        sp.x = x;
        sp.y = y;
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 80 + Math.random() * 190;
        this.fxLayer.addChild(sp);
        this.particles.push({ sp, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 40, alpha: 1 });
      }
    }

    _tick(dt) {
      if (this.disposed || document.hidden) return;
      const w = this.app.screen.width;
      const h = this.app.screen.height;
      this.depth += (this.targetDepth - this.depth) * 0.04;

      // Dynamic water darkness
      this.bgOverlay.clear();
      const darkness = 0.1 + this.depth * 0.68;
      this.bgOverlay.beginFill(this.urgent ? 0x3b0712 : 0x010610, darkness);
      this.bgOverlay.drawRect(0, 0, w, h);
      this.bgOverlay.endFill();

      const rayAlpha = Math.max(0.08, 1 - this.depth * 0.85);
      const nowSec = performance.now() * 0.001;
      for (const r of this.rays) {
        r.g.x = w * r.baseFrac + Math.sin(nowSec * 0.45 + r.phase) * 40 + this.pointerX * 22;
        r.g.alpha = rayAlpha;
      }

      for (const p of this.plankton) {
        p.phase += dt * 2.5;
        p.sp.y -= p.vy * dt;
        p.sp.x += (p.vx + Math.sin(p.phase) * 8) * dt;
        p.sp.alpha = (0.35 + 0.5 * Math.sin(p.phase)) * (0.65 + this.depth * 0.45);
        if (p.sp.y < -20) {
          p.sp.y = h + 20;
          p.sp.x = Math.random() * w;
        }
      }

      for (let i = this.waves.length - 1; i >= 0; i--) {
        const wv = this.waves[i];
        wv.scale += wv.speed * dt;
        wv.alpha -= dt * 1.6;
        wv.g.scale.set(wv.scale);
        wv.g.alpha = Math.max(0, wv.alpha);
        if (wv.alpha <= 0) {
          this.fxLayer.removeChild(wv.g);
          wv.g.destroy();
          this.waves.splice(i, 1);
        }
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.sp.x += pt.vx * dt;
        pt.sp.y += pt.vy * dt;
        pt.vx *= 0.96;
        pt.vy *= 0.96;
        pt.alpha -= dt * 1.35;
        pt.sp.alpha = Math.max(0, pt.alpha);
        if (pt.alpha <= 0) {
          this.fxLayer.removeChild(pt.sp);
          pt.sp.destroy();
          this.particles.splice(i, 1);
        }
      }

      if (this.shakeTime > 0) {
        this.shakeTime -= dt;
        this.root.x = (Math.random() - 0.5) * 10;
        this.root.y = (Math.random() - 0.5) * 10;
      } else {
        this.root.x = 0;
        this.root.y = 0;
      }
    }

    destroy() {
      this.disposed = true;
      window.removeEventListener("pointermove", this._onPointer);
      if (this.app) {
        this.app.destroy(true, { children: true, texture: true, baseTexture: true });
      }
    }
  }

  // ==========================================================================
  // ENGINE MANAGER & WINDOW.OCEANFX BRIDGE
  // ==========================================================================
  function mountEngine() {
    if (instance) {
      try {
        instance.destroy();
      } catch (e) {
        console.warn("[OceanEngines] destroy error:", e);
      }
      instance = null;
    }

    const isUltraLite = isLiteThemeActive() || activeEngine === "lite";
    const useWebGL = !isUltraLite && activeEngine !== "classic";
    document.body.classList.toggle("ocean-webgl-active", useWebGL);
    document.body.classList.toggle("graphics-ultra-lite", isUltraLite);
    document.body.dataset.oceanEngine = activeEngine;

    const fxCanvas = document.getElementById("ocean-fx-canvas");
    if (fxCanvas) fxCanvas.style.display = (useWebGL || isUltraLite) ? "none" : "";
    if (stageEl) stageEl.style.display = useWebGL ? "" : "none";

    if (!useWebGL) return;

    try {
      if (activeEngine === "three" && window.THREE) {
        instance = new ThreeDeepSeaEngine(stageEl);
      } else if (activeEngine === "pixi" && window.PIXI) {
        instance = new PixiDeepSeaEngine(stageEl);
      } else {
        document.body.classList.remove("ocean-webgl-active");
        if (fxCanvas) fxCanvas.style.display = "";
      }
    } catch (err) {
      console.warn("[OceanEngines] Fallback to classic:", err);
      document.body.classList.remove("ocean-webgl-active");
      if (fxCanvas) fxCanvas.style.display = "";
    }
  }

  const baseOceanFX = window.OceanFX || {};
  window.OceanFX = {
    getEngine() {
      return activeEngine;
    },
    getEngineMeta() {
      return ENGINE_META[activeEngine] || ENGINE_META.classic;
    },
    setEngine(mode) {
      activeEngine = ENGINES.includes(mode) ? mode : "classic";
      localStorage.setItem(STORAGE_KEY, activeEngine);
      mountEngine();
      return activeEngine;
    },
    cycleEngine() {
      const next = ENGINES[(ENGINES.indexOf(activeEngine) + 1) % ENGINES.length];
      return this.setEngine(next);
    },
    refreshForTheme() {
      mountEngine();
    },
    setDepth(ratio) {
      depthRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
      if (instance) instance.setDepth(depthRatio);
      if (typeof baseOceanFX.setDepth === "function") baseOceanFX.setDepth(depthRatio);
    },
    setUrgent(active) {
      urgentActive = Boolean(active);
      if (instance) instance.setUrgent(urgentActive);
      if (typeof baseOceanFX.setUrgent === "function") baseOceanFX.setUrgent(urgentActive);
    },
    spawnSonarBurst(x, y, color = "#38bdf8", isRare = false) {
      if (isLiteThemeActive() || activeEngine === "lite") return;
      if (instance) instance.spawnSonarBurst(x, y, color, isRare);
      else if (typeof baseOceanFX.spawnSonarBurst === "function") baseOceanFX.spawnSonarBurst(x, y, color, isRare);
    },
    spawnFloatingPopup(text, x, y, color = "#38bdf8") {
      if (typeof baseOceanFX.spawnFloatingPopup === "function") baseOceanFX.spawnFloatingPopup(text, x, y, color);
    },
    triggerShake() {
      if (isLiteThemeActive() || activeEngine === "lite") return;
      if (instance) instance.triggerShake();
      else if (typeof baseOceanFX.triggerShake === "function") baseOceanFX.triggerShake();
    }
  };

  // Mount default engine on load
  mountEngine();
})();
