// ============================================================================
// PALUNG.IO — Hybrid Mobile & Web Client Engine
// Mendukung: Real-Time Socket.IO Multiplayer + 100% On-Device Offline Engine
// (Siap untuk Google Play Store Capacitor APK & Installable PWA)
// ============================================================================

const isCapacitorNative =
  window.location.protocol === "capacitor:" ||
  (window.location.hostname === "localhost" && window.location.port !== "3000");

const apiBaseUrl = isCapacitorNative
  ? localStorage.getItem("palung_server_url") || window.PALUNG_DEFAULT_SERVER || "https://palung.weravens.com"
  : "";

const socket =
  typeof io !== "undefined"
    ? io(apiBaseUrl || undefined, { reconnectionAttempts: 4, timeout: 3500 })
    : null;

// State Aplikasi
let myPlayerName = localStorage.getItem("palung_name") || "Kapten Samudra";
let myPlayerAvatar = localStorage.getItem("palung_avatar") || "🤿";
let soundEnabled = true;
let currentRoom = null;
let isLocalOfflineGame = false;
let lanBaseUrl = window.location.origin;
let deferredPwaPrompt = null;
let roundTimerInterval = null;
let revealCountdownInterval = null;
let onlineRevealWatchdog = null;
let localBotTimeouts = [];
let lastTickSecond = -1;

// Elemen DOM Utama
const screens = {
  home: document.getElementById("screen-home"),
  lobby: document.getElementById("screen-lobby"),
  game: document.getElementById("screen-game"),
  gameover: document.getElementById("screen-gameover")
};

const inputPlayerName = document.getElementById("input-player-name");
const ambientZoneText = document.getElementById("ambient-zone-text");

// ============================================================================
// REGISTRASI SERVICE WORKER (PWA) & INSTALL BANNER
// ============================================================================
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPwaPrompt = e;
  const banner = document.getElementById("pwa-install-banner");
  if (banner) banner.classList.remove("hidden");
});

document.getElementById("btn-install-pwa-now").addEventListener("click", async () => {
  if (!deferredPwaPrompt) {
    document.getElementById("modal-mobile-hub").classList.remove("hidden");
    return;
  }
  deferredPwaPrompt.prompt();
  await deferredPwaPrompt.userChoice;
  deferredPwaPrompt = null;
  document.getElementById("pwa-install-banner").classList.add("hidden");
});

document.getElementById("btn-dismiss-pwa").addEventListener("click", () => {
  document.getElementById("pwa-install-banner").classList.add("hidden");
});

// ============================================================================
// EFEK GETAR HAPTIC (MOBILE VIBRATION API)
// ============================================================================
function triggerHaptic(pattern = 35) {
  if (!soundEnabled) return;
  if (navigator.vibrate) {
    try {
      navigator.vibrate(pattern);
    } catch (e) {}
  }
}

// ============================================================================
// IDENTITAS PENYELAM & NAVIGASI LAYAR
// ============================================================================
inputPlayerName.value = myPlayerName;
document.querySelectorAll(".avatar-btn").forEach((btn) => {
  if (btn.dataset.avatar === myPlayerAvatar) {
    btn.classList.add("selected");
  } else {
    btn.classList.remove("selected");
  }
  btn.addEventListener("click", () => {
    document.querySelectorAll(".avatar-btn").forEach((b) => b.classList.remove("selected"));
    btn.classList.add("selected");
    myPlayerAvatar = btn.dataset.avatar;
    localStorage.setItem("palung_avatar", myPlayerAvatar);
    playSonarPing(660, 0.08);
    triggerHaptic(25);
  });
});

inputPlayerName.addEventListener("input", () => {
  myPlayerName = inputPlayerName.value.trim() || "Kapten Samudra";
  localStorage.setItem("palung_name", myPlayerName);
});

function getIdentity() {
  myPlayerName = inputPlayerName.value.trim() || "Kapten Samudra";
  localStorage.setItem("palung_name", myPlayerName);
  return { name: myPlayerName, avatar: myPlayerAvatar };
}

function showScreen(screenName) {
  Object.values(screens).forEach((el) => el.classList.remove("active"));
  if (screens[screenName]) {
    screens[screenName].classList.add("active");
  }
  document.body.classList.toggle("in-gameplay", screenName === "game");
  document.body.classList.toggle(
    "mode-megalodon",
    screenName === "game" && Boolean(currentRoom && currentRoom.settings && currentRoom.settings.gameMode === "puffer")
  );
  if (screenName !== "game" && typeof setBgmMood === "function") {
    setBgmMood("calm");
  }
  if (screenName !== "gameover" && typeof stopGameOverConfetti === "function") {
    stopGameOverConfetti();
  }
  // Sinkronkan Bottom Navigation Bar
  document.querySelectorAll(".mnav-item").forEach((item) => {
    item.classList.toggle("active", item.dataset.action === screenName);
  });
}

function showToast(msg) {
  const container = document.getElementById("toast-container");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 3500);
}

// ============================================================================
// PENGATUR BAHASA / INTERNATIONALIZATION (ID <-> EN)
// ============================================================================
const urlLangParam = new URLSearchParams(window.location.search).get("lang");
let activeLang = urlLangParam === "en" ? "en" : localStorage.getItem("palung_lang") || "id";
if (activeLang !== "en" && activeLang !== "id") activeLang = "id";

const I18N_UI = {
  id: {
    btnLang: "🇮🇩 ID",
    toast: "🇮🇩 Bahasa: Indonesia",
    quickMatchTitle: "Arena Cepat",
    quickMatchDesc: "Langsung main bareng kru online atau 3 AI Bot.",
    createRoomTitle: "Buat Room Party",
    createRoomDesc: "Atur mode (Kompetitif, Megalodon, Co-op) & undang teman.",
    dailyTitle: "Tantangan Harian",
    dailyDesc: "7 soal serentak hari ini untuk adu skor global.",
    offlineTitle: "Latihan Offline",
    offlineDesc: "Lawan 3 bot kapan saja di perangkat ini.",
    joinBtn: "Gabung",
    leaveBtn: "⬅ Keluar",
    workshopBtn: "➕ Buat Kuis",
    lobbyTitle: "Kapal Selam Siap Meluncur!",
    lobbySub: "Bagikan kode 4 huruf atau scan QR Code agar temanmu langsung masuk ke room ini dari HP mereka.",
    settingsTitle: "⚙️ Pengaturan Ekspedisi",
    wsOpenTitle: "Buat Kategori Soal",
    wsOpenSub: "Pakai AI atau tulis soalmu sendiri",
    howtoBtn: "❓ Cara Main",
    heroHtml: 'Semakin <span class="text-gradient-gold">Langka</span> Jawabanmu, Semakin <span class="text-gradient-cyan">Dalam</span> Selammu!',
    captainLabel: "NAMA KAPTEN",
    partyTitle: "👥 Mabar Bareng Teman",
    joinCodeLabel: "Gabung Pakai Kode 4 Huruf",
    sideRoomsTitle: "🌐 Room Terbuka",
    sideTopTitle: "🏆 Top Harian",
    sideToolsTitle: "🛠️ Alat Cepat",
    mobileHubTitle: "QR & Aplikasi HP",
    mobileHubSub: "Main di HP atau unduh APK",
    roomsSub: "Room publik yang sedang menunggu penyelam:",
    roomsEmpty: 'Belum ada room publik di lobby. Klik "Buat Room Party" atau "Arena Cepat"!',
    topEmpty: "Belum ada penyelaman hari ini. Jadilah yang pertama menembus Palung!",
    openRoomsBtnSuffix: "Room Terbuka — Lihat",
    captainPlaceholder: "Nama Kapten...",
    answerPlaceholder: "Ketik jawaban paling langka...",
    submitDive: "SELAM!",
    brandSub: "Mobile & Web • Selam Wawasan!",
    catLabel: "Kategori",
    ansLabel: "Jawaban",
    gfxTitle: "⚡ Pengaturan Grafis",
    gfxPresetLbl: "Preset Kualitas",
    gfxResetBtn: "🔄 Reset ke Auto",
    gfxDoneBtn: "✅ Selesai",
    visPublic: "Publik",
    visPublicSub: "Tampil di Room Terbuka",
    visPrivate: "Private",
    visPrivateSub: "Hanya via Kode / QR",
    roomCodeLabel: "KODE ROOM PARTY",
    copyBtn: "📋 Salin",
    sendBtn: "Kirim",
    lobbyChatTitle: "💬 Chat Kru Lobby",
    lobbyChatSub: "Sementara • hilang saat room bubar",
    lobbyChatSys: "Selamat datang! Sapa kru lain sambil menunggu Host memulai...",
    lobbyChatPlaceholder: "Ketik pesan ke kru...",
    roomAccessLbl: "Akses Room",
    gameModeLbl: "Mode Permainan",
    pufferLivesLbl: "Nyawa Awal (1–5 Hati)",
    pufferTurnLbl: "Waktu Giliran (5–30 dtk)",
    pufferSpeedLbl: "⚡ Tekanan Makin Cepat (waktu berkurang −1 dtk tiap 3 jawaban valid)",
    pufferRotateLbl: "🔄 Ganti Kategori Soal tiap ada ledakan nyawa",
    collisionRuleLbl: "💥 Aturan Tabrakan Kapal Selam (2+ jawaban sama persis = poin terpotong 50%)",
    lockedBadge: "✅ TERKUNCI DI SONAR",
    lockedWait: "Menunggu penyelam lain... Bersiap menukik!",
    rerollLabel: "🔄 Ganti Jawaban",
    legendTab: "🟡 Contoh Legenda",
    wsCreateTab: "✏️ Buat Baru",
    wsListTab: "📋 Daftar Kategori",
    wsTitleLbl: "Judul Pertanyaan Kategori",
    cancelBtn: "Batal",
    closeBtn: "Tutup",
    qsPerf: "Pengaturan Grafis",
    qsTheme: "Gaya Tampilan",
    qsSound: "Suara & Sonar",
    fullBtn: "Penuh",
    sendWord: "KIRIM!",
    topSub: "Penyelam terdalam di Tantangan Harian hari ini:",
    lobbyCrewTitle: "Kru Penyelam di Room",
    addBotBtn: "🤖 + Tambah AI Bot",
    chipAll: "🌍 Semua",
    chipSains: "🧬 Sains & Alam",
    chipNusantara: "🇮🇩 Nusantara",
    chipGeografi: "🗺️ Geografi Dunia",
    chipUmum: "💡 Umum & Tech",
    chipWorkshop: "🛠️ Komunitas",
    lobbyWsTitle: "🛠️ Soal Workshop di Room Ini",
    lobbyWsAddBtn: "+ Buat Soal",
    roundsLbl: "Jumlah Ronde (1–30)",
    durationLbl: "Waktu per Ronde",
    dur20: "20 Detik (Kilat)",
    dur25: "25 Detik (Ideal)",
    dur35: "35 Detik (Santai)",
    maxPlayersLbl: "Maksimal Pemain di Room (2–20 Kru)",
    tipsTitle: "💡 Tips Strategi Palung.io:",
    tip1: "Jangan langsung mengetik jawaban yang paling mudah terlintas di kepala agar tidak terjebak di Zona Plankton atau bertabrakan dengan temanmu!",
    tip2: "Setiap pemain punya 1x Sonar Cadangan per permainan untuk mengganti jawaban yang sudah terkunci jika tiba-tiba terpikir jawaban yang lebih langka!",
    skipDescendBtn: "⏩ Lihat Hasil",
    roundDetailKicker: "DETAIL RONDE",
    crewDetailTab: "📊 Detail Kru",
    nextRoundLbl: "Ronde baru",
    secUnit: "d",
    wsModalTitle: "🛠️ Workshop Kategori Komunitas Palung.io",
    wsModalDesc: "Buat kategori kuis sendiri (misalnya untuk materi sekolah, kumpul keluarga, atau topik komunitasmu) lalu pakai langsung di game atau simpan ke daftar!",
    wsThemeLbl: "Tema",
    wsHintLbl: "Petunjuk Singkat (Hint)",
    wsAnswersLbl: "Daftar Jawaban, Skor Kelangkaan (10-100), dan Fakta Unik",
    wsAiBtn: "✨ Generate Otomatis AI",
    wsSaveListBtn: "📋 Simpan ke Daftar",
    wsSavePlayBtn: "🚀 Simpan & Pakai di Game",
    wsListHint: "Kategori buatanmu & komunitas. Klik Mainkan untuk langsung memakainya di Ronde 1, atau pasang ke Room Lobby aktif.",
    wsNewCatBtn: "+ Buat Kategori Baru",
    qsModalTitle: "⚙️ Pengaturan Palung.io",
    qsConnLbl: "Status Koneksi:",
    qsOpenVal: "📲 Buka",
    qsWorkshopLbl: "Workshop Kuis",
    qsCreateVal: "➕ Buat",
    gfxEngineLbl: "Mesin:",
    gfxHigh: "Tinggi",
    gfxMed: "Sedang",
    gfxLow: "Rendah",
    gfxCustom: "Kustom",
    gfxFpsLbl: "Batas FPS",
    gfxFpsUnl: "Tanpa Batas (60+ FPS)",
    gfxFps45: "45 FPS (Seimbang)",
    gfxFps30: "30 FPS (Hemat Baterai)",
    gfxFps24: "24 FPS (Ultra Ringan)",
    gfxDprLbl: "Resolusi Kanvas (DPR)",
    gfxDpr2: "Ultra (maks 2×)",
    gfxDpr125: "Tajam (1.25×)",
    gfxDpr1: "Standar (1×)",
    gfxDpr075: "Hemat (0.75×)",
    gfxPartLbl: "Partikel & Biota Laut",
    gfxPart1: "Penuh (100%)",
    gfxPart07: "Sedang (70%)",
    gfxPart04: "Rendah (40%)",
    gfxPart0: "Mati (0%)",
    gfxLightLbl: "💡 Pencahayaan, Senter & Glow",
    gfxBlurLbl: "🪟 Efek Kaca (Blur / Glassmorphism)",
    gfxAnimLbl: "✨ Animasi UI & Getar Layar",
    gfxFpsHudLbl: "📊 Tampilkan FPS Counter di Layar",
    hudDepthLbl: "KEDALAMAN",
    hudOxyLbl: "OKSIGEN",
    themesSelectLbl: "Tema Kategori Wawasan (Bisa pilih lebih dari 1)",
    themesActiveAll: "Aktif: Semua Topik",
    lobbyPinnedHint: "Opsional • tampil mulai Ronde 1",
    gfxEngineName: "🌊 Klasik Canvas 2D",
    wsPlayBtn: "🚀 Mainkan",
    aiCheckingMsg: "🤖 Jawaban belum ada di kamus lokal — menunggu Sonar AI memeriksa..."
  },
  en: {
    btnLang: "🇬🇧 EN",
    toast: "🇬🇧 Language: English (International)",
    quickMatchTitle: "Quick Match",
    quickMatchDesc: "Jump right in with online players or 3 AI Bots.",
    createRoomTitle: "Create Party Room",
    createRoomDesc: "Pick mode (Competitive, Megalodon Terror, Co-op) & invite friends.",
    dailyTitle: "Daily Dive",
    dailyDesc: "7 synchronized questions today for the global leaderboard.",
    offlineTitle: "Offline Solo",
    offlineDesc: "Play anytime on this device against 3 AI Bots.",
    joinBtn: "Join",
    leaveBtn: "⬅ Leave",
    workshopBtn: "➕ Create Quiz",
    lobbyTitle: "Submarine Ready to Dive!",
    lobbySub: "Share the 4-letter code or QR Code so friends can join this room right away.",
    settingsTitle: "⚙️ Expedition Settings",
    wsOpenTitle: "Create Quiz Category",
    wsOpenSub: "Generate with AI or write your own",
    howtoBtn: "❓ How to Play",
    heroHtml: 'The <span class="text-gradient-gold">Rarer</span> Your Answer, The <span class="text-gradient-cyan">Deeper</span> You Dive!',
    captainLabel: "CAPTAIN NAME",
    partyTitle: "Play with Friends",
    joinCodeLabel: "Join with 4-Letter Code",
    sideRoomsTitle: "🌐 Open Rooms",
    sideTopTitle: "🏆 Daily Top",
    sideToolsTitle: "🛠️ Quick Tools",
    mobileHubTitle: "QR & Mobile App",
    mobileHubSub: "Play on phone or download APK",
    roomsSub: "Public rooms waiting for divers:",
    roomsEmpty: 'No public rooms in the lobby yet. Click "Create Party Room" or "Quick Match"!',
    topEmpty: "No dives today yet. Be the first to breach the Trench!",
    openRoomsBtnSuffix: "Open Rooms — View",
    captainPlaceholder: "Captain Name...",
    answerPlaceholder: "Type the rarest answer...",
    submitDive: "DIVE!",
    brandSub: "Mobile & Web • Deep Trivia!",
    catLabel: "Categories",
    ansLabel: "Answers",
    gfxTitle: "⚡ Graphics Settings",
    gfxPresetLbl: "Quality Preset",
    gfxResetBtn: "🔄 Reset to Auto",
    gfxDoneBtn: "✅ Done",
    visPublic: "Public",
    visPublicSub: "Shown in Open Rooms",
    visPrivate: "Private",
    visPrivateSub: "Code / QR Only",
    roomCodeLabel: "PARTY ROOM CODE",
    copyBtn: "📋 Copy",
    sendBtn: "Send",
    lobbyChatTitle: "💬 Lobby Crew Chat",
    lobbyChatSub: "Ephemeral • clears when room closes",
    lobbyChatSys: "Welcome aboard! Say hi while waiting for the Host to start...",
    lobbyChatPlaceholder: "Type a message to crew...",
    roomAccessLbl: "Room Access",
    gameModeLbl: "Game Mode",
    pufferLivesLbl: "Starting Lives (1–5 Hearts)",
    pufferTurnLbl: "Turn Timer (5–30 sec)",
    pufferSpeedLbl: "⚡ Escalating Pressure (−1s every 3 valid answers)",
    pufferRotateLbl: "🔄 Rotate Category on each life loss",
    collisionRuleLbl: "💥 Submarine Collision Rule (2+ identical answers = 50% depth penalty)",
    lockedBadge: "✅ LOCKED ON SONAR",
    lockedWait: "Waiting for other divers... Bracing for descent!",
    rerollLabel: "🔄 Change Answer",
    legendTab: "🟡 Legend Examples",
    wsCreateTab: "✏️ Create New",
    wsListTab: "📋 Category List",
    wsTitleLbl: "Category Question Title",
    cancelBtn: "Cancel",
    closeBtn: "Close",
    qsPerf: "Graphics Settings",
    qsTheme: "Visual Theme",
    qsSound: "Sound & Sonar",
    fullBtn: "Full",
    sendWord: "SEND!",
    topSub: "Deepest divers on today's Daily Challenge:",
    lobbyCrewTitle: "Divers in Room",
    addBotBtn: "🤖 + Add AI Bot",
    chipAll: "🌍 All",
    chipSains: "🧬 Science & Nature",
    chipNusantara: "🇮🇩 Culture",
    chipGeografi: "🗺️ World Geography",
    chipUmum: "💡 General & Tech",
    chipWorkshop: "🛠️ Community",
    lobbyWsTitle: "🛠️ Workshop Quizzes in Room",
    lobbyWsAddBtn: "+ Create Quiz",
    roundsLbl: "Rounds (1–30)",
    durationLbl: "Time per Round",
    dur20: "20 Sec (Blitz)",
    dur25: "25 Sec (Ideal)",
    dur35: "35 Sec (Relaxed)",
    maxPlayersLbl: "Max Players in Room (2–20 Crew)",
    tipsTitle: "💡 Palung.io Strategy Tips:",
    tip1: "Avoid typing the most obvious answer so you don't get stuck in the Plankton Zone or collide with other divers!",
    tip2: "Each player gets 1x Backup Sonar per match to swap a locked answer if a rarer idea comes to mind!",
    skipDescendBtn: "⏩ View Results",
    roundDetailKicker: "ROUND DETAILS",
    crewDetailTab: "📊 Crew Details",
    nextRoundLbl: "Next round",
    secUnit: "s",
    wsModalTitle: "🛠️ Palung.io Community Quiz Workshop",
    wsModalDesc: "Create your own quiz category (for school, family nights, or your community) and play it right away or save to your list!",
    wsThemeLbl: "Topic",
    wsHintLbl: "Short Hint",
    wsAnswersLbl: "Answer List, Rarity Score (10-100), & Fun Facts",
    wsAiBtn: "✨ AI Auto-Generate",
    wsSaveListBtn: "📋 Save to List",
    wsSavePlayBtn: "🚀 Save & Play Now",
    wsListHint: "Your custom & community categories. Click Play to use immediately in Round 1, or pin to an active Lobby.",
    wsNewCatBtn: "+ Create New Category",
    qsModalTitle: "⚙️ Palung.io Settings",
    qsConnLbl: "Connection:",
    qsOpenVal: "📲 Open",
    qsWorkshopLbl: "Quiz Workshop",
    qsCreateVal: "➕ Create",
    gfxEngineLbl: "Engine:",
    gfxHigh: "High",
    gfxMed: "Med",
    gfxLow: "Low",
    gfxCustom: "Custom",
    gfxFpsLbl: "FPS Limit",
    gfxFpsUnl: "Unlimited (60+ FPS)",
    gfxFps45: "45 FPS (Balanced)",
    gfxFps30: "30 FPS (Battery Saver)",
    gfxFps24: "24 FPS (Ultra Light)",
    gfxDprLbl: "Canvas Resolution (DPR)",
    gfxDpr2: "Ultra (max 2×)",
    gfxDpr125: "Sharp (1.25×)",
    gfxDpr1: "Standard (1×)",
    gfxDpr075: "Lite (0.75×)",
    gfxPartLbl: "Particles & Sea Life",
    gfxPart1: "Full (100%)",
    gfxPart07: "Medium (70%)",
    gfxPart04: "Low (40%)",
    gfxPart0: "Off (0%)",
    gfxLightLbl: "💡 Lighting, Flashlight & Glow",
    gfxBlurLbl: "🪟 Glass Effect (Blur / Glassmorphism)",
    gfxAnimLbl: "✨ UI Animations & Screen Shake",
    gfxFpsHudLbl: "📊 Show FPS Counter on Screen",
    hudDepthLbl: "DEPTH",
    hudOxyLbl: "OXYGEN",
    themesSelectLbl: "Quiz Topics (Select 1 or more)",
    themesActiveAll: "Active: All Topics",
    lobbyPinnedHint: "Optional • appears from Round 1",
    gfxEngineName: "🌊 Classic Canvas 2D",
    wsPlayBtn: "🚀 Play",
    aiCheckingMsg: "🤖 Not in local dictionary — Sonar AI is checking..."
  }
};

function applyLanguage(lang, notify = false) {
  activeLang = lang === "en" ? "en" : "id";
  localStorage.setItem("palung_lang", activeLang);
  document.documentElement.lang = activeLang;
  const dict = I18N_UI[activeLang];

  const btnLang = document.getElementById("btn-lang-switcher");
  if (btnLang) btnLang.textContent = dict.btnLang;

  const setText = (sel, txt) => {
    const el = document.querySelector(sel);
    if (el) el.textContent = txt;
  };
  const setHtml = (sel, html) => {
    const el = document.querySelector(sel);
    if (el) el.innerHTML = html;
  };
  setText("#btn-quick-match strong", dict.quickMatchTitle);
  setText("#btn-quick-match p", dict.quickMatchDesc);
  setText("#btn-create-room strong", dict.createRoomTitle);
  setText("#btn-create-room p", dict.createRoomDesc);
  setText("#btn-daily-challenge strong", dict.dailyTitle);
  setText("#btn-daily-challenge p", dict.dailyDesc);
  setText("#btn-offline-solo strong", dict.offlineTitle);
  setText("#btn-offline-solo p", dict.offlineDesc);
  setText("#btn-join-room", dict.joinBtn);
  setText("#btn-leave-lobby", dict.leaveBtn);
  setText("#btn-open-workshop", dict.workshopBtn);
  setText("#lobby-title", dict.lobbyTitle);
  setText("#lobby-subtitle", dict.lobbySub);
  setText(".lobby-settings-card h3", dict.settingsTitle);
  setText("#btn-home-util-workshop strong", dict.wsOpenTitle);
  setText("#btn-home-util-workshop small", dict.wsOpenSub);
  setText("#btn-toggle-howto", dict.howtoBtn);
  setHtml(".hero-title-compact", dict.heroHtml);
  setText('label[for="input-player-name"]', dict.captainLabel);
  setText(".party-box strong", dict.partyTitle);
  setText('label[for="input-room-code"]', dict.joinCodeLabel);
  setText(".brand-sub", dict.brandSub);
  const heroStat = document.querySelector(".hero-pill-stat");
  if (heroStat) {
    const cNum = document.getElementById("stat-total-categories")?.textContent || "75";
    const aNum = document.getElementById("stat-total-answers")?.textContent || "2.094+";
    heroStat.innerHTML = `📚 <strong id="stat-total-categories">${cNum}</strong> ${dict.catLabel} • 💎 <strong id="stat-total-answers">${aNum}</strong> ${dict.ansLabel}`;
  }
  setText("#btn-home-util-mobile strong", dict.mobileHubTitle);
  setText("#btn-home-util-mobile small", dict.mobileHubSub);

  const tabRoomsBtn = document.querySelector('[data-tab="tab-public-rooms"]');
  if (tabRoomsBtn) {
    const cntEl = document.getElementById("open-rooms-tab-count");
    const cntText = cntEl ? cntEl.textContent : "0";
    tabRoomsBtn.innerHTML = `${dict.sideRoomsTitle} <span id="open-rooms-tab-count" class="tab-count-badge">${cntText}</span>`;
  }
  setText('[data-tab="tab-leaderboard"]', dict.sideTopTitle);
  setText("#tab-public-rooms .tab-subtitle", dict.roomsSub);
  setText("#tab-public-rooms .empty-state", dict.roomsEmpty);
  setText("#tab-leaderboard .empty-state", dict.topEmpty);
  const openRoomsNum = document.getElementById("quick-open-rooms-num");
  const openRoomsPill = document.getElementById("quick-open-rooms-pill");
  if (openRoomsPill && openRoomsNum) {
    const n = openRoomsNum.textContent || "0";
    openRoomsPill.innerHTML = `🟢 <span id="quick-open-rooms-num">${n}</span> ${dict.openRoomsBtnSuffix}`;
  }
  const chatInp = document.getElementById("input-lobby-chat");
  if (chatInp) chatInp.placeholder = dict.lobbyChatPlaceholder;
  const capInp = document.getElementById("input-player-name") || document.getElementById("input-captain-name");
  if (capInp) capInp.placeholder = dict.captainPlaceholder;
  const partyTitleStrong = document.querySelector(".party-header strong");
  if (partyTitleStrong) partyTitleStrong.textContent = dict.partyTitle;
  const pinnedSum = document.getElementById("lobby-pinned-summary");
  if (pinnedSum && !pinnedSum.textContent.includes("Terpasang") && !pinnedSum.textContent.includes("Pinned")) {
    pinnedSum.textContent = dict.lobbyPinnedHint;
  }
  const themeSum = document.getElementById("setting-theme-summary");
  if (themeSum && (themeSum.textContent.includes("Semua Topik") || themeSum.textContent.includes("All Topics"))) {
    themeSum.textContent = dict.themesActiveAll;
  }
  const ansInp = document.getElementById("input-answer");
  if (ansInp) ansInp.placeholder = dict.answerPlaceholder;
  const subBtn = document.getElementById("btn-submit-answer");
  if (subBtn && !subBtn.disabled) subBtn.textContent = dict.submitDive;

  setText("#modal-graphics-settings .modal-header h2", dict.gfxTitle);
  setText("#modal-graphics-settings .gfx-label", dict.gfxPresetLbl);
  setText("#btn-gfx-reset", dict.gfxResetBtn);
  setText("#btn-gfx-done", dict.gfxDoneBtn);
  setText("#vis-opt-public strong", `🌐 ${dict.visPublic}`);
  setText("#vis-opt-public small", dict.visPublicSub);
  setText("#vis-opt-private strong", `🔒 ${dict.visPrivate}`);
  setText("#vis-opt-private small", dict.visPrivateSub);

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const k = el.getAttribute("data-i18n");
    if (k && dict[k]) el.textContent = dict[k];
  });

  // Terjemahkan opsi dropdown Mode Permainan & placeholder modal Workshop
  const gmSel = document.getElementById("setting-gamemode");
  if (gmSel) {
    const isEn = activeLang === "en";
    const gmMap = {
      competitive: isEn ? "⚔️ Competitive (Solo Depth Race)" : "⚔️ Kompetitif (Adu Kedalaman Pribadi)",
      tide: isEn ? "🌊 Rising Tide (Match Most Popular Answers!)" : "🌊 Arus Pasang (Cocokkan Jawaban Paling Umum!)",
      coop: isEn ? "🤝 Co-op Expedition (Combined Team Depth!)" : "🤝 Ekspedisi Co-op (Gabungkan Kedalaman Tim!)",
      puffer: isEn ? "🦈 Megalodon Terror — Trench Relay (Survival!)" : "🦈 Teror Megalodon — Estafet Palung (Survival Nyawa!)"
    };
    Array.from(gmSel.options).forEach((o) => { if (gmMap[o.value]) o.textContent = gmMap[o.value]; });
  }
  const wsTitleInp = document.getElementById("ws-title");
  if (wsTitleInp) wsTitleInp.placeholder = activeLang === "en" ? "Example: Name Endemic Animals of Indonesia" : "Contoh: Sebutkan Hewan Endemik Indonesia";
  const wsHintInp = document.getElementById("ws-hint");
  if (wsHintInp) wsHintInp.placeholder = activeLang === "en" ? "Example: Native wildlife from the islands!" : "Contoh: Hewan asli yang hanya hidup di pulau-pulau Indonesia!";

  window.dispatchEvent(new CustomEvent("palung:langchange", { detail: { lang: activeLang } }));

  if (notify) {
    if (typeof playSonarPing === "function") playSonarPing(740, 0.14);
    showToast(dict.toast);
  }
}

applyLanguage(activeLang, false);
const btnLangSwitcher = document.getElementById("btn-lang-switcher");
if (btnLangSwitcher) {
  btnLangSwitcher.addEventListener("click", () => {
    applyLanguage(activeLang === "id" ? "en" : "id", true);
  });
}

// ============================================================================
// PENGATUR GAYA TAMPILAN (THEME SWITCHER: FLAT CLEAN / PIXEL ART / MODERN)
// ============================================================================
const VISUAL_THEMES = ["modern", "flat", "krilion", "abyss", "coral", "gold"];
const VISUAL_THEME_META = {
  modern: { btn: "🤿 Palung", toast: "🤿 Tema: Palung Signature (Khas WeRavens)" },
  flat: { btn: "✨ Flat", toast: "✨ Tema: Minimalis Flat Clean" },
  krilion: { btn: "🦐 Krilion", toast: "🦐 Tema: Krilion (Pixel Retro Samudra)" },
  abyss: { btn: "🌌 Abyss", toast: "🌌 Tema: Abyss Bioluminescent" },
  coral: { btn: "🪸 Coral", toast: "🪸 Tema: Tropical Coral" },
  gold: { btn: "🏆 Gold", toast: "🏆 Tema: Deep Gold" }
};
if (!localStorage.getItem("palung_signature_default_v1")) {
  localStorage.setItem("palung_signature_default_v1", "1");
  localStorage.setItem("palung_visual_theme", "modern");
}
let activeVisualTheme = localStorage.getItem("palung_visual_theme") || "modern";
if (!VISUAL_THEMES.includes(activeVisualTheme)) activeVisualTheme = "modern";

function isPalungSignatureTheme() {
  return ["modern", "abyss", "coral", "gold"].includes(activeVisualTheme);
}
function isKrilionTheme() {
  return activeVisualTheme === "krilion";
}
function isPixelTheme() {
  return activeVisualTheme === "krilion";
}
function isFlatTheme() {
  return activeVisualTheme === "flat";
}

function applyVisualTheme(themeName, notify = false) {
  activeVisualTheme = VISUAL_THEMES.includes(themeName) ? themeName : "modern";
  localStorage.setItem("palung_visual_theme", activeVisualTheme);
  document.body.classList.toggle("theme-palung", activeVisualTheme === "modern");
  document.body.classList.toggle("theme-krilion", activeVisualTheme === "krilion");
  if (activeVisualTheme === "krilion" && !document.getElementById("pixel-fonts-link")) {
    const fl = document.createElement("link");
    fl.id = "pixel-fonts-link";
    fl.rel = "stylesheet";
    fl.href = "https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@400;500;600;700&family=Press+Start+2P&family=Silkscreen:wght@400;700&display=swap";
    document.head.appendChild(fl);
  }
  document.body.classList.remove("theme-pixel");
  document.body.classList.toggle("theme-flat", activeVisualTheme === "flat");
  ["abyss", "coral", "gold"].forEach((n) => document.body.classList.toggle("theme-" + n, activeVisualTheme === n));
  document.body.classList.remove("theme-lite");
  const btn = document.getElementById("btn-theme-switcher");
  if (btn) btn.textContent = VISUAL_THEME_META[activeVisualTheme].btn;
  if (window.OceanFX && typeof window.OceanFX.refreshForTheme === "function") {
    window.OceanFX.refreshForTheme();
  }
  if (notify) {
    if (typeof playSonarPing === "function") playSonarPing(740, 0.16);
    showToast(VISUAL_THEME_META[activeVisualTheme].toast);
  }
}

applyVisualTheme(activeVisualTheme, false);
const btnThemeSwitcher = document.getElementById("btn-theme-switcher");
if (btnThemeSwitcher) {
  btnThemeSwitcher.addEventListener("click", () => {
    const nextIdx = (VISUAL_THEMES.indexOf(activeVisualTheme) + 1) % VISUAL_THEMES.length;
    applyVisualTheme(VISUAL_THEMES[nextIdx], true);
  });
}

// Mesin grafis menggunakan Canvas 2D Klasik (ringan & stabil di semua perangkat)

// ============================================================================
// WEB AUDIO API SYNTHESIZER & PROCEDURAL DEEP-OCEAN BACKSOUND (BGM + SFX)
// ============================================================================
let audioCtx = null;
let bgmRunning = false;
let bgmMasterGain = null;
let bgmDelayNode = null;
let bgmSequencerTimer = null;
let bgmStep = 0;
let bgmMood = "calm"; // "calm" (Menu/Lobby) | "diving" (Ronde Aktif) | "urgent" (<= 7 detik)

// Progresi Akor Samudra (Cm9 -> Abmaj7 -> Fm9 -> G7sus4)
const OCEAN_CHORDS = [
  { root: 65.41, pad: [130.81, 196.0, 233.08, 293.66], arp: [261.63, 311.13, 392.0, 466.16, 587.33, 622.25] },
  { root: 51.91, pad: [103.83, 155.56, 196.0, 261.63], arp: [261.63, 311.13, 392.0, 523.25, 622.25, 783.99] },
  { root: 43.65, pad: [87.31, 130.81, 174.61, 207.65], arp: [261.63, 349.23, 415.3, 523.25, 587.33, 698.46] },
  { root: 49.0, pad: [98.0, 146.83, 174.61, 261.63], arp: [293.66, 349.23, 392.0, 523.25, 587.33, 783.99] }
];

function getAudioCtx() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioCtx = new AudioContext();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return audioCtx;
}

function setupBgmBus() {
  const ctx = getAudioCtx();
  if (!ctx || bgmMasterGain) return;

  bgmMasterGain = ctx.createGain();
  bgmMasterGain.gain.setValueAtTime(soundEnabled ? 0.55 : 0.0001, ctx.currentTime);
  bgmMasterGain.connect(ctx.destination);

  // Echo Bawah Laut (Underwater Delay Loop)
  bgmDelayNode = ctx.createDelay(1.0);
  bgmDelayNode.delayTime.setValueAtTime(0.34, ctx.currentTime);

  const feedbackGain = ctx.createGain();
  feedbackGain.gain.setValueAtTime(0.32, ctx.currentTime);

  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = "lowpass";
  delayFilter.frequency.setValueAtTime(1600, ctx.currentTime);

  bgmDelayNode.connect(delayFilter);
  delayFilter.connect(feedbackGain);
  feedbackGain.connect(bgmDelayNode);
  delayFilter.connect(bgmMasterGain);
}

// Suara Gelembung Air (8-Bit Chiptune di Tema Pixel / Halus di Flat & Modern)
function playBubblePop(volume = 0.045) {
  if (!soundEnabled || document.hidden) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  setupBgmBus();

  const t0 = ctx.currentTime;
  if (isPixelTheme()) {
    const baseFreq = 260 + Math.random() * 140;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(baseFreq, t0);
    osc.frequency.setValueAtTime(baseFreq * 1.4, t0 + 0.025);
    osc.frequency.setValueAtTime(baseFreq * 2.0, t0 + 0.05);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2200, t0);
    gain.gain.setValueAtTime(volume * 0.85, t0);
    gain.gain.setValueAtTime(volume, t0 + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.085);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(bgmDelayNode);
    gain.connect(bgmMasterGain);
    osc.start(t0);
    osc.stop(t0 + 0.095);
    return;
  }

  const startFreq = 240 + Math.random() * 180;
  const endFreq = startFreq * (2.1 + Math.random() * 0.6);
  const dur = 0.065 + Math.random() * 0.045;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(startFreq, t0);
  osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
  gain.gain.setValueAtTime(0.001, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  osc.connect(gain);
  gain.connect(bgmDelayNode);
  gain.connect(bgmMasterGain);
  osc.start(t0);
  osc.stop(t0 + dur + 0.01);
}

// Nada Pad Samudra (Retro Chiptune di Pixel / Ambient Lembut di Flat & Modern)
function playOceanChordPad(freqs, duration = 3.6) {
  if (!soundEnabled || document.hidden) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  setupBgmBus();

  const t0 = ctx.currentTime;
  const isPixel = isPixelTheme();
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  if (isPixel) {
    filter.frequency.setValueAtTime(900, t0);
    filter.frequency.linearRampToValueAtTime(550, t0 + duration);
  } else {
    filter.frequency.setValueAtTime(320, t0);
    filter.frequency.linearRampToValueAtTime(720, t0 + duration * 0.5);
    filter.frequency.linearRampToValueAtTime(340, t0 + duration);
  }
  filter.connect(bgmMasterGain);

  freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (isPixel) {
      osc.type = idx % 2 === 0 ? "triangle" : "square";
      osc.frequency.setValueAtTime(f, t0);
      const peak = osc.type === "square" ? 0.013 : 0.028;
      gain.gain.setValueAtTime(0.0005, t0);
      gain.gain.linearRampToValueAtTime(peak, t0 + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);
    } else {
      osc.type = idx % 2 === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(f * (1 + (idx - 1.5) * 0.0018), t0);
      gain.gain.setValueAtTime(0.0005, t0);
      gain.gain.linearRampToValueAtTime(0.032, t0 + duration * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);
    }
    osc.connect(gain);
    gain.connect(filter);
    osc.start(t0);
    osc.stop(t0 + duration + 0.05);
  });
}

// Melodi Petikan (8-Bit Chiptune di Pixel / Marimba Kalem di Flat & Modern)
function playMarimbaPluck(freq, volume = 0.065, duration = 0.45) {
  if (!soundEnabled || document.hidden) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  setupBgmBus();

  const t0 = ctx.currentTime;
  const isPixel = isPixelTheme();
  const osc = ctx.createOscillator();
  const subOsc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = isPixel ? "square" : "triangle";
  osc.frequency.setValueAtTime(freq, t0);

  subOsc.type = isPixel ? "triangle" : "sine";
  subOsc.frequency.setValueAtTime(freq * 2, t0);

  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(isPixel ? 0.24 : 0.22, t0);
  subGain.gain.exponentialRampToValueAtTime(0.001, t0 + (isPixel ? 0.08 : 0.09));

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(isPixel ? 2400 : 2200, t0);
  filter.frequency.exponentialRampToValueAtTime(isPixel ? 700 : 480, t0 + duration);

  gain.gain.setValueAtTime(0.001, t0);
  gain.gain.linearRampToValueAtTime(isPixel ? volume * 0.72 : volume, t0 + (isPixel ? 0.006 : 0.015));
  gain.gain.exponentialRampToValueAtTime(0.0008, t0 + (isPixel ? duration * 0.85 : duration));

  osc.connect(filter);
  subOsc.connect(subGain);
  subGain.connect(filter);
  filter.connect(gain);

  gain.connect(bgmMasterGain);
  gain.connect(bgmDelayNode);

  osc.start(t0);
  subOsc.start(t0);
  osc.stop(t0 + duration + 0.02);
  subOsc.stop(t0 + duration + 0.02);
}

// Bass Kapal Selam (Triangle NES di Pixel / Sub-Bass Halus di Flat & Modern)
function playSubBassPulse(freq, volume = 0.085) {
  if (!soundEnabled || document.hidden) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  setupBgmBus();

  const t0 = ctx.currentTime;
  const isPixel = isPixelTheme();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  if (isPixel) {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.setValueAtTime(freq * 0.85, t0 + 0.14);
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(volume * 1.1, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
  } else {
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.82, t0 + 0.28);
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.32);
  }

  osc.connect(gain);
  gain.connect(bgmMasterGain);
  osc.start(t0);
  osc.stop(t0 + 0.34);
}

// Loop Sequencer Backsound Samudra Adaptif
function startOceanBacksound() {
  if (bgmRunning) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  setupBgmBus();
  bgmRunning = true;

  // Pola ritme petikan melodi (16 langkah per siklus akor)
  const melodyPattern = [0, -1, 2, -1, 4, 3, -1, 1, 5, -1, 3, -1, 2, -1, 4, -1];

  function tickBgmStep() {
    if (!bgmRunning) return;
    if (soundEnabled && !document.hidden) {
      const stepInBar = bgmStep % 16;
      const chordIdx = Math.floor(bgmStep / 16) % OCEAN_CHORDS.length;
      const chord = OCEAN_CHORDS[chordIdx];

      // 1. Pad Akor Samudra setiap awal bar (langkah 0)
      if (stepInBar === 0) {
        playOceanChordPad(chord.pad, bgmMood === "urgent" ? 2.8 : 3.8);
      }

      // 2. Denyut Bass Kapal Selam (lebih aktif saat ronde berlangsung)
      if (bgmMood === "diving" && (stepInBar % 4 === 0)) {
        playSubBassPulse(chord.root, 0.08);
      } else if (bgmMood === "urgent" && (stepInBar % 2 === 0)) {
        playSubBassPulse(chord.root * (stepInBar % 4 === 0 ? 1 : 1.5), 0.095);
      } else if (bgmMood === "calm" && stepInBar === 0) {
        playSubBassPulse(chord.root, 0.06);
      }

      // 3. Melodi Marimba / Kalimba Bawah Laut
      const patNote = melodyPattern[stepInBar];
      const playChance = bgmMood === "calm" ? 0.72 : 0.92;
      if (patNote >= 0 && Math.random() < playChance) {
        const noteIdx = (patNote + (bgmStep % 3 === 0 ? 1 : 0)) % chord.arp.length;
        const freq = chord.arp[noteIdx];
        playMarimbaPluck(freq, bgmMood === "calm" ? 0.055 : 0.072, 0.42);
      }

      // 4. Tekstur Gelembung Air Acak
      if (stepInBar === 7 || (stepInBar === 14 && Math.random() < 0.65)) {
        playBubblePop(0.038);
      }
    }

    bgmStep++;
    const stepMs = bgmMood === "urgent" ? 185 : bgmMood === "diving" ? 220 : 260;
    bgmSequencerTimer = setTimeout(tickBgmStep, stepMs);
  }

  tickBgmStep();
}

function setBgmMood(newMood) {
  bgmMood = newMood;
  if (!bgmRunning && soundEnabled) {
    startOceanBacksound();
  }
}

// Aktifkan Backsound Otomatis pada Sentuhan / Klik Pertama di Layar
["pointerdown", "touchstart", "keydown"].forEach((evtName) => {
  window.addEventListener(
    evtName,
    () => {
      if (soundEnabled && !bgmRunning) {
        startOceanBacksound();
      } else if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume();
      }
    },
    { passive: true }
  );
});

// Otomatis Pause Backsound Saat Aplikasi Diminimize di HP, Lanjut Saat Dibuka
document.addEventListener("visibilitychange", () => {
  if (!audioCtx) return;
  if (document.hidden) {
    audioCtx.suspend().catch(() => {});
  } else if (soundEnabled) {
    audioCtx.resume().catch(() => {});
  }
});

function playSonarPing(freq = 880, duration = 0.22) {
  if (!soundEnabled) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  setupBgmBus();
  const t0 = ctx.currentTime;
  const isPixel = isPixelTheme();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = isPixel ? "square" : "sine";
  osc.frequency.setValueAtTime(freq, t0);
  if (isPixel) {
    osc.frequency.setValueAtTime(freq * 1.5, t0 + Math.min(0.045, duration * 0.35));
    osc.frequency.setValueAtTime(freq, t0 + Math.min(0.09, duration * 0.65));
  }
  gain.gain.setValueAtTime(isPixel ? 0.09 : 0.14, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  if (bgmDelayNode) gain.connect(bgmDelayNode);
  osc.start(t0);
  osc.stop(t0 + duration + 0.01);
}

function playDiveLock() {
  if (!soundEnabled) return;
  triggerHaptic([35, 50, 65]);
  playBubblePop(isPixelTheme() ? 0.06 : 0.07);
  if (isPixelTheme()) {
    [523.25, 659.25, 783.99].forEach((f, idx) => {
      setTimeout(() => playSonarPing(f, 0.14), idx * 55);
    });
  } else {
    playSonarPing(587.33, 0.14);
    setTimeout(() => playSonarPing(880, 0.26), 90);
  }
}

function playErrorBuzz() {
  if (!soundEnabled) return;
  triggerHaptic([120, 60, 120]);
  const ctx = getAudioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  const isPixel = isPixelTheme();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  if (isPixel) {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(220, t0);
    osc.frequency.setValueAtTime(165, t0 + 0.075);
    osc.frequency.setValueAtTime(115, t0 + 0.15);
    gain.gain.setValueAtTime(0.11, t0);
  } else {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(190, t0);
    osc.frequency.linearRampToValueAtTime(130, t0 + 0.22);
    gain.gain.setValueAtTime(0.18, t0);
  }
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + 0.25);
}

function playRevealFanfare(tierId, isCollision) {
  if (!soundEnabled) return;
  if (isCollision) {
    triggerHaptic([180, 70, 180]);
    playErrorBuzz();
    setTimeout(() => playErrorBuzz(), 140);
    return;
  }
  const isPixel = isPixelTheme();
  if (tierId === "LEGENDA") {
    triggerHaptic([50, 40, 50, 40, 140]);
    const notes = isPixel ? [523.25, 659.25, 783.99, 987.77, 1046.5] : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      setTimeout(() => playSonarPing(f, isPixel ? 0.22 : 0.28), idx * (isPixel ? 75 : 95));
    });
  } else if (tierId === "ABISAL") {
    triggerHaptic([45, 50, 90]);
    [440, 554.37, 659.25].forEach((f, idx) => {
      setTimeout(() => playSonarPing(f, isPixel ? 0.2 : 0.24), idx * (isPixel ? 85 : 100));
    });
  } else {
    triggerHaptic(40);
    if (isPixel) {
      [523.25, 659.25].forEach((f, idx) => {
        setTimeout(() => playSonarPing(f, 0.16), idx * 75);
      });
    } else {
      playSonarPing(523.25, 0.2);
    }
  }
}

document.getElementById("btn-sound-toggle").addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  document.getElementById("btn-sound-toggle").textContent = soundEnabled ? "🎵🔊" : "🔇";
  const hudSound = document.getElementById("btn-hud-sound");
  if (hudSound) hudSound.textContent = soundEnabled ? "🔊" : "🔇";
  const ctx = getAudioCtx();
  if (bgmMasterGain && ctx) {
    bgmMasterGain.gain.setTargetAtTime(soundEnabled ? 0.55 : 0.0001, ctx.currentTime, 0.08);
  }
  if (soundEnabled) {
    if (!bgmRunning) startOceanBacksound();
    playSonarPing(740, 0.15);
    showToast("🎵 Backsound Samudra & Efek Sonar Aktif!");
  } else {
    showToast("🔇 Backsound & Suara Dimatikan");
  }
});

const btnHudSound = document.getElementById("btn-hud-sound");
if (btnHudSound) {
  btnHudSound.addEventListener("click", () => {
    document.getElementById("btn-sound-toggle").click();
  });
}

const btnHudMenu = document.getElementById("btn-hud-menu");
if (btnHudMenu) {
  btnHudMenu.addEventListener("click", () => {
    document.getElementById("btn-home-logo").click();
  });
}

// ============================================================================
// PENGATURAN CEPAT MOBILE (Bungkus status server & kontrol topbar ke ikon ⚙️)
// ============================================================================
(function initMobileSettingsModal() {
  const modal = document.getElementById("modal-mobile-settings");
  const btnOpen = document.getElementById("btn-mobile-settings");
  const btnClose = document.getElementById("btn-close-mobile-settings");
  if (!modal || !btnOpen) return;

  const connDotSrc = document.getElementById("conn-dot");
  const connTextSrc = document.getElementById("conn-text");
  const miniDot = document.getElementById("mobile-settings-conn-dot");
  const qsConnDot = document.getElementById("qs-conn-dot");
  const qsConnText = document.getElementById("qs-conn-text");

  const syncQuickSettings = () => {
    const dotBg = connDotSrc?.style.background || "#38bdf8";
    const statusText = connTextSrc?.textContent?.trim() || "Mode Mandiri";
    if (miniDot) miniDot.style.background = dotBg;
    if (qsConnDot) qsConnDot.style.background = dotBg;
    if (qsConnText) qsConnText.textContent = statusText;

    const btnLang = document.getElementById("btn-lang-switcher");
    const btnTheme = document.getElementById("btn-theme-switcher");
    const valLang = document.getElementById("qs-val-lang");
    const valTheme = document.getElementById("qs-val-theme");
    const valSound = document.getElementById("qs-val-sound");

    if (valLang && btnLang) valLang.textContent = btnLang.textContent.trim();
    if (valTheme && btnTheme) valTheme.textContent = btnTheme.textContent.trim();
    if (valSound) valSound.textContent = soundEnabled ? "🔊 Aktif" : "🔇 Bisu";
  };

  if (connTextSrc && typeof MutationObserver !== "undefined") {
    const obs = new MutationObserver(syncQuickSettings);
    obs.observe(connTextSrc, { childList: true, characterData: true, subtree: true });
    if (connDotSrc) obs.observe(connDotSrc, { attributes: true, attributeFilter: ["style"] });
  }

  btnOpen.addEventListener("click", () => {
    syncQuickSettings();
    modal.classList.remove("hidden");
  });

  if (btnClose) {
    btnClose.addEventListener("click", () => modal.classList.add("hidden"));
  }
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.classList.add("hidden");
  });

  const bindDelegate = (qsId, targetId, closeAfter = false) => {
    const el = document.getElementById(qsId);
    if (!el) return;
    el.addEventListener("click", () => {
      const target = document.getElementById(targetId);
      if (target) target.click();
      if (closeAfter) {
        modal.classList.add("hidden");
      } else {
        setTimeout(syncQuickSettings, 0);
      }
    });
  };

  bindDelegate("qs-btn-lang", "btn-lang-switcher");
  bindDelegate("qs-btn-theme", "btn-theme-switcher");
  bindDelegate("qs-btn-sound", "btn-sound-toggle");
  bindDelegate("qs-btn-mobile-hub", "btn-open-mobile-hub", true);
  bindDelegate("qs-btn-workshop", "btn-open-workshop", true);

  syncQuickSettings();
})();

// ============================================================================
// SIMULATOR MODE LAYAR HP (DI DESKTOP) & BOTTOM NAV BAR
// ============================================================================
const phoneFrameWrapper = document.getElementById("phone-frame-wrapper");
const btnTogglePhone = document.getElementById("btn-toggle-phone-frame");

btnTogglePhone.addEventListener("click", () => {
  const active = phoneFrameWrapper.classList.toggle("simulated-phone");
  btnTogglePhone.textContent = active ? "🖥️ Layar Penuh" : "📱 Mode Layar HP";
  triggerHaptic(25);
  showToast(
    active
      ? "📱 Mode Pratinjau HP aktif! Begini tampilan PALUNG.IO di smartphone."
      : "🖥️ Kembali ke tampilan layar penuh."
  );
});

function isActiveMultiplayerMatch() {
  return Boolean(
    currentRoom &&
      !isLocalOfflineGame &&
      (currentRoom.state === "PLAYING" || currentRoom.state === "REVEAL") &&
      currentRoom.players &&
      currentRoom.players.filter((p) => !p.isBot).length > 1
  );
}

document.querySelectorAll(".mnav-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (isActiveMultiplayerMatch()) {
      playErrorBuzz();
      showToast("⚠️ Tidak bisa keluar atau buka menu lain saat pertandingan berlangsung!");
      return;
    }
    const action = btn.dataset.action;
    triggerHaptic(25);
    if (action === "home") {
      document.getElementById("btn-home-logo").click();
    } else if (action === "quick") {
      document.getElementById("btn-quick-match").click();
    } else if (action === "daily") {
      document.getElementById("btn-daily-challenge").click();
    } else if (action === "mobilehub") {
      openMobileHubModal();
    } else if (action === "workshop") {
      openWorkshopModal("create");
    }
  });
});

// ============================================================================
// MESIN GAME OFFLINE MANDIRI (ON-DEVICE ENGINE UNTUK APK PLAY STORE)
// ============================================================================
const OPTIONAL_PREFIXES = [
  "gunung ", "sungai ", "danau ", "tari ", "tarian ", "rumah ", "rumah adat ",
  "pulau ", "negara ", "buah ", "ikan ", "kain ", "alat musik ", "pahlawan ",
  "kelenjar ", "laut ", "kota ", "bahasa "
];

function normalizeText(str) {
  if (!str) return "";
  return str
    .toString()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9#+]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripOptionalPrefix(normStr) {
  for (const prefix of OPTIONAL_PREFIXES) {
    if (normStr.startsWith(prefix) && normStr.length > prefix.length + 2) {
      return normStr.slice(prefix.length).trim();
    }
  }
  return normStr;
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const matrix = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

function getTierInfo(score) {
  if (score >= 89) return { id: "LEGENDA", name: "LEGENDA PALUNG", emoji: "🟡", color: "#facc15" };
  if (score >= 65) return { id: "ABISAL", name: "ZONA ABISAL", emoji: "🟣", color: "#c084fc" };
  if (score >= 35) return { id: "KARANG", name: "TERUMBU KARANG", emoji: "🔵", color: "#38bdf8" };
  return { id: "PLANKTON", name: "ZONA PLANKTON", emoji: "🟢", color: "#10b981" };
}

function getLocalCategories() {
  const custom = JSON.parse(localStorage.getItem("palung_custom_cats") || "[]");
  return [...(window.PALUNG_CATEGORIES || []), ...custom];
}

function matchLocalAnswer(category, rawInput) {
  const normInput = normalizeText(rawInput);
  if (!normInput) return null;
  const strippedInput = stripOptionalPrefix(normInput);

  for (const ans of category.answers) {
    const candidates = [ans.name, ...(ans.aliases || [])];
    for (const cand of candidates) {
      const normCand = normalizeText(cand);
      const strippedCand = stripOptionalPrefix(normCand);
      if (
        normInput === normCand ||
        strippedInput === strippedCand ||
        normInput === strippedCand ||
        strippedInput === normCand
      ) {
        return {
          canonicalName: ans.name,
          baseScore: ans.score,
          fact: ans.fact,
          tier: getTierInfo(ans.score)
        };
      }
    }
  }

  let bestMatch = null;
  let bestDist = 99;
  for (const ans of category.answers) {
    const candidates = [ans.name, ...(ans.aliases || [])];
    for (const cand of candidates) {
      const normCand = normalizeText(cand);
      const strippedCand = stripOptionalPrefix(normCand);
      for (const target of [normCand, strippedCand]) {
        if (target.length < 5 || strippedInput.length < 4) continue;
        const maxAllowed = target.length >= 8 ? 2 : 1;
        const dist = levenshtein(strippedInput, target);
        if (dist <= maxAllowed && dist < bestDist) {
          bestDist = dist;
          bestMatch = ans;
        }
      }
    }
  }

  if (bestMatch) {
    return {
      canonicalName: bestMatch.name,
      baseScore: bestMatch.score,
      fact: bestMatch.fact,
      tier: getTierInfo(bestMatch.score)
    };
  }
  return null;
}

function shuffleClientArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function startLocalOfflineMatch({ isDaily = false, pinnedCategories = [] } = {}) {
  clearClientTimers();
  isLocalOfflineGame = true;
  const { name, avatar } = getIdentity();
  const allCats = getLocalCategories();
  let recentIds = [];
  try {
    recentIds = JSON.parse(localStorage.getItem("palung_recent_offline_cats") || "[]");
    if (!Array.isArray(recentIds)) recentIds = [];
  } catch (e) {
    recentIds = [];
  }

  const validPinned = [];
  const pinnedIds = new Set();
  for (const cat of pinnedCategories || []) {
    if (cat && Array.isArray(cat.answers) && cat.answers.length >= 4 && !pinnedIds.has(cat.id)) {
      pinnedIds.add(cat.id);
      validPinned.push(cat);
    }
  }

  const recentSet = new Set(recentIds);
  const remainingPool = allCats.filter((c) => !pinnedIds.has(c.id));
  const localCustomIds = new Set(readLocalCustomCategories().map((c) => c.id));
  const customFresh = shuffleClientArray(remainingPool.filter((c) => localCustomIds.has(c.id) && !recentSet.has(c.id)));
  const otherFresh = shuffleClientArray(remainingPool.filter((c) => !localCustomIds.has(c.id) && !recentSet.has(c.id)));
  const stale = shuffleClientArray(remainingPool.filter((c) => recentSet.has(c.id)));
  const remainingNeeded = Math.max(0, 7 - validPinned.length);
  const selected = [...validPinned, ...[...customFresh, ...otherFresh, ...stale].slice(0, remainingNeeded)];
  try {
    const updated = [...recentIds.filter((id) => !selected.some((c) => c.id === id)), ...selected.map((c) => c.id)].slice(-35);
    localStorage.setItem("palung_recent_offline_cats", JSON.stringify(updated));
  } catch (e) {}

  currentRoom = {
    code: isDaily ? "HARI" : "SOLO",
    hostId: "me",
    isPublic: false,
    isDaily,
    state: "PLAYING",
    settings: {
      roundsTotal: selected.length,
      roundDuration: 25,
      theme: "all",
      collisionRule: !isDaily,
      gameMode: isDaily ? "daily" : "competitive"
    },
    currentRound: 0,
    roundsTotal: selected.length,
    selectedCategories: selected,
    roundSubmissions: {},
    roundHistory: [],
    players: [
      {
        id: "me",
        name,
        avatar,
        color: "#38bdf8",
        isBot: false,
        totalDepth: 0,
        roundDepth: 0,
        readyInRound: false,
        rerollsLeft: 1,
        oxygen: 100,
        sonarPings: 2,
        sonarUsedRound: 0,
        historyTiers: [],
        bestAnswer: null
      },
      {
        id: "bot-1",
        name: "Kapten Budi (Bot)",
        avatar: "🤿",
        color: "#10b981",
        isBot: true,
        style: "safe",
        totalDepth: 0,
        roundDepth: 0,
        readyInRound: false,
        rerollsLeft: 0,
        oxygen: 100,
        sonarPings: 2,
        sonarUsedRound: 0,
        historyTiers: [],
        bestAnswer: null
      },
      {
        id: "bot-2",
        name: "Prof. Nadya (Bot)",
        avatar: "🐙",
        color: "#c084fc",
        isBot: true,
        style: "scholar",
        totalDepth: 0,
        roundDepth: 0,
        readyInRound: false,
        rerollsLeft: 0,
        oxygen: 100,
        sonarPings: 2,
        sonarUsedRound: 0,
        historyTiers: [],
        bestAnswer: null
      },
      {
        id: "bot-3",
        name: "Siska Anti-Mainstream",
        avatar: "🦈",
        color: "#f43f5e",
        isBot: true,
        style: "hipster",
        totalDepth: 0,
        roundDepth: 0,
        readyInRound: false,
        rerollsLeft: 0,
        oxygen: 100,
        sonarPings: 2,
        sonarUsedRound: 0,
        historyTiers: [],
        bestAnswer: null
      }
    ]
  };

  advanceLocalRound();
}

function advanceLocalRound() {
  clearClientTimers();
  currentRoom.currentRound += 1;
  if (currentRoom.currentRound > currentRoom.selectedCategories.length) {
    finishLocalGame();
    return;
  }

  currentRoom.state = "PLAYING";
  currentRoom.roundSubmissions = {};
  currentRoom.players.forEach((p) => {
    p.readyInRound = false;
    p.roundDepth = 0;
  });

  const cat = currentRoom.selectedCategories[currentRoom.currentRound - 1];
  currentRoom.category = {
    id: cat.id,
    title: cat.title,
    theme: cat.theme,
    hint: cat.hint,
    educationalNote: cat.educationalNote,
    totalPossibleAnswers: cat.answers.length
  };

  const deadline = Date.now() + 25000;
  renderGameScreen(currentRoom);
  handleRoundStartUI({
    round: currentRoom.currentRound,
    roundsTotal: currentRoom.roundsTotal,
    deadline,
    serverNow: Date.now(),
    category: currentRoom.category
  });

  // Serangan Tengah Ronde (Panic Bite) di mode Teror Megalodon Offline
  if (currentRoom.settings && currentRoom.settings.gameMode === "puffer") {
    const panicT = setTimeout(() => {
      if (!isLocalOfflineGame || currentRoom.state !== "PLAYING") return;
      const me = currentRoom.players.find((p) => p.id === "me");
      if (typeof oceanWorld !== "undefined") {
        oceanWorld.megalodonPanicStart = performance.now();
      }
      if (me && !currentRoom.roundSubmissions["me"]) {
        me.oxygen = Math.max(0, (me.oxygen || 100) - 10);
        renderGameScreen(currentRoom);
        if (typeof oceanWorld !== "undefined") oceanWorld.shakeUntil = performance.now() + 450;
        triggerHaptic([80, 40, 100]);
        playSonarPing(130, 0.25);
        showToast("🦈 MEGALODON MELINTAS! Belum mengunci jawaban (-10% O₂)");
      } else {
        showToast("🦈 Megalodon melintas! Kapalmu sudah senyap & aman.");
      }
    }, 12500);
    localBotTimeouts.push(panicT);
  }

  // Jadwalkan jawaban 3 AI Bot di dalam HP
  currentRoom.players
    .filter((p) => p.isBot)
    .forEach((bot) => {
      const delay = 3500 + Math.random() * 11000;
      const t = setTimeout(() => {
        if (!isLocalOfflineGame || currentRoom.state !== "PLAYING") return;
        let pool = cat.answers;
        if (bot.style === "safe") pool = cat.answers.filter((a) => a.score <= 58);
        else if (bot.style === "scholar") pool = cat.answers.filter((a) => a.score >= 55);
        else if (bot.style === "hipster") pool = cat.answers.filter((a) => a.score >= 38 && a.score <= 92);
        if (!pool.length) pool = cat.answers;
        const chosen = pool[Math.floor(Math.random() * pool.length)];
        currentRoom.roundSubmissions[bot.id] = {
          rawInput: chosen.name,
          match: {
            canonicalName: chosen.name,
            baseScore: chosen.score,
            fact: chosen.fact,
            tier: getTierInfo(chosen.score)
          }
        };
        bot.readyInRound = true;
        renderGameScreen(currentRoom);
        checkLocalAllReady();
      }, delay);
      localBotTimeouts.push(t);
    });
}

function checkLocalAllReady() {
  if (!isLocalOfflineGame || currentRoom.state !== "PLAYING") return;
  if (currentRoom.players.every((p) => p.readyInRound)) {
    setTimeout(() => {
      if (isLocalOfflineGame && currentRoom.state === "PLAYING") {
        revealLocalRound();
      }
    }, 550);
  }
}

function revealLocalRound() {
  if (!isLocalOfflineGame || currentRoom.state !== "PLAYING") return;
  clearClientTimers();
  currentRoom.state = "REVEAL";
  const cat = currentRoom.selectedCategories[currentRoom.currentRound - 1];

  const counts = {};
  Object.values(currentRoom.roundSubmissions).forEach((s) => {
    if (s && s.match) {
      counts[s.match.canonicalName] = (counts[s.match.canonicalName] || 0) + 1;
    }
  });

  const highTier = Object.entries(currentRoom.roundSubmissions).filter(
    ([, s]) => s && s.match && s.match.baseScore >= 65 && counts[s.match.canonicalName] === 1
  );
  let soleId = null;
  if (highTier.length > 0) {
    highTier.sort((a, b) => b[1].match.baseScore - a[1].match.baseScore);
    soleId = highTier[0][0];
  }

  const results = [];
  let rarestGuessed = null;

  currentRoom.players.forEach((p) => {
    const sub = currentRoom.roundSubmissions[p.id];
    if (!sub || !sub.match) {
      const o0 = p.oxygen;
      p.oxygen = Math.max(0, p.oxygen - 30);
      p.roundDepth = 0;
      p.historyTiers.push("⚫");
      results.push({
        playerId: p.id,
        playerName: p.name,
        playerAvatar: p.avatar,
        playerColor: p.color,
        oxygenDelta: p.oxygen - o0,
        oxygenAfter: p.oxygen,
        answered: false,
        canonicalName: "Kehabisan Oksigen (Tidak Menjawab)",
        baseScore: 0,
        depthGained: 0,
        totalDepth: p.totalDepth,
        tier: { id: "MISSED", name: "KEHABISAN WAKTU", emoji: "⚫", color: "#64748b" },
        isCollision: false,
        isSoleExplorer: false,
        fact: ""
      });
      return;
    }

    const { canonicalName, baseScore, fact, tier } = sub.match;
    const isCollision = currentRoom.settings.collisionRule && counts[canonicalName] > 1;
    const isSoleExplorer = p.id === soleId && !isCollision;

    let depthGained = baseScore * 10;
    if (isCollision) {
      depthGained = Math.round(depthGained * 0.5);
      p.collisionsCount = (p.collisionsCount || 0) + 1;
    }
    if (isSoleExplorer) {
      depthGained += 150;
      p.uniqueBonusCount = (p.uniqueBonusCount || 0) + 1;
    }

    // Sistem Oksigen (sama seperti mode online)
    const suffocating = p.oxygen <= 0;
    if (suffocating) depthGained = Math.round(depthGained * 0.7);
    const o0 = p.oxygen;
    let oxDelta = { PLANKTON: -12, KARANG: -4, ABISAL: 6, LEGENDA: 12 }[tier.id] || 0;
    if (isCollision) oxDelta -= 10;
    p.oxygen = Math.max(0, Math.min(100, p.oxygen + oxDelta));

    p.roundDepth = depthGained;
    p.totalDepth += depthGained;
    p.historyTiers.push(isCollision ? "💥" : tier.emoji);

    if (!p.bestAnswer || depthGained > p.bestAnswer.depthGained) {
      p.bestAnswer = {
        categoryTitle: cat.title,
        answerName: canonicalName,
        depthGained,
        tierEmoji: tier.emoji,
        tierName: tier.name,
        fact
      };
    }

    if (!rarestGuessed || baseScore > rarestGuessed.baseScore) {
      rarestGuessed = { canonicalName, baseScore, fact, tier, finderName: p.name };
    }

    results.push({
      playerId: p.id,
      playerName: p.name,
      playerAvatar: p.avatar,
      playerColor: p.color,
      answered: true,
      canonicalName,
      baseScore,
      depthGained,
      totalDepth: p.totalDepth,
      tier,
      isCollision,
      collisionWithCount: counts[canonicalName],
      isSoleExplorer,
      oxygenDelta: p.oxygen - o0,
      oxygenAfter: p.oxygen,
      suffocating,
      fact
    });
  });

  let pufferEvent = null;
  if (currentRoom.settings && currentRoom.settings.gameMode === "puffer" && results.length >= 2) {
    const noisyCandidates = results
      .filter((r) => !r.answered || r.isCollision || r.baseScore <= 45)
      .sort((a, b) => {
        if (a.answered !== b.answered) return a.answered ? 1 : -1;
        if (a.isCollision !== b.isCollision) return a.isCollision ? -1 : 1;
        return a.baseScore - b.baseScore;
      });
    const victimRes = noisyCandidates[0];
    const victimPlayer = victimRes
      ? currentRoom.players.find((p) => p.id === victimRes.playerId)
      : null;
    if (victimPlayer) {
      victimPlayer.totalDepth = Math.max(0, victimPlayer.totalDepth - 150);
      victimPlayer.oxygen = Math.max(0, victimPlayer.oxygen - 18);
      victimRes.depthGained = Math.max(0, victimRes.depthGained - 150);
      victimRes.totalDepth = victimPlayer.totalDepth;
      victimRes.oxygenAfter = victimPlayer.oxygen;
      victimRes.oxygenDelta -= 18;
      victimRes.pufferExploded = true;
      pufferEvent = {
        victimId: victimPlayer.id,
        victimName: victimPlayer.name,
        victimAvatar: victimPlayer.avatar
      };
    }
  }

  results.sort((a, b) => b.depthGained - a.depthGained);

  const myRes = results.find((r) => r.playerId === "me");
  if (myRes && typeof showOxygenToast === "function") showOxygenToast(myRes);

  const legendaryExamples = [...cat.answers]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((a) => ({
      name: a.name,
      score: a.score,
      depthMeters: a.score * 10,
      fact: a.fact
    }));

  const revealPayload = {
    round: currentRoom.currentRound,
    roundsTotal: currentRoom.roundsTotal,
    categoryTitle: cat.title,
    educationalNote: cat.educationalNote,
    results,
    rarestGuessed,
    pufferEvent,
    legendaryExamples,
    nextRoundInMs: 13000
  };
  currentRoom.roundHistory.push(revealPayload);

  renderGameScreen(currentRoom);
  handleRoundRevealUI(revealPayload);

  const t = setTimeout(() => {
    if (isLocalOfflineGame) advanceLocalRound();
  }, 13000);
  localBotTimeouts.push(t);
}

function finishLocalGame() {
  clearClientTimers();
  currentRoom.state = "GAMEOVER";
  const standings = [...currentRoom.players].sort((a, b) => b.totalDepth - a.totalDepth);
  const today = new Date().toISOString().slice(0, 10);
  handleGameOverUI({
    isDaily: currentRoom.isDaily,
    dateKey: today,
    gameMode: currentRoom.settings.gameMode,
    standings,
    teamTotalDepth: standings.reduce((s, p) => s + p.totalDepth, 0),
    roundHistory: currentRoom.roundHistory
  });
}

// ============================================================================
// LATAR BELAKANG SAMUDRA INTERAKTIF (CANVAS GELEMBUNG & SONAR)
// ============================================================================
const canvas = document.getElementById("ocean-canvas");
const ctx = canvas.getContext("2d");
let bubbles = [];
let sonarRipples = [];

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener("resize", resizeCanvas);
resizeCanvas();

const BIO_COLORS = [
  "125, 211, 252", // sonar cyan
  "52, 211, 153",  // bioluminescent teal
  "167, 139, 250"  // abyssal violet
];

for (let i = 0; i < 48; i++) {
  const isBio = i % 3 === 0;
  bubbles.push({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    r: isBio ? 1.4 + Math.random() * 2.6 : 1.5 + Math.random() * 4.2,
    speed: (isBio ? 0.2 : 0.35) + Math.random() * 0.85,
    alpha: (isBio ? 0.22 : 0.1) + Math.random() * 0.32,
    isBio,
    colorRgb: isBio ? BIO_COLORS[i % BIO_COLORS.length] : "125, 211, 252",
    phase: Math.random() * Math.PI * 2
  });
}

function triggerSonarRipple(color = "rgba(56, 189, 248, 0.45)") {
  sonarRipples.push({
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
    r: 20,
    maxR: Math.max(window.innerWidth, window.innerHeight) * 0.65,
    alpha: 0.5,
    color
  });
}

function drawAbyssalSilhouetteLayer(t, baseYRatio, amp, freq, fillStyle) {
  const w = canvas.width;
  const h = canvas.height;
  const baseY = h * baseYRatio;
  if (isPixelTheme()) {
    const cell = 8;
    ctx.fillStyle = fillStyle;
    for (let x = 0; x < w; x += cell) {
      const rawY =
        baseY +
        Math.sin(x * freq + t) * amp +
        Math.cos(x * freq * 0.55 - t * 0.7) * (amp * 0.55);
      const py = Math.floor(rawY / cell) * cell;
      ctx.fillRect(x, py, cell, h - py);
    }
    return;
  }
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, baseY);
  const step = Math.max(24, Math.floor(w / 24));
  for (let x = 0; x <= w + step; x += step) {
    const y =
      baseY +
      Math.sin(x * freq + t) * amp +
      Math.cos(x * freq * 0.55 - t * 0.7) * (amp * 0.55);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
}

const SCENE_PALETTES = {
  modern: { poster: ["#0369a1", "#081c3a", "#020617"], sky: ["#14355c", "#1d4e7d", "#29699e"], sea1: ["#0a3b4e", "#062133", "#020c14"], sea2: ["#062030", "#03121e", "#01070d"], wave: "#0b465c", accent: "#22d3ee", accent2: "#fbbf24", snow: "rgba(34, 211, 238, 0.35)", ruler: "rgba(34, 211, 238, 0.28)", rulerMajor: "rgba(251, 191, 36, 0.78)" },
  abyss: { poster: ["#4c1d95", "#0b1736", "#01030c"], sky: ["#0e1a42", "#1e2e6b", "#3d2682"], sea1: ["#0b2a5e", "#071a45", "#02061a"], sea2: ["#061436", "#030a22", "#010310"], wave: "#1b3f8a", accent: "#22d3ee", accent2: "#e879f9", snow: "rgba(232, 121, 249, 0.45)", ruler: "rgba(34, 211, 238, 0.35)", rulerMajor: "rgba(232, 121, 249, 0.85)" },
  coral: { poster: ["#ff7a59", "#07566a", "#021d26"], sky: ["#8c415d", "#e36d4f", "#ffbe78"], sea1: ["#0f8296", "#066478", "#032f3c"], sea2: ["#064a5c", "#032f3c", "#011a22"], wave: "#14a3a8", accent: "#ff7a59", accent2: "#ffd166", snow: "rgba(255, 209, 102, 0.45)", ruler: "rgba(255, 122, 89, 0.4)", rulerMajor: "rgba(255, 209, 102, 0.9)" },
  gold: { poster: ["#8a6a14", "#0a1224", "#030509"], sky: ["#142040", "#263357", "#594b2a"], sea1: ["#0e1d3a", "#09132a", "#030611"], sea2: ["#080f21", "#040813", "#010208"], wave: "#1c2d52", accent: "#bae6fd", accent2: "#f5c542", snow: "rgba(245, 197, 66, 0.4)", ruler: "rgba(245, 197, 66, 0.28)", rulerMajor: "rgba(245, 197, 66, 0.9)" }
};
function getScenePalette() {
  return SCENE_PALETTES[activeVisualTheme] || SCENE_PALETTES.modern;
}
function drawPalungKrillionTextureScene(targetCtx, W, H, camD, now, pxPerMeter, surfaceBaseY) {
  targetCtx.save();
  const baseY = surfaceBaseY || Math.round(H * 0.27);
  const surfaceY = baseY - camD * pxPerMeter;
  const waterTopY = Math.max(0, surfaceY);

  // 1. Langit cerah berkabut + Matahari Pixel Besar + Awan Pixel Berundak (gaya Krillion kuat)
  if (waterTopY > 0) {
    const skyGrad = targetCtx.createLinearGradient(0, 0, 0, Math.max(40, waterTopY + 10));
    skyGrad.addColorStop(0, "#7eb3cc");
    skyGrad.addColorStop(0.5, "#bedce9");
    skyGrad.addColorStop(1, "#eaf5f9");
    targetCtx.fillStyle = skyGrad;
    targetCtx.fillRect(0, 0, W, waterTopY + 12);

    // Matahari pixel besar & aura hangat di kanan atas
    const sunX = Math.round(W * 0.84);
    const sunY = Math.round(Math.min(waterTopY * 0.26, 36));
    const sunGlow = targetCtx.createRadialGradient(sunX, sunY, 14, sunX, sunY, 150);
    sunGlow.addColorStop(0, "rgba(254, 226, 128, 0.88)");
    sunGlow.addColorStop(0.4, "rgba(253, 224, 130, 0.38)");
    sunGlow.addColorStop(1, "rgba(253, 224, 130, 0)");
    targetCtx.fillStyle = sunGlow;
    targetCtx.fillRect(sunX - 155, 0, 310, Math.min(waterTopY, 210));

    const sp = 7;
    targetCtx.fillStyle = "#fde082";
    [
      [-3, -5, 6, 1], [-4, -4, 8, 1], [-5, -3, 10, 6], [-4, 3, 8, 1], [-3, 4, 6, 1]
    ].forEach(([gx, gy, gw, gh]) => {
      const sy = sunY + gy * sp;
      if (sy + gh * sp < waterTopY) {
        targetCtx.fillRect(sunX + gx * sp, sy, gw * sp, gh * sp);
      }
    });

    // Awan pixel besar berlapis khas Krillion
    const drawPixelCloud = (cx, cy, scale) => {
      if (cy > waterTopY - 6) return;
      const u = Math.max(6, Math.round(8 * scale));
      // Bayangan biru-abu bawah awan
      targetCtx.fillStyle = "rgba(164, 198, 216, 0.85)";
      targetCtx.fillRect(cx - 8 * u, cy + u, 17 * u, u);
      targetCtx.fillRect(cx - 6 * u, cy, 14 * u, u);
      // Badan awan putih solid
      targetCtx.fillStyle = "rgba(255, 255, 255, 0.96)";
      targetCtx.fillRect(cx - 7 * u, cy, 15 * u, u);
      targetCtx.fillRect(cx - 6 * u, cy - u, 12 * u, u);
      targetCtx.fillRect(cx - 4 * u, cy - 2 * u, 8 * u, u);
      targetCtx.fillRect(cx - 2 * u, cy - 3 * u, 4 * u, u);
    };
    const drift = (now * 0.0045) % (W + 320);
    drawPixelCloud(Math.round(((W * 0.24 + drift * 0.5) % (W + 300)) - 150), Math.round(waterTopY * 0.26), 1.35);
    drawPixelCloud(Math.round(((W * 0.62 + drift * 0.35) % (W + 300)) - 150), Math.round(waterTopY * 0.2), 1.15);
    drawPixelCloud(Math.round(((W * 0.92 + drift * 0.45) % (W + 300)) - 150), Math.round(waterTopY * 0.66), 1.05);
    drawPixelCloud(Math.round(((W * 0.06 + drift * 0.3) % (W + 300)) - 150), Math.round(waterTopY * 0.68), 0.9);
  }

  // 2. Laut dalam kontras tinggi khas Krillion (biru baja -> drop cepat ke palung hitam pekat)
  const depthNorm = Math.min(1, camD / 1400);
  const oceanGrad = targetCtx.createLinearGradient(0, waterTopY, 0, H);
  if (depthNorm < 0.3) {
    oceanGrad.addColorStop(0, "#1c5686");
    oceanGrad.addColorStop(0.14, "#133f66");
    oceanGrad.addColorStop(0.28, "#051022");
    oceanGrad.addColorStop(1, "#020610");
  } else {
    oceanGrad.addColorStop(0, "#09213a");
    oceanGrad.addColorStop(0.35, "#030b18");
    oceanGrad.addColorStop(1, "#01040b");
  }
  targetCtx.fillStyle = oceanGrad;
  targetCtx.fillRect(0, waterTopY, W, H - waterTopY);

  // 3. Ombak halus permukaan + riak air horizontal + Kapal siluet pixel & bendera koral
  if (surfaceY > -60 && surfaceY < H + 40) {
    targetCtx.fillStyle = "#1b5584";
    targetCtx.beginPath();
    targetCtx.moveTo(0, surfaceY + 28);
    for (let x = 0; x <= W + 24; x += 24) {
      const wy = surfaceY + Math.sin(x * 0.011 + now * 0.0014) * 4 + Math.cos(x * 0.022 - now * 0.0009) * 1.6;
      targetCtx.lineTo(x, wy);
    }
    targetCtx.lineTo(W, surfaceY + 38);
    targetCtx.lineTo(0, surfaceY + 38);
    targetCtx.closePath();
    targetCtx.fill();

    // Garis kilau air horizontal halus tepat di bawah permukaan
    targetCtx.fillStyle = "rgba(186, 230, 253, 0.16)";
    for (let wi = 0; wi < 6; wi++) {
      const wy = Math.round(surfaceY + 12 + wi * 7);
      const wx = Math.round(((wi * 190 + now * 0.012 * (wi % 2 === 0 ? 1 : -1)) % (W + 120) + W + 120) % (W + 120) - 60);
      targetCtx.fillRect(wx, wy, 56 + (wi % 3) * 24, 2);
    }

    // Kapal pixel siluet lebih besar & tegas ala Krillion
    const boatX = Math.round(W * 0.28);
    const boatY = surfaceY + Math.sin(boatX * 0.011 + now * 0.0014) * 4 - 1;
    const p = 4;
    const bx = Math.round(boatX / p) * p;
    const by = Math.round(boatY / p) * p;
    targetCtx.fillStyle = "#081220";
    targetCtx.fillRect(bx - 7 * p, by - 2 * p, 14 * p, 2 * p);
    targetCtx.fillRect(bx - 6 * p, by, 12 * p, p);
    targetCtx.fillRect(bx + 7 * p, by - 3 * p, 2 * p, p);
    targetCtx.fillRect(bx - 2 * p, by - 5 * p, 5 * p, 3 * p);
    targetCtx.fillRect(bx, by - 6 * p, 2 * p, p);
    targetCtx.fillStyle = "#94a3b8";
    targetCtx.fillRect(bx - p, by - 4 * p, p, p);
    targetCtx.fillRect(bx + p, by - 4 * p, p, p);
    targetCtx.fillStyle = "#081220";
    targetCtx.fillRect(bx - 2 * p, by - 11 * p, p, 6 * p);
    const wave = Math.sin(now * 0.005) > 0 ? 0 : 1;
    targetCtx.fillStyle = "#f43f5e";
    targetCtx.fillRect(bx - 6 * p, by - 11 * p + wave, 4 * p, 2 * p);
    targetCtx.fillRect(bx - 5 * p, by - 10 * p, 3 * p, p);
  }

  // 4. Tekstur scanline CRT ditangani tajam oleh CSS layer (tepat di atas canvas, di bawah tombol & HUD)
  targetCtx.restore();
}

function drawPalungSignatureScene(targetCtx, W, H, camD, now, pxPerMeter, surfaceBaseY) {
  if (activeVisualTheme === "modern") {
    drawPalungKrillionTextureScene(targetCtx, W, H, camD, now, pxPerMeter, surfaceBaseY);
    return;
  }
  targetCtx.save();
  const P = getScenePalette();

  const surfaceY = surfaceBaseY - camD * pxPerMeter;
  const waterTopY = Math.max(0, surfaceY);

  // 1. Langit senja tropis khas Palung.io + siluet pulau karang jauh
  if (waterTopY > 0) {
    const skyGrad = targetCtx.createLinearGradient(0, 0, 0, Math.max(40, waterTopY + 12));
    skyGrad.addColorStop(0, P.sky[0]);
    skyGrad.addColorStop(0.65, P.sky[1]);
    skyGrad.addColorStop(1, P.sky[2]);
    targetCtx.fillStyle = skyGrad;
    targetCtx.fillRect(0, 0, W, waterTopY + 14);

    // Siluet pulau karang Nusantara di cakrawala
    targetCtx.fillStyle = "rgba(8, 22, 40, 0.55)";
    targetCtx.beginPath();
    targetCtx.moveTo(0, waterTopY + 4);
    targetCtx.lineTo(W * 0.12, waterTopY - 14);
    targetCtx.lineTo(W * 0.24, waterTopY - 4);
    targetCtx.lineTo(W * 0.36, waterTopY + 4);
    targetCtx.moveTo(W * 0.68, waterTopY + 4);
    targetCtx.lineTo(W * 0.8, waterTopY - 18);
    targetCtx.lineTo(W * 0.92, waterTopY - 6);
    targetCtx.lineTo(W, waterTopY + 4);
    targetCtx.fill();
  }

  // 2. Laut zamrud-abyssal khas Palung.io
  const depthNorm = Math.min(1, camD / 1600);
  const oceanGrad = targetCtx.createLinearGradient(0, waterTopY, 0, H);
  if (depthNorm < 0.35) {
    oceanGrad.addColorStop(0, P.sea1[0]);
    oceanGrad.addColorStop(0.55, P.sea1[1]);
    oceanGrad.addColorStop(1, P.sea1[2]);
  } else {
    oceanGrad.addColorStop(0, P.sea2[0]);
    oceanGrad.addColorStop(0.55, P.sea2[1]);
    oceanGrad.addColorStop(1, P.sea2[2]);
  }
  targetCtx.fillStyle = oceanGrad;
  targetCtx.fillRect(0, waterTopY, W, H - waterTopY);

  // 3. Ombak permukaan + Kapal Riset Kuning-Cyan Palung.io
  if (surfaceY > -60 && surfaceY < H + 40) {
    targetCtx.fillStyle = P.wave;
    targetCtx.beginPath();
    targetCtx.moveTo(0, surfaceY + 26);
    for (let x = 0; x <= W + 24; x += 24) {
      const wy = surfaceY + Math.sin(x * 0.011 + now * 0.0015) * 4 + Math.cos(x * 0.022 - now * 0.001) * 1.8;
      targetCtx.lineTo(x, wy);
    }
    targetCtx.lineTo(W, surfaceY + 34);
    targetCtx.lineTo(0, surfaceY + 34);
    targetCtx.closePath();
    targetCtx.fill();

    // Kapal riset Palung.io (lambung gelap + aksen emas & lampu sonar cyan)
    const boatX = Math.round(W * 0.25);
    const boatY = surfaceY + Math.sin(boatX * 0.011 + now * 0.0015) * 4 - 1;
    targetCtx.fillStyle = "#091828";
    targetCtx.fillRect(boatX - 30, boatY - 8, 60, 10);
    targetCtx.fillRect(boatX - 10, boatY - 20, 22, 12);
    // Garis aksen emas WeRavens/Palung
    targetCtx.fillStyle = P.accent2;
    targetCtx.fillRect(boatX - 28, boatY - 5, 56, 2);
    // Lampu suar cyan di atas kabin
    targetCtx.fillStyle = P.accent;
    targetCtx.fillRect(boatX - 1, boatY - 24, 4, 4);
  }

  // 4. Partikel marine snow 1x1px melayang acak pelan
  for (let i = 0; i < 12; i++) {
    const baseX = (Math.sin(i * 47.13) * 0.5 + 0.5) * W;
    const baseY = (((i * 83 + camD * 0.65) % H) + H) % H;
    const px = Math.round((baseX + Math.sin(now * 0.00028 + i * 2.1) * 14 + W) % W);
    const py = Math.round((baseY + Math.cos(now * 0.00024 + i * 1.7) * 12 + H) % H);
    if (py > waterTopY + 8) {
      targetCtx.fillStyle = i % 3 === 0 ? P.snow : "rgba(226, 232, 240, 0.24)";
      targetCtx.fillRect(px, py, 1, 1);
    }
  }

  // 5. Penggaris Kedalaman Vertikal Cyan-Amber di Sisi Kanan
  const rulerX = W - 24;
  targetCtx.strokeStyle = P.ruler;
  targetCtx.lineWidth = 1;
  targetCtx.beginPath();
  targetCtx.moveTo(rulerX, waterTopY);
  targetCtx.lineTo(rulerX, H - 18);
  targetCtx.stroke();

  targetCtx.font = "600 10px Outfit, Consolas, monospace";
  targetCtx.textAlign = "right";
  const startM = Math.max(0, Math.floor((camD - 180) / 20) * 20);
  const endM = startM + 600;
  for (let m = startM; m <= endM; m += 20) {
    const ty = surfaceY + m * pxPerMeter;
    if (ty < waterTopY - 2 || ty > H - 22) continue;
    const isMajor = m % 100 === 0;
    targetCtx.fillStyle = isMajor ? P.rulerMajor : P.ruler;
    targetCtx.fillRect(rulerX - (isMajor ? 8 : 4), Math.round(ty), isMajor ? 8 : 4, 1);
    if (isMajor) {
      targetCtx.fillText(m === 0 ? "0m" : `-${m}m`, rulerX - 11, Math.round(ty) + 3);
    }
  }

  targetCtx.restore();
}

function drawKrilionOceanScene(targetCtx, W, H, camD, now, pxPerMeter, surfaceBaseY) {
  targetCtx.save();
  targetCtx.imageSmoothingEnabled = false;

  const surfaceY = surfaceBaseY - camD * pxPerMeter;
  const waterTopY = Math.max(0, surfaceY);

  // 1. Langit kabut perak-cyan (terlihat saat dekat permukaan)
  if (waterTopY > 0) {
    const skyGrad = targetCtx.createLinearGradient(0, 0, 0, Math.max(40, waterTopY + 12));
    skyGrad.addColorStop(0, "#edf3f6");
    skyGrad.addColorStop(0.65, "#d8e6ed");
    skyGrad.addColorStop(1, "#bdd2de");
    targetCtx.fillStyle = skyGrad;
    targetCtx.fillRect(0, 0, W, waterTopY + 14);
  }

  // 2. Lautan biru gelap bertingkat ke palung abyssal
  const depthNorm = Math.min(1, camD / 1600);
  const oceanGrad = targetCtx.createLinearGradient(0, waterTopY, 0, H);
  if (depthNorm < 0.35) {
    oceanGrad.addColorStop(0, "#103b60");
    oceanGrad.addColorStop(0.55, "#092540");
    oceanGrad.addColorStop(1, "#030c18");
  } else {
    oceanGrad.addColorStop(0, "#082038");
    oceanGrad.addColorStop(0.55, "#051426");
    oceanGrad.addColorStop(1, "#020812");
  }
  targetCtx.fillStyle = oceanGrad;
  targetCtx.fillRect(0, waterTopY, W, H - waterTopY);

  // 3. Ombak permukaan + Kapal pukat pixel + Bendera merah koral
  if (surfaceY > -60 && surfaceY < H + 40) {
    targetCtx.fillStyle = "#0f385a";
    targetCtx.beginPath();
    targetCtx.moveTo(0, surfaceY + 26);
    for (let x = 0; x <= W + 24; x += 24) {
      const wy = surfaceY + Math.sin(x * 0.012 + now * 0.0016) * 4.5 + Math.cos(x * 0.025 - now * 0.001) * 2;
      targetCtx.lineTo(x, wy);
    }
    targetCtx.lineTo(W, surfaceY + 34);
    targetCtx.lineTo(0, surfaceY + 34);
    targetCtx.closePath();
    targetCtx.fill();

    // Kapal pixel-art di sebelah kiri
    const boatX = Math.round(W * 0.24);
    const boatWaveY = surfaceY + Math.sin(boatX * 0.012 + now * 0.0016) * 4.5 - 2;
    const p = 4; // ukuran piksel
    const bx = Math.round(boatX / p) * p;
    const by = Math.round(boatWaveY / p) * p;

    targetCtx.fillStyle = "#0a1524";
    // Lambung kapal
    targetCtx.fillRect(bx - 6 * p, by - 2 * p, 14 * p, 2 * p);
    targetCtx.fillRect(bx - 5 * p, by, 11 * p, p);
    targetCtx.fillRect(bx + 7 * p, by - 3 * p, 2 * p, p); // haluan naik
    // Kabin
    targetCtx.fillRect(bx - 2 * p, by - 5 * p, 5 * p, 3 * p);
    targetCtx.fillRect(bx, by - 7 * p, 2 * p, 2 * p);
    // Tiang & Bendera merah koral berkibar
    targetCtx.fillRect(bx - 2 * p, by - 10 * p, p, 5 * p);
    const flagWave = Math.sin(now * 0.006) > 0 ? 0 : 1;
    targetCtx.fillStyle = "#f43f5e";
    targetCtx.fillRect(bx - 6 * p, by - 10 * p + flagWave, 4 * p, 2 * p);
    targetCtx.fillRect(bx - 5 * p, by - 9 * p, 3 * p, p);
  }

  // 4. Sinar matahari diagonal halus dari permukaan
  if (camD < 900) {
    const rayAlpha = Math.max(0, (1 - camD / 900) * 0.055);
    targetCtx.fillStyle = `rgba(186, 230, 253, ${rayAlpha})`;
    for (let i = 0; i < 4; i++) {
      const rx = W * (0.22 + i * 0.17) + Math.sin(now * 0.0005 + i) * 10;
      targetCtx.beginPath();
      targetCtx.moveTo(rx - 18, waterTopY);
      targetCtx.lineTo(rx + 26, waterTopY);
      targetCtx.lineTo(rx + 95, H);
      targetCtx.lineTo(rx + 22, H);
      targetCtx.closePath();
      targetCtx.fill();
    }
  }

  // 5. Partikel marine snow kecil & melayang acak pelan (ala Krilion)
  for (let i = 0; i < 14; i++) {
    const baseX = ((Math.sin(i * 47.13) * 0.5 + 0.5) * W);
    const baseY = (((i * 83 + camD * 0.65) % H) + H) % H;
    const px = Math.round((baseX + Math.sin(now * 0.00028 + i * 2.1) * 14 + W) % W);
    const py = Math.round((baseY + Math.cos(now * 0.00024 + i * 1.7) * 12 + H) % H);
    if (py > waterTopY + 8) {
      targetCtx.fillStyle = `rgba(226, 232, 240, ${0.18 + (i % 4) * 0.07})`;
      targetCtx.fillRect(px, py, 1, 1);
    }
  }

  // 6. Ikan siluet gelap kecil berenang santai (hemat)
  targetCtx.fillStyle = "rgba(5, 14, 28, 0.78)";
  for (let f = 0; f < 4; f++) {
    const dir = f % 2 === 0 ? 1 : -1;
    const fx = ((((f * 197 + now * 0.018 * dir) % (W + 80)) + (W + 80)) % (W + 80)) - 40;
    const fy = waterTopY + 55 + ((f * 73 - camD * 0.55) % Math.max(180, H - waterTopY - 90) + Math.max(180, H - waterTopY - 90)) % Math.max(180, H - waterTopY - 90);
    if (fy > waterTopY + 20 && fy < H - 40) {
      const rx = Math.round(fx / 2) * 2;
      const ry = Math.round(fy / 2) * 2;
      targetCtx.fillRect(rx, ry, 10, 4);
      targetCtx.fillRect(rx + (dir > 0 ? -4 : 10), ry - 2, 4, 2);
      targetCtx.fillRect(rx + (dir > 0 ? -4 : 10), ry + 4, 4, 2);
    }
  }

  // 7. Krill bioluminescent merah menyala (ikon khas Krilion!)
  const krillX = Math.round(W * 0.14 + Math.sin(now * 0.0013) * 14);
  const krillY = Math.round(Math.max(waterTopY + 90, H * 0.72 + Math.cos(now * 0.0017) * 10));
  if (krillY < H - 36) {
    const glow = targetCtx.createRadialGradient(krillX, krillY, 1, krillX, krillY, 18);
    glow.addColorStop(0, "rgba(255, 46, 85, 0.55)");
    glow.addColorStop(1, "rgba(255, 46, 85, 0)");
    targetCtx.fillStyle = glow;
    targetCtx.beginPath();
    targetCtx.arc(krillX, krillY, 18, 0, Math.PI * 2);
    targetCtx.fill();

    targetCtx.fillStyle = "#ff3b63";
    targetCtx.fillRect(krillX - 4, krillY - 4, 6, 4);
    targetCtx.fillRect(krillX - 2, krillY, 6, 4);
    targetCtx.fillRect(krillX, krillY + 4, 4, 2);
    targetCtx.fillStyle = "#ff9ebb";
    targetCtx.fillRect(krillX - 6, krillY - 6, 4, 2);
  }

  // 8. Penggaris Kedalaman Vertikal di Sisi Kanan (0m, -100m, -200m...)
  const rulerX = W - 24;
  targetCtx.strokeStyle = "rgba(203, 213, 225, 0.35)";
  targetCtx.lineWidth = 1;
  targetCtx.beginPath();
  targetCtx.moveTo(rulerX, waterTopY);
  targetCtx.lineTo(rulerX, H - 18);
  targetCtx.stroke();

  targetCtx.font = "600 10px 'JetBrains Mono', Consolas, monospace";
  targetCtx.fillStyle = "rgba(226, 232, 240, 0.65)";
  targetCtx.textAlign = "right";
  const startM = Math.max(0, Math.floor((camD - 180) / 20) * 20);
  const endM = startM + 600;
  for (let m = startM; m <= endM; m += 20) {
    const ty = surfaceY + m * pxPerMeter;
    if (ty < waterTopY - 2 || ty > H - 22) continue;
    const isMajor = m % 100 === 0;
    targetCtx.fillStyle = isMajor ? "rgba(226, 232, 240, 0.65)" : "rgba(203, 213, 225, 0.32)";
    targetCtx.fillRect(rulerX - (isMajor ? 8 : 4), Math.round(ty), isMajor ? 8 : 4, 1);
    if (isMajor) {
      targetCtx.fillText(m === 0 ? "0m" : `-${m}m`, rulerX - 11, Math.round(ty) + 3);
    }
  }

  targetCtx.restore();
}

function getHomeSurfaceBaseY(canvasH) {
  const hero = document.querySelector("#screen-home.active .home-hero-compact");
  const card = document.querySelector("#screen-home.active .home-col-main .glass-card");
  if (hero && card) {
    const hRect = hero.getBoundingClientRect();
    const cRect = card.getBoundingClientRect();
    if (cRect.top > hRect.bottom + 36) {
      // Letakkan garis air + lambung kapal + ombak biru utuh tepat di atas kartu Nama Kapten
      return Math.round(Math.max(hRect.bottom + 48, cRect.top - 28));
    }
  }
  return Math.round(canvasH * 0.27);
}

let oceanTick = 0;
function animateOcean() {
  if (window.Perf && window.Perf.skipFrame(performance.now(), "home")) {
    requestAnimationFrame(animateOcean);
    return;
  }
  if (screens.game && screens.game.classList.contains("active")) {
    requestAnimationFrame(animateOcean);
    return;
  }
  const homeSurfY = getHomeSurfaceBaseY(canvas.height);
  if (isPalungSignatureTheme()) {
    drawPalungSignatureScene(ctx, canvas.width, canvas.height, 0, performance.now(), 1.65, homeSurfY);
    requestAnimationFrame(animateOcean);
    return;
  }
  if (isKrilionTheme()) {
    drawKrilionOceanScene(ctx, canvas.width, canvas.height, 0, performance.now(), 1.65, homeSurfY);
    requestAnimationFrame(animateOcean);
    return;
  }
  oceanTick += 0.012;
  const isPixel = isPixelTheme();
  const isFlat = isFlatTheme();
  ctx.imageSmoothingEnabled = !isPixel;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (isFlat) {
    // Minimalis Flat Clean: gelembung sederhana tanpa halo & siluet ringan
    drawAbyssalSilhouetteLayer(oceanTick * 0.4, 0.84, 14, 0.0045, "rgba(7, 24, 48, 0.45)");
    bubbles.forEach((b) => {
      b.y -= b.speed * 0.85;
      b.x += Math.sin(b.y * 0.02 + b.phase) * 0.25;
      if (b.y < -10) {
        b.y = canvas.height + 10;
        b.x = Math.random() * canvas.width;
      }
      ctx.beginPath();
      ctx.arc(b.x, b.y, Math.max(1.5, b.r * 0.9), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(125, 211, 252, ${Math.min(0.28, b.alpha * 0.75)})`;
      ctx.fill();
    });
    for (let i = sonarRipples.length - 1; i >= 0; i--) {
      const rp = sonarRipples[i];
      rp.r += 9;
      rp.alpha *= 0.96;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.strokeStyle = rp.color.replace(/[\d.]+\)$/g, `${rp.alpha})`);
      ctx.lineWidth = 2;
      ctx.stroke();
      if (rp.r >= rp.maxR || rp.alpha < 0.02) sonarRipples.splice(i, 1);
    }
    requestAnimationFrame(animateOcean);
    return;
  }

  const cx = Math.round(canvas.width / 2);
  const cy = Math.round(canvas.height * 0.46);
  const maxRadar = Math.min(canvas.width, canvas.height) * 0.42;

  if (isPixel) {
    ctx.save();
    ctx.fillStyle = "rgba(56, 189, 248, 0.08)";
    for (let ring = 1; ring <= 3; ring++) {
      const rad = (maxRadar * ring) / 3;
      const steps = 40 + ring * 16;
      for (let s = 0; s < steps; s++) {
        const ang = (s / steps) * Math.PI * 2;
        const px = Math.round((cx + Math.cos(ang) * rad) / 3) * 3;
        const py = Math.round((cy + Math.sin(ang) * rad) / 3) * 3;
        ctx.fillRect(px, py, 3, 3);
      }
    }
    ctx.restore();

    drawAbyssalSilhouetteLayer(oceanTick * 0.6, 0.78, 22, 0.0045, "rgba(7, 24, 48, 0.52)");
    drawAbyssalSilhouetteLayer(oceanTick * 0.9 + 1.4, 0.86, 18, 0.006, "rgba(3, 13, 29, 0.78)");

    bubbles.forEach((b) => {
      b.y -= b.speed;
      b.x += Math.sin(b.y * 0.02 + b.phase) * 0.35;
      if (b.y < -10) {
        b.y = canvas.height + 10;
        b.x = Math.random() * canvas.width;
      }
      const pulse = b.isBio ? 0.65 + 0.35 * Math.sin(oceanTick * 3 + b.phase) : 1;
      const size = Math.max(3, Math.round((b.r * 2) / 2) * 2);
      const px = Math.round(b.x / 2) * 2;
      const py = Math.round(b.y / 2) * 2;
      if (b.isBio) {
        ctx.fillStyle = `rgba(${b.colorRgb}, ${b.alpha * 0.25 * pulse})`;
        ctx.fillRect(px - 2, py - 2, size + 4, size + 4);
      }
      ctx.fillStyle = `rgba(${b.colorRgb}, ${b.alpha * pulse})`;
      ctx.fillRect(px, py, size, size);
      if (size >= 6) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.65, b.alpha * 1.4)})`;
        ctx.fillRect(px, py, 2, 2);
      }
    });

    for (let i = sonarRipples.length - 1; i >= 0; i--) {
      const rp = sonarRipples[i];
      rp.r += 9;
      rp.alpha *= 0.96;
      ctx.fillStyle = rp.color.replace(/[\d.]+\)$/g, `${rp.alpha})`);
      const steps = 48;
      for (let s = 0; s < steps; s++) {
        const ang = (s / steps) * Math.PI * 2;
        const rx = Math.round((rp.x + Math.cos(ang) * rp.r) / 3) * 3;
        const ry = Math.round((rp.y + Math.sin(ang) * rp.r) / 3) * 3;
        ctx.fillRect(rx, ry, 3, 3);
      }
      if (rp.r >= rp.maxR || rp.alpha < 0.02) sonarRipples.splice(i, 1);
    }
    requestAnimationFrame(animateOcean);
    return;
  }

  // Modern Bioluminescent
  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.045)";
  ctx.lineWidth = 1;
  for (let ring = 1; ring <= 3; ring++) {
    ctx.beginPath();
    ctx.arc(cx, cy, (maxRadar * ring) / 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  drawAbyssalSilhouetteLayer(oceanTick * 0.6, 0.78, 22, 0.0045, "rgba(7, 24, 48, 0.42)");
  drawAbyssalSilhouetteLayer(oceanTick * 0.9 + 1.4, 0.86, 18, 0.006, "rgba(3, 13, 29, 0.68)");

  bubbles.forEach((b) => {
    b.y -= b.speed;
    b.x += Math.sin(b.y * 0.02 + b.phase) * 0.35;
    if (b.y < -10) {
      b.y = canvas.height + 10;
      b.x = Math.random() * canvas.width;
    }
    const pulse = b.isBio ? 0.65 + 0.35 * Math.sin(oceanTick * 3 + b.phase) : 1;
    if (b.isBio) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 2.4, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${b.colorRgb}, ${b.alpha * 0.22 * pulse})`;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${b.colorRgb}, ${b.alpha * pulse})`;
    ctx.fill();
  });

  for (let i = sonarRipples.length - 1; i >= 0; i--) {
    const rp = sonarRipples[i];
    rp.r += 9;
    rp.alpha *= 0.96;
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
    ctx.strokeStyle = rp.color.replace(/[\d.]+\)$/g, `${rp.alpha})`);
    ctx.lineWidth = 2.5;
    ctx.stroke();
    if (rp.r >= rp.maxR || rp.alpha < 0.02) sonarRipples.splice(i, 1);
  }

  requestAnimationFrame(animateOcean);
}
animateOcean();

// ============================================================================
// FETCH INFO AWAL, DETEKSI IP WI-FI LOKAL, & QR CODE RENDERER
// ============================================================================
async function loadHomeInfo() {
  const localCats = getLocalCategories();
  const localAnsCount = localCats.reduce((s, c) => s + c.answers.length, 0);
  document.getElementById("stat-total-categories").textContent = localCats.length;
  document.getElementById("stat-total-answers").textContent = `${localAnsCount}+`;

  try {
    const res = await fetch(`${apiBaseUrl}/api/info`);
    const data = await res.json();

    document.getElementById("stat-total-categories").textContent = data.totalCategories;
    document.getElementById("stat-total-answers").textContent = `${data.totalAnswers}+`;
    document.getElementById("badge-today-date").textContent = `#${data.todayKey}`;
    const isLocalHost =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      isCapacitorNative;
    if (isLocalHost && data.lanUrl) {
      lanBaseUrl = data.lanUrl;
    } else if (!isLocalHost) {
      lanBaseUrl = window.location.origin;
    }
    document.getElementById("lan-url-display").textContent = lanBaseUrl;

    const lbContainer = document.getElementById("daily-leaderboard-list");
    if (!data.dailyLeaderboard || data.dailyLeaderboard.length === 0) {
      lbContainer.innerHTML = `<div class="empty-state">Belum ada penyelaman hari ini. Klik <strong>Tantangan Harian</strong> dan jadilah juara pertama hari ini!</div>`;
    } else {
      lbContainer.innerHTML = data.dailyLeaderboard
        .map(
          (item, idx) => `
          <div class="lb-item">
            <div class="lb-left">
              <span class="lb-rank">#${idx + 1}</span>
              <span>${item.avatar || "🤿"}</span>
              <div>
                <strong>${escapeHtml(item.name)}</strong>
                <div style="font-size:0.7rem;color:#94a3b8;">${item.tiers || ""}</div>
              </div>
            </div>
            <span class="lb-depth">${formatMeters(item.totalDepth)}</span>
          </div>
        `
        )
        .join("");
    }

    const prContainer = document.getElementById("public-rooms-list");
    if (!data.publicRooms || data.publicRooms.length === 0) {
      prContainer.innerHTML = `<div class="empty-state">${I18N_UI[activeLang].roomsEmpty}</div>`;
    } else {
      prContainer.innerHTML = data.publicRooms
        .map((r) => {
          const maxP = r.maxPlayers || 8;
          const isFull = r.playerCount >= maxP;
          return `
          <div class="lb-item">
            <div class="lb-left">
              <strong style="color:#facc15;letter-spacing:1px;">${r.code}</strong>
              <span>• Host: ${escapeHtml(r.hostName)} (${r.playerCount}/${maxP})</span>
            </div>
            <button class="btn-small" onclick="joinRoomByCode('${r.code}')" ${isFull ? "disabled" : ""}>${isFull ? I18N_UI[activeLang].fullBtn : I18N_UI[activeLang].joinBtn}</button>
          </div>
        `;
        })
        .join("");
    }
    document.getElementById("conn-text").textContent = "Server Online";
    document.getElementById("conn-dot").style.background = "#10b981";
  } catch (err) {
    // Jika berjalan di APK Offline tanpa server, tampilkan status Mandiri singkat (1 baris)
    document.getElementById("conn-text").textContent = "Mode Mandiri";
    document.getElementById("conn-dot").style.background = "#38bdf8";
  }
}

function getClientId() {
  let cid = localStorage.getItem("palung_client_id");
  if (!cid) {
    cid = "cid_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem("palung_client_id", cid);
  }
  return cid;
}

if (socket) {
  socket.on("connect", () => {
    document.getElementById("conn-text").textContent = "Server Online";
    document.getElementById("conn-dot").style.background = "#10b981";
    socket.emit("session:reconnect", { clientId: getClientId() }, (res) => {
      if (res && res.success && res.room) {
        currentRoom = res.room;
        isLocalOfflineGame = false;
        showToast("🔄 Tersambung kembali ke permainan!");
        if (res.room.state === "PLAYING" && res.pufferState) {
          handlePufferStateUI(res.pufferState);
        } else if (res.room.state === "PLAYING" && res.roundData) {
          handleRoundStartUI(res.roundData);
          if (res.roundData.alreadySubmitted) {
            lockAnswerUI("Terkirim", "Menunggu", 0);
          }
        } else if (res.room.state === "REVEAL" && res.lastReveal) {
          handleRoundRevealUI(res.lastReveal);
        } else if (res.room.state === "LOBBY") {
          renderLobby(currentRoom);
          showScreen("lobby");
        }
      }
    });
  });
  socket.on("room:leave:blocked", ({ message }) => {
    showToast(message || "Tidak bisa keluar saat permainan multiplayer sedang berlangsung!");
  });
  socket.on("lobby:start:blocked", ({ message }) => {
    playErrorBuzz();
    showToast(`⚠️ ${message || "Belum semua pemain siap!"}`);
  });
  socket.on("disconnect", () => {
    document.getElementById("conn-text").textContent = "Mode Mandiri";
    document.getElementById("conn-dot").style.background = "#38bdf8";
  });
  socket.on("public:rooms:update", (publicRooms) => {
    const prContainer = document.getElementById("public-rooms-list");
    if (!prContainer) return;
    if (!publicRooms || publicRooms.length === 0) {
      prContainer.innerHTML = `<div class="empty-state">${I18N_UI[activeLang].roomsEmpty}</div>`;
      return;
    }
    prContainer.innerHTML = publicRooms
      .map((r) => {
        const maxP = r.maxPlayers || 8;
        const isFull = r.playerCount >= maxP;
        return `
        <div class="lb-item">
          <div class="lb-left">
            <strong style="color:#facc15;letter-spacing:1px;">${r.code}</strong>
            <span>• Host: ${escapeHtml(r.hostName)} (${r.playerCount}/${maxP})</span>
          </div>
          <button class="btn-small" onclick="joinRoomByCode('${r.code}')" ${isFull ? "disabled" : ""}>${isFull ? I18N_UI[activeLang].fullBtn : I18N_UI[activeLang].joinBtn}</button>
        </div>
      `;
      })
      .join("");
  });
  socket.on("categories:updated", () => {
    refreshWorkshopCategories();
  });
}

loadHomeInfo();
refreshWorkshopCategories();

// Cek jika URL memiliki parameter ?room=ABCD (dari hasil scan QR / klik link WA)
window.addEventListener("DOMContentLoaded", () => {
  const params = new URLSearchParams(window.location.search);
  const roomParam = params.get("room");
  if (roomParam && roomParam.length === 4) {
    setTimeout(() => {
      window.joinRoomByCode(roomParam.toUpperCase());
    }, 450);
  }
});

// Generator QR Code Standar ISO (Bisa langsung di-scan kamera HP / Google Lens!)
async function drawVisualQrCode(text) {
  const qrCanvas = document.getElementById("qr-canvas");
  if (!qrCanvas) return;
  const qctx = qrCanvas.getContext("2d");

  try {
    const res = await fetch(`${apiBaseUrl}/api/qr?text=${encodeURIComponent(text)}`);
    const data = await res.json();
    if (data && data.dataUrl) {
      const img = new Image();
      img.onload = () => {
        qctx.clearRect(0, 0, qrCanvas.width, qrCanvas.height);
        qctx.drawImage(img, 0, 0, qrCanvas.width, qrCanvas.height);
      };
      img.src = data.dataUrl;
      return;
    }
  } catch (err) {
    // Fallback jika sedang offline tanpa server
  }

  const size = 21;
  const cell = Math.floor(qrCanvas.width / size);
  qctx.fillStyle = "#ffffff";
  qctx.fillRect(0, 0, qrCanvas.width, qrCanvas.height);

  function drawFinder(ox, oy) {
    qctx.fillStyle = "#040d1a";
    qctx.fillRect(ox * cell, oy * cell, 7 * cell, 7 * cell);
    qctx.fillStyle = "#ffffff";
    qctx.fillRect((ox + 1) * cell, (oy + 1) * cell, 5 * cell, 5 * cell);
    qctx.fillStyle = "#0284c7";
    qctx.fillRect((ox + 2) * cell, (oy + 2) * cell, 3 * cell, 3 * cell);
  }

  drawFinder(0, 0);
  drawFinder(size - 7, 0);
  drawFinder(0, size - 7);
}

function openMobileHubModal(roomCode = null) {
  const modal = document.getElementById("modal-mobile-hub");
  const targetUrl =
    roomCode && roomCode.length === 4 ? `${lanBaseUrl}/r/${roomCode}` : lanBaseUrl;
  document.getElementById("lan-url-display").textContent = targetUrl;
  const inputServer = document.getElementById("input-server-url");
  if (inputServer) {
    inputServer.value =
      localStorage.getItem("palung_server_url") ||
      window.PALUNG_DEFAULT_SERVER ||
      lanBaseUrl ||
      "http://192.168.1.9:3000";
  }
  drawVisualQrCode(targetUrl);
  modal.classList.remove("hidden");
}

const btnSaveServerUrl = document.getElementById("btn-save-server-url");
if (btnSaveServerUrl) {
  btnSaveServerUrl.addEventListener("click", () => {
    const val = document.getElementById("input-server-url").value.trim().replace(/\/+$/, "");
    if (!val) return;
    localStorage.setItem("palung_server_url", val);
    showToast(`🌐 Menyambungkan ke server: ${val}...`);
    setTimeout(() => window.location.reload(), 600);
  });
}

document.getElementById("btn-open-mobile-hub").addEventListener("click", () => {
  openMobileHubModal(currentRoom && !isLocalOfflineGame ? currentRoom.code : null);
});

document.getElementById("btn-close-mobile-hub").addEventListener("click", () => {
  document.getElementById("modal-mobile-hub").classList.add("hidden");
});

document.getElementById("btn-copy-lan-url").addEventListener("click", () => {
  const url = document.getElementById("lan-url-display").textContent;
  navigator.clipboard.writeText(url);
  playDiveLock();
  showToast("📋 Link berhasil disalin!");
});

document.getElementById("btn-share-app-wa").addEventListener("click", () => {
  const url = document.getElementById("lan-url-display").textContent;
  const text = `🌊 Ayo main PALUNG.IO bareng! Tebak jawaban paling langka & selam ke dasar Palung Mariana:\n${url}`;
  if (navigator.share) {
    navigator.share({ title: "PALUNG.IO", text, url }).catch(() => {});
  } else {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }
});

// Navigasi Tab di Beranda
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).classList.add("active");
    loadHomeInfo();
  });
});

// ============================================================================
// AKSI TOMBOL BERANDA (ONLINE MULTIPLAYER & OFFLINE FALLBACK)
// ============================================================================
document.getElementById("btn-quick-match").addEventListener("click", () => {
  const { name, avatar } = getIdentity();
  playDiveLock();

  if (!socket || !socket.connected) {
    startLocalOfflineMatch({ isDaily: false });
    showToast("📱 Menjalankan Arena Cepat dalam Mode Mandiri HP (vs 3 AI Bot)!");
    return;
  }

  isLocalOfflineGame = false;
  socket.emit("room:quickmatch", { name, avatar, theme: "all", settings: { lang: activeLang }, clientId: getClientId() }, (res) => {
    if (res && res.success) {
      currentRoom = res.room;
      renderLobby(currentRoom);
      showScreen("lobby");
      showToast("⚡ Masuk ke Arena! Klik 'MULAI MENYELAM!' atau undang teman.");
    }
  });
});

const btnDailyEl = document.getElementById("btn-daily-challenge");
if (btnDailyEl) {
  btnDailyEl.addEventListener("click", () => {
    const { name, avatar } = getIdentity();
    playDiveLock();

    if (!socket || !socket.connected) {
      startLocalOfflineMatch({ isDaily: true });
      showToast("🏆 Tantangan Harian dimulai (Mode Mandiri HP)!");
      return;
    }

    isLocalOfflineGame = false;
    socket.emit("room:daily", { name, avatar, withBots: true }, (res) => {
      if (res && res.success) {
        currentRoom = res.room;
        showScreen("game");
        showToast("🏆 Tantangan Harian dimulai! Bersaing dengan 2 AI Bot Pembanding.");
      }
    });
  });
}

const btnOfflineEl = document.getElementById("btn-offline-solo");
if (btnOfflineEl) {
  btnOfflineEl.addEventListener("click", () => {
    playDiveLock();
    startLocalOfflineMatch({ isDaily: false });
    showToast("📱 Mode Mandiri HP dimulai! 100% berjalan di perangkatmu melawan 3 AI Bot.");
  });
}

document.getElementById("btn-create-room").addEventListener("click", () => {
  const { name, avatar } = getIdentity();
  playSonarPing(660, 0.15);

  if (!socket || !socket.connected) {
    startLocalOfflineMatch({ isDaily: false });
    return;
  }

  isLocalOfflineGame = false;
  socket.emit("room:create", { name, avatar, isPublic: true, settings: { lang: activeLang }, clientId: getClientId() }, (res) => {
    if (res && res.success) {
      currentRoom = res.room;
      renderLobby(currentRoom);
      showScreen("lobby");
    }
  });
});

document.getElementById("btn-join-room").addEventListener("click", () => {
  const code = document.getElementById("input-room-code").value.trim().toUpperCase();
  if (!code || code.length < 4) {
    showToast("⚠️ Masukkan 4 huruf Kode Room terlebih dahulu!");
    return;
  }
  window.joinRoomByCode(code);
});

window.joinRoomByCode = function (code) {
  if (!socket || !socket.connected) {
    showToast("⚠️ Tidak terhubung ke server multiplayer. Gunakan Mode Mandiri HP.");
    return;
  }
  const { name, avatar } = getIdentity();
  isLocalOfflineGame = false;
  socket.emit("room:join", { code, name, avatar, clientId: getClientId() }, (res) => {
    if (!res || !res.success) {
      playErrorBuzz();
      showToast(res ? res.error : "Gagal bergabung ke room.");
      return;
    }
    playDiveLock();
    currentRoom = res.room;
    if (currentRoom.state === "LOBBY") {
      renderLobby(currentRoom);
      showScreen("lobby");
    } else {
      renderGameScreen(currentRoom);
      showScreen("game");
    }
  });
};

// Kembali ke Beranda
document.getElementById("btn-home-logo").addEventListener("click", () => {
  if (isActiveMultiplayerMatch()) {
    playErrorBuzz();
    showToast("⚠️ Tidak bisa keluar saat pertandingan multiplayer sedang berlangsung!");
    return;
  }
  if (currentRoom && !isLocalOfflineGame && socket) {
    socket.emit("room:leave");
  }
  currentRoom = null;
  isLocalOfflineGame = false;
  clearClientTimers();
  showScreen("home");
  loadHomeInfo();
});

document.getElementById("btn-leave-lobby").addEventListener("click", () => {
  if (socket && !isLocalOfflineGame) socket.emit("room:leave");
  currentRoom = null;
  isLocalOfflineGame = false;
  clearClientTimers();
  showScreen("home");
  loadHomeInfo();
});

// ============================================================================
// LAYAR LOBBY MULTIPLAYER
// ============================================================================
const THEME_DISPLAY_NAMES = {
  all: "Semua Topik",
  sains: "Sains & Alam",
  nusantara: "Nusantara",
  geografi: "Geografi Dunia",
  umum: "Umum & Tech",
  workshop: "Komunitas"
};
const CORE_THEMES = ["sains", "nusantara", "geografi", "umum"];
let workshopCategoriesCache = [];

function readLocalCustomCategories() {
  try {
    const parsed = JSON.parse(localStorage.getItem("palung_custom_cats") || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function writeLocalCustomCategories(list) {
  try {
    localStorage.setItem("palung_custom_cats", JSON.stringify(Array.isArray(list) ? list : []));
  } catch (e) {}
}

function mergeWorkshopCategories(serverList = [], localList = []) {
  const byKey = new Map();
  const localByTitle = new Map();
  localList.forEach((lc) => {
    if (lc && lc.title) localByTitle.set(normalizeText(lc.title), lc);
  });

  serverList.forEach((sc) => {
    if (!sc || !sc.id) return;
    const matchedLocal = localList.find((lc) => lc.id === sc.id) || localByTitle.get(normalizeText(sc.title));
    byKey.set(String(sc.id), {
      ...sc,
      answers: matchedLocal && Array.isArray(matchedLocal.answers) ? matchedLocal.answers : sc.answers,
      isLocalOnly: false,
      createdAt: Number(sc.createdAt) || 0
    });
  });

  localList.forEach((lc) => {
    if (!lc || !lc.title) return;
    const lid = String(lc.id || "");
    if (lid && byKey.has(lid)) return;
    const normT = normalizeText(lc.title);
    const alreadyOnServer = [...byKey.values()].some((s) => normalizeText(s.title) === normT);
    if (alreadyOnServer) return;
    byKey.set(lid || `local-${normT}`, {
      id: lid || `local-${Date.now()}`,
      title: lc.title,
      theme: lc.theme || "umum",
      hint: lc.hint || "Kategori kreasi komunitas Palung.io!",
      educationalNote: lc.educationalNote || "Kategori kreasi pemain Palung.io.",
      answerCount: Array.isArray(lc.answers) ? lc.answers.length : Number(lc.answerCount) || 0,
      answers: lc.answers,
      source: "workshop",
      createdBy: lc.createdBy || "Perangkat Ini",
      createdAt: Number(lc.createdAt) || 0,
      isLocalOnly: lid.startsWith("local-") || !lid
    });
  });

  return [...byKey.values()].sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
}

function getLobbyPinnedIds() {
  if (currentRoom && currentRoom.settings && Array.isArray(currentRoom.settings.pinnedCategoryIds)) {
    return currentRoom.settings.pinnedCategoryIds.map((id) => String(id));
  }
  return [];
}

function renderLobbyWorkshopPicker(room, isHost) {
  const listEl = document.getElementById("lobby-workshop-list");
  const summaryEl = document.getElementById("lobby-pinned-summary");
  if (!listEl) return;

  const pinnedIds =
    room && room.settings && Array.isArray(room.settings.pinnedCategoryIds)
      ? room.settings.pinnedCategoryIds.map((id) => String(id))
      : [];
  const pinnedIndexMap = new Map(pinnedIds.map((id, idx) => [id, idx + 1]));

  if (summaryEl) {
    summaryEl.textContent =
      pinnedIds.length > 0
        ? `Dipasang: ${pinnedIds.length} soal (mulai Ronde 1)`
        : "Opsional • tampil mulai Ronde 1";
  }

  if (workshopCategoriesCache.length === 0) {
    listEl.innerHTML = `<div class="lobby-ws-empty">Belum ada soal Workshop. Klik <strong>+ Buat Soal</strong> untuk membuatnya!</div>`;
    return;
  }

  listEl.innerHTML = workshopCategoriesCache
    .map((cat) => {
      const cid = String(cat.id);
      const order = pinnedIndexMap.get(cid);
      const isPinned = Boolean(order);
      return `<button type="button" class="lobby-ws-chip ${isPinned ? "active" : ""}" data-cat-id="${escapeHtml(cid)}" ${
        !isHost ? "disabled" : ""
      } title="${escapeHtml(cat.hint || cat.title)}">${isPinned ? `📌 #${order} ` : ""}${escapeHtml(cat.title)}</button>`;
    })
    .join("");
}

async function ensureCategorySyncedToServer(cat) {
  if (!cat) return null;
  if (!cat.isLocalOnly && !String(cat.id || "").startsWith("local-")) return cat;
  if (!socket || !socket.connected) return cat;

  const localList = readLocalCustomCategories();
  const fullLocal = localList.find((lc) => String(lc.id) === String(cat.id)) || cat;
  if (!Array.isArray(fullLocal.answers) || fullLocal.answers.length < 4) return cat;

  try {
    const res = await fetch(`${apiBaseUrl}/api/categories/custom`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: fullLocal.title,
        theme: fullLocal.theme || "umum",
        hint: fullLocal.hint || "",
        educationalNote: fullLocal.educationalNote || "",
        createdBy: getIdentity().name,
        answers: fullLocal.answers
      })
    });
    const data = await res.json();
    if (res.ok && data && data.category) {
      const updated = localList.map((lc) =>
        String(lc.id) === String(cat.id)
          ? { ...data.category, createdAt: data.category.createdAt || Date.now(), isLocalOnly: false }
          : lc
      );
      writeLocalCustomCategories(updated);
      await refreshWorkshopCategories();
      return { ...data.category, answerCount: data.category.answers.length, isLocalOnly: false };
    }
  } catch (err) {}
  return cat;
}

async function refreshWorkshopCategories() {
  const localList = readLocalCustomCategories();
  let serverWorkshop = [];
  try {
    const res = await fetch(`${apiBaseUrl}/api/categories`);
    if (res.ok) {
      const data = await res.json();
      serverWorkshop = Array.isArray(data.workshopCategories)
        ? data.workshopCategories
        : (data.categories || []).filter((c) => c.source === "workshop" || String(c.id || "").startsWith("custom-"));
    }
  } catch (err) {}

  workshopCategoriesCache = mergeWorkshopCategories(serverWorkshop, localList);
  const countBadge = document.getElementById("ws-list-count");
  if (countBadge) countBadge.textContent = String(workshopCategoriesCache.length);

  renderWorkshopCategoryList();
  if (currentRoom && currentRoom.state === "LOBBY") {
    const myId = socket ? socket.id : "me";
    renderLobbyWorkshopPicker(currentRoom, currentRoom.hostId === myId);
  }
}

function getSelectedThemesList() {
  const group = document.getElementById("setting-theme-group");
  if (!group) return ["all"];
  const active = [...group.querySelectorAll(".theme-chip-btn.active")].map((b) => b.dataset.theme);
  if (active.length === 0 || active.includes("all")) return ["all"];
  return active;
}

function renderThemeChips(roomSettings, isHost) {
  const group = document.getElementById("setting-theme-group");
  const summaryEl = document.getElementById("setting-theme-summary");
  if (!group) return;
  const rawThemes =
    Array.isArray(roomSettings.themes) && roomSettings.themes.length
      ? roomSettings.themes
      : roomSettings.theme && roomSettings.theme !== "all"
      ? String(roomSettings.theme)
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      : ["all"];
  const isAll = rawThemes.includes("all") || CORE_THEMES.every((t) => rawThemes.includes(t));
  const activeSet = new Set(isAll ? ["all"] : rawThemes);

  group.querySelectorAll(".theme-chip-btn").forEach((btn) => {
    btn.classList.toggle("active", activeSet.has(btn.dataset.theme));
    btn.disabled = !isHost;
  });

  if (summaryEl) {
    summaryEl.textContent = isAll
      ? "Aktif: Semua Topik"
      : "Aktif: " + [...activeSet].map((t) => THEME_DISPLAY_NAMES[t] || t).join(", ");
  }
}

function emitRoomSettingsUpdate(overridePinnedIds = null) {
  if (!socket) return;
  const maxVal = document.getElementById("setting-maxplayers");
  const roundsEl = document.getElementById("setting-rounds");
  const roundsVal = roundsEl ? Math.min(30, Math.max(1, Math.round(Number(roundsEl.value)) || 7)) : 7;
  if (roundsEl) roundsEl.value = String(roundsVal);

  const pLivesEl = document.getElementById("setting-puffer-lives");
  const pLivesVal = pLivesEl ? Math.min(5, Math.max(1, Math.round(Number(pLivesEl.value)) || 2)) : 2;
  if (pLivesEl) pLivesEl.value = String(pLivesVal);

  const pTurnEl = document.getElementById("setting-puffer-turntime");
  const pTurnVal = pTurnEl ? Math.min(30, Math.max(5, Math.round(Number(pTurnEl.value)) || 12)) : 12;
  if (pTurnEl) pTurnEl.value = String(pTurnVal);

  const pSpeedEl = document.getElementById("setting-puffer-speedup");
  const pRotateEl = document.getElementById("setting-puffer-rotate-cat");

  const langEl = document.getElementById("setting-lang");
  const optPrivEl = document.getElementById("vis-opt-private");
  const selectedThemes = getSelectedThemesList();
  const pinnedCategoryIds = Array.isArray(overridePinnedIds) ? overridePinnedIds : getLobbyPinnedIds();
  socket.emit("room:settings", {
    isPublic: optPrivEl ? !optPrivEl.classList.contains("active") : true,
    lang: langEl ? langEl.value : activeLang,
    gameMode: document.getElementById("setting-gamemode").value,
    themes: selectedThemes,
    theme: selectedThemes.join(","),
    pinnedCategoryIds,
    roundsTotal: roundsVal,
    roundDuration: Number(document.getElementById("setting-duration").value),
    maxPlayers: maxVal ? Number(maxVal.value) || 8 : 8,
    collisionRule: document.getElementById("setting-collision").checked,
    pufferLives: pLivesVal,
    pufferTurnTime: pTurnVal,
    pufferSpeedUp: pSpeedEl ? pSpeedEl.checked : true,
    pufferRotateCat: pRotateEl ? pRotateEl.checked : true
  });
}

function renderLobby(room) {
  document.getElementById("lobby-room-code").textContent = room.code;
  document.getElementById("lobby-player-count").textContent = room.players.length;
  const maxP = (room.settings && room.settings.maxPlayers) || 8;
  const maxEl = document.getElementById("lobby-max-players");
  if (maxEl) maxEl.textContent = maxP;

  const myId = socket ? socket.id : "me";
  const isHost = room.hostId === myId;
  const isPriv = room.isPublic === false;
  const optPub = document.getElementById("vis-opt-public");
  const optPriv = document.getElementById("vis-opt-private");
  if (optPub) {
    optPub.classList.toggle("active", !isPriv);
    optPub.disabled = !isHost;
  }
  if (optPriv) {
    optPriv.classList.toggle("active", isPriv);
    optPriv.disabled = !isHost;
  }
  const btnAddBot = document.getElementById("btn-add-bot");
  if (btnAddBot) btnAddBot.disabled = !isHost || room.players.length >= maxP;
  const mePlayer = room.players.find((p) => p.id === myId);
  const playersContainer = document.getElementById("lobby-players-list");

  // Hanya Host yang bisa tekan Mulai; Guest harus tekan Siap/Ready sebelum Host bisa mulai!
  const unreadyGuests = (room.players || []).filter(
    (p) => !p.isBot && p.id !== room.hostId && !p.lobbyReady
  );
  const btnStart = document.getElementById("btn-start-game");
  const btnReady = document.getElementById("btn-lobby-ready");
  if (btnStart) {
    btnStart.classList.toggle("hidden", !isHost);
    if (isHost) {
      btnStart.disabled = unreadyGuests.length > 0;
      btnStart.textContent =
        unreadyGuests.length > 0
          ? activeLang === "en"
            ? `⏳ WAITING READY (${unreadyGuests.length})`
            : `⏳ MENUNGGU SIAP (${unreadyGuests.length})`
          : activeLang === "en"
          ? "🌊 START DIVE!"
          : "🌊 MULAI MENYELAM!";
      btnStart.title =
        unreadyGuests.length > 0
          ? `Menunggu pemain siap: ${unreadyGuests.map((p) => p.name).join(", ")}`
          : "Mulai permainan sekarang";
    }
  }
  if (btnReady) {
    btnReady.classList.toggle("hidden", isHost);
    const isReady = mePlayer && mePlayer.lobbyReady;
    btnReady.textContent = isReady
      ? activeLang === "en"
        ? "✅ READY! (Cancel)"
        : "✅ SUDAH SIAP! (Batal)"
      : activeLang === "en"
      ? "✋ READY TO DIVE!"
      : "✋ SIAP MENYELAM!";
    btnReady.style.background = isReady
      ? "linear-gradient(135deg,#10b981,#059669)"
      : "linear-gradient(135deg,#0284c7,#0ea5e9)";
  }

  playersContainer.innerHTML = room.players
    .map(
      (p) => `
      <div class="player-lobby-card" style="border-color: ${p.color}55">
        <div class="p-info">
          <span class="p-avatar">${p.avatar}</span>
          <div>
            <span class="p-name">${escapeHtml(p.name)} ${p.id === myId ? (activeLang === "en" ? "(You)" : "(Kamu)") : ""}</span>
            <span class="p-tag">${
              p.isBot
                ? activeLang === "en" ? "🤖 AI Bot Ready" : "🤖 AI Bot Siap"
                : p.id === room.hostId
                ? activeLang === "en" ? "👑 Host Captain" : "👑 Kapten Host"
                : p.lobbyReady
                ? activeLang === "en" ? "✅ Ready to Dive" : "✅ Siap Menyelam"
                : activeLang === "en" ? "⏳ Waiting Ready" : "⏳ Menunggu Siap"
            }</span>
          </div>
        </div>
        ${
          p.isBot && isHost
            ? `<button class="btn-remove-bot" onclick="removeBot('${p.id}')" title="Hapus Bot">✕</button>`
            : !p.isBot && isHost && p.id !== room.hostId
            ? `<button class="btn-remove-bot" onclick="kickPlayer('${p.id}')" title="Keluarkan dari Room">Kick ✕</button>`
            : ""
        }
      </div>
    `
    )
    .join("");

  const selLang = document.getElementById("setting-lang");
  const selMode = document.getElementById("setting-gamemode");
  if (selLang) {
    selLang.value = room.settings.lang === "en" ? "en" : "id";
    selLang.disabled = !isHost;
  }
  const selRounds = document.getElementById("setting-rounds");
  const selDuration = document.getElementById("setting-duration");
  const inpMaxPlayers = document.getElementById("setting-maxplayers");
  const chkCollision = document.getElementById("setting-collision");

  const modeVal = room.settings.gameMode || "competitive";
  selMode.value = modeVal;
  const isPufferMode = modeVal === "puffer";
  const pufferBox = document.getElementById("puffer-settings-box");
  if (pufferBox) pufferBox.classList.toggle("hidden", !isPufferMode);
  document.querySelectorAll(".standard-only-setting").forEach((el) => {
    el.classList.toggle("hidden", isPufferMode);
  });

  const inpPufferLives = document.getElementById("setting-puffer-lives");
  const inpPufferTurn = document.getElementById("setting-puffer-turntime");
  const chkPufferSpeed = document.getElementById("setting-puffer-speedup");
  const chkPufferRotate = document.getElementById("setting-puffer-rotate-cat");
  const pLivesVal = Math.min(5, Math.max(1, Math.round(Number(room.settings.pufferLives)) || 2));
  const pTurnVal = Math.min(30, Math.max(5, Math.round(Number(room.settings.pufferTurnTime)) || 12));
  if (inpPufferLives) inpPufferLives.value = String(pLivesVal);
  if (inpPufferTurn) inpPufferTurn.value = String(pTurnVal);
  if (chkPufferSpeed) chkPufferSpeed.checked = room.settings.pufferSpeedUp !== false;
  if (chkPufferRotate) chkPufferRotate.checked = room.settings.pufferRotateCat !== false;
  document.querySelectorAll("#puffer-lives-presets .round-preset-btn").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.lives) === pLivesVal);
    btn.disabled = !isHost;
  });

  renderThemeChips(room.settings || {}, isHost);
  renderLobbyWorkshopPicker(room, isHost);
  if (workshopCategoriesCache.length === 0) refreshWorkshopCategories();
  const roundsVal = Math.min(30, Math.max(1, Math.round(Number(room.settings.roundsTotal)) || 7));
  selRounds.value = String(roundsVal);
  document.querySelectorAll("#rounds-preset-group .round-preset-btn").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.rounds) === roundsVal);
    btn.disabled = !isHost;
  });
  selDuration.value = String(room.settings.roundDuration || 25);
  if (inpMaxPlayers) inpMaxPlayers.value = String(maxP);
  chkCollision.checked = room.settings.collisionRule !== false;

  [
    selMode,
    selRounds,
    selDuration,
    inpMaxPlayers,
    chkCollision,
    inpPufferLives,
    inpPufferTurn,
    chkPufferSpeed,
    chkPufferRotate
  ].forEach((el) => {
    if (el) el.disabled = !isHost;
  });
}

window.removeBot = function (botId) {
  if (socket) socket.emit("room:removeBot", { botId });
};

document.getElementById("btn-add-bot").addEventListener("click", () => {
  playSonarPing(740, 0.12);
  if (socket) socket.emit("room:addBot");
});

document.getElementById("btn-copy-code").addEventListener("click", () => {
  if (!currentRoom) return;
  navigator.clipboard.writeText(currentRoom.code);
  showToast(`📋 Kode Room ${currentRoom.code} berhasil disalin!`);
});

document.getElementById("btn-qr-room").addEventListener("click", () => {
  if (!currentRoom) return;
  openMobileHubModal(currentRoom.code);
});

["vis-opt-public", "vis-opt-private"].forEach((id) => {
  const btn = document.getElementById(id);
  if (!btn) return;
  btn.addEventListener("click", () => {
    if (btn.disabled) return;
    const isPriv = id === "vis-opt-private";
    const optPub = document.getElementById("vis-opt-public");
    const optPriv = document.getElementById("vis-opt-private");
    if (optPub) optPub.classList.toggle("active", !isPriv);
    if (optPriv) optPriv.classList.toggle("active", isPriv);
    emitRoomSettingsUpdate();
  });
});

window.kickPlayer = function (playerId) {
  if (!socket || !currentRoom || !playerId) return;
  socket.emit("room:kick", { playerId });
};

if (socket) {
  socket.on("room:kicked", ({ reason }) => {
    clearClientTimers();
    currentRoom = null;
    showScreen("home");
    showToast(`🚫 ${reason || "Kamu dikeluarkan dari room oleh Host."}`);
  });
}

[
  "setting-lang",
  "setting-gamemode",
  "setting-rounds",
  "setting-duration",
  "setting-maxplayers",
  "setting-collision",
  "setting-puffer-lives",
  "setting-puffer-turntime",
  "setting-puffer-speedup",
  "setting-puffer-rotate-cat"
].forEach((id) => {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener("change", () => emitRoomSettingsUpdate());
});

const pufferLivesPresets = document.getElementById("puffer-lives-presets");
if (pufferLivesPresets) {
  pufferLivesPresets.addEventListener("click", (e) => {
    const btn = e.target.closest(".round-preset-btn");
    if (!btn || btn.disabled) return;
    const livesInp = document.getElementById("setting-puffer-lives");
    if (livesInp) livesInp.value = btn.dataset.lives;
    emitRoomSettingsUpdate();
  });
}

const roundsPresetGroup = document.getElementById("rounds-preset-group");
if (roundsPresetGroup) {
  roundsPresetGroup.addEventListener("click", (e) => {
    const btn = e.target.closest(".round-preset-btn");
    if (!btn || btn.disabled) return;
    const roundsInp = document.getElementById("setting-rounds");
    if (roundsInp) roundsInp.value = btn.dataset.rounds;
    emitRoomSettingsUpdate();
  });
}

const btnLobbyOpenWorkshop = document.getElementById("btn-lobby-open-workshop");
if (btnLobbyOpenWorkshop) {
  btnLobbyOpenWorkshop.addEventListener("click", () => {
    openWorkshopModal("create");
  });
}

const lobbyWorkshopList = document.getElementById("lobby-workshop-list");
if (lobbyWorkshopList) {
  lobbyWorkshopList.addEventListener("click", async (e) => {
    const chip = e.target.closest(".lobby-ws-chip");
    if (!chip || chip.disabled || !currentRoom) return;
    const rawId = chip.dataset.catId;
    const cat = workshopCategoriesCache.find((c) => String(c.id) === String(rawId));
    if (!cat) return;

    const synced = await ensureCategorySyncedToServer(cat);
    const targetId = String((synced && synced.id) || rawId);
    const currentPinned = getLobbyPinnedIds();
    const nextPinned = currentPinned.includes(targetId)
      ? currentPinned.filter((id) => id !== targetId)
      : [...currentPinned, targetId];
    if (currentRoom.settings) currentRoom.settings.pinnedCategoryIds = nextPinned;
    renderLobbyWorkshopPicker(currentRoom, true);
    emitRoomSettingsUpdate(nextPinned);
    playSonarPing(720, 0.1);
  });
}

const themeChipGroup = document.getElementById("setting-theme-group");
if (themeChipGroup) {
  themeChipGroup.addEventListener("click", (e) => {
    const btn = e.target.closest(".theme-chip-btn");
    if (!btn || btn.disabled) return;
    const clicked = btn.dataset.theme;
    const current = getSelectedThemesList();
    let next;
    if (clicked === "all") {
      next = ["all"];
    } else if (current.includes("all")) {
      next = [clicked];
    } else {
      const set = new Set(current);
      if (set.has(clicked)) set.delete(clicked);
      else set.add(clicked);
      next = set.size === 0 || CORE_THEMES.every((t) => set.has(t)) ? ["all"] : [...set];
    }
    renderThemeChips({ themes: next }, true);
    emitRoomSettingsUpdate();
  });
}

document.getElementById("btn-start-game").addEventListener("click", () => {
  const btnStart = document.getElementById("btn-start-game");
  if (btnStart && btnStart.disabled) return;
  if (!socket) {
    playDiveLock();
    return;
  }
  socket.emit("game:start", (res) => {
    if (res && !res.success) {
      playErrorBuzz();
      showToast(`⚠️ ${res.error || "Belum semua pemain siap!"}`);
      return;
    }
    playDiveLock();
  });
});

const btnLobbyReady = document.getElementById("btn-lobby-ready");
if (btnLobbyReady) {
  btnLobbyReady.addEventListener("click", () => {
    playSonarPing(880, 0.12);
    triggerHaptic(25);
    if (socket) socket.emit("lobby:toggleReady");
  });
}

const formLobbyChat = document.getElementById("form-lobby-chat");
if (formLobbyChat) {
  formLobbyChat.addEventListener("submit", (e) => {
    e.preventDefault();
    const inp = document.getElementById("input-lobby-chat");
    const text = inp.value.trim();
    if (!text || !socket) return;
    socket.emit("lobby:chat", { text });
    inp.value = "";
  });
}

if (socket) {
  socket.on("lobby:chat", ({ playerAvatar, playerName, text }) => {
    const box = document.getElementById("lobby-chat-messages");
    if (!box) return;
    const row = document.createElement("div");
    row.className = "lobby-chat-msg";
    row.innerHTML = `<span>${playerAvatar || "🤿"}</span> <strong>${escapeHtml(playerName)}:</strong> ${escapeHtml(text)}`;
    box.appendChild(row);
    box.scrollTop = box.scrollHeight;
  });

  socket.on("room:disbanded", ({ reason }) => {
    currentRoom = null;
    clearClientTimers();
    showScreen("home");
    loadHomeInfo();
    showToast(`⏰ ${reason || "Room telah dibubarkan."}`);
  });
}

// ============================================================================
// LAYAR PERMAINAN (FASE MENJAWAB & VISUALISASI PALUNG)
// ============================================================================
function clearClientTimers() {
  if (typeof stopDescendAnimation === "function") {
    stopDescendAnimation();
  }
  if (roundTimerInterval) {
    clearInterval(roundTimerInterval);
    roundTimerInterval = null;
  }
  if (revealCountdownInterval) {
    clearInterval(revealCountdownInterval);
    revealCountdownInterval = null;
  }
  if (onlineRevealWatchdog) {
    clearTimeout(onlineRevealWatchdog);
    onlineRevealWatchdog = null;
  }
  if (localBotTimeouts.length) {
    localBotTimeouts.forEach((t) => clearTimeout(t));
    localBotTimeouts = [];
  }
}

function updateAmbientDepthZone(depthMeters) {
  let zoneName = "Zona Sinar Matahari";
  if (depthMeters >= 6000) zoneName = "Zona Hadal (Palung Terdalam!)";
  else if (depthMeters >= 4000) zoneName = "Zona Abisal";
  else if (depthMeters >= 1500) zoneName = "Zona Tengah Malam";
  else if (depthMeters >= 500) zoneName = "Zona Senja";

  ambientZoneText.textContent = `${zoneName} (${formatMeters(depthMeters)})`;
}

function updateCrewDrawerAndHud(room) {
  const myId = isLocalOfflineGame ? "me" : socket ? socket.id : "me";
  const isPuffer = Boolean(room.settings && room.settings.gameMode === "puffer");

  if (isPuffer) {
    const aliveList = [...room.players].sort((a, b) => {
      if (Boolean(a.eliminated) !== Boolean(b.eliminated)) return a.eliminated ? 1 : -1;
      return (b.lives || 0) - (a.lives || 0);
    });
    const turnId = room.puffer ? room.puffer.turnPlayerId : null;
    const sideList = document.getElementById("game-sidebar-players");
    if (sideList) {
      sideList.innerHTML = aliveList
        .map(
          (p, i) => `
          <div class="side-player-row ${p.id === turnId && !p.eliminated ? "is-ready" : ""}">
            <div class="sp-left">
              <strong style="color:#94a3b8;width:18px;">#${i + 1}</strong>
              <span>${p.eliminated ? "💀" : p.avatar}</span>
              <span style="${p.eliminated ? "text-decoration:line-through;opacity:0.6;" : ""}">${escapeHtml(p.name)}</span>
            </div>
            <span class="sp-depth">${p.eliminated ? "GUGUR" : "❤️".repeat(Math.max(0, p.lives || 0))}</span>
          </div>
        `
        )
        .join("");
    }
    const crewCountEl = document.getElementById("hud-crew-count");
    if (crewCountEl) crewCountEl.textContent = room.players.length;
    const aliveCount = room.players.filter((p) => !p.eliminated && (p.lives || 0) > 0).length;
    const hudDepth = document.getElementById("hud-my-depth");
    if (hudDepth) hudDepth.textContent = `${aliveCount}/${room.players.length}`;
    const me = room.players.find((p) => p.id === myId) || room.players[0];
    const hudOxy = document.getElementById("hud-my-oxygen");
    if (hudOxy && me) {
      const lv = Math.max(0, Number(me.lives) || 0);
      const ml = Math.max(lv, Number(me.maxLives) || 2);
      hudOxy.textContent = lv <= 0 ? "💀" : "❤️".repeat(lv) + "🖤".repeat(Math.max(0, ml - lv));
    }
    const pipsWrap = document.getElementById("hud-progress-pips");
    if (pipsWrap) {
      pipsWrap.classList.remove("compact");
      pipsWrap.innerHTML = room.players
        .map(
          (p) =>
            `<span class="pip ${p.eliminated ? "done-missed" : p.id === turnId ? "active" : "done-plankton"}"></span>`
        )
        .join("");
    }
    return;
  }

  const sorted = [...room.players].sort((a, b) => b.totalDepth - a.totalDepth);

  const sideList = document.getElementById("game-sidebar-players");
  if (sideList) {
    sideList.innerHTML = sorted
      .map(
        (p, i) => `
        <div class="side-player-row ${p.readyInRound ? "is-ready" : ""}">
          <div class="sp-left">
            <strong style="color:#94a3b8;width:18px;">#${i + 1}</strong>
            <span>${p.avatar}</span>
            <span>${escapeHtml(p.name)}</span>
            <span>${p.readyInRound ? "✅" : "💭"}</span>
          </div>
          <span class="sp-depth">${formatMeters(p.totalDepth)}</span>
        </div>
      `
      )
      .join("");
  }

  const crewCountEl = document.getElementById("hud-crew-count");
  if (crewCountEl) crewCountEl.textContent = room.players.length;

  const myPlayer = room.players.find((p) => p.id === myId) || room.players[0];
  if (myPlayer) {
    updateAmbientDepthZone(myPlayer.totalDepth);
    const hudDepth = document.getElementById("hud-my-depth");
    if (hudDepth) hudDepth.textContent = formatMeters(myPlayer.totalDepth);

    const hudOxy = document.getElementById("hud-my-oxygen");
    if (hudOxy) {
      hudOxy.textContent =
        typeof myPlayer.oxygen === "number" ? `${myPlayer.oxygen}%` : `${myPlayer.historyTiers.length * 100}`;
    }

    if (typeof oceanWorld !== "undefined" && !oceanWorld.diveActive) {
      oceanWorld.targetCameraDepth = myPlayer.totalDepth;
    }
  }

  // Update 7 Kotak Progres Ronde di Tengah Atas HUD
  const pipsWrap = document.getElementById("hud-progress-pips");
  if (pipsWrap) {
    const total = room.roundsTotal || 7;
    pipsWrap.classList.toggle("compact", total > 10);
    const cur = room.currentRound || 1;
    const tiers = (myPlayer && myPlayer.historyTiers) || [];
    let html = "";
    for (let i = 1; i <= total; i++) {
      let cls = "pip";
      const tEmoji = tiers[i - 1];
      if (tEmoji === "🟡") cls += " done-legenda";
      else if (tEmoji === "🟣") cls += " done-abisal";
      else if (tEmoji === "🔵") cls += " done-karang";
      else if (tEmoji === "🟢") cls += " done-plankton";
      else if (tEmoji === "💥") cls += " done-collision";
      else if (tEmoji === "⚫") cls += " done-missed";
      else if (i === cur) cls += " active";
      html += `<span class="${cls}"></span>`;
    }
    pipsWrap.innerHTML = html;
  }
}

function renderSubmarineTrench(room) {
  updateCrewDrawerAndHud(room);
}

// Toggle Popover Daftar Kru
const btnToggleCrew = document.getElementById("btn-toggle-crew-drawer");
const crewDrawerPopover = document.getElementById("crew-drawer-popover");
const btnCloseCrew = document.getElementById("btn-close-crew-drawer");
if (btnToggleCrew && crewDrawerPopover) {
  btnToggleCrew.addEventListener("click", () => {
    crewDrawerPopover.classList.toggle("hidden");
  });
}
if (btnCloseCrew && crewDrawerPopover) {
  btnCloseCrew.addEventListener("click", () => {
    crewDrawerPopover.classList.add("hidden");
  });
}

function renderGameScreen(room) {
  const isPuffer = Boolean(room.settings && room.settings.gameMode === "puffer");
  document.getElementById("game-round-indicator").textContent = isPuffer
    ? activeLang === "en"
      ? `MEGALODON TERROR • QUESTION #${Math.max(1, room.currentRound || 1)}`
      : `ESTAFET PALUNG • SOAL #${Math.max(1, room.currentRound || 1)}`
    : activeLang === "en"
    ? `ROUND ${room.currentRound} OF ${room.roundsTotal}`
    : `RONDE ${room.currentRound} DARI ${room.roundsTotal}`;
  const roomTitleEl = document.getElementById("trench-room-title");
  if (roomTitleEl) {
    roomTitleEl.textContent = room.isDaily
      ? "Tantangan Harian"
      : isLocalOfflineGame
      ? "Mode Mandiri HP"
      : room.settings.gameMode === "coop"
      ? "Tim Co-op"
      : `Kru Room ${room.code}`;
  }

  renderSubmarineTrench(room);

  if (room.category) {
    const themeLabels = {
      sains: "🧬 SAINS & ALAM",
      nusantara: "🇮🇩 BUDAYA & NUSANTARA",
      geografi: "🗺️ GEOGRAFI & DUNIA",
      umum: "💡 PENGETAHUAN UMUM"
    };
    document.getElementById("game-category-theme").textContent =
      themeLabels[room.category.theme] || "🌍 PENGETAHUAN";
    document.getElementById("game-category-count").textContent = `📡 ${room.category.totalPossibleAnswers}+ Jawaban`;
    document.getElementById("game-category-title").textContent = room.category.title;
    document.getElementById("game-category-hint").textContent = room.category.hint;
  }
}

function handleRoundStartUI(payload) {
  if (onlineRevealWatchdog) {
    clearTimeout(onlineRevealWatchdog);
    onlineRevealWatchdog = null;
  }
  showScreen("game");
  setBgmMood("diving");
  triggerSonarRipple("rgba(56, 189, 248, 0.5)");
  playSonarPing(784, 0.2);

  if (window.GameFX) {
    if (payload.round === 1) window.GameFX.resetCombo();
    window.GameFX.setPressure(99);
    const _rn = payload.round || payload.roundNumber || 1;
    const _rt = payload.roundsTotal || (currentRoom && currentRoom.settings && currentRoom.settings.rounds) || "?";
    const _zd = typeof oceanWorld !== "undefined" ? oceanWorld.targetCameraDepth || 0 : 0;
    const _z = getZoneLabelAtDepth(_zd);
    window.GameFX.roundIntro(_rn, _rt, _z.text, _z.color, payload.category && payload.category.title ? escapeHtml(payload.category.title) : "");
  }
  if (currentRoom && payload && typeof payload.round === "number") {
    currentRoom.currentRound = payload.round;
  }
  if (payload.round === 1 && typeof oceanWorld !== "undefined") {
    oceanWorld.cameraDepth = 0;
    oceanWorld.targetCameraDepth = 0;
    oceanWorld.diveActive = false;
  }
  if (typeof oceanWorld !== "undefined") {
    oceanWorld.showRevealTags = false;
    oceanWorld.rarestBanner = null;
    oceanWorld.pufferVictimId = null;
    if (payload.category) {
      oceanWorld.currentPrompt = {
        title: payload.category.title || "",
        theme: (payload.category.theme || "").toUpperCase()
      };
    }
  }
  const revDrawer = document.getElementById("reveal-detail-drawer");
  if (revDrawer) revDrawer.classList.add("hidden");
  if (typeof ensurePersistentOceanRunning === "function") {
    ensurePersistentOceanRunning();
  }

  document.getElementById("phase-playing").classList.remove("hidden");
  document.getElementById("phase-descend").classList.add("hidden");
  document.getElementById("phase-reveal").classList.add("hidden");

  const usedStrip = document.getElementById("puffer-used-strip");
  if (usedStrip) usedStrip.classList.add("hidden");
  const sonarWrap = document.getElementById("input-sonar-wrapper");
  if (sonarWrap) {
    sonarWrap.classList.remove("puffer-turn-active");
    sonarWrap.classList.remove("hidden");
  }
  const btnSubmitAns = document.getElementById("btn-submit-answer");
  if (btnSubmitAns) btnSubmitAns.textContent = I18N_UI[activeLang].submitDive;
  const depthLbl = document.querySelector(".ohud-depth .ohud-label");
  if (depthLbl) depthLbl.textContent = I18N_UI[activeLang].hudDepthLbl;
  const oxyLbl = document.querySelector(".ohud-score .ohud-label");
  if (oxyLbl) oxyLbl.textContent = I18N_UI[activeLang].hudOxyLbl;
  if (typeof oceanWorld !== "undefined") oceanWorld.pufferState = null;

  const inputAnswer = document.getElementById("input-answer");
  const formAnswer = document.getElementById("form-answer");
  const lockedPanel = document.getElementById("locked-answer-panel");
  const feedback = document.getElementById("sonar-feedback");

  formAnswer.classList.remove("hidden");
  lockedPanel.classList.add("hidden");
  setAnswerSubmitting(false);
  feedback.textContent = "";
  feedback.className = "sonar-feedback";
  inputAnswer.value = "";
  inputAnswer.disabled = false;
  inputAnswer.focus();

  const totalDurationMs =
    (currentRoom && currentRoom.settings ? currentRoom.settings.roundDuration : 25) * 1000;
  const clockOffset = Date.now() - (payload.serverNow || Date.now());
  const localDeadline = payload.deadline + clockOffset;
  lastTickSecond = -1;

  roundTimerInterval = setInterval(() => {
    const remainingMs = Math.max(0, localDeadline - Date.now());
    const remainingSec = Math.ceil(remainingMs / 1000);
    const pct = Math.max(0, Math.min(100, (remainingMs / totalDurationMs) * 100));

    document.getElementById("game-timer-seconds").textContent = remainingSec;
    document.getElementById("game-timer-bar").style.width = `${pct}%`;

    const timerBox = document.getElementById("timer-box");
    if (window.GameFX) window.GameFX.setPressure(remainingSec);
    if (remainingSec <= 7 && remainingSec > 0) {
      if (bgmMood !== "urgent") setBgmMood("urgent");
    }
    if (remainingSec <= 5 && remainingSec > 0) {
      timerBox.classList.add("urgent");
      if (lastTickSecond !== remainingSec) {
        lastTickSecond = remainingSec;
        playSonarPing(987.77, 0.08);
      }
    } else {
      timerBox.classList.remove("urgent");
    }

    if (remainingMs <= 0) {
      if (window.GameFX) window.GameFX.setPressure(99);
      clearInterval(roundTimerInterval);
      roundTimerInterval = null;
      setBgmMood("calm");
      if (isLocalOfflineGame) {
        revealLocalRound();
      } else {
        if (onlineRevealWatchdog) clearTimeout(onlineRevealWatchdog);
        onlineRevealWatchdog = setTimeout(() => {
          onlineRevealWatchdog = null;
          setAnswerSubmitting(false);
          const playingEl = document.getElementById("phase-playing");
          if (socket && socket.connected && playingEl && !playingEl.classList.contains("hidden")) {
            socket.emit("session:reconnect", { clientId: getClientId() }, (res) => {
              if (!res || !res.success || !res.room) return;
              currentRoom = res.room;
              if (res.room.state === "REVEAL" && res.lastReveal) {
                handleRoundRevealUI(res.lastReveal);
              } else if (res.room.state === "PLAYING" && res.roundData) {
                handleRoundStartUI(res.roundData);
              }
            });
          }
        }, 4500);
      }
    }
  }, 100);
}

if (socket) {
  socket.on("round:start", (payload) => {
    clearClientTimers();
    oceanWorld.rarestBanner = null;
    if (window.OceanFX && payload) {
      const ratio = (payload.roundNumber || 1) / Math.max(1, payload.roundsTotal || 10);
      window.OceanFX.setDepth(ratio);
      window.OceanFX.setUrgent(false);
    }
    handleRoundStartUI(payload);
  });
  socket.on("puffer:state", (payload) => {
    oceanWorld.pufferTyping = {};
    handlePufferStateUI(payload);
  });
  socket.on("puffer:typing", (ev) => {
    if (!ev || !ev.playerId) return;
    if (!oceanWorld.pufferTyping) oceanWorld.pufferTyping = {};
    oceanWorld.pufferTyping[ev.playerId] = {
      text: String(ev.text || ""),
      ts: performance.now()
    };
  });
  socket.on("puffer:answer", (ev) => {
    if (!ev) return;
    if (oceanWorld.pufferTyping) delete oceanWorld.pufferTyping[ev.playerId];
    if (!oceanWorld.pufferBubbles) oceanWorld.pufferBubbles = {};
    oceanWorld.pufferBubbles[ev.playerId] = { word: ev.word, ts: performance.now() };
    playDiveLock();
    if (window.OceanFX) {
      window.OceanFX.spawnSonarBurst(window.innerWidth * 0.5, window.innerHeight * 0.45, "#38bdf8", false);
    }
  });
  socket.on("puffer:explode", (payload) => {
    oceanWorld.pufferTyping = {};
    oceanWorld.pufferExplodeAt = performance.now();
    oceanWorld.pufferExplodeTarget = payload && payload.lastEvent ? payload.lastEvent.playerId : null;
    oceanWorld.shakeUntil = performance.now() + 550;
    if (window.OceanFX) {
      window.OceanFX.triggerShake();
      window.OceanFX.spawnSonarBurst(window.innerWidth * 0.5, window.innerHeight * 0.45, "#ef4444", true);
    }
    if (window.GameFX && typeof window.GameFX.megalodonStrike === "function") {
      window.GameFX.megalodonStrike(payload && payload.lastEvent && payload.lastEvent.type === "eliminated" ? "🦈 TERELIMINASI!" : "🦈 GIGITAN MEGALODON!");
    }
    triggerHaptic([140, 60, 140]);
    playErrorBuzz();
    setTimeout(() => playErrorBuzz(), 120);
    if (payload && payload.lastEvent) {
      const ev = payload.lastEvent;
      showToast(
        ev.type === "eliminated"
          ? `💀 ${ev.playerName} tenggelam & tereliminasi dari Palung!`
          : `🦈 Megalodon menerkam kapal ${ev.playerName}! Sisa ${ev.livesLeft} nyawa.`
      );
    }
    handlePufferStateUI(payload);
  });
  socket.on("megalodon:panic", ({ bittenIds }) => {
    if (typeof oceanWorld !== "undefined") {
      oceanWorld.megalodonPanicStart = performance.now();
    }
    const myId = socket.id;
    if (Array.isArray(bittenIds) && bittenIds.includes(myId)) {
      if (typeof oceanWorld !== "undefined") oceanWorld.shakeUntil = performance.now() + 450;
      if (window.GameFX && typeof window.GameFX.megalodonStrike === "function") {
        window.GameFX.megalodonStrike("🦈 MEGALODON MELINTAS!");
      }
      triggerHaptic([80, 40, 100]);
      playSonarPing(130, 0.25);
      showToast("🦈 MEGALODON MELINTAS! Belum mengunci jawaban (-10% O₂)");
    } else {
      showToast("🦈 Megalodon melintas! Kapalmu sudah senyap & aman.");
    }
  });
}

function handlePufferStateUI(payload) {
  if (!payload || !payload.room) return;
  if (roundTimerInterval) {
    clearInterval(roundTimerInterval);
    roundTimerInterval = null;
  }
  if (onlineRevealWatchdog) {
    clearTimeout(onlineRevealWatchdog);
    onlineRevealWatchdog = null;
  }

  currentRoom = payload.room;
  isLocalOfflineGame = false;
  showScreen("game");
  setBgmMood("diving");

  const clockOffset = Date.now() - (payload.serverNow || Date.now());
  oceanWorld.pufferState = {
    ...payload,
    _clockOffset: clockOffset
  };
  oceanWorld.showRevealTags = false;
  oceanWorld.rarestBanner = null;
  oceanWorld.diveActive = false;
  if (payload.category) {
    oceanWorld.currentPrompt = {
      title: payload.category.title || "",
      theme: `SOAL #${payload.categoryNumber || 1} • ${(payload.category.theme || "").toUpperCase()}`
    };
  }
  if (typeof ensurePersistentOceanRunning === "function") {
    ensurePersistentOceanRunning();
  }

  document.getElementById("phase-playing").classList.remove("hidden");
  document.getElementById("phase-descend").classList.add("hidden");
  document.getElementById("phase-reveal").classList.add("hidden");
  document.getElementById("form-answer").classList.remove("hidden");
  document.getElementById("locked-answer-panel").classList.add("hidden");

  const players = payload.room.players || [];
  const myId = socket ? socket.id : "me";
  const me = players.find((p) => p.id === myId) || players[0];
  const aliveCount = players.filter((p) => !p.eliminated && (p.lives || 0) > 0).length;
  const activePlayer = players.find((p) => p.id === payload.turnPlayerId);

  const depthLbl = document.querySelector(".ohud-depth .ohud-label");
  if (depthLbl) depthLbl.textContent = "BERTAHAN";
  const hudDepth = document.getElementById("hud-my-depth");
  if (hudDepth) hudDepth.textContent = `${aliveCount}/${players.length}`;

  const oxyLbl = document.querySelector(".ohud-score .ohud-label");
  if (oxyLbl) oxyLbl.textContent = "NYAWA";
  const hudOxy = document.getElementById("hud-my-oxygen");
  if (hudOxy && me) {
    const lives = Math.max(0, Number(me.lives) || 0);
    const maxL = Math.max(lives, Number(me.maxLives) || 2);
    hudOxy.textContent = lives <= 0 ? "💀" : "❤️".repeat(lives) + "🖤".repeat(Math.max(0, maxL - lives));
  }

  const crewCountEl = document.getElementById("hud-crew-count");
  if (crewCountEl) crewCountEl.textContent = players.length;

  const roundInd = document.getElementById("game-round-indicator");
  if (roundInd) roundInd.textContent = `ESTAFET PALUNG • SOAL #${payload.categoryNumber || 1}`;

  const pipsWrap = document.getElementById("hud-progress-pips");
  if (pipsWrap) {
    pipsWrap.classList.remove("compact");
    pipsWrap.innerHTML = players
      .map(
        (p) =>
          `<span class="pip ${p.eliminated ? "done-missed" : p.id === payload.turnPlayerId ? "active" : "done-plankton"}"></span>`
      )
      .join("");
  }

  const usedStrip = document.getElementById("puffer-used-strip");
  if (usedStrip) {
    const used = payload.usedDisplay || [];
    if (used.length > 0) {
      usedStrip.classList.remove("hidden");
      usedStrip.innerHTML =
        `<span class="puffer-used-label">Sudah dipakai:</span>` +
        used.map((u) => `<span class="puffer-used-pill">${escapeHtml(u.word)}</span>`).join("");
    } else {
      usedStrip.classList.add("hidden");
      usedStrip.innerHTML = "";
    }
  }

  const isMyTurn = Boolean(me && !me.eliminated && payload.turnPlayerId === myId);
  const inputAnswer = document.getElementById("input-answer");
  const btnSubmit = document.getElementById("btn-submit-answer");
  const sonarWrap = document.getElementById("input-sonar-wrapper");
  const feedback = document.getElementById("sonar-feedback");

  setAnswerSubmitting(false);
  if (sonarWrap) sonarWrap.classList.toggle("puffer-turn-active", isMyTurn);

  if (isMyTurn) {
    if (sonarWrap) sonarWrap.classList.remove("hidden");
    if (inputAnswer) {
      inputAnswer.disabled = false;
      inputAnswer.readOnly = false;
      inputAnswer.value = "";
      inputAnswer.placeholder = "⚡ GILIRANMU! Ketik jawaban unik...";
      inputAnswer.focus();
    }
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.textContent = "KIRIM!";
    }
    if (feedback) {
      feedback.textContent = "⚡ GILIRANMU! Jawab sebelum Megalodon menerkam!";
      feedback.className = "sonar-feedback checking";
    }
  } else {
    // Sembunyikan input text & matikan denyut tekanan saat yang ditarget hiu adalah pemain lain
    if (window.GameFX) window.GameFX.setPressure(99);
    if (window.OceanFX) window.OceanFX.setUrgent(false);
    if (sonarWrap) sonarWrap.classList.add("hidden");
    if (inputAnswer) {
      inputAnswer.value = "";
      inputAnswer.disabled = true;
      inputAnswer.blur();
    }
    if (btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.textContent = "TUNGGU";
    }
    if (feedback) {
      feedback.textContent =
        me && me.eliminated
          ? "💀 Kapalmu tenggelam! Menonton penyelam yang tersisa..."
          : `⏳ Giliran ${activePlayer ? activePlayer.name : "penyelam lain"} menjawab...`;
      feedback.className = "sonar-feedback";
    }
  }

  const totalDurMs = Math.max(1000, payload.turnDurationMs || 12000);
  const localDeadline = (payload.turnDeadline || Date.now()) + clockOffset;
  lastTickSecond = -1;

  roundTimerInterval = setInterval(() => {
    const remMs = Math.max(0, localDeadline - Date.now());
    const remSec = Math.ceil(remMs / 1000);
    const pct = Math.max(0, Math.min(100, (remMs / totalDurMs) * 100));

    const secEl = document.getElementById("game-timer-seconds");
    const barEl = document.getElementById("game-timer-bar");
    if (secEl) secEl.textContent = remSec;
    if (barEl) barEl.style.width = `${pct}%`;

    const timerBox = document.getElementById("timer-box");
    if (timerBox) timerBox.classList.toggle("urgent", remSec <= 4 && remSec > 0);
    if (remSec <= 4 && remSec > 0 && lastTickSecond !== remSec) {
      lastTickSecond = remSec;
      playSonarPing(1046.5, 0.07);
    }
    if (remMs <= 0 && roundTimerInterval) {
      clearInterval(roundTimerInterval);
      roundTimerInterval = null;
    }
  }, 80);
}

// Submit Jawaban (Mendukung Online Server & Offline Mandiri HP)
let isSubmittingAnswer = false;
let submitSafetyTimer = null;
let activeSubmitToken = 0;

function setAnswerSubmitting(pending, waitingForAi = false) {
  isSubmittingAnswer = pending;
  if (!pending) {
    activeSubmitToken += 1;
  }
  if (submitSafetyTimer) {
    clearTimeout(submitSafetyTimer);
    submitSafetyTimer = null;
  }
  const btnSubmit = document.getElementById("btn-submit-answer");
  const inputAnswer = document.getElementById("input-answer");
  const feedback = document.getElementById("sonar-feedback");
  if (btnSubmit) {
    const isPuffer = Boolean(
      currentRoom && currentRoom.settings && currentRoom.settings.gameMode === "puffer"
    );
    btnSubmit.disabled = pending;
    btnSubmit.textContent = pending ? "⏳ ..." : isPuffer ? I18N_UI[activeLang].sendWord : I18N_UI[activeLang].submitDive;
  }
  if (inputAnswer) {
    inputAnswer.readOnly = pending;
  }
  if (pending && waitingForAi && feedback) {
    feedback.textContent = I18N_UI[activeLang].aiCheckingMsg;
    feedback.className = "sonar-feedback checking";
  }
  if (pending) {
    const tokenAtStart = activeSubmitToken;
    submitSafetyTimer = setTimeout(() => {
      if (isSubmittingAnswer && activeSubmitToken === tokenAtStart) {
        setAnswerSubmitting(false);
        const fb = document.getElementById("sonar-feedback");
        if (fb) {
          fb.textContent = "⚠️ Server lambat merespons. Silakan tekan SELAM / Enter lagi!";
          fb.className = "sonar-feedback error";
        }
      }
    }, 6500);
  }
}

let pufferTypingThrottleTimer = null;
let pufferLastTypingSentAt = 0;
const inputAnswerEl = document.getElementById("input-answer");
if (inputAnswerEl) {
  inputAnswerEl.addEventListener("input", () => {
    if (
      !socket ||
      !currentRoom ||
      !currentRoom.settings ||
      currentRoom.settings.gameMode !== "puffer" ||
      !oceanWorld.pufferState ||
      oceanWorld.pufferState.turnPlayerId !== socket.id
    ) {
      return;
    }
    const val = inputAnswerEl.value.slice(0, 48);
    if (!oceanWorld.pufferTyping) oceanWorld.pufferTyping = {};
    oceanWorld.pufferTyping[socket.id] = { text: val, ts: performance.now() };

    const sendNow = () => {
      pufferLastTypingSentAt = Date.now();
      if (socket && socket.connected) {
        socket.emit("puffer:typing", { text: inputAnswerEl.value.slice(0, 48) });
      }
    };
    const elapsed = Date.now() - pufferLastTypingSentAt;
    if (pufferTypingThrottleTimer) {
      clearTimeout(pufferTypingThrottleTimer);
      pufferTypingThrottleTimer = null;
    }
    if (elapsed >= 90) {
      sendNow();
    } else {
      pufferTypingThrottleTimer = setTimeout(sendNow, 90 - elapsed);
    }
  });
}

function handleAnswerSubmit(e) {
  if (e && typeof e.preventDefault === "function") e.preventDefault();
  if (isSubmittingAnswer) return;
  const inputAnswer = document.getElementById("input-answer");
  if (!inputAnswer || inputAnswer.disabled) return;
  const raw = inputAnswer.value.trim();
  if (!raw) return;

  const feedback = document.getElementById("sonar-feedback");
  const wrapper = document.getElementById("input-sonar-wrapper");

  try {
    if (isLocalOfflineGame) {
      const cat =
        currentRoom && currentRoom.selectedCategories
          ? currentRoom.selectedCategories[currentRoom.currentRound - 1]
          : null;
      if (!cat) {
        feedback.textContent = "⚠️ Kategori ronde belum siap. Coba lagi sebentar.";
        feedback.className = "sonar-feedback error";
        return;
      }
      const match = matchLocalAnswer(cat, raw);
      if (!match) {
        playErrorBuzz();
        wrapper.classList.remove("shake");
        void wrapper.offsetWidth;
        wrapper.classList.add("shake");
        feedback.textContent = `❌ Sonar tidak mendeteksi "${raw}" di kategori ini. Coba istilah lain!`;
        feedback.className = "sonar-feedback error";
        inputAnswer.select();
        return;
      }

      const me = currentRoom.players.find((p) => p.id === "me");
      currentRoom.roundSubmissions["me"] = { rawInput: raw, match };
      if (me) me.readyInRound = true;
      lockAnswerUI(match.canonicalName, match.tier.name, me ? me.rerollsLeft : 0);
      renderGameScreen(currentRoom);
      checkLocalAllReady();
      return;
    }

    if (!socket || !socket.connected) {
      playErrorBuzz();
      feedback.textContent = "⚠️ Koneksi ke server terputus — mencoba menyambung ulang...";
      feedback.className = "sonar-feedback error";
      if (socket && typeof socket.connect === "function") socket.connect();
      return;
    }

    const isPufferTurn = Boolean(
      currentRoom && currentRoom.settings && currentRoom.settings.gameMode === "puffer"
    );
    const localCat = isPufferTurn
      ? oceanWorld.pufferState && oceanWorld.pufferState.category
        ? getLocalCategories().find((c) => c.id === oceanWorld.pufferState.category.id)
        : null
      : currentRoom && currentRoom.category
      ? getLocalCategories().find((c) => c.id === currentRoom.category.id)
      : null;
    const knownLocally = Boolean(localCat && matchLocalAnswer(localCat, raw));
    const submittedRound = currentRoom ? currentRoom.currentRound : 0;
    const turnKey =
      isPufferTurn && oceanWorld.pufferState
        ? `${oceanWorld.pufferState.categoryNumber}:${oceanWorld.pufferState.turnCount}`
        : "";

    activeSubmitToken += 1;
    const mySubmitToken = activeSubmitToken;
    setAnswerSubmitting(true, !knownLocally);

    socket.emit("round:submit", { answer: raw }, (res) => {
      if (mySubmitToken !== activeSubmitToken) return;
      setAnswerSubmitting(false);
      const playingEl = document.getElementById("phase-playing");
      if (!res || !currentRoom || (playingEl && playingEl.classList.contains("hidden"))) {
        return;
      }
      if (isPufferTurn) {
        const curKey = oceanWorld.pufferState
          ? `${oceanWorld.pufferState.categoryNumber}:${oceanWorld.pufferState.turnCount}`
          : "";
        if (res.valid) {
          inputAnswer.value = "";
          return;
        }
        if (curKey === turnKey) {
          playErrorBuzz();
          wrapper.classList.remove("shake");
          void wrapper.offsetWidth;
          wrapper.classList.add("shake");
          feedback.textContent = `❌ ${res.message}`;
          feedback.className = "sonar-feedback error";
          inputAnswer.disabled = false;
          inputAnswer.readOnly = false;
          inputAnswer.focus();
          inputAnswer.select();
        }
        return;
      }

      if (submittedRound > 0 && currentRoom.currentRound > 0 && currentRoom.currentRound !== submittedRound && !res.valid) {
        return;
      }
      if (!res.valid) {
        playErrorBuzz();
        wrapper.classList.remove("shake");
        void wrapper.offsetWidth;
        wrapper.classList.add("shake");
        feedback.textContent = `❌ ${res.message}`;
        feedback.className = "sonar-feedback error";
        inputAnswer.disabled = false;
        inputAnswer.readOnly = false;
        inputAnswer.focus();
        inputAnswer.select();
        return;
      }
      lockAnswerUI(res.canonicalName, res.tierHint, res.rerollsLeft);
    });
  } catch (err) {
    console.error("[Submit] Gagal mengirim jawaban:", err);
    setAnswerSubmitting(false);
    if (feedback) {
      feedback.textContent = "⚠️ Terjadi kendala saat mengirim jawaban. Coba lagi!";
      feedback.className = "sonar-feedback error";
    }
  }
}

document.getElementById("form-answer").addEventListener("submit", handleAnswerSubmit);
if (inputAnswerEl) {
  inputAnswerEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.keyCode === 13) {
      e.preventDefault();
      handleAnswerSubmit(e);
    }
  });
}

function lockAnswerUI(canonicalName, tierHint, rerollsLeft) {
  playDiveLock();
  if (window.GameFX) window.GameFX.answerLocked(getScenePalette().accent);
  triggerSonarRipple("rgba(16, 185, 129, 0.55)");
  const feedback = document.getElementById("sonar-feedback");
  feedback.textContent = "";
  feedback.className = "sonar-feedback";

  document.getElementById("form-answer").classList.add("hidden");
  const lockedPanel = document.getElementById("locked-answer-panel");
  lockedPanel.classList.remove("hidden");
  lockedPanel.classList.add("simple-check-dock");
  const badge = lockedPanel.querySelector(".locked-badge");
  if (badge) badge.textContent = "✓";
  document.getElementById("locked-answer-name").textContent = canonicalName;

  const btnReroll = document.getElementById("btn-use-reroll");
  document.getElementById("reroll-count").textContent = rerollsLeft;
  btnReroll.disabled = rerollsLeft <= 0;
  if (rerollsLeft <= 0) btnReroll.classList.add("hidden");
  else btnReroll.classList.remove("hidden");
}

// Fitur Sonar Cadangan (1x Ganti Jawaban)
document.getElementById("btn-use-reroll").addEventListener("click", () => {
  if (isLocalOfflineGame) {
    const me = currentRoom.players.find((p) => p.id === "me");
    if (!me || me.rerollsLeft <= 0) return;
    me.rerollsLeft -= 1;
    me.readyInRound = false;
    delete currentRoom.roundSubmissions["me"];
    unlockRerollUI();
    renderGameScreen(currentRoom);
    return;
  }

  socket.emit("round:reroll", (res) => {
    if (!res || !res.success) {
      showToast(res ? res.message : "Sonar Cadangan tidak tersedia.");
      return;
    }
    unlockRerollUI();
  });
});

function unlockRerollUI() {
  playSonarPing(660, 0.15);
  triggerHaptic(30);
  setAnswerSubmitting(false);
  document.getElementById("locked-answer-panel").classList.add("hidden");
  document.getElementById("form-answer").classList.remove("hidden");
  const inputAnswer = document.getElementById("input-answer");
  inputAnswer.value = "";
  inputAnswer.focus();
  document.getElementById("sonar-feedback").textContent =
    "🔄 Sonar Cadangan aktif! Ketik jawaban yang lebih langka sebelum waktu habis!";
}

// ============================================================================
// CONTINUOUS PERSISTENT OCEAN WORLD (ALA KRILLION.IO — SELALU HIDUP DI LAYAR)
// ============================================================================
const AMBIENT_OCEAN_FACTS = [
  "-- cahaya matahari hanya mampu menembus hingga kedalaman ~200m --",
  "-- ubur-ubur bioluminesensi bersinar alami di zona tengah malam --",
  "-- paus sperma menyelam hingga 2.000m untuk berburu cumi-cumi raksasa --",
  "-- tekanan di Palung Mariana setara dengan 50 pesawat jet menindihmu --",
  "-- hampir 80% dasar samudra Bumi belum pernah dipetakan manusia --",
  "-- lubang hidrotermal dasar laut memanaskan air hingga 400°C tanpa mendidih --",
  "-- ikan raja laut Coelacanth hidup tenang di perairan dalam Sulawesi --"
];

const OCEAN_MILESTONES = [
  { depth: 200, label: "🌊 BATAS ZONA SENJA · 200m", color: "#38bdf8" },
  { depth: 500, label: "🔵 TERUMBU DALAM · 500m", color: "#38bdf8" },
  { depth: 1000, label: "🌑 ZONA TENGAH MALAM · 1.000m", color: "#818cf8" },
  { depth: 1500, label: "🦑 WILAYAH CUMI RAKSASA · 1.500m", color: "#c084fc" },
  { depth: 2500, label: "🟣 ZONA ABISAL · 2.500m", color: "#c084fc" },
  { depth: 4000, label: "🌋 VENTILASI HIDROTERMAL · 4.000m", color: "#f59e0b" },
  { depth: 5500, label: "🟡 PALUNG HADAL · 5.500m", color: "#facc15" },
  { depth: 7000, label: "🏆 DASAR PALUNG MARIANA · 7.000m", color: "#facc15" }
];

const oceanWorld = {
  rafId: null,
  cameraDepth: 0,
  targetCameraDepth: 0,
  diveActive: false,
  showRevealTags: false,
  diveStartTime: 0,
  diveDurationMs: 4000,
  diveFromDepth: 0,
  diveToDepth: 0,
  diveMaxPlayerDepth: 0,
  diveResults: [],
  diveMyId: "me",
  diveOnDone: null,
  diveFinishTimer: null,
  lastTierSound: 0,
  lastBubbleTime: 0,
  creatures: Array.from({ length: 18 }, (_, i) => {
    const bank = [
      { minD: 20, maxD: 900, emoji: "🐠", size: 20, speed: 0.45 },
      { minD: 50, maxD: 1200, emoji: "🐢", size: 24, speed: 0.35 },
      { minD: 150, maxD: 1800, emoji: "🐬", size: 24, speed: 0.75 },
      { minD: 400, maxD: 3200, emoji: "🪼", size: 24, speed: 0.2, glow: "#38bdf8" },
      { minD: 800, maxD: 4500, emoji: "🦑", size: 24, speed: 0.5, glow: "#c084fc" },
      { minD: 1200, maxD: 5800, emoji: "🦈", size: 28, speed: 0.85, glow: "#94a3b8" },
      { minD: 2500, maxD: 7200, emoji: "🐡", size: 22, speed: 0.3, glow: "#facc15" },
      { minD: 3800, maxD: 7400, emoji: "🐉", size: 26, speed: 0.55, glow: "#facc15" }
    ];
    const tpl = bank[i % bank.length];
    return {
      depth: tpl.minD + Math.random() * (tpl.maxD - tpl.minD),
      xNorm: 0.1 + Math.random() * 0.78,
      emoji: tpl.emoji,
      size: tpl.size,
      speed: tpl.speed * (Math.random() > 0.5 ? 1 : -1) * 0.0008,
      glow: tpl.glow || null
    };
  }),
  particles: Array.from({ length: 60 }, () => ({
    xNorm: Math.random(),
    yNorm: Math.random(),
    r: 1 + Math.random() * 2.8,
    speed: 0.001 + Math.random() * 0.0025,
    alpha: 0.15 + Math.random() * 0.5
  })),
  kelps: Array.from({ length: 12 }, (_, i) => ({
    xNorm: i < 6 ? 0.03 + i * 0.045 : 0.72 + (i - 6) * 0.045,
    phase: Math.random() * Math.PI * 2,
    heightFactor: 0.25 + Math.random() * 0.32
  }))
};

function lerpNum(a, b, t) {
  return a + (b - a) * t;
}

function getOceanColorsAtDepth(depth) {
  const stops = [
    { d: 0, top: [7, 56, 108], bot: [4, 28, 62] },
    { d: 800, top: [5, 38, 82], bot: [3, 18, 44] },
    { d: 2200, top: [14, 20, 62], bot: [7, 8, 32] },
    { d: 4500, top: [12, 8, 34], bot: [3, 2, 12] },
    { d: 7000, top: [4, 2, 14], bot: [1, 1, 5] }
  ];
  let s0 = stops[0];
  let s1 = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (depth >= stops[i].d && depth <= stops[i + 1].d) {
      s0 = stops[i];
      s1 = stops[i + 1];
      break;
    }
  }
  if (depth >= s1.d) s0 = s1;
  const span = Math.max(1, s1.d - s0.d);
  const t = Math.min(1, Math.max(0, (depth - s0.d) / span));
  return {
    top: `rgb(${Math.round(lerpNum(s0.top[0], s1.top[0], t))},${Math.round(lerpNum(s0.top[1], s1.top[1], t))},${Math.round(lerpNum(s0.top[2], s1.top[2], t))})`,
    bot: `rgb(${Math.round(lerpNum(s0.bot[0], s1.bot[0], t))},${Math.round(lerpNum(s0.bot[1], s1.bot[1], t))},${Math.round(lerpNum(s0.bot[2], s1.bot[2], t))})`,
    topRgb: [
      Math.round(lerpNum(s0.top[0], s1.top[0], t)),
      Math.round(lerpNum(s0.top[1], s1.top[1], t)),
      Math.round(lerpNum(s0.top[2], s1.top[2], t))
    ],
    botRgb: [
      Math.round(lerpNum(s0.bot[0], s1.bot[0], t)),
      Math.round(lerpNum(s0.bot[1], s1.bot[1], t)),
      Math.round(lerpNum(s0.bot[2], s1.bot[2], t))
    ]
  };
}

function getZoneLabelAtDepth(depth) {
  const isEn = activeLang === "en";
  if (depth >= 890) return { text: isEn ? "🟡 TRENCH LEGEND" : "🟡 LEGENDA PALUNG", color: "#facc15" };
  if (depth >= 650) return { text: isEn ? "🟣 ABYSSAL ZONE" : "🟣 ZONA ABISAL", color: "#c084fc" };
  if (depth >= 350) return { text: isEn ? "🔵 CORAL REEF" : "🔵 TERUMBU KARANG", color: "#38bdf8" };
  return { text: isEn ? "🟢 PLANKTON ZONE" : "🟢 ZONA PLANKTON", color: "#10b981" };
}

// Gambar Kapal Selam PALUNG.IO (Pixel Sprite / Flat Clean / Modern Bioluminescent)
function drawPalungSubmarine(ctx2d, x, y, now, scale, isMe, color, avatar, labelText, wordTag, isCollision, isSole, camDepth, isDiving) {
  const hullColor = isCollision ? "#f43f5e" : isMe ? "#facc15" : color || "#38bdf8";

  if (!isPixelTheme()) {
    const isFlat = isFlatTheme();
    ctx2d.save();
    ctx2d.imageSmoothingEnabled = true;
    ctx2d.translate(x, y);
    ctx2d.scale(scale, scale);

    const subW = 48;
    const subH = 22;

    // Sorot Lampu Kapal Selam ke Bawah
    const beamAlpha = isFlat ? 0.12 : Math.min(0.42, 0.09 + ((camDepth || 0) / 3000) * 0.33);
    ctx2d.beginPath();
    ctx2d.moveTo(-10, subH / 2);
    ctx2d.lineTo(-34, 92);
    ctx2d.lineTo(34, 92);
    ctx2d.lineTo(10, subH / 2);
    ctx2d.closePath();
    if (isFlat) {
      ctx2d.fillStyle = isMe ? "rgba(254, 240, 138, 0.1)" : "rgba(186, 230, 253, 0.06)";
    } else {
      const beamGrad = ctx2d.createLinearGradient(0, 6, 0, 92);
      beamGrad.addColorStop(0, isMe ? `rgba(254, 240, 138, ${beamAlpha})` : `rgba(186, 230, 253, ${beamAlpha * 0.7})`);
      beamGrad.addColorStop(1, "rgba(186, 230, 253, 0)");
      ctx2d.fillStyle = beamGrad;
    }
    ctx2d.fill();

    // Halo hanya di mode Modern
    if (!isFlat) {
      const radGrad = ctx2d.createRadialGradient(0, 0, 4, 0, 0, isMe ? 38 : 28);
      radGrad.addColorStop(0, isCollision ? "rgba(244, 63, 94, 0.45)" : isMe ? "rgba(250, 204, 21, 0.32)" : "rgba(56, 189, 248, 0.22)");
      radGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx2d.fillStyle = radGrad;
      ctx2d.beginPath();
      ctx2d.arc(0, 0, isMe ? 38 : 28, 0, Math.PI * 2);
      ctx2d.fill();
    }

    if (isSole) {
      ctx2d.beginPath();
      ctx2d.arc(0, 0, 30 + (isFlat ? 0 : Math.sin(now * 0.01) * 3), 0, Math.PI * 2);
      ctx2d.strokeStyle = "rgba(250, 204, 21, 0.85)";
      ctx2d.lineWidth = 2;
      ctx2d.stroke();
    }

    ctx2d.save();
    ctx2d.rotate((isDiving ? 0.14 : 0) + Math.sin(now * 0.004) * 0.04);

    // Sirip ekor
    ctx2d.fillStyle = "#f43f5e";
    ctx2d.beginPath();
    ctx2d.moveTo(-subW / 2 + 2, 0);
    ctx2d.lineTo(-subW / 2 - 8, -7);
    ctx2d.lineTo(-subW / 2 - 8, 7);
    ctx2d.closePath();
    ctx2d.fill();

    if (isDiving || Math.sin(now * 0.01) > 0) {
      ctx2d.fillStyle = "rgba(186, 230, 253, 0.65)";
      ctx2d.beginPath();
      ctx2d.arc(-subW / 2 - 12, Math.sin(now * 0.02) * 3, 2.2, 0, Math.PI * 2);
      ctx2d.arc(-subW / 2 - 17, Math.cos(now * 0.02) * 4, 1.5, 0, Math.PI * 2);
      ctx2d.fill();
    }

    // Menara & Periskop
    ctx2d.fillStyle = hullColor;
    ctx2d.beginPath();
    ctx2d.roundRect(-8, -subH / 2 - 7, 16, 8, 3);
    ctx2d.fill();
    ctx2d.strokeStyle = hullColor;
    ctx2d.lineWidth = 2.5;
    ctx2d.lineCap = "round";
    ctx2d.beginPath();
    ctx2d.moveTo(0, -subH / 2 - 6);
    ctx2d.lineTo(0, -subH / 2 - 13);
    ctx2d.lineTo(6, -subH / 2 - 13);
    ctx2d.stroke();

    ctx2d.fillStyle = isCollision ? "#f43f5e" : "#38bdf8";
    ctx2d.beginPath();
    ctx2d.arc(7, -subH / 2 - 13, 2, 0, Math.PI * 2);
    ctx2d.fill();

    // Lambung Utama
    if (!isFlat) {
      ctx2d.shadowColor = hullColor;
      ctx2d.shadowBlur = isMe ? 14 : 6;
    }
    ctx2d.beginPath();
    ctx2d.roundRect(-subW / 2, -subH / 2, subW, subH, subH / 2);
    ctx2d.fillStyle = isMe ? "#0f172a" : "#091528";
    ctx2d.fill();
    ctx2d.lineWidth = isMe ? 2.8 : 2;
    ctx2d.strokeStyle = hullColor;
    ctx2d.stroke();
    ctx2d.shadowBlur = 0;

    // Jendela Utama + Avatar
    ctx2d.beginPath();
    ctx2d.arc(3, 0, 8.5, 0, Math.PI * 2);
    ctx2d.fillStyle = "#0369a1";
    ctx2d.fill();
    ctx2d.lineWidth = 1.6;
    ctx2d.strokeStyle = "#7dd3fc";
    ctx2d.stroke();

    ctx2d.font = "11px sans-serif";
    ctx2d.textAlign = "center";
    ctx2d.textBaseline = "middle";
    ctx2d.fillText(avatar || "🤿", 3, 0.5);

    ctx2d.beginPath();
    ctx2d.arc(-13, 0, 3.8, 0, Math.PI * 2);
    ctx2d.fillStyle = "#38bdf8";
    ctx2d.fill();
    ctx2d.restore();

    if (labelText) {
      ctx2d.font = "700 10px Outfit, sans-serif";
      ctx2d.textAlign = "center";
      ctx2d.fillStyle = isMe ? "#fef08a" : "rgba(203, 213, 225, 0.85)";
      ctx2d.fillText(labelText, 0, -29);
    }

    if (wordTag) {
      ctx2d.font = "800 11px Outfit, monospace";
      const tw = ctx2d.measureText(wordTag).width + 18;
      ctx2d.save();
      ctx2d.translate(0, 29);
      ctx2d.rotate(isFlat ? 0 : isMe ? -0.02 : 0.015);
      ctx2d.fillStyle = isFlat ? "#0e2442" : "rgba(4, 13, 28, 0.92)";
      ctx2d.strokeStyle = isCollision ? "#f43f5e" : isMe ? "#facc15" : "rgba(56, 189, 248, 0.55)";
      ctx2d.lineWidth = 1.5;
      ctx2d.beginPath();
      ctx2d.roundRect(-tw / 2, -10, tw, 22, 6);
      ctx2d.fill();
      ctx2d.stroke();

      ctx2d.fillStyle = isCollision ? "#fda4af" : isMe ? "#fef08a" : "#e2e8f0";
      ctx2d.textAlign = "center";
      ctx2d.textBaseline = "middle";
      ctx2d.fillText(wordTag, 0, 1);
      ctx2d.restore();
    }

    ctx2d.restore();
    return;
  }

  ctx2d.save();
  ctx2d.imageSmoothingEnabled = false;
  ctx2d.translate(Math.round(x), Math.round(y));
  ctx2d.scale(scale, scale);

  const p = 3;
  const px = (gx, gy, gw, gh, c) => {
    ctx2d.fillStyle = c;
    ctx2d.fillRect(Math.round(gx * p), Math.round(gy * p), Math.round(gw * p), Math.round(gh * p));
  };

  // 1. Sorot Lampu Pixel Bertingkat ke Bawah
  const beamAlpha = Math.min(0.38, 0.09 + ((camDepth || 0) / 3000) * 0.29);
  const beamRgb = isMe ? "254, 240, 138" : "186, 230, 253";
  for (let b = 0; b < 6; b++) {
    const bandAlpha = beamAlpha * (1 - b * 0.16);
    const halfW = 10 + b * 4;
    ctx2d.fillStyle = `rgba(${beamRgb}, ${bandAlpha})`;
    ctx2d.fillRect(-halfW, 12 + b * 12, halfW * 2, 12);
  }

  // 2. Halo Pixel & Penanda Sole Explorer
  px(-9, -5, 18, 10, isCollision ? "rgba(244,63,94,0.16)" : isMe ? "rgba(250,204,21,0.12)" : "rgba(56,189,248,0.1)");
  if (isSole) {
    const pulseOff = Math.floor(now / 180) % 2;
    ctx2d.fillStyle = "rgba(250, 204, 21, 0.9)";
    const ringR = 30 + pulseOff * 2;
    for (let s = 0; s < 16; s++) {
      const ang = (s / 16) * Math.PI * 2;
      ctx2d.fillRect(Math.round(Math.cos(ang) * ringR) - 2, Math.round(Math.sin(ang) * ringR) - 2, 4, 4);
    }
  }

  // 3. Sprite Kapal Selam Pixel (Grid 3px)
  ctx2d.save();
  const tilt = (isDiving ? 0.12 : 0) + Math.round(Math.sin(now * 0.004) * 2) * 0.02;
  ctx2d.rotate(tilt);

  // Baling-baling animasi 2-frame
  const propFrame = Math.floor(now / 120) % 2;
  px(-10, -1, 2, 2, "#94a3b8");
  if (propFrame === 0) {
    px(-11, -3, 1, 6, "#f43f5e");
  } else {
    px(-11, -2, 1, 4, "#fb7185");
  }
  // Sirip ekor pixel
  px(-9, -3, 2, 2, "#f43f5e");
  px(-9, 1, 2, 2, "#f43f5e");

  // Jejak gelembung kotak pixel
  if (isDiving || Math.sin(now * 0.01) > 0) {
    const bOff = Math.floor(now / 150) % 2;
    ctx2d.fillStyle = "rgba(186, 230, 253, 0.78)";
    ctx2d.fillRect(-39 - bOff * 3, -2, 4, 4);
    ctx2d.fillRect(-47 - bOff * 2, 2, 3, 3);
  }

  // Menara & Periskop L-Pixel
  px(-3, -6, 6, 2, "#020813");
  px(-2, -5, 4, 2, hullColor);
  px(0, -8, 1, 3, hullColor);
  px(0, -8, 3, 1, hullColor);
  // Lampu beacon berkedip
  const beaconOn = Math.floor(now / 260) % 2 === 0;
  px(3, -8, 1, 1, isCollision ? "#f43f5e" : beaconOn ? "#38bdf8" : "#bae6fd");

  // Outline Lambung Utama (#020813)
  px(-7, -4, 14, 8, "#020813");
  px(-8, -3, 16, 6, "#020813");
  px(8, -2, 1, 4, "#020813");

  // Trim Warna Pemain & Badan Kapal
  px(-7, -3, 14, 6, hullColor);
  px(-6, -2, 12, 4, isMe ? "#0f172a" : "#091528");
  px(7, -2, 1, 4, hullColor);
  // Highlight atas lambung
  px(-5, -3, 10, 1, "#fef9c3");

  // Jendela Utama Pixel dengan Avatar
  px(-1, -2, 5, 4, "#7dd3fc");
  px(0, -1, 3, 2, "#0369a1");
  px(0, -1, 1, 1, "#bae6fd");

  ctx2d.font = "11px sans-serif";
  ctx2d.textAlign = "center";
  ctx2d.textBaseline = "middle";
  ctx2d.fillText(avatar || "🤿", 4, 0.5);

  // Jendela kecil kiri
  px(-5, -1, 2, 2, "#38bdf8");

  ctx2d.restore();

  // 4. Label Nama Pixel di Atas Kapal Selam
  if (labelText) {
    ctx2d.font = "700 9px 'Silkscreen', monospace";
    ctx2d.textAlign = "center";
    ctx2d.fillStyle = "#020813";
    ctx2d.fillText(labelText, 1, -30);
    ctx2d.fillStyle = isMe ? "#fef08a" : "#e2e8f0";
    ctx2d.fillText(labelText, 0, -31);
  }

  // 5. Kartu Kata Jawaban Pixel di Bawah Kapal Selam
  if (wordTag) {
    ctx2d.font = "700 11px 'Pixelify Sans', 'Silkscreen', monospace";
    const tw = Math.round(ctx2d.measureText(wordTag).width + 18);
    const rx = Math.round(-tw / 2);
    const ry = 20;
    const rh = 22;

    ctx2d.save();
    // Bayangan pixel keras
    ctx2d.fillStyle = "#020813";
    ctx2d.fillRect(rx + 3, ry + 3, tw, rh);

    ctx2d.fillStyle = "#06152c";
    ctx2d.fillRect(rx, ry, tw, rh);

    ctx2d.strokeStyle = isCollision ? "#f43f5e" : isMe ? "#facc15" : "#38bdf8";
    ctx2d.lineWidth = 2;
    ctx2d.strokeRect(rx, ry, tw, rh);

    ctx2d.fillStyle = isCollision ? "#fda4af" : isMe ? "#fef08a" : "#f1f5f9";
    ctx2d.textAlign = "center";
    ctx2d.textBaseline = "middle";
    ctx2d.fillText(wordTag, 0, ry + 11);
    ctx2d.restore();
  }

  ctx2d.restore();
}

function stopDescendAnimation() {
  if (oceanWorld.diveFinishTimer) {
    clearTimeout(oceanWorld.diveFinishTimer);
    oceanWorld.diveFinishTimer = null;
  }
  oceanWorld.diveActive = false;
  oceanWorld.diveOnDone = null;
}

const btnSkipDescend = document.getElementById("btn-skip-descend");
if (btnSkipDescend) {
  btnSkipDescend.addEventListener("click", () => {
    const cb = oceanWorld.diveOnDone;
    oceanWorld.cameraDepth = oceanWorld.diveToDepth;
    oceanWorld.targetCameraDepth = oceanWorld.diveToDepth;
    stopDescendAnimation();
    if (typeof cb === "function") cb();
  });
}

function drawPufferTrenchArena(oCtx, W, H, now, isPixel, isFlat) {
  const pf = oceanWorld.pufferState;
  if (!pf || !pf.room) return;
  const players = pf.room.players || [];
  const count = Math.max(1, players.length);

  const cx = Math.round(W * 0.5);
  const rx = Math.round(Math.min(W * 0.35, 235));
  let ry = Math.round(Math.min(H * 0.17, 114));
  let cy = Math.round(H * 0.54);
  // Ukur tinggi aktual dock bawah (Sudah dipakai + status + timer) agar pemain terbawah tidak pernah tertutup!
  const pCanvasEl = document.getElementById("persistent-ocean-canvas");
  const dockEl = document.querySelector(".ocean-dock-bottom");
  let dockTopInCanvas = (oceanWorld.visibleBottomY || H) - 175;
  if (pCanvasEl && dockEl) {
    const cRect = pCanvasEl.getBoundingClientRect();
    const dRect = dockEl.getBoundingClientRect();
    if (dRect.height > 0 && dRect.top > cRect.top + 80) {
      dockTopInCanvas = Math.min(dockTopInCanvas, dRect.top - cRect.top);
    }
  }
  const safeTop = (oceanWorld.promptBottomY ? oceanWorld.promptBottomY + 42 : 96);
  const safeBot = dockTopInCanvas - 54; // ruang untuk nama + hati + bar timer pemain paling bawah
  const availH = safeBot - safeTop;
  if (availH > 72) {
    ry = Math.round(Math.min(ry, Math.max(42, availH * 0.38)));
    cy = Math.round(safeTop + availH * 0.5);
  } else {
    ry = Math.round(Math.min(ry, 48));
    cy = Math.round(Math.max(safeTop + 34, safeBot - 44));
  }

  const clockOffset = pf._clockOffset || 0;
  const dur = Math.max(1000, pf.turnDurationMs || 12000);
  const rem = Math.max(0, (pf.turnDeadline || 0) + clockOffset - Date.now());
  const usedRatio = 1 - Math.min(1, rem / dur);
  const isDanger = usedRatio > 0.65;

  // Hitung koordinat melingkar setiap pemain
  const coords = players.map((p, idx) => {
    const ang = -Math.PI * 0.5 + (idx / count) * Math.PI * 2;
    return {
      player: p,
      x: Math.round(cx + Math.cos(ang) * rx),
      y: Math.round(cy + Math.sin(ang) * ry)
    };
  });

  // 1. Cincin Radar Palung & Sapuan Sonar (berubah merah saat bahaya)
  const lowPerf = Boolean(window.Perf && window.Perf.isLow());
  oCtx.save();
  oCtx.strokeStyle = isDanger ? "rgba(244, 63, 94, 0.34)" : "rgba(56, 189, 248, 0.2)";
  oCtx.lineWidth = isPixel ? 2 : 1.5;
  oCtx.beginPath();
  oCtx.ellipse(cx, cy, rx + 26, ry + 18, 0, 0, Math.PI * 2);
  oCtx.stroke();
  if (!lowPerf) {
    oCtx.strokeStyle = isDanger ? "rgba(244, 63, 94, 0.18)" : "rgba(56, 189, 248, 0.1)";
    oCtx.setLineDash([4, 8]);
    oCtx.beginPath();
    oCtx.ellipse(cx, cy, rx * 0.62, ry * 0.62, 0, 0, Math.PI * 2);
    oCtx.stroke();
    oCtx.setLineDash([]);
    // Sapuan radar berputar
    const swAng = (now * (isDanger ? 0.0028 : 0.0012)) % (Math.PI * 2);
    oCtx.strokeStyle = isDanger ? "rgba(244, 63, 94, 0.42)" : "rgba(34, 211, 238, 0.25)";
    oCtx.lineWidth = 2;
    oCtx.beginPath();
    oCtx.moveTo(cx, cy);
    oCtx.lineTo(cx + Math.cos(swAng) * (rx + 24), cy + Math.sin(swAng) * (ry + 16));
    oCtx.stroke();
  }
  oCtx.restore();

  // Garis bidik Sonar dari Suar Palung ke pemain yang sedang mendapat giliran
  const activeCoord = coords.find((c) => c.player.id === pf.turnPlayerId && !c.player.eliminated);
  if (activeCoord) {
    oCtx.save();
    oCtx.strokeStyle = isDanger ? "rgba(244, 63, 94, 0.84)" : "rgba(250, 204, 21, 0.65)";
    oCtx.lineWidth = isPixel ? 3 : 2.2;
    oCtx.setLineDash([7, 6]);
    oCtx.lineDashOffset = -(now * (isDanger ? 0.08 : 0.035));
    oCtx.beginPath();
    oCtx.moveTo(cx, cy);
    oCtx.lineTo(activeCoord.x, activeCoord.y);
    oCtx.stroke();
    oCtx.restore();
  }

  // Aura gelombang tekanan dari Suar Palung hanya berdenyut jika KITA yang sedang ditarget hiu
  const myIdNow = isLocalOfflineGame ? "me" : socket ? socket.id : "me";
  const isMeTargeted = pf.turnPlayerId === myIdNow;
  if (isDanger && isMeTargeted && !lowPerf) {
    const pWave = (now * 0.0022) % 1;
    oCtx.save();
    oCtx.strokeStyle = `rgba(244, 63, 94, ${(1 - pWave) * 0.65})`;
    oCtx.lineWidth = 2.5;
    oCtx.beginPath();
    oCtx.arc(cx, cy, 22 + pWave * 58, 0, Math.PI * 2);
    oCtx.stroke();
    oCtx.restore();
  }

  // Gambar Batu Karang & Penyelam pada Lingkaran Palung
  coords.forEach(({ player: p, x, y }, idx) => {
    const isActive = p.id === pf.turnPlayerId && !p.eliminated;
    const isDead = Boolean(p.eliminated || (p.lives || 0) <= 0);

    oCtx.save();
    oCtx.translate(x, y);

    // Cahaya penanda giliran aktif di bawah batu
    if (isActive) {
      const ringAlpha = 0.45 + 0.35 * Math.sin(now * 0.008);
      if (isPixel) {
        oCtx.strokeStyle = isDanger ? `rgba(244,63,94,${ringAlpha})` : `rgba(250,204,21,${ringAlpha})`;
        oCtx.lineWidth = 3;
        oCtx.strokeRect(-32, -8, 64, 28);
      } else {
        oCtx.strokeStyle = isDanger ? `rgba(244,63,94,${ringAlpha})` : `rgba(250,204,21,${ringAlpha})`;
        oCtx.lineWidth = 2.5;
        oCtx.beginPath();
        oCtx.ellipse(0, 6, 32, 12, 0, 0, Math.PI * 2);
        oCtx.stroke();
      }
    }

    // Platform Batu Karang Palung
    if (isPixel) {
      oCtx.fillStyle = isDead ? "#0f172a" : "#1e293b";
      oCtx.fillRect(-26, -2, 52, 12);
      oCtx.fillStyle = isDead ? "#020813" : "#334155";
      oCtx.fillRect(-22, -5, 44, 5);
      oCtx.strokeStyle = isActive ? "#facc15" : isDead ? "#334155" : "#38bdf8";
      oCtx.lineWidth = 2;
      oCtx.strokeRect(-26, -5, 52, 15);
    } else {
      oCtx.fillStyle = isDead ? "rgba(15, 23, 42, 0.72)" : "#1e3a5f";
      oCtx.strokeStyle = isActive ? "#facc15" : isDead ? "#334155" : "#38bdf8";
      oCtx.lineWidth = 2;
      oCtx.beginPath();
      oCtx.ellipse(0, 4, 26, 9, 0, 0, Math.PI * 2);
      oCtx.fill();
      oCtx.stroke();
    }

    // Karakter Penyelam / Avatar
    const bob = isDead ? 0 : Math.sin(now * 0.004 + idx) * (isActive ? 4 : 2);
    oCtx.globalAlpha = isDead ? 0.35 : 1;
    oCtx.font = isPixel ? "20px sans-serif" : "22px sans-serif";
    oCtx.textAlign = "center";
    oCtx.textBaseline = "middle";
    oCtx.fillText(isDead ? "💀" : p.avatar || "🤿", 0, -14 + bob);

    // Nama Pemain (dicoret bila tereliminasi)
    oCtx.globalAlpha = isDead ? 0.55 : 1;
    const shortName = String(p.name || "Kru").slice(0, 10);
    oCtx.font = isPixel ? "700 9px 'Silkscreen', monospace" : "700 10.5px Outfit, sans-serif";
    oCtx.fillStyle = isActive ? "#fef08a" : isDead ? "#94a3b8" : "#f1f5f9";
    oCtx.fillText(shortName, 0, 20);
    if (isDead) {
      const nw = oCtx.measureText(shortName).width;
      oCtx.strokeStyle = "#94a3b8";
      oCtx.lineWidth = 1.5;
      oCtx.beginPath();
      oCtx.moveTo(-nw * 0.5 - 2, 20);
      oCtx.lineTo(nw * 0.5 + 2, 20);
      oCtx.stroke();
    }

    // Hati Nyawa (❤️ / 🖤)
    oCtx.globalAlpha = 1;
    const lives = Math.max(0, Number(p.lives) || 0);
    const maxL = Math.max(lives, Number(p.maxLives) || 2);
    const heartsStr = "❤️".repeat(lives) + "🖤".repeat(Math.max(0, maxL - lives));
    oCtx.font = "10px sans-serif";
    oCtx.fillText(heartsStr, 0, 32);

    // Bar Timer Aktif di bawah pemain yang sedang giliran
    if (isActive) {
      const barW = 46;
      const fillRatio = Math.max(0, 1 - usedRatio);
      oCtx.fillStyle = "#020813";
      oCtx.fillRect(-barW * 0.5, 40, barW, 5);
      oCtx.fillStyle = isDanger ? "#f43f5e" : "#10b981";
      oCtx.fillRect(-barW * 0.5, 40, Math.round(barW * fillRatio), 5);
    }

    // Gelembung Ketikan Real-Time (saat giliran aktif) atau Gelembung Jawaban Terkonfirmasi
    const liveTyp = oceanWorld.pufferTyping && oceanWorld.pufferTyping[p.id];
    const hasLiveText = Boolean(isActive && liveTyp && String(liveTyp.text || "").trim().length > 0);
    if (hasLiveText) {
      const cursor = Math.floor(now / 380) % 2 === 0 ? "|" : " ";
      const tWord = String(liveTyp.text || "") + cursor;
      oCtx.font = isPixel ? "700 11px 'Pixelify Sans', monospace" : "700 11.5px Outfit, sans-serif";
      const tw = Math.max(46, Math.min(180, oCtx.measureText(tWord).width + 16));
      oCtx.fillStyle = "#07152b";
      oCtx.strokeStyle = "#facc15";
      oCtx.lineWidth = 2;
      if (isPixel) {
        oCtx.fillRect(Math.round(-tw * 0.5), -46, tw, 20);
        oCtx.strokeRect(Math.round(-tw * 0.5), -46, tw, 20);
      } else {
        oCtx.beginPath();
        oCtx.roundRect(-tw * 0.5, -46, tw, 20, 7);
        oCtx.fill();
        oCtx.stroke();
      }
      oCtx.fillStyle = "#fef08a";
      oCtx.fillText(tWord, 0, -36, tw - 10);
    } else {
      const bub = oceanWorld.pufferBubbles && oceanWorld.pufferBubbles[p.id];
      if (bub && now - bub.ts < 3200) {
        const bAlpha = Math.min(1, (3200 - (now - bub.ts)) / 500);
        oCtx.globalAlpha = bAlpha;
        const bWord = String(bub.word || "").toUpperCase();
        oCtx.font = isPixel ? "700 10px 'Pixelify Sans', monospace" : "800 10.5px Outfit, sans-serif";
        const bw = Math.min(130, oCtx.measureText(bWord).width + 14);
        oCtx.fillStyle = "#061830";
        oCtx.strokeStyle = "#34d399";
        oCtx.lineWidth = 1.8;
        if (isPixel) {
          oCtx.fillRect(Math.round(-bw * 0.5), -44, bw, 18);
          oCtx.strokeRect(Math.round(-bw * 0.5), -44, bw, 18);
        } else {
          oCtx.beginPath();
          oCtx.roundRect(-bw * 0.5, -44, bw, 18, 6);
          oCtx.fill();
          oCtx.stroke();
        }
        oCtx.fillStyle = "#6ee7b7";
        oCtx.fillText(bWord, 0, -35, bw - 8);
      }
    }

    oCtx.restore();
  });

  // Suar Sonar & Pusaran Palung Megalodon di Tengah Arena (menggantikan Ikan Buntal)
  oCtx.save();
  const coreShakeX = isDanger ? Math.sin(now * 0.06) * 2.5 : 0;
  const coreShakeY = isDanger ? Math.cos(now * 0.08) * 2 : Math.sin(now * 0.003) * 2;
  const coreColor = usedRatio > 0.72 ? "#f43f5e" : usedRatio > 0.45 ? "#fb923c" : "#38bdf8";
  const corePulse = 1 + Math.sin(now * (isDanger ? 0.014 : 0.005)) * 0.08;
  oCtx.translate(Math.round(cx + coreShakeX), Math.round(cy + coreShakeY));

  if (isPixel) {
    const p = 3;
    oCtx.fillStyle = "#020813";
    oCtx.fillRect(-7 * p, -7 * p, 14 * p, 14 * p);
    oCtx.strokeStyle = coreColor;
    oCtx.lineWidth = 3;
    oCtx.strokeRect(-7 * p, -7 * p, 14 * p, 14 * p);
    oCtx.fillStyle = coreColor;
    oCtx.fillRect(-3 * p, -3 * p, 6 * p, 6 * p);
    oCtx.fillStyle = "#fff";
    oCtx.fillRect(-p, -p, 2 * p, 2 * p);
  } else {
    // Pusaran palung gelap
    oCtx.fillStyle = "rgba(2, 8, 20, 0.88)";
    oCtx.beginPath();
    oCtx.arc(0, 0, 26, 0, Math.PI * 2);
    oCtx.fill();

    // Cincin luar + busur pengukur bahaya
    oCtx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    oCtx.lineWidth = 3;
    oCtx.beginPath();
    oCtx.arc(0, 0, 26, 0, Math.PI * 2);
    oCtx.stroke();

    oCtx.strokeStyle = coreColor;
    oCtx.lineWidth = 3.5;
    oCtx.beginPath();
    oCtx.arc(0, 0, 26, -Math.PI * 0.5, -Math.PI * 0.5 + usedRatio * Math.PI * 2);
    oCtx.stroke();

    // Inti Suar Sonar (berdenyut makin merah saat Megalodon siap menerkam)
    if (!isFlat && !lowPerf) {
      oCtx.shadowColor = coreColor;
      oCtx.shadowBlur = isDanger ? 22 : 12;
    }
    oCtx.fillStyle = coreColor;
    oCtx.beginPath();
    oCtx.arc(0, 0, 10 * corePulse, 0, Math.PI * 2);
    oCtx.fill();
    oCtx.shadowBlur = 0;

    // Siluet sirip kecil di tengah suar
    oCtx.fillStyle = "#020813";
    oCtx.beginPath();
    oCtx.moveTo(-5, 4);
    oCtx.quadraticCurveTo(-2, -7, 5, -6);
    oCtx.quadraticCurveTo(2, 0, 5, 4);
    oCtx.closePath();
    oCtx.fill();
  }
  oCtx.restore();

  // SATU Megalodon Berkelanjutan: Mengitari Arena -> Menerjang Korban -> Kembali ke Orbit
  if (!oceanWorld.arenaShark) {
    oceanWorld.arenaShark = {
      ang: 0,
      lastNow: now,
      x: cx + rx + 40,
      y: cy,
      heading: Math.PI * 0.5,
      strikeAt: 0,
      sx: cx + rx + 40,
      sy: cy,
      tx: cx,
      ty: cy
    };
  }
  const sh = oceanWorld.arenaShark;
  const dtSec = Math.min(0.08, Math.max(0.001, (now - sh.lastNow) / 1000));
  sh.lastNow = now;

  const isStriking = Boolean(oceanWorld.pufferExplodeAt && now - oceanWorld.pufferExplodeAt < 1350);
  const orbitRx = rx + (isDanger ? 20 : 42);
  const orbitRy = ry + (isDanger ? 16 : 30);
  let sharkScale = isDanger ? 0.78 : 0.68;
  let sharkAlpha = isDanger ? 0.94 : 0.82;
  let showTeeth = isDanger;
  let tailSpeed = isDanger ? 0.022 : 0.011;

  if (isStriking) {
    const expProg = (now - oceanWorld.pufferExplodeAt) / 1350;
    const victimCoord = coords.find((c) => c.player.id === oceanWorld.pufferExplodeTarget);
    const vtx = victimCoord ? victimCoord.x : cx;
    const vty = victimCoord ? victimCoord.y : cy;

    // Snapshot posisi orbit saat ini sekali saat serangan dimulai
    if (sh.strikeAt !== oceanWorld.pufferExplodeAt) {
      sh.strikeAt = oceanWorld.pufferExplodeAt;
      sh.sx = sh.x;
      sh.sy = sh.y;
      sh.tx = vtx;
      sh.ty = vty;
    }

    const exitAng = Math.atan2(sh.ty - cy, sh.tx - cx) + 0.9;
    const ex = cx + Math.cos(exitAng) * (rx + 42);
    const ey = cy + Math.sin(exitAng) * (ry + 30);

    let nx = sh.x;
    let ny = sh.y;
    if (expProg < 0.42) {
      // Fase 1: Hiu yang sedang berputar langsung belok & melesat menerkam korban!
      const p = expProg / 0.42;
      const ease = p * p * (3 - 2 * p);
      nx = lerpNum(sh.sx, sh.tx, ease);
      ny = lerpNum(sh.sy, sh.ty, ease);
      sharkScale = lerpNum(0.76, 1.04, ease);
      sharkAlpha = 0.96;
    } else {
      // Fase 2: Setelah menggigit, meluncur kembali keluar ke lintasan orbit
      const p = (expProg - 0.42) / 0.58;
      const ease = 1 - Math.pow(1 - p, 2);
      nx = lerpNum(sh.tx, ex, ease);
      ny = lerpNum(sh.ty, ey, ease);
      sh.ang = exitAng;
      sharkScale = lerpNum(1.04, 0.68, ease);
      sharkAlpha = lerpNum(0.96, 0.55, ease);
    }

    const dx = nx - sh.x;
    const dy = ny - sh.y;
    if (dx * dx + dy * dy > 0.25) {
      sh.heading = Math.atan2(dy, dx);
    }
    sh.x = nx;
    sh.y = ny;
    showTeeth = true;
    tailSpeed = 0.032;

    // Efek benturan gigitan tepat saat rahang menyentuh korban
    if (expProg >= 0.34) {
      const imp = Math.min(1, (expProg - 0.34) / 0.66);
      oCtx.save();
      oCtx.strokeStyle = `rgba(244, 63, 94, ${1 - imp})`;
      oCtx.lineWidth = 4;
      oCtx.beginPath();
      oCtx.arc(sh.tx, sh.ty, 16 + imp * 66, 0, Math.PI * 2);
      oCtx.stroke();
      oCtx.strokeStyle = `rgba(250, 204, 21, ${(1 - imp) * 0.85})`;
      oCtx.lineWidth = 2;
      oCtx.beginPath();
      oCtx.arc(sh.tx, sh.ty, 8 + imp * 40, 0, Math.PI * 2);
      oCtx.stroke();
      if (imp < 0.7) {
        oCtx.globalAlpha = 1 - imp / 0.7;
        oCtx.font = "28px sans-serif";
        oCtx.textAlign = "center";
        oCtx.textBaseline = "middle";
        oCtx.fillText("💥", sh.tx, sh.ty - 14);
      }
      oCtx.restore();
    }
  } else {
    // Orbit berkelanjutan mengelilingi lingkaran pemain
    sh.ang = (sh.ang + dtSec * (isDanger ? 1.55 : 0.72)) % (Math.PI * 2);
    const targetX = cx + Math.cos(sh.ang) * orbitRx;
    const targetY = cy + Math.sin(sh.ang) * orbitRy;
    const prevX = sh.x;
    const prevY = sh.y;
    sh.x = lerpNum(sh.x, targetX, 0.18);
    sh.y = lerpNum(sh.y, targetY, 0.18);
    const dx = sh.x - prevX;
    const dy = sh.y - prevY;
    if (dx * dx + dy * dy > 0.1) {
      sh.heading = Math.atan2(dy, dx);
    } else {
      sh.heading = Math.atan2(Math.cos(sh.ang) * orbitRy, -Math.sin(sh.ang) * orbitRx);
    }
  }

  // Gambar Megalodon tunggal (kontras jelas di atas laut gelap dengan rim highlight)
  const tailWag = Math.sin(now * tailSpeed) * 8;
  oCtx.save();
  oCtx.translate(Math.round(sh.x), Math.round(sh.y));
  oCtx.rotate(sh.heading);
  oCtx.scale(sharkScale, sharkScale);
  oCtx.globalAlpha = sharkAlpha;

  const bodyGrad = oCtx.createLinearGradient(-60, -24, 60, 18);
  bodyGrad.addColorStop(0, isStriking ? "#334155" : "#2b3b52");
  bodyGrad.addColorStop(0.55, isStriking ? "#475569" : "#3b4f6b");
  bodyGrad.addColorStop(1, isStriking ? "#1e293b" : "#1f2e42");
  oCtx.fillStyle = bodyGrad;
  oCtx.beginPath();
  oCtx.moveTo(64, 0);
  oCtx.quadraticCurveTo(30, -20, -14, -17);
  oCtx.lineTo(-28, -38); // sirip punggung
  oCtx.quadraticCurveTo(-24, -15, -46, -9);
  oCtx.lineTo(-76, -22 + tailWag);
  oCtx.lineTo(-60, tailWag * 0.45);
  oCtx.lineTo(-74, 20 + tailWag);
  oCtx.lineTo(-44, 10);
  oCtx.quadraticCurveTo(10, 20, 52, 10);
  oCtx.closePath();
  oCtx.fill();

  // Garis tepi (rim light) agar siluet hiu tetap tajam & jelas di laut gelap
  oCtx.strokeStyle = isStriking
    ? "rgba(251, 113, 133, 0.85)"
    : isDanger
    ? "rgba(251, 113, 133, 0.6)"
    : "rgba(148, 197, 232, 0.55)";
  oCtx.lineWidth = 1.6;
  oCtx.stroke();

  // Insang gelap di sisi tubuh
  oCtx.strokeStyle = "rgba(15, 23, 42, 0.75)";
  oCtx.lineWidth = 1.8;
  for (let gi = 0; gi < 3; gi++) {
    oCtx.beginPath();
    oCtx.moveTo(16 - gi * 6, -6);
    oCtx.lineTo(14 - gi * 6, 7);
    oCtx.stroke();
  }

  if (showTeeth) {
    oCtx.fillStyle = "#f8fafc";
    oCtx.beginPath();
    oCtx.moveTo(38, 6);
    oCtx.lineTo(42, 12);
    oCtx.lineTo(46, 6);
    oCtx.lineTo(50, 12);
    oCtx.lineTo(54, 5);
    oCtx.closePath();
    oCtx.fill();
  }

  oCtx.fillStyle = isStriking || isDanger ? "#ff2e55" : "#fb7185";
  if (!isFlat && !lowPerf) {
    oCtx.shadowColor = "rgba(244, 63, 94, 0.9)";
    oCtx.shadowBlur = isStriking ? 12 : 6;
  }
  oCtx.beginPath();
  oCtx.arc(46, -4, isStriking ? 3.5 : 2.6, 0, Math.PI * 2);
  oCtx.fill();
  oCtx.restore();
}

function ensurePersistentOceanRunning() {
  if (oceanWorld.rafId) return;

  function tick(now) {
    oceanWorld.rafId = requestAnimationFrame(tick);
    if (!screens.game || !screens.game.classList.contains("active")) return;
    if (window.Perf && window.Perf.skipFrame(now, "game")) return;

    const pCanvas = document.getElementById("persistent-ocean-canvas");
    if (!pCanvas || !pCanvas.parentElement) return;

    const dpr = window.Perf ? window.Perf.dprCap() : Math.min(window.devicePixelRatio || 1, 2);
    const rect = pCanvas.parentElement.getBoundingClientRect();
    const W = Math.max(300, Math.round(rect.width));
    const H = Math.max(340, Math.round(rect.height));
    if (pCanvas.width !== W * dpr || pCanvas.height !== H * dpr) {
      pCanvas.width = W * dpr;
      pCanvas.height = H * dpr;
    }

    const isPixel = isPixelTheme();
    const isFlat = isFlatTheme();
    const oCtx = pCanvas.getContext("2d");
    oCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    oCtx.imageSmoothingEnabled = !isPixel;
    if (oceanWorld.shakeUntil && oceanWorld.shakeUntil > now) {
      const rem = (oceanWorld.shakeUntil - now) / 480;
      const amp = 9 * rem;
      oCtx.translate(Math.round(Math.sin(now * 0.09) * amp), Math.round(Math.cos(now * 0.11) * amp * 0.75));
    }

    // Hitung cameraDepth saat ini (baik saat mengambang maupun saat descend!)
    let speedM = 0;
    let diveProgress = 0;
    if (oceanWorld.diveActive) {
      const elapsed = now - oceanWorld.diveStartTime;
      const rawP = Math.min(1, elapsed / oceanWorld.diveDurationMs);
      diveProgress = 1 - Math.pow(1 - rawP, 3);
      const nextCam = lerpNum(oceanWorld.diveFromDepth, oceanWorld.diveToDepth, diveProgress);
      speedM = Math.max(0, nextCam - oceanWorld.cameraDepth);
      oceanWorld.cameraDepth = nextCam;

      // Update odometer HUD ronde ini
      const myRes =
        oceanWorld.diveResults.find((r) => r.playerId === oceanWorld.diveMyId) ||
        oceanWorld.diveResults[0];
      const myGainNow = Math.round((myRes ? myRes.depthGained : 0) * diveProgress);
      const odoEl = document.getElementById("descend-depth-counter");
      const zoneBadge = document.getElementById("descend-zone-badge");
      const hudDepth = document.getElementById("hud-my-depth");
      if (odoEl) odoEl.textContent = `+${formatMeters(myGainNow)}`;
      if (hudDepth) hudDepth.textContent = formatMeters(Math.round(oceanWorld.diveFromDepth + myGainNow));
      if (zoneBadge) {
        const z = getZoneLabelAtDepth(myGainNow);
        zoneBadge.textContent = z.text;
        zoneBadge.style.borderColor = z.color;
        zoneBadge.style.color = z.color;
      }

      if (now - oceanWorld.lastBubbleTime > 165 && speedM > 0.8) {
        oceanWorld.lastBubbleTime = now;
        playBubblePop(0.03);
      }
      if (myGainNow >= 890 && oceanWorld.lastTierSound < 3) {
        oceanWorld.lastTierSound = 3;
        playSonarPing(1046.5, 0.25);
        triggerHaptic([40, 30, 80]);
      } else if (myGainNow >= 650 && oceanWorld.lastTierSound < 2) {
        oceanWorld.lastTierSound = 2;
        playSonarPing(783.99, 0.2);
        triggerHaptic(35);
      } else if (myGainNow >= 350 && oceanWorld.lastTierSound < 1) {
        oceanWorld.lastTierSound = 1;
        playSonarPing(659.25, 0.16);
      }

      if (rawP >= 1 && !oceanWorld.diveFinishTimer) {
        oceanWorld.diveFinishTimer = setTimeout(() => {
          const cb = oceanWorld.diveOnDone;
          oceanWorld.targetCameraDepth = oceanWorld.diveToDepth;
          stopDescendAnimation();
          if (typeof cb === "function") cb();
        }, 520);
      }
    } else {
      // Transisi halus saat diam/menunggu soal
      oceanWorld.cameraDepth += (oceanWorld.targetCameraDepth - oceanWorld.cameraDepth) * 0.08;
    }

    const camD = oceanWorld.cameraDepth;
    const pxPerMeter = 1.65;
    const anchorY = oceanWorld.diveActive || oceanWorld.showRevealTags ? H * 0.44 : H * 0.68;

    const isKrilion = isKrilionTheme();
    const isPalungSig = isPalungSignatureTheme();
    const isMegalodonMode = Boolean(
      currentRoom && currentRoom.settings && currentRoom.settings.gameMode === "puffer"
    );
    let megaDangerRatio = 0.12;
    if (isMegalodonMode) {
      if (oceanWorld.pufferState && oceanWorld.pufferState.turnDeadline) {
        const pf = oceanWorld.pufferState;
        const myIdNow = isLocalOfflineGame ? "me" : socket ? socket.id : "me";
        if (pf.turnPlayerId === myIdNow) {
          const dur = Math.max(1000, pf.turnDurationMs || 12000);
          const rem = Math.max(0, pf.turnDeadline + (pf._clockOffset || 0) - Date.now());
          megaDangerRatio = 1 - Math.min(1, rem / dur);
        } else {
          megaDangerRatio = 0.12;
        }
      } else if (oceanWorld.megalodonPanicStart || oceanWorld.megalodonStrikeStart) {
        megaDangerRatio = 0.9;
      }
    }
    if (window.OceanFX && typeof window.OceanFX.setDepth === "function") {
      window.OceanFX.setDepth(Math.min(1, camD / 6500));
    }

    if (isPalungSig) {
      drawPalungSignatureScene(oCtx, W, H, camD, now, pxPerMeter, Math.round(H * 0.22));
      if (window.GameFX) {
        window.GameFX.drawWorld(oCtx, W, H, camD, now, pxPerMeter, getScenePalette(), {
          isMegalodon: isMegalodonMode,
          dangerRatio: megaDangerRatio
        });
      }
    } else if (isKrilion) {
      drawKrilionOceanScene(oCtx, W, H, camD, now, pxPerMeter, Math.round(H * 0.22));
    } else {
    // 1. Gradasi Air Samudra (Canvas Klasik)
    const cols = getOceanColorsAtDepth(camD);
    if (isPixel) {
      const bandCount = 14;
      const bandH = Math.ceil(H / bandCount);
      for (let b = 0; b < bandCount; b++) {
        const bt = b / (bandCount - 1);
        const r = Math.round(lerpNum(cols.topRgb[0], cols.botRgb[0], bt));
        const g = Math.round(lerpNum(cols.topRgb[1], cols.botRgb[1], bt));
        const bl = Math.round(lerpNum(cols.topRgb[2], cols.botRgb[2], bt));
        oCtx.fillStyle = `rgb(${r},${g},${bl})`;
        oCtx.fillRect(0, b * bandH, W, bandH + 1);
      }
    } else if (isFlat) {
      oCtx.fillStyle = cols.top;
      oCtx.fillRect(0, 0, W, Math.ceil(H * 0.55));
      oCtx.fillStyle = cols.bot;
      oCtx.fillRect(0, Math.floor(H * 0.55), W, Math.ceil(H * 0.45) + 1);
    } else {
      const bgGrad = oCtx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, cols.top);
      bgGrad.addColorStop(1, cols.bot);
      oCtx.fillStyle = bgGrad;
      oCtx.fillRect(0, 0, W, H);
    }

    // 2. Sinar Matahari dari Permukaan (dihilangkan di mode Flat agar bersih)
    if (camD < 1200 && !isFlat) {
      if (isPixel) {
        const rayAlpha = Math.max(0, (1 - camD / 1200) * 0.14);
        oCtx.fillStyle = `rgba(186, 230, 253, ${rayAlpha})`;
        for (let i = 0; i < 4; i++) {
          const baseRx = Math.round((W * (0.14 + i * 0.23) + Math.sin(now * 0.0008 + i) * 16) / 6) * 6;
          for (let step = 0; step < 8; step++) {
            const sy = Math.round((step * H * 0.1) / 4) * 4;
            const sw = 28 + step * 8;
            oCtx.fillRect(baseRx - 16 + step * 4, sy, sw, Math.ceil(H * 0.1) + 1);
          }
        }
      } else {
        const rayAlpha = Math.max(0, (1 - camD / 1200) * 0.16);
        for (let i = 0; i < 4; i++) {
          const rx = W * (0.14 + i * 0.23) + Math.sin(now * 0.0008 + i) * 16;
          const rGrad = oCtx.createLinearGradient(rx, 0, rx + 35, H * 0.8);
          rGrad.addColorStop(0, `rgba(186, 230, 253, ${rayAlpha})`);
          rGrad.addColorStop(1, "rgba(186, 230, 253, 0)");
          oCtx.fillStyle = rGrad;
          oCtx.beginPath();
          oCtx.moveTo(rx - 18, 0);
          oCtx.lineTo(rx + 22, 0);
          oCtx.lineTo(rx + 85, H);
          oCtx.lineTo(rx - 25, H);
          oCtx.closePath();
          oCtx.fill();
        }
      }
    }

    // 2B. Radar Sonar (Pixel / Modern; disembunyikan di Flat)
    if (!isFlat) {
      oCtx.save();
      const sonarCx = Math.round(W * 0.5);
      const sonarCy = Math.round(anchorY);
      const sonarMaxR = Math.min(W, H) * 0.44;
      if (isPixel) {
        oCtx.fillStyle = "rgba(56, 189, 248, 0.12)";
        for (let rIdx = 1; rIdx <= 3; rIdx++) {
          const rad = (sonarMaxR * rIdx) / 3;
          const dots = 36 + rIdx * 12;
          for (let s = 0; s < dots; s++) {
            const ang = (s / dots) * Math.PI * 2;
            const dx = Math.round((sonarCx + Math.cos(ang) * rad) / 3) * 3;
            const dy = Math.round((sonarCy + Math.sin(ang) * rad) / 3) * 3;
            oCtx.fillRect(dx, dy, 3, 3);
          }
        }
        const sweepAngle = (now * 0.00075) % (Math.PI * 2);
        for (let sd = 1; sd <= 12; sd++) {
          const dist = (sonarMaxR * sd) / 12;
          oCtx.fillStyle = `rgba(34, 211, 238, ${0.22 * (1 - sd / 14)})`;
          oCtx.fillRect(
            Math.round((sonarCx + Math.cos(sweepAngle) * dist) / 3) * 3,
            Math.round((sonarCy + Math.sin(sweepAngle) * dist) / 3) * 3,
            3,
            3
          );
        }
      } else {
        oCtx.strokeStyle = "rgba(56, 189, 248, 0.065)";
        oCtx.lineWidth = 1;
        for (let rIdx = 1; rIdx <= 3; rIdx++) {
          oCtx.beginPath();
          oCtx.arc(sonarCx, sonarCy, (sonarMaxR * rIdx) / 3, 0, Math.PI * 2);
          oCtx.stroke();
        }
        const sweepAngle = (now * 0.00075) % (Math.PI * 2);
        const sweepGrad = oCtx.createLinearGradient(
          sonarCx,
          sonarCy,
          sonarCx + Math.cos(sweepAngle) * sonarMaxR,
          sonarCy + Math.sin(sweepAngle) * sonarMaxR
        );
        sweepGrad.addColorStop(0, "rgba(34, 211, 238, 0.14)");
        sweepGrad.addColorStop(1, "rgba(34, 211, 238, 0)");
        oCtx.strokeStyle = sweepGrad;
        oCtx.lineWidth = 2;
        oCtx.beginPath();
        oCtx.moveTo(sonarCx, sonarCy);
        oCtx.lineTo(sonarCx + Math.cos(sweepAngle) * sonarMaxR, sonarCy + Math.sin(sweepAngle) * sonarMaxR);
        oCtx.stroke();
      }
      oCtx.restore();
    }

    // 2C. Partikel Plankton (kecil 1x1px & melayang acak pelan untuk semua tema)
    if (!isFlat) {
      oCtx.save();
      for (let i = 0; i < 10; i++) {
        const baseX = (Math.sin(i * 47.13) * 0.5 + 0.5) * W;
        const baseY = (((i * 83 + camD * 0.65) % H) + H) % H;
        const px = Math.round((baseX + Math.sin(now * 0.00028 + i * 2.1) * 14 + W) % W);
        const py = Math.round((baseY + Math.cos(now * 0.00024 + i * 1.7) * 12 + H) % H);
        oCtx.fillStyle = `rgba(226, 232, 240, ${0.18 + (i % 4) * 0.07})`;
        oCtx.fillRect(px, py, 1, 1);
      }
      oCtx.restore();
    }

    // 3. Siluet Tebing Palung & Rumput Laut
    if (isPixel) {
      oCtx.fillStyle = "rgba(2, 10, 24, 0.62)";
      for (let sx = 0; sx < W; sx += 8) {
        const rawY = H * 0.85 + Math.sin(sx * 0.008 + now * 0.0006) * 14 + Math.cos(sx * 0.015) * 8;
        const sy = Math.floor(rawY / 8) * 8;
        oCtx.fillRect(sx, sy, 8, H - sy);
      }

      oCtx.fillStyle = "rgba(4, 24, 42, 0.68)";
      oceanWorld.kelps.forEach((k) => {
        const kx = Math.round((k.xNorm * W) / 6) * 6;
        const kelpH = H * k.heightFactor;
        const segCount = Math.max(4, Math.floor(kelpH / 12));
        const baseScroll = (camD * 0.35) % (H * 0.5);
        const baseY = H + 20 - baseScroll * 0.25;
        for (let seg = 0; seg < segCount; seg++) {
          const sway = Math.round((Math.sin(now * 0.002 + k.phase + seg * 0.45) * (seg * 1.4)) / 6) * 6;
          const segW = seg < 2 ? 12 : 6;
          oCtx.fillRect(kx + sway, Math.round(baseY - seg * 12), segW, 12);
        }
      });
    } else {
      oCtx.fillStyle = isFlat ? "rgba(4, 16, 34, 0.48)" : "rgba(2, 10, 24, 0.52)";
      oCtx.beginPath();
      oCtx.moveTo(0, H);
      oCtx.lineTo(0, H * 0.84);
      for (let x = 0; x <= W + 40; x += 40) {
        const y = H * 0.85 + Math.sin(x * 0.008 + now * 0.0006) * 14 + Math.cos(x * 0.015) * 8;
        oCtx.lineTo(x, y);
      }
      oCtx.lineTo(W, H);
      oCtx.closePath();
      oCtx.fill();

      if (!isFlat) {
        oCtx.fillStyle = "rgba(2, 10, 22, 0.45)";
        oceanWorld.kelps.forEach((k) => {
          const kx = k.xNorm * W;
          const sway = Math.sin(now * 0.0014 + k.phase) * 12;
          const kelpH = H * k.heightFactor;
          const baseScroll = (camD * 0.35) % (H * 0.5);
          const baseY = H + 30 - baseScroll * 0.25;
          oCtx.beginPath();
          oCtx.moveTo(kx - 10, baseY);
          oCtx.quadraticCurveTo(kx + sway, baseY - kelpH * 0.55, kx + sway * 0.6, baseY - kelpH);
          oCtx.quadraticCurveTo(kx + 12 + sway * 0.4, baseY - kelpH * 0.45, kx + 10, baseY);
          oCtx.closePath();
          oCtx.fill();
        });
      }
    }

    // 4. Garis Horizontal Milestone Kedalaman (Putus-Putus ala Krillion!)
    OCEAN_MILESTONES.forEach((ms) => {
      const myY = anchorY + (ms.depth - camD) * pxPerMeter;
      if (myY > 56 && myY < H - 30) {
        oCtx.save();
        oCtx.setLineDash([5, 5]);
        oCtx.strokeStyle = ms.color + "55";
        oCtx.lineWidth = 1;
        oCtx.beginPath();
        oCtx.moveTo(16, myY);
        oCtx.lineTo(W - 62, myY);
        oCtx.stroke();
        oCtx.setLineDash([]);
        oCtx.font = "700 10px Outfit, monospace";
        oCtx.fillStyle = ms.color + "bb";
        oCtx.textAlign = "right";
        oCtx.fillText(ms.label, W - 66, myY - 5);
        oCtx.restore();
      }
    });

    // Garis posisi kedalaman pemain saat ini (Putus-putus putih terang saat descend)
    if (oceanWorld.diveActive) {
      oCtx.save();
      oCtx.setLineDash([4, 4]);
      oCtx.strokeStyle = "rgba(226, 232, 240, 0.38)";
      oCtx.lineWidth = 1;
      oCtx.beginPath();
      oCtx.moveTo(12, anchorY);
      oCtx.lineTo(W - 58, anchorY);
      oCtx.stroke();
      oCtx.restore();
    }
    } // end if (!isKrilion)

    // 4A. Pertanyaan Sonar Menyatu di Dalam Laut (muncul halus SETELAH intro ronde selesai)
    const phasePlayingEl = document.getElementById("phase-playing");
    const isPlayingVisible = phasePlayingEl && !phasePlayingEl.classList.contains("hidden");
    const isRoundIntroActive = Boolean(
      window.GameFX && typeof window.GameFX.isIntroActive === "function" && window.GameFX.isIntroActive()
    );
    if (
      isPlayingVisible &&
      !isRoundIntroActive &&
      !oceanWorld.diveActive &&
      !oceanWorld.rarestBanner &&
      oceanWorld.currentPrompt
    ) {
      const pr = oceanWorld.currentPrompt;
      const swayY = Math.sin(now * 0.0014) * 3;
      const fontSize = W < 480 ? 17 : 21;
      const maxPromptW = Math.min(W - 76, 480);

      oCtx.save();
      if (window.GameFX && typeof window.GameFX.getIntroEnd === "function") {
        const sinceIntro = now - window.GameFX.getIntroEnd();
        if (sinceIntro >= 0 && sinceIntro < 300) {
          oCtx.globalAlpha = sinceIntro / 300;
        }
      }
      oCtx.font = isPixel
        ? `700 ${fontSize}px 'Pixelify Sans', 'Silkscreen', monospace`
        : `800 ${fontSize}px Outfit, sans-serif`;
      const words = pr.title.split(/\s+/);
      let line = "";
      const lines = [];
      for (let wi = 0; wi < words.length; wi++) {
        const test = line ? line + " " + words[wi] : words[wi];
        if (oCtx.measureText(test).width > maxPromptW && line) {
          lines.push(line);
          line = words[wi];
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
      const visibleLines = lines.slice(0, 3);

      const lineH = fontSize + 6;
      const textBlockH = visibleLines.length * lineH;
      const maxTextW = Math.max(
        180,
        ...visibleLines.map((ln) => oCtx.measureText(ln).width)
      );
      const boxW = Math.round(Math.min(W - 32, maxTextW + 72));
      const boxH = Math.round(textBlockH + (pr.theme ? 48 : 34));
      const centerX = Math.round(W * 0.5);
      const vv = window.visualViewport;
      const visibleTopInCanvas = vv ? Math.max(0, vv.offsetTop - rect.top) : Math.max(0, -rect.top);
      const visibleBottomInCanvas = vv
        ? Math.min(H, vv.offsetTop + vv.height - rect.top)
        : Math.min(H, window.innerHeight - rect.top);
      const visibleH = Math.max(120, visibleBottomInCanvas - visibleTopInCanvas);
      const isKeyboardCompact =
        visibleH < H - 80 ||
        (document.activeElement && document.activeElement.id === "input-answer" && W <= 768);
      const defaultCenterY = Math.max(88 + boxH * 0.5, Math.min(H * 0.28, anchorY - 92));
      const isPufferActive = Boolean(oceanWorld.pufferState);
      const compactCenterY = isPufferActive
        ? visibleTopInCanvas + boxH * 0.5 + 8
        : visibleTopInCanvas +
          Math.min(visibleH - boxH * 0.5 - 78, Math.max(boxH * 0.5 + 14, visibleH * 0.28));
      const targetPromptY = isKeyboardCompact
        ? Math.max(visibleTopInCanvas + boxH * 0.5 + 8, compactCenterY)
        : defaultCenterY;
      oceanWorld.promptY =
        oceanWorld.promptY == null ? targetPromptY : lerpNum(oceanWorld.promptY, targetPromptY, 0.2);
      const centerY = Math.round(oceanWorld.promptY + (isFlat ? 0 : swayY));
      const rx = Math.round(boxW * 0.5);
      const ry = Math.round(boxH * 0.5);
      const fx = centerX - rx;
      const fy = centerY - ry;
      oceanWorld.promptBottomY = fy + boxH;
      oceanWorld.visibleBottomY = visibleBottomInCanvas;

      if (isPixel) {
        // Bingkai Tablet Soal 16-Bit RPG / Sonar Pixel
        oCtx.fillStyle = "#020813";
        oCtx.fillRect(fx + 4, fy + 4, boxW, boxH);
        oCtx.fillStyle = "#061830";
        oCtx.fillRect(fx, fy, boxW, boxH);

        oCtx.fillStyle = "rgba(125, 211, 252, 0.06)";
        for (let sy = fy + 4; sy < fy + boxH - 4; sy += 4) {
          oCtx.fillRect(fx + 3, sy, boxW - 6, 2);
        }

        oCtx.strokeStyle = "#38bdf8";
        oCtx.lineWidth = 3;
        oCtx.strokeRect(fx, fy, boxW, boxH);
        oCtx.strokeStyle = "rgba(186, 230, 253, 0.45)";
        oCtx.lineWidth = 1;
        oCtx.strokeRect(fx + 4, fy + 4, boxW - 8, boxH - 8);

        const rivetBlink = Math.floor(now / 320) % 2 === 0;
        const rivetCol = rivetBlink ? "#5eead4" : "#38bdf8";
        [
          [fx + 6, fy + 6],
          [fx + boxW - 10, fy + 6],
          [fx + 6, fy + boxH - 10],
          [fx + boxW - 10, fy + boxH - 10]
        ].forEach(([px, py]) => {
          oCtx.fillStyle = rivetCol;
          oCtx.fillRect(px, py, 4, 4);
        });

        oCtx.textAlign = "center";
        oCtx.textBaseline = "middle";
        let startTextY = centerY - (textBlockH - lineH) * 0.5;
        if (pr.theme) {
          oCtx.font = "700 10px 'Silkscreen', monospace";
          oCtx.fillStyle = "#5eead4";
          oCtx.fillText(`🪸 ${pr.theme}`, centerX, fy + 16);
          startTextY += 8;
        }
        oCtx.font = `700 ${fontSize}px 'Pixelify Sans', 'Silkscreen', monospace`;
        visibleLines.forEach((ln, idx) => {
          const ty = Math.round(startTextY + idx * lineH);
          oCtx.fillStyle = "#020813";
          oCtx.fillText(ln, centerX + 2, ty + 2);
          oCtx.fillStyle = "#f0f9ff";
          oCtx.fillText(ln, centerX, ty);
        });
      } else if (isFlat) {
        // Minimalis Flat Clean Prompt Box
        oCtx.fillStyle = "#0f2544";
        oCtx.strokeStyle = "#38bdf8";
        oCtx.lineWidth = 2;
        oCtx.beginPath();
        oCtx.roundRect(fx, fy, boxW, boxH, 12);
        oCtx.fill();
        oCtx.stroke();

        oCtx.textAlign = "center";
        oCtx.textBaseline = "middle";
        let startTextY = centerY - (textBlockH - lineH) * 0.5;
        if (pr.theme) {
          oCtx.font = "700 10px Outfit, sans-serif";
          oCtx.fillStyle = "#5eead4";
          oCtx.fillText(`🪸 ${pr.theme}`, centerX, fy + 16);
          startTextY += 8;
        }
        oCtx.font = `800 ${fontSize}px Outfit, sans-serif`;
        oCtx.fillStyle = "#f8fafc";
        visibleLines.forEach((ln, idx) => {
          oCtx.fillText(ln, centerX, startTextY + idx * lineH);
        });
      } else {
        // Modern Bioluminescent Monolith (Asli)
        const bioGlow = 0.55 + 0.35 * Math.sin(now * 0.0025);
        const monoGrad = oCtx.createLinearGradient(centerX, centerY - ry, centerX, centerY + ry);
        monoGrad.addColorStop(0, "rgba(14, 48, 86, 0.80)");
        monoGrad.addColorStop(1, "rgba(7, 26, 52, 0.86)");
        oCtx.fillStyle = monoGrad;
        oCtx.strokeStyle = `rgba(94, 234, 212, ${0.48 * bioGlow + 0.25})`;
        oCtx.lineWidth = 2.2;
        oCtx.beginPath();
        oCtx.moveTo(centerX - rx + 14, centerY - ry + 4);
        oCtx.lineTo(centerX - rx * 0.35, centerY - ry - 3);
        oCtx.lineTo(centerX + rx * 0.3, centerY - ry - 2);
        oCtx.lineTo(centerX + rx - 12, centerY - ry + 5);
        oCtx.lineTo(centerX + rx + 5, centerY - ry * 0.25);
        oCtx.lineTo(centerX + rx + 2, centerY + ry * 0.45);
        oCtx.lineTo(centerX + rx - 16, centerY + ry + 3);
        oCtx.lineTo(centerX + rx * 0.25, centerY + ry + 5);
        oCtx.lineTo(centerX - rx * 0.3, centerY + ry + 2);
        oCtx.lineTo(centerX - rx + 12, centerY + ry + 4);
        oCtx.lineTo(centerX - rx - 4, centerY + ry * 0.35);
        oCtx.lineTo(centerX - rx - 2, centerY - ry * 0.35);
        oCtx.closePath();
        oCtx.fill();
        oCtx.stroke();

        // Tekstur garis-garis halus di dalam monolith
        oCtx.save();
        oCtx.clip();
        oCtx.strokeStyle = "rgba(125, 211, 252, 0.09)";
        oCtx.lineWidth = 1;
        for (let sy = centerY - ry - 6; sy <= centerY + ry + 6; sy += 5) {
          oCtx.beginPath();
          oCtx.moveTo(centerX - rx - 8, sy);
          oCtx.lineTo(centerX + rx + 8, sy + 3);
          oCtx.stroke();
        }
        oCtx.restore();

        // Urat karang & polip bioluminesensi di tepi monolith
        oCtx.strokeStyle = `rgba(56, 189, 248, ${0.42 * bioGlow + 0.12})`;
        oCtx.lineWidth = 1.4;
        oCtx.beginPath();
        oCtx.moveTo(centerX - rx + 10, centerY + ry * 0.3);
        oCtx.quadraticCurveTo(centerX - rx + 24, centerY, centerX - rx + 16, centerY - ry * 0.45);
        oCtx.moveTo(centerX + rx - 10, centerY - ry * 0.3);
        oCtx.quadraticCurveTo(centerX + rx - 24, centerY + 4, centerX + rx - 14, centerY + ry * 0.45);
        oCtx.stroke();

        const polypPts = [
          [centerX - rx + 6, centerY - ry * 0.65],
          [centerX + rx - 8, centerY - ry * 0.6],
          [centerX - rx + 14, centerY + ry * 0.65],
          [centerX + rx - 12, centerY + ry * 0.6]
        ];
        polypPts.forEach(([px, py], pi) => {
          const pAlpha = 0.35 + 0.55 * Math.sin(now * 0.0035 + pi * 1.4);
          oCtx.fillStyle = pi % 2 === 0 ? `rgba(52, 211, 153, ${pAlpha})` : `rgba(34, 211, 238, ${pAlpha})`;
          oCtx.beginPath();
          oCtx.arc(px, py, 2.4, 0, Math.PI * 2);
          oCtx.fill();
        });

        oCtx.textAlign = "center";
        oCtx.textBaseline = "middle";
        let startTextY = centerY - (textBlockH - lineH) * 0.5;
        if (pr.theme) {
          oCtx.font = "700 10px Outfit, sans-serif";
          oCtx.fillStyle = "rgba(94, 234, 212, 0.84)";
          oCtx.fillText(`🪸 ${pr.theme}`, centerX, centerY - ry + 16);
          startTextY += 8;
        }
        oCtx.font = `800 ${fontSize}px Outfit, sans-serif`;
        oCtx.fillStyle = "rgba(240, 249, 255, 0.97)";
        oCtx.shadowColor = "rgba(56, 189, 248, 0.52)";
        oCtx.shadowBlur = 12;
        visibleLines.forEach((ln, idx) => {
          oCtx.fillText(ln, centerX, startTextY + idx * lineH);
        });
      }
      oCtx.restore();
    }

    // 4B. Pengumuman Jawaban Terlangka (Relik Sonar Bioluminesensi di Zona Atas, aman dari kapal & penggaris)
    if (oceanWorld.rarestBanner && !oceanWorld.diveActive) {
      const rb = oceanWorld.rarestBanner;
      const elapsedSec = Math.max(0, (now - rb.startTime) / 1000);
      const swayY = Math.sin(now * 0.0015) * 3;
      const fadeAlpha = Math.min(0.95, elapsedSec * 1.4);
      const maxW = Math.min(W - 104, 430);

      oCtx.save();
      oCtx.globalAlpha = fadeAlpha;
      oCtx.textAlign = "center";
      oCtx.textBaseline = "middle";

      // Bungkus kata fakta terlebih dahulu agar tinggi panel presisi
      const factLines = [];
      if (rb.fact) {
        oCtx.font = "500 12px 'Pixelify Sans', sans-serif";
        const words = rb.fact.split(/\s+/);
        let line = "";
        for (let wi = 0; wi < words.length; wi++) {
          const testLine = line ? line + " " + words[wi] : words[wi];
          if (oCtx.measureText(testLine).width > maxW - 36 && line) {
            factLines.push(line);
            line = words[wi];
            if (factLines.length >= 2) break;
          } else {
            line = testLine;
          }
        }
        if (line && factLines.length < 2) factLines.push(line);
      }

      const titleFont = W < 480 ? 14 : 16;
      oCtx.font = `700 ${titleFont}px 'Pixelify Sans', 'Silkscreen', monospace`;
      const titleW = Math.min(maxW - 32, oCtx.measureText(rb.title).width);
      const boxW = Math.round(Math.max(220, Math.min(maxW, Math.max(titleW + 44, maxW * 0.88))));
      const boxH = Math.round(62 + factLines.length * 16);
      const centerX = Math.round(Math.min(W * 0.5, (W - 64) * 0.5 + 8));
      const centerY = Math.round(Math.max(76 + boxH * 0.5, Math.min(H * 0.21, anchorY - 115)) + (isFlat ? 0 : swayY));
      const fx = Math.round(centerX - boxW * 0.5);
      const fy = Math.round(centerY - boxH * 0.5);

      if (isPixel) {
        if (elapsedSec < 1.8) {
          const ringPad = Math.round(elapsedSec * 24);
          oCtx.strokeStyle = `rgba(56, 189, 248, ${Math.max(0, 0.45 - elapsedSec * 0.24)})`;
          oCtx.lineWidth = 2;
          oCtx.strokeRect(fx - ringPad, fy - Math.round(ringPad * 0.5), boxW + ringPad * 2, boxH + ringPad);
        }
        oCtx.fillStyle = "#020813";
        oCtx.fillRect(fx + 4, fy + 4, boxW, boxH);
        oCtx.fillStyle = "#061830";
        oCtx.fillRect(fx, fy, boxW, boxH);
        oCtx.strokeStyle = "#38bdf8";
        oCtx.lineWidth = 2;
        oCtx.strokeRect(fx, fy, boxW, boxH);
        oCtx.fillStyle = "#5eead4";
        oCtx.fillRect(centerX - 36, fy - 1, 72, 3);
        oCtx.font = "700 9px 'Silkscreen', monospace";
        oCtx.fillStyle = "#5eead4";
        oCtx.fillText(activeLang === "en" ? "💎 RAREST DISCOVERY" : "💎 TEMUAN TERLANGKA", centerX, fy + 13);
        oCtx.font = `700 ${titleFont}px 'Pixelify Sans', 'Silkscreen', monospace`;
        oCtx.fillStyle = "#f0f9ff";
        oCtx.fillText(rb.title, centerX, fy + 33, boxW - 28);
        if (factLines.length > 0) {
          oCtx.font = "500 12px 'Pixelify Sans', sans-serif";
          oCtx.fillStyle = "#bae6fd";
          factLines.forEach((ln, idx) => oCtx.fillText(ln, centerX, fy + 53 + idx * 16));
        }
      } else {
        if (!isFlat && elapsedSec < 1.8) {
          const ringR = 24 + elapsedSec * 70;
          oCtx.strokeStyle = `rgba(56, 189, 248, ${Math.max(0, 0.38 - elapsedSec * 0.2)})`;
          oCtx.lineWidth = 1.5;
          oCtx.beginPath();
          oCtx.ellipse(centerX, centerY, boxW * 0.5 + ringR * 0.45, boxH * 0.5 + ringR * 0.25, 0, 0, Math.PI * 2);
          oCtx.stroke();
        }
        if (isFlat) {
          oCtx.fillStyle = "#0f2544";
          oCtx.strokeStyle = "#38bdf8";
          oCtx.lineWidth = 2;
        } else {
          const relicGrad = oCtx.createLinearGradient(centerX, fy, centerX, fy + boxH);
          relicGrad.addColorStop(0, "rgba(12, 42, 74, 0.62)");
          relicGrad.addColorStop(1, "rgba(5, 20, 42, 0.72)");
          oCtx.fillStyle = relicGrad;
          oCtx.strokeStyle = "rgba(56, 189, 248, 0.42)";
          oCtx.lineWidth = 1.5;
        }
        oCtx.beginPath();
        oCtx.roundRect(fx, fy, boxW, boxH, 14);
        oCtx.fill();
        oCtx.stroke();
        if (!isFlat) {
          oCtx.strokeStyle = "rgba(94, 234, 212, 0.75)";
          oCtx.lineWidth = 2;
          oCtx.beginPath();
          oCtx.moveTo(centerX - 36, fy);
          oCtx.lineTo(centerX + 36, fy);
          oCtx.stroke();
        }
        oCtx.font = "800 9.5px Outfit, sans-serif";
        oCtx.fillStyle = "#5eead4";
        oCtx.fillText(activeLang === "en" ? "💎 RAREST DISCOVERY" : "💎 TEMUAN TERLANGKA", centerX, fy + 13);
        oCtx.font = `800 ${titleFont}px Outfit, sans-serif`;
        oCtx.fillStyle = "#f0f9ff";
        if (!isFlat) {
          oCtx.shadowColor = "rgba(34, 211, 238, 0.4)";
          oCtx.shadowBlur = 10;
        }
        oCtx.fillText(rb.title, centerX, fy + 33, boxW - 28);
        oCtx.shadowBlur = 0;
        if (factLines.length > 0) {
          oCtx.font = "500 11.5px 'Plus Jakarta Sans', sans-serif";
          oCtx.fillStyle = "#bae6fd";
          factLines.forEach((ln, idx) => oCtx.fillText(ln, centerX, fy + 53 + idx * 16));
        }
      }
      oCtx.restore();
    }

    // Mode Khusus Estafet Palung (Puffer Party Arena Melingkar)
    if (
      currentRoom &&
      currentRoom.settings &&
      currentRoom.settings.gameMode === "puffer" &&
      oceanWorld.pufferState
    ) {
      drawPufferTrenchArena(oCtx, W, H, now, isPixel, isFlat);
      return;
    }

    // 5. Biota Laut Melintas di Air (dihilangkan pada Mode Teror Megalodon agar fokus ke predator!)
    if (!isMegalodonMode) {
      oceanWorld.creatures.forEach((c) => {
        c.xNorm += c.speed;
        if (c.xNorm < 0.06) c.xNorm = 0.88;
        if (c.xNorm > 0.88) c.xNorm = 0.06;
        const cy = anchorY + (c.depth - camD) * pxPerMeter;
        if (cy > 45 && cy < H - 25) {
          oCtx.save();
          if (c.glow || camD > 1200) {
            oCtx.shadowColor = c.glow || "#38bdf8";
            oCtx.shadowBlur = 12;
          }
          oCtx.globalAlpha = oceanWorld.diveActive ? 0.88 : 0.45;
          oCtx.font = `${c.size}px sans-serif`;
          oCtx.textAlign = "center";
          oCtx.textBaseline = "middle";
          oCtx.fillText(c.emoji, c.xNorm * W, cy);
          oCtx.restore();
        }
      });
    }

    // 6. Partikel Salju Laut & Gelembung Naik
    oceanWorld.particles.forEach((p) => {
      p.yNorm -= p.speed + (speedM * 0.0009);
      if (p.yNorm < 0) {
        p.yNorm = 1;
        p.xNorm = Math.random();
      }
      oCtx.fillStyle =
        camD > 2000
          ? `rgba(192, 132, 252, ${p.alpha})`
          : `rgba(186, 230, 253, ${p.alpha})`;
      if (isPixel) {
        const pSz = Math.max(2, Math.round(p.r * 1.6));
        oCtx.fillRect(Math.round((p.xNorm * W) / 2) * 2, Math.round((p.yNorm * H) / 2) * 2, pSz, pSz);
      } else {
        oCtx.beginPath();
        oCtx.arc(p.xNorm * W, p.yNorm * H, p.r, 0, Math.PI * 2);
        oCtx.fill();
      }
    });

    // 7. Penggaris Kedalaman di Tepi Kanan (-100m, -200m...) + Jarum "YOU"
    oCtx.save();
    const rulerX = Math.round(W - 12);
    const startTick = Math.max(0, Math.floor((camD - H / (2 * pxPerMeter)) / 25) * 25);
    const endTick = Math.ceil((camD + H / (2 * pxPerMeter)) / 25) * 25;

    if (isPixel) {
      oCtx.fillStyle = "rgba(148, 163, 184, 0.3)";
      oCtx.fillRect(rulerX, 60, 2, H - 80);
      oCtx.font = "700 8px 'Silkscreen', monospace";
      oCtx.textAlign = "right";
      for (let m = startTick; m <= endTick; m += 25) {
        const ty = Math.round(anchorY + (m - camD) * pxPerMeter);
        if (ty > 64 && ty < H - 22) {
          const isMajor = m % 100 === 0;
          oCtx.fillStyle = isMajor ? "rgba(186, 230, 253, 0.65)" : "rgba(148, 163, 184, 0.3)";
          oCtx.fillRect(rulerX - (isMajor ? 10 : 5), ty, isMajor ? 10 : 5, 2);
          if (isMajor) {
            oCtx.fillStyle = "rgba(203, 213, 225, 0.8)";
            oCtx.fillText(`-${m}m`, rulerX - 13, ty + 3);
          }
        }
      }
      oCtx.fillStyle = "#facc15";
      oCtx.fillRect(rulerX - 12, Math.round(anchorY) - 2, 10, 4);
      oCtx.fillRect(rulerX - 15, Math.round(anchorY) - 1, 3, 2);
      oCtx.font = "700 8px 'Silkscreen', monospace";
      oCtx.fillText("YOU", rulerX - 18, anchorY + 3);
    } else {
      oCtx.strokeStyle = "rgba(148, 163, 184, 0.25)";
      oCtx.lineWidth = 1;
      oCtx.beginPath();
      oCtx.moveTo(rulerX, 60);
      oCtx.lineTo(rulerX, H - 20);
      oCtx.stroke();

      oCtx.font = "600 9px monospace";
      oCtx.textAlign = "right";
      for (let m = startTick; m <= endTick; m += 25) {
        const ty = anchorY + (m - camD) * pxPerMeter;
        if (ty > 64 && ty < H - 22) {
          const isMajor = m % 100 === 0;
          oCtx.strokeStyle = isMajor ? "rgba(186, 230, 253, 0.55)" : "rgba(148, 163, 184, 0.25)";
          oCtx.beginPath();
          oCtx.moveTo(rulerX - (isMajor ? 10 : 5), ty);
          oCtx.lineTo(rulerX, ty);
          oCtx.stroke();
          if (isMajor) {
            oCtx.fillStyle = "rgba(203, 213, 225, 0.72)";
            oCtx.fillText(`-${m}m`, rulerX - 13, ty + 3);
          }
        }
      }
      oCtx.fillStyle = "#facc15";
      oCtx.beginPath();
      oCtx.moveTo(rulerX - 14, anchorY);
      oCtx.lineTo(rulerX - 2, anchorY - 4);
      oCtx.lineTo(rulerX - 2, anchorY + 4);
      oCtx.closePath();
      oCtx.fill();
      oCtx.font = "800 9px Outfit, sans-serif";
      oCtx.fillText("YOU", rulerX - 17, anchorY + 3);
    }
    oCtx.restore();

    // 8. Render Kapal Selam PALUNG.IO Pemain (Transisi Meluncur Halus di Air, Tidak Teleport!)
    if (!oceanWorld.subPos) oceanWorld.subPos = {};
    const smoothSubPos = (id, targetX, targetY) => {
      const prev = oceanWorld.subPos[id];
      if (!prev) {
        oceanWorld.subPos[id] = { x: targetX, y: targetY };
        return oceanWorld.subPos[id];
      }
      prev.x = lerpNum(prev.x, targetX, 0.085);
      prev.y = lerpNum(prev.y, targetY, 0.14);
      return prev;
    };

    const otherPlayersTrack = [];
    if (oceanWorld.diveActive || oceanWorld.showRevealTags) {
      const pProg = oceanWorld.diveActive ? diveProgress : 1;
      const isDivingNow = oceanWorld.diveActive;
      const count = oceanWorld.diveResults.length || 1;
      oceanWorld.diveResults.forEach((r, idx) => {
        const startD = Math.max(0, (r.totalDepth || 0) - (r.depthGained || 0));
        const curD = startD + (r.depthGained || 0) * pProg;
        const targetX = count === 1 ? W * 0.5 : W * (0.18 + (idx / (count - 1)) * 0.62);
        const bob = isDivingNow ? 0 : Math.sin(now * 0.0025 + idx) * 4;
        const targetY = anchorY + (curD - camD) * pxPerMeter + bob;
        const pos = smoothSubPos(r.playerId, targetX, targetY);
        const laneX = pos.x;
        const dy = pos.y;
        const isMe = r.playerId === oceanWorld.diveMyId;
        if (!isMe) {
          otherPlayersTrack.push({
            name: r.playerName,
            depth: curD,
            color: r.playerColor || "#38bdf8",
            y: dy,
            laneX
          });
        }
        if (dy > 48 && dy < H - 35) {
          const wordTag = r.answered
            ? `"${r.canonicalName.toUpperCase()}" ${r.isCollision ? "💥" : `+${r.depthGained}m`}`
            : "0m";
          drawPalungSubmarine(
            oCtx,
            laneX,
            dy,
            now,
            isMe ? 1.15 : 0.85,
            isMe,
            r.playerColor,
            r.playerAvatar,
            `${r.playerName.slice(0, 8)} • ${Math.round(curD)}m`,
            isMe || pProg > 0.35 ? wordTag : null,
            r.isCollision,
            r.isSoleExplorer,
            camD,
            isDivingNow
          );
        }
      });
    } else if (currentRoom && currentRoom.players) {
      const myId = isLocalOfflineGame ? "me" : socket ? socket.id : "me";
      const players = currentRoom.players;
      const count = players.length || 1;
      players.forEach((p, idx) => {
        const isMe = p.id === myId;
        const pDepth = p.totalDepth || 0;
        const targetX = isMe
          ? W * 0.24
          : W * (0.45 + ((idx % Math.max(1, count - 1)) / Math.max(1, count)) * 0.38);
        const targetY = isMe
          ? anchorY + Math.sin(now * 0.0025) * 5
          : anchorY + (pDepth - camD) * pxPerMeter + Math.sin(now * 0.002 + idx) * 4;
        const pos = smoothSubPos(p.id, targetX, targetY);
        const laneX = pos.x;
        const py = pos.y;
        if (!isMe) {
          otherPlayersTrack.push({
            name: p.name,
            depth: pDepth,
            color: p.color || "#38bdf8",
            y: py,
            laneX
          });
        }
        if (py > 60 && py < H - 65) {
          oCtx.save();
          if (!isMe) oCtx.globalAlpha = 0.65;
          drawPalungSubmarine(
            oCtx,
            laneX,
            py,
            now,
            isMe ? 1.05 : 0.74,
            isMe,
            p.color,
            p.avatar,
            isMe ? null : `${p.name.slice(0, 7)} (${pDepth}m)`,
            null,
            false,
            false,
            camD,
            false
          );
          oCtx.restore();
        }
      });
    }

    // 8B. Animasi Teror Megalodon (Berpatroli -> Melesat Menyenggol Kapal Korban -> Pergi Menghilang!)
    if (currentRoom && currentRoom.settings && currentRoom.settings.gameMode === "puffer") {
      const drawMegalodon = (mx, my, scale, alpha, tailSpeed = 0.01) => {
        oCtx.save();
        oCtx.translate(Math.round(mx), Math.round(my));
        oCtx.scale(scale, scale);
        oCtx.globalAlpha = alpha;

        if (isPixel) {
          const g = 4;
          const mpx = (gx, gy, gw, gh, c) => {
            oCtx.fillStyle = c;
            oCtx.fillRect(gx * g, gy * g, gw * g, gh * g);
          };
          const tailWag = Math.round(Math.sin(now * tailSpeed) * 2);

          mpx(-6, -11, 2, 3, "#0f172a");
          mpx(-5, -9, 4, 4, "#334155");
          mpx(-4, -10, 2, 1, "#475569");
          mpx(-11, -4, 24, 7, "#1e293b");
          mpx(-8, -5, 19, 2, "#334155");
          mpx(13, -3, 5, 5, "#1e293b");
          mpx(18, -2, 2, 3, "#0f172a");
          mpx(-9, 2, 20, 2, "#475569");
          mpx(-3, 4, 5, 2, "#1e293b");
          mpx(-15, -2 + Math.round(tailWag * 0.5), 4, 4, "#1e293b");
          mpx(-19, -6 + tailWag, 4, 5, "#0f172a");
          mpx(-19, 1 + tailWag, 4, 5, "#0f172a");
          mpx(11, 2, 1, 1, "#f8fafc");
          mpx(13, 2, 1, 1, "#f8fafc");
          mpx(15, 2, 1, 1, "#f8fafc");
          mpx(17, 1, 1, 1, "#f8fafc");
          mpx(5, -2, 1, 4, "#020813");
          mpx(7, -2, 1, 4, "#020813");
          mpx(9, -2, 1, 4, "#020813");
          mpx(13, -2, 1, 1, "#fb7185");
          mpx(14, -2, 1, 1, "#ffe4e6");
          oCtx.restore();
          return;
        }

        // Vector Megalodon (Flat & Asli Modern)
        const tailWag = Math.sin(now * tailSpeed) * 10;
        if (isFlat) {
          oCtx.fillStyle = "#1e293b";
        } else {
          const sharkGrad = oCtx.createLinearGradient(-70, -24, 75, 24);
          sharkGrad.addColorStop(0, "#1e293b");
          sharkGrad.addColorStop(0.55, "#334155");
          sharkGrad.addColorStop(1, "#0f172a");
          oCtx.fillStyle = sharkGrad;
        }
        oCtx.beginPath();
        oCtx.moveTo(78, 2);
        oCtx.quadraticCurveTo(45, -24, -10, -22);
        oCtx.lineTo(-24, -46);
        oCtx.quadraticCurveTo(-22, -22, -46, -12);
        oCtx.lineTo(-82, -28 + tailWag);
        oCtx.lineTo(-66, tailWag * 0.5);
        oCtx.lineTo(-80, 22 + tailWag);
        oCtx.lineTo(-44, 12);
        oCtx.quadraticCurveTo(10, 24, 62, 12);
        oCtx.quadraticCurveTo(74, 8, 78, 2);
        oCtx.closePath();
        oCtx.fill();
        oCtx.fillStyle = "#e2e8f0";
        oCtx.beginPath();
        oCtx.moveTo(48, 8);
        oCtx.lineTo(52, 13);
        oCtx.lineTo(56, 8);
        oCtx.lineTo(60, 13);
        oCtx.lineTo(64, 7);
        oCtx.lineTo(68, 12);
        oCtx.lineTo(72, 6);
        oCtx.closePath();
        oCtx.fill();
        oCtx.strokeStyle = "rgba(15, 23, 42, 0.85)";
        oCtx.lineWidth = 2;
        for (let gi = 0; gi < 3; gi++) {
          oCtx.beginPath();
          oCtx.moveTo(22 - gi * 6, -6);
          oCtx.lineTo(20 - gi * 6, 8);
          oCtx.stroke();
        }
        oCtx.fillStyle = "#fb7185";
        if (!isFlat) {
          oCtx.shadowColor = "rgba(244, 63, 94, 0.9)";
          oCtx.shadowBlur = 8;
        }
        oCtx.beginPath();
        oCtx.arc(54, -4, 2.8, 0, Math.PI * 2);
        oCtx.fill();
        oCtx.restore();
      };

      if (!oceanWorld.diveActive && !oceanWorld.rarestBanner) {
        // Patroli Megalodon di kejauhan selama ronde berlangsung
        const patrolX = ((now * 0.055) % (W + 320)) - 160;
        const patrolY = anchorY - 46 + Math.sin(now * 0.002) * 10;
        drawMegalodon(patrolX, patrolY, 0.72, 0.36, 0.008);

        // Serangan cepat tengah ronde (Panic Bite) melintas di depan kapal
        if (oceanWorld.megalodonPanicStart) {
          const pElapsed = (now - oceanWorld.megalodonPanicStart) / 1000;
          if (pElapsed >= 0 && pElapsed <= 1.25) {
            const pProg = pElapsed / 1.25;
            const px = lerpNum(-180, W + 200, pProg);
            drawMegalodon(px, anchorY + 4, 1.08, 0.94, 0.025);
          } else {
            oceanWorld.megalodonPanicStart = null;
          }
        }
      } else if (oceanWorld.pufferVictimId && oceanWorld.megalodonStrikeStart) {
        const vic =
          oceanWorld.diveResults.find((r) => r.playerId === oceanWorld.pufferVictimId) || null;
        if (vic) {
          const vIdx = oceanWorld.diveResults.indexOf(vic);
          const count = oceanWorld.diveResults.length || 1;
          const vx = count === 1 ? W * 0.5 : W * (0.18 + (vIdx / (count - 1)) * 0.62);
          const vy = anchorY + (vic.totalDepth - camD) * pxPerMeter;
          const elapsed = (now - oceanWorld.megalodonStrikeStart) / 1000;

          // Melesat dari kiri (-160) -> menyenggol korban (~0.85s) -> pergi menghilang ke kanan (1.9s)
          if (elapsed >= 0 && elapsed <= 2.1 && vy > 48 && vy < H - 35) {
            const prog = elapsed / 1.9;
            const sharkX = lerpNum(-160, W + 200, prog);
            const sharkY = vy + Math.sin(prog * Math.PI) * -6;
            const alpha = prog > 0.75 ? Math.max(0, (1 - prog) * 4) : 0.92;
            drawMegalodon(sharkX, sharkY, 1.05, alpha, 0.022);

            // Efek benturan air saat menyenggol kapal korban
            const distToVictim = Math.abs(sharkX - vx);
            if (distToVictim < 90) {
              if (!oceanWorld.megalodonHitTriggered) {
                oceanWorld.megalodonHitTriggered = true;
                oceanWorld.shakeUntil = now + 480;
                if (window.GameFX && typeof window.GameFX.megalodonStrike === "function") {
                  window.GameFX.megalodonStrike("🦈 SERANGAN MEGALODON!");
                }
                triggerHaptic([90, 40, 120, 40, 70]);
                playSonarPing(130, 0.25);
              }
              const impactAlpha = 1 - distToVictim / 90;
              oCtx.save();
              oCtx.strokeStyle = `rgba(251, 113, 133, ${impactAlpha * 0.85})`;
              oCtx.lineWidth = 3;
              oCtx.beginPath();
              oCtx.arc(vx, vy, 28 + (1 - impactAlpha) * 34, 0, Math.PI * 2);
              oCtx.stroke();
              oCtx.strokeStyle = `rgba(250, 204, 21, ${impactAlpha * 0.6})`;
              oCtx.lineWidth = 1.8;
              oCtx.beginPath();
              oCtx.arc(vx, vy, 16 + (1 - impactAlpha) * 20, 0, Math.PI * 2);
              oCtx.stroke();
              oCtx.font = "22px sans-serif";
              oCtx.textAlign = "center";
              oCtx.textBaseline = "middle";
              oCtx.fillText("💥", vx, vy - 26);
              oCtx.restore();
            }
          }
        }
      }
    }

    // 9. Kombinasi Indikator Kedalaman Pemain Lain: Titik di Penggaris Kanan + Pill Panah di Tepi Atas/Bawah
    if (otherPlayersTrack.length > 0) {
      oCtx.save();
      const topOff = [];
      const botOff = [];
      otherPlayersTrack.forEach((op) => {
        // 9A. Titik warna pada penggaris kanan
        const pipY = Math.round(Math.max(66, Math.min(H - 26, op.y)));
        if (isPixel) {
          oCtx.fillStyle = "#040d1a";
          oCtx.fillRect(rulerX - 4, pipY - 4, 8, 8);
          oCtx.fillStyle = op.color;
          oCtx.fillRect(rulerX - 3, pipY - 3, 6, 6);
        } else {
          oCtx.fillStyle = op.color;
          oCtx.strokeStyle = "#040d1a";
          oCtx.lineWidth = 1.5;
          oCtx.beginPath();
          oCtx.arc(rulerX, pipY, 3.8, 0, Math.PI * 2);
          oCtx.fill();
          oCtx.stroke();
        }

        if (op.y <= 56) topOff.push(op);
        else if (op.y >= H - 56) botOff.push(op);
      });

      // 9B. Pill panah di tepi atas/bawah layar jika pemain keluar dari kamera
      const drawEdgePills = (list, isTop) => {
        if (list.length === 0) return;
        const shown = list.slice(0, 3);
        const pillY = isTop ? 68 : H - (oceanWorld.diveActive || oceanWorld.showRevealTags ? 42 : 96);
        const slotW = Math.min(130, (W - 40) / shown.length);
        const startX = W * 0.5 - ((shown.length - 1) * slotW) * 0.5;

        shown.forEach((op, idx) => {
          const px = Math.max(66, Math.min(W - 66, startX + idx * slotW));
          const label = `${isTop ? "▲" : "▼"} ${op.name.slice(0, 7)} ${Math.round(op.depth)}m`;
          oCtx.font = "700 10.5px Outfit, sans-serif";
          const tw = Math.min(122, oCtx.measureText(label).width + 16);
          oCtx.fillStyle = "rgba(4, 15, 34, 0.84)";
          oCtx.strokeStyle = op.color;
          oCtx.lineWidth = 1.3;
          oCtx.beginPath();
          oCtx.roundRect(px - tw * 0.5, pillY - 11, tw, 22, 999);
          oCtx.fill();
          oCtx.stroke();

          oCtx.fillStyle = "#e2e8f0";
          oCtx.textAlign = "center";
          oCtx.textBaseline = "middle";
          oCtx.fillText(label, px, pillY, tw - 10);
        });
      };
      drawEdgePills(topOff, true);
      drawEdgePills(botOff, false);
      oCtx.restore();
    }
  }

  oceanWorld.rafId = requestAnimationFrame(tick);
}

function playGroupDescendAnimation(payload, onDone) {
  stopDescendAnimation();
  ensurePersistentOceanRunning();

  const phaseDescend = document.getElementById("phase-descend");
  document.getElementById("phase-playing").classList.add("hidden");
  document.getElementById("phase-reveal").classList.add("hidden");
  if (phaseDescend) phaseDescend.classList.remove("hidden");

  const results = payload.results || [];
  const myId = isLocalOfflineGame ? "me" : socket ? socket.id : "me";
  const myResult = results.find((r) => r.playerId === myId) || results[0];

  const myNewDepth = myResult ? myResult.totalDepth : oceanWorld.cameraDepth;
  const myGain = myResult ? myResult.depthGained : 0;
  const fromDepth = Math.max(0, myNewDepth - myGain);

  const answerPillEl = document.getElementById("descend-my-answer-pill");
  if (answerPillEl) {
    if (myResult && myResult.answered) {
      answerPillEl.textContent = `📡 "${myResult.canonicalName}"${
        myResult.isCollision ? " • 💥 Tabrakan!" : myResult.isSoleExplorer ? " • 🌟 Penemu Tunggal!" : ""
      }`;
    } else {
      answerPillEl.textContent = "💨 Kehabisan Oksigen — Tidak Menjawab";
    }
  }

  const ambientEl = document.getElementById("descend-ambient-fact");
  if (ambientEl) {
    ambientEl.textContent =
      AMBIENT_OCEAN_FACTS[Math.floor(Math.random() * AMBIENT_OCEAN_FACTS.length)];
  }

  oceanWorld.diveResults = results;
  oceanWorld.diveMyId = myId;
  oceanWorld.diveFromDepth = fromDepth;
  oceanWorld.diveToDepth = myNewDepth;
  oceanWorld.cameraDepth = fromDepth;
  oceanWorld.diveStartTime = performance.now();
  oceanWorld.diveDurationMs = 4000;
  oceanWorld.lastTierSound = 0;
  oceanWorld.lastBubbleTime = 0;
  oceanWorld.diveActive = true;
  oceanWorld.showRevealTags = false;
  oceanWorld.diveOnDone = () => {
    oceanWorld.showRevealTags = true;
    if (phaseDescend) phaseDescend.classList.add("hidden");
    onDone();
  };
}

// Kontrol Tab Bar Bawah Floating (Legenda | Detail Kru)
document.querySelectorAll(".oib-tab[data-oib]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const legendPanel = document.getElementById("oib-panel-legend");
    if (legendPanel) {
      const isHidden = legendPanel.classList.toggle("hidden");
      btn.classList.toggle("active", !isHidden);
    }
  });
});

const btnToggleRevealDetail = document.getElementById("btn-toggle-reveal-detail");
const revealDetailDrawer = document.getElementById("reveal-detail-drawer");
const btnCloseRevealDetail = document.getElementById("btn-close-reveal-detail");
if (btnToggleRevealDetail && revealDetailDrawer) {
  btnToggleRevealDetail.addEventListener("click", () => {
    const isHidden = revealDetailDrawer.classList.toggle("hidden");
    btnToggleRevealDetail.classList.toggle("active", !isHidden);
  });
}
if (btnCloseRevealDetail && revealDetailDrawer && btnToggleRevealDetail) {
  btnCloseRevealDetail.addEventListener("click", () => {
    revealDetailDrawer.classList.add("hidden");
    btnToggleRevealDetail.classList.remove("active");
  });
}

// ============================================================================
// FASE REVEAL HASIL RONDE & FAKTA EDUKATIF
// ============================================================================
function handleRoundRevealUI(payload) {
  if (onlineRevealWatchdog) {
    clearTimeout(onlineRevealWatchdog);
    onlineRevealWatchdog = null;
  }
  setBgmMood("calm");
  setAnswerSubmitting(false);
  if (window.GameFX) window.GameFX.setPressure(99);
  if (typeof oceanWorld !== "undefined") {
    oceanWorld.pufferVictimId = payload.pufferEvent ? payload.pufferEvent.victimId : null;
    oceanWorld.megalodonStrikeStart = payload.pufferEvent ? performance.now() : null;
    oceanWorld.megalodonHitTriggered = false;
  }
  if (payload.pufferEvent) {
    showToast(`🦈 MEGALODON MENYENGGOL kapal ${payload.pufferEvent.victimName}! (-150m & -18% O₂)`);
  }
  const revealReceivedAt = Date.now();
  const totalWaitMs = payload.nextRoundInMs || 13500;

  // Jalankan countdown di background supaya timer akurat meski user menonton animasi descend
  const timerEl = document.getElementById("reveal-next-timer");
  const updateCountdownLabel = () => {
    const rem = Math.max(0, Math.ceil((totalWaitMs - (Date.now() - revealReceivedAt)) / 1000));
    timerEl.textContent = rem;
    if (rem <= 0 && revealCountdownInterval) {
      clearInterval(revealCountdownInterval);
      revealCountdownInterval = null;
    }
  };
  updateCountdownLabel();
  revealCountdownInterval = setInterval(updateCountdownLabel, 500);

  // Tampilkan Animasi Group Descend ala Krillion.io terlebih dahulu!
  playGroupDescendAnimation(payload, () => {
    document.getElementById("phase-playing").classList.add("hidden");
    document.getElementById("phase-descend").classList.add("hidden");
    document.getElementById("phase-reveal").classList.remove("hidden");

    document.getElementById("reveal-round-num").textContent = `${payload.round}/${payload.roundsTotal}`;
    document.getElementById("reveal-category-title").textContent = payload.categoryTitle;

    const myId = isLocalOfflineGame ? "me" : socket ? socket.id : "me";
    const myResult = payload.results.find((r) => r.playerId === myId) || payload.results[0];
    if (myResult) {
      playRevealFanfare(myResult.tier.id, myResult.isCollision);
      if (window.GameFX) window.GameFX.roundResult(myResult, () => { oceanWorld.shakeUntil = performance.now() + 520; });
      triggerSonarRipple(myResult.tier.color || "rgba(56, 189, 248, 0.5)");
    }

    const listEl = document.getElementById("reveal-results-list");
    listEl.innerHTML = payload.results
      .map(
        (r) => `
      <div class="reveal-row" data-gain="${r.depthGained}" style="border-left-color: ${r.tier.color}">
        <div class="reveal-player-col">
          <span style="font-size:1.55rem;">${r.playerAvatar}</span>
          <div>
            <strong>${escapeHtml(r.playerName)}</strong>
            <div style="font-size:0.74rem;color:#94a3b8;">Total: ${formatMeters(r.totalDepth)}</div>
          </div>
        </div>

        <div class="reveal-answer-col">
          <div class="reveal-answer-word">${escapeHtml(r.canonicalName)}</div>
          <div class="reveal-badges">
            <span class="r-badge" style="background:${r.tier.color}22;color:${r.tier.color};border:1px solid ${r.tier.color}66;">
              ${r.tier.emoji} ${r.tier.name}
            </span>
            ${
              r.isCollision
                ? `<span class="r-badge badge-collision">💥 TABRAKAN (${r.collisionWithCount} Kapal Sama! -50%)</span>`
                : ""
            }
            ${
              r.isSoleExplorer
                ? `<span class="r-badge badge-sole">🌟 PENEMU TUNGGAL (+150m Bonus!)</span>`
                : ""
            }
          </div>
        </div>

        <div class="reveal-score-col">
          <div class="depth-gain-big" style="color:${r.tier.color}">+${formatMeters(r.depthGained)}</div>
          <small style="color:#94a3b8;font-size:0.72rem;">${activeLang === "en" ? "Rarity Score" : "Skor Kelangkaan"}: ${r.baseScore}/100</small>
        </div>
      </div>
    `
      )
      .join("");
    if (window.GameFX) window.GameFX.animateReveal(listEl);

    if (payload.rarestGuessed) {
      const shortTitle = activeLang === "en"
        ? `${payload.rarestGuessed.canonicalName} found by ${payload.rarestGuessed.finderName}`
        : `${payload.rarestGuessed.canonicalName} ditemukan oleh ${payload.rarestGuessed.finderName}`;
      const shortFact = payload.rarestGuessed.fact || payload.educationalNote || "";
      oceanWorld.rarestBanner = {
        title: shortTitle,
        fact: shortFact,
        startTime: performance.now()
      };
      document.getElementById("spotlight-answer-title").textContent = shortTitle;
      document.getElementById("spotlight-answer-fact").textContent = shortFact;
    } else {
      oceanWorld.rarestBanner = null;
      document.getElementById("spotlight-answer-title").textContent = "💡 Catatan Wawasan Kategori Ini";
      document.getElementById("spotlight-answer-fact").textContent = payload.educationalNote;
    }

    const legContainer = document.getElementById("reveal-legendary-list");
    legContainer.innerHTML = (payload.legendaryExamples || [])
      .map(
        (ex) => `
      <div class="leg-item">
        <strong>🟡 ${escapeHtml(ex.name)} (+${formatMeters(ex.depthMeters)})</strong> — ${escapeHtml(ex.fact)}
      </div>
    `
      )
      .join("");
  });
}

if (socket) {
  socket.on("round:reveal", (payload) => {
    clearClientTimers();
    handleRoundRevealUI(payload);
  });
}

// ============================================================================
// LAYAR GAME OVER & FINALE 5-IN-1 (PODIUM, PARTY AWARDS, GRAFIK, LOG, POSTER PNG)
// ============================================================================
let lastGameOverPayload = null;
let confettiRafId = null;

function stopGameOverConfetti() {
  if (confettiRafId) {
    cancelAnimationFrame(confettiRafId);
    confettiRafId = null;
  }
}

function startGameOverConfetti() {
  stopGameOverConfetti();
  const cCanvas = document.getElementById("gameover-confetti-canvas");
  if (!cCanvas || !cCanvas.parentElement) return;
  const cCtx = cCanvas.getContext("2d");
  const rect = cCanvas.parentElement.getBoundingClientRect();
  const W = Math.max(300, Math.round(rect.width));
  const H = Math.max(300, Math.round(rect.height));
  cCanvas.width = W;
  cCanvas.height = H;

  const colors = ["#facc15", "#38bdf8", "#10b981", "#c084fc", "#fb7185"];
  const pieces = Array.from({ length: 42 }, () => ({
    x: Math.random() * W,
    y: H + Math.random() * 140,
    vy: 0.7 + Math.random() * 1.4,
    vx: (Math.random() - 0.5) * 0.6,
    r: 2 + Math.random() * 3.5,
    color: colors[Math.floor(Math.random() * colors.length)],
    alpha: 0.35 + Math.random() * 0.5
  }));

  function frame() {
    if (!screens.gameover.classList.contains("active")) {
      stopGameOverConfetti();
      return;
    }
    cCtx.clearRect(0, 0, W, H);
    pieces.forEach((p) => {
      p.y -= p.vy;
      p.x += p.vx + Math.sin(p.y * 0.03) * 0.35;
      if (p.y < -12) {
        p.y = H + 12;
        p.x = Math.random() * W;
      }
      cCtx.globalAlpha = p.alpha;
      cCtx.fillStyle = p.color;
      cCtx.beginPath();
      cCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      cCtx.fill();
    });
    cCtx.globalAlpha = 1;
    confettiRafId = requestAnimationFrame(frame);
  }
  confettiRafId = requestAnimationFrame(frame);
}

function computePartyAwards(standings) {
  const awards = [];
  if (!standings || standings.length === 0) return awards;

  // 1. Pemburu Mutiara (Jawaban satu ronde paling dalam)
  const withBest = standings.filter((p) => p.bestAnswer);
  if (withBest.length > 0) {
    const pearl = [...withBest].sort((a, b) => b.bestAnswer.depthGained - a.bestAnswer.depthGained)[0];
    awards.push({
      icon: "💎",
      title: "Pemburu Mutiara",
      winner: `${pearl.avatar} ${pearl.name}`,
      desc: `${pearl.bestAnswer.answerName} (+${formatMeters(pearl.bestAnswer.depthGained)})`
    });
  }

  // 2. Magnet Tabrakan
  const colliders = standings.filter((p) => (p.collisionsCount || 0) > 0);
  if (colliders.length > 0) {
    const magnet = [...colliders].sort((a, b) => (b.collisionsCount || 0) - (a.collisionsCount || 0))[0];
    awards.push({
      icon: "💥",
      title: "Magnet Tabrakan",
      winner: `${magnet.avatar} ${magnet.name}`,
      desc: `${magnet.collisionsCount}x jawaban sama dengan kru!`
    });
  }

  // 3. Serigala Tunggal
  const soloists = standings.filter((p) => (p.uniqueBonusCount || 0) > 0);
  if (soloists.length > 0) {
    const wolf = [...soloists].sort((a, b) => (b.uniqueBonusCount || 0) - (a.uniqueBonusCount || 0))[0];
    awards.push({
      icon: "🌟",
      title: "Serigala Tunggal",
      winner: `${wolf.avatar} ${wolf.name}`,
      desc: `${wolf.uniqueBonusCount}x bonus Penemu Tunggal!`
    });
  }

  // 4. Paru-Paru Baja (Oksigen tersisa tertinggi)
  const oxyPlayers = standings.filter((p) => typeof p.oxygen === "number");
  if (oxyPlayers.length > 0) {
    const ironLung = [...oxyPlayers].sort((a, b) => (b.oxygen || 0) - (a.oxygen || 0))[0];
    awards.push({
      icon: "🫧",
      title: "Paru-Paru Baja",
      winner: `${ironLung.avatar} ${ironLung.name}`,
      desc: `Sisa oksigen ${ironLung.oxygen}% di akhir selam`
    });
  }
  return awards;
}

function renderDiveProfileChart(payload) {
  const chartCanvas = document.getElementById("dive-profile-canvas");
  const legendEl = document.getElementById("dive-chart-legend");
  if (!chartCanvas || !chartCanvas.parentElement) return;

  const history = payload.roundHistory || [];
  const standings = payload.standings || [];
  if (history.length === 0 || standings.length === 0) {
    legendEl.innerHTML = `<span style="color:#94a3b8">Data grafik belum tersedia.</span>`;
    return;
  }

  const dpr = window.Perf ? window.Perf.dprCap() : Math.min(window.devicePixelRatio || 1, 2);
  const rect = chartCanvas.parentElement.getBoundingClientRect();
  const W = Math.max(300, Math.round(rect.width));
  const H = Math.max(220, Math.round(rect.height));
  chartCanvas.width = W * dpr;
  chartCanvas.height = H * dpr;
  const gCtx = chartCanvas.getContext("2d");
  gCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Hitung kumulatif tiap pemain per ronde (0 -> R1 -> ... -> RN)
  const series = standings.map((p, idx) => {
    const pts = [0];
    let acc = 0;
    history.forEach((rd) => {
      const rObj = (rd.results || []).find((r) => r.playerId === p.id);
      acc = rObj ? rObj.totalDepth : acc;
      pts.push(acc);
    });
    return {
      name: p.name,
      avatar: p.avatar,
      color: p.color || ["#facc15", "#38bdf8", "#10b981", "#c084fc", "#fb7185"][idx % 5],
      pts
    };
  });

  const maxDepth = Math.max(1000, ...series.flatMap((s) => s.pts));
  const padL = 50;
  const padR = 18;
  const padT = 18;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const roundsCount = history.length;

  gCtx.clearRect(0, 0, W, H);

  // Grid kedalaman (0m di atas, terdalam di bawah seperti penyelaman asli!)
  gCtx.font = "600 10px Outfit, sans-serif";
  gCtx.textAlign = "right";
  for (let i = 0; i <= 4; i++) {
    const dVal = Math.round((maxDepth / 4) * i);
    const y = padT + (i / 4) * plotH;
    gCtx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    gCtx.lineWidth = 1;
    gCtx.beginPath();
    gCtx.moveTo(padL, y);
    gCtx.lineTo(W - padR, y);
    gCtx.stroke();
    gCtx.fillStyle = "#94a3b8";
    gCtx.fillText(`${dVal}m`, padL - 6, y + 3);
  }

  // Label Ronde X-axis
  gCtx.textAlign = "center";
  for (let r = 0; r <= roundsCount; r++) {
    const x = padL + (r / Math.max(1, roundsCount)) * plotW;
    gCtx.fillStyle = "#94a3b8";
    gCtx.fillText(r === 0 ? "0" : `R${r}`, x, H - 8);
  }

  // Gambar garis menyelam masing-masing pemain
  series.forEach((s) => {
    gCtx.strokeStyle = s.color;
    gCtx.lineWidth = 2.6;
    gCtx.beginPath();
    s.pts.forEach((val, rIdx) => {
      const x = padL + (rIdx / Math.max(1, roundsCount)) * plotW;
      const y = padT + (val / maxDepth) * plotH;
      if (rIdx === 0) gCtx.moveTo(x, y);
      else gCtx.lineTo(x, y);
    });
    gCtx.stroke();

    s.pts.forEach((val, rIdx) => {
      const x = padL + (rIdx / Math.max(1, roundsCount)) * plotW;
      const y = padT + (val / maxDepth) * plotH;
      gCtx.fillStyle = s.color;
      gCtx.beginPath();
      gCtx.arc(x, y, 3.5, 0, Math.PI * 2);
      gCtx.fill();
    });
  });

  legendEl.innerHTML = series
    .map(
      (s) => `
      <div class="legend-chip">
        <span class="legend-dot" style="background:${s.color}"></span>
        <span>${s.avatar} ${escapeHtml(s.name)} (${formatMeters(s.pts[s.pts.length - 1])})</span>
      </div>
    `
    )
    .join("");
}

function renderExpeditionLog(payload) {
  const logEl = document.getElementById("gameover-expedition-log");
  if (!logEl) return;
  const history = payload.roundHistory || [];
  const myId = isLocalOfflineGame ? "me" : socket ? socket.id : "me";

  if (history.length === 0) {
    logEl.innerHTML = `<div class="empty-state">Log ekspedisi belum tersedia.</div>`;
    return;
  }

  logEl.innerHTML = history
    .map((rd) => {
      const mine = (rd.results || []).find((r) => r.playerId === myId);
      const best = (rd.results || [])[0];
      const leg = (rd.legendaryExamples || [])[0];
      return `
        <div class="exp-log-item">
          <div class="exp-log-head">
            <span class="exp-log-round">RONDE ${rd.round}</span>
            <strong style="font-size:0.9rem;">${escapeHtml(rd.categoryTitle)}</strong>
          </div>
          <div class="exp-log-compare">
            <span>🫵 <strong>Kamu:</strong> ${
              mine && mine.answered
                ? `${escapeHtml(mine.canonicalName)} (+${formatMeters(mine.depthGained)} ${mine.tier.emoji})`
                : "Tidak Menjawab (0m)"
            }</span>
            ${
              best && best.playerId !== myId && best.answered
                ? `<span>• 🏆 <strong>Terdalam:</strong> ${escapeHtml(best.playerName)} — ${escapeHtml(best.canonicalName)} (+${formatMeters(best.depthGained)})</span>`
                : ""
            }
          </div>
          ${
            leg
              ? `<div class="exp-log-legend">
                  🟡 <strong>Wawasan Legenda: ${escapeHtml(leg.name)} (+${formatMeters(leg.depthMeters)})</strong> — ${escapeHtml(leg.fact)}
                </div>`
              : ""
          }
        </div>
      `;
    })
    .join("");
}

function generateSharePosterBlob(payload, me, myRank) {
  return new Promise((resolve) => {
    const pCanvas = document.createElement("canvas");
    pCanvas.width = 720;
    pCanvas.height = 900;
    const pCtx = pCanvas.getContext("2d");

    // 1. Latar Samudra Dalam
    const grad = pCtx.createLinearGradient(0, 0, 0, 900);
    const _pp = getScenePalette().poster;
    grad.addColorStop(0, _pp[0]);
    grad.addColorStop(0.45, _pp[1]);
    grad.addColorStop(1, _pp[2]);
    pCtx.fillStyle = grad;
    pCtx.fillRect(0, 0, 720, 900);

    // Gelembung dekoratif
    for (let i = 0; i < 36; i++) {
      pCtx.beginPath();
      pCtx.arc(40 + ((i * 73) % 640), 50 + ((i * 97) % 800), 2 + (i % 5), 0, Math.PI * 2);
      pCtx.fillStyle = "rgba(186, 230, 253, 0.2)";
      pCtx.fill();
    }

    // Kartu Bingkai Utama
    pCtx.strokeStyle = "rgba(250, 204, 21, 0.55)";
    pCtx.lineWidth = 4;
    pCtx.beginPath();
    pCtx.roundRect(36, 36, 648, 828, 32);
    pCtx.stroke();

    // Header Logo
    pCtx.fillStyle = "#38bdf8";
    pCtx.font = "800 22px Outfit, sans-serif";
    pCtx.textAlign = "center";
    pCtx.fillText(
      payload.isDaily ? `PALUNG.IO • DAILY DIVE #${payload.dateKey}` : "PALUNG.IO • SELAM WAWASAN",
      360,
      95
    );

    // Gambar Kapal Selam Ikonik di Tengah Atas
    drawPalungSubmarine(
      pCtx,
      360,
      205,
      performance.now(),
      2.3,
      true,
      "#facc15",
      me.avatar,
      null,
      null,
      false,
      myRank === 1,
      2500,
      false
    );

    // Nama & Peringkat
    pCtx.fillStyle = "#ffffff";
    pCtx.font = "900 38px Outfit, sans-serif";
    pCtx.fillText(`${me.name}`, 360, 315);

    pCtx.fillStyle = myRank === 1 ? "#facc15" : "#38bdf8";
    pCtx.font = "800 24px Outfit, sans-serif";
    pCtx.fillText(`PERINGKAT #${myRank} DARI ${payload.standings.length} PENYELAM`, 360, 355);

    // Kedalaman Raksasa
    pCtx.fillStyle = "#facc15";
    pCtx.font = "900 84px Outfit, sans-serif";
    pCtx.fillText(formatMeters(me.totalDepth), 360, 465);

    // Jejak 7 Ronde (Lingkaran Warna)
    const tiers = me.historyTiers || [];
    const tierColMap = {
      "🟢": "#10b981",
      "🔵": "#38bdf8",
      "🟣": "#c084fc",
      "🟡": "#facc15",
      "💥": "#f43f5e",
      "⚫": "#475569"
    };
    const gap = 52;
    const startX = 360 - ((tiers.length - 1) * gap) / 2;
    tiers.forEach((em, idx) => {
      const cx = startX + idx * gap;
      pCtx.beginPath();
      pCtx.arc(cx, 540, 17, 0, Math.PI * 2);
      pCtx.fillStyle = tierColMap[em] || "#38bdf8";
      pCtx.fill();
      pCtx.font = "18px sans-serif";
      pCtx.fillText(em, cx, 546);
    });

    // Kotak Temuan Terlangka
    pCtx.fillStyle = "rgba(4, 15, 32, 0.85)";
    pCtx.strokeStyle = "rgba(56, 189, 248, 0.45)";
    pCtx.lineWidth = 2;
    pCtx.beginPath();
    pCtx.roundRect(76, 600, 568, 130, 20);
    pCtx.fill();
    pCtx.stroke();

    pCtx.fillStyle = "#94a3b8";
    pCtx.font = "700 18px Outfit, sans-serif";
    pCtx.fillText("💎 TEMUAN TERLANGKA", 360, 638);
    pCtx.fillStyle = "#ffffff";
    pCtx.font = "900 28px Outfit, sans-serif";
    pCtx.fillText(
      me.bestAnswer
        ? `${me.bestAnswer.answerName} (+${formatMeters(me.bestAnswer.depthGained)})`
        : "Siap menyelam lebih dalam!",
      360,
      686
    );

    // Footer CTA
    pCtx.fillStyle = "#7dd3fc";
    pCtx.font = "700 20px Outfit, sans-serif";
    pCtx.fillText("Adu wawasan langka di palung.weravens.com", 360, 810);

    pCanvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

function handleGameOverUI(payload) {
  lastGameOverPayload = payload;
  showScreen("gameover");
  playRevealFanfare("LEGENDA", false);
  startGameOverConfetti();

  // Reset tab ke Podium & Kartu
  document.querySelectorAll(".go-tab").forEach((b) => b.classList.toggle("active", b.dataset.gotab === "podium"));
  document.getElementById("go-panel-podium").classList.remove("hidden");
  document.getElementById("go-panel-chart").classList.add("hidden");
  document.getElementById("go-panel-log").classList.add("hidden");

  const isCoop = payload.gameMode === "coop";
  const isPuffer = payload.gameMode === "puffer";
  document.getElementById("gameover-mode-badge").textContent = payload.isDaily
    ? `🏆 TANTANGAN HARIAN #${payload.dateKey}`
    : isCoop
    ? "🤝 EKSPEDISI TIM CO-OP SELESAI!"
    : payload.gameMode === "tide"
    ? "🌊 ARUS PASANG SELESAI!"
    : isPuffer
    ? "🦈 TEROR MEGALODON SELESAI!"
    : "🏁 EKSPEDISI SELESAI!";

  if (isCoop) {
    document.getElementById("gameover-headline").textContent = `Total Kedalaman Tim: ${formatMeters(payload.teamTotalDepth)}!`;
  } else if (isPuffer) {
    const winner = payload.standings[0];
    document.getElementById("gameover-headline").textContent = winner
      ? `🏆 ${winner.avatar} ${winner.name} Penyelam Terakhir yang Bertahan!`
      : "Estafet Palung Selesai!";
  } else {
    const winner = payload.standings[0];
    document.getElementById("gameover-headline").textContent = winner
      ? `👑 ${winner.avatar} ${winner.name} Menjuarai Palung (${formatMeters(winner.totalDepth)})!`
      : "Ekspedisi Selesai!";
  }

  // 1. Render Podium 3 Slot (#1, #2, #3) + Runners (#4+)
  const top3 = payload.standings.slice(0, 3);
  const runners = payload.standings.slice(3);
  const podiumEl = document.getElementById("gameover-podium");
  podiumEl.innerHTML = top3
    .map((p, idx) => {
      const rank = idx + 1;
      return `
        <div class="podium-slot slot-${rank}">
          <div>
            <div class="podium-crown">${rank === 1 ? "👑" : rank === 2 ? "🥈" : "🥉"}</div>
            <div style="font-size:0.74rem;font-weight:900;color:${rank === 1 ? "#facc15" : "#38bdf8"};">JUARA #${rank}</div>
            <div class="podium-avatar-big">${p.avatar}</div>
            <strong style="font-size:1.05rem;display:block;">${escapeHtml(p.name)}</strong>
          </div>
          <div>
            <div class="podium-depth-big">${formatMeters(p.totalDepth)}</div>
            <div class="podium-tiers-row">${(p.historyTiers || []).join("")}</div>
            ${
              p.bestAnswer
                ? `<div class="podium-best-pill">💎 ${escapeHtml(p.bestAnswer.answerName)} (+${formatMeters(p.bestAnswer.depthGained)})</div>`
                : ""
            }
          </div>
        </div>
      `;
    })
    .join("");

  const runnersEl = document.getElementById("gameover-runners");
  if (runnersEl) {
    runnersEl.innerHTML = runners
      .map(
        (p, idx) => `
        <div class="runner-pill">
          <strong style="color:#94a3b8;">#${idx + 4}</strong>
          <span>${p.avatar}</span>
          <strong>${escapeHtml(p.name)}</strong>
          <span style="color:#38bdf8;font-weight:800;">${formatMeters(p.totalDepth)}</span>
          <span>${(p.historyTiers || []).join("")}</span>
        </div>
      `
      )
      .join("");
  }

  // 2. Render Party Awards
  const awardsEl = document.getElementById("gameover-awards");
  if (awardsEl) {
    const awards = computePartyAwards(payload.standings);
    awardsEl.innerHTML = awards
      .map(
        (a) => `
        <div class="award-card">
          <span class="award-icon">${a.icon}</span>
          <div class="award-info">
            <strong>${escapeHtml(a.title)}</strong>
            <span>${escapeHtml(a.winner)}</span>
            <small>${escapeHtml(a.desc)}</small>
          </div>
        </div>
      `
      )
      .join("");
  }

  // 3. Render Log 7 Ronde
  renderExpeditionLog(payload);

  // 4. Teks Shareable
  const myId = isLocalOfflineGame ? "me" : socket ? socket.id : "me";
  const meIdx = payload.standings.findIndex((p) => p.id === myId);
  const me = meIdx >= 0 ? payload.standings[meIdx] : payload.standings[0];
  if (me) {
    const shareLines = [
      `🌊 PALUNG.IO — ${payload.isDaily ? `Daily Dive #${payload.dateKey}` : "Selam Wawasan"}`,
      `${me.avatar} Penyelam: ${me.name} (Peringkat #${meIdx >= 0 ? meIdx + 1 : 1})`,
      `⚓ Kedalaman Akhir: ${formatMeters(me.totalDepth)}`,
      `📊 Jejak Selam: ${(me.historyTiers || []).join("")}`,
      me.bestAnswer
        ? `💎 Temuan Terlangka: ${me.bestAnswer.answerName} (+${formatMeters(me.bestAnswer.depthGained)})`
        : `💎 Siap menyelam lebih dalam!`,
      `Main gratis di https://palung.weravens.com`
    ];
    document.getElementById("share-text-box").textContent = shareLines.join("\n");
  }
}

// Switch Tab di Game Over
document.querySelectorAll(".go-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.gotab;
    document.querySelectorAll(".go-tab").forEach((b) => b.classList.toggle("active", b === btn));
    document.getElementById("go-panel-podium").classList.toggle("hidden", target !== "podium");
    document.getElementById("go-panel-chart").classList.toggle("hidden", target !== "chart");
    document.getElementById("go-panel-log").classList.toggle("hidden", target !== "log");
    if (target === "chart" && lastGameOverPayload) {
      setTimeout(() => renderDiveProfileChart(lastGameOverPayload), 40);
    }
  });
});

// Download / Bagikan Poster PNG Kartu Selam
const btnDownloadPoster = document.getElementById("btn-download-poster");
if (btnDownloadPoster) {
  btnDownloadPoster.addEventListener("click", async () => {
    if (!lastGameOverPayload) return;
    const myId = isLocalOfflineGame ? "me" : socket ? socket.id : "me";
    const meIdx = lastGameOverPayload.standings.findIndex((p) => p.id === myId);
    const me = meIdx >= 0 ? lastGameOverPayload.standings[meIdx] : lastGameOverPayload.standings[0];
    const rank = meIdx >= 0 ? meIdx + 1 : 1;

    btnDownloadPoster.disabled = true;
    btnDownloadPoster.textContent = "⏳ Membuat Gambar...";
    try {
      const blob = await generateSharePosterBlob(lastGameOverPayload, me, rank);
      if (blob) {
        const file = new File([blob], "PALUNG-IO-Rekor.png", { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: "Rekor Selam PALUNG.IO",
            text: `Saya mencapai kedalaman ${formatMeters(me.totalDepth)} di PALUNG.IO!`,
            files: [file]
          });
        } else {
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "PALUNG-IO-Rekor.png";
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
          showToast("📸 Poster Kartu Selam berhasil diunduh!");
        }
      }
    } catch (e) {
      showToast("📸 Poster siap dibagikan!");
    } finally {
      btnDownloadPoster.disabled = false;
      btnDownloadPoster.textContent = "📸 Simpan Gambar Kartu";
    }
  });
}

if (socket) {
  socket.on("game:over", (payload) => {
    clearClientTimers();
    handleGameOverUI(payload);
  });
}

document.getElementById("btn-copy-share").addEventListener("click", () => {
  const text = document.getElementById("share-text-box").textContent;
  navigator.clipboard.writeText(text);
  playDiveLock();
  showToast("📋 Kartu Hasil Selam berhasil disalin!");
});

document.getElementById("btn-share-wa").addEventListener("click", () => {
  const text = document.getElementById("share-text-box").textContent;
  if (navigator.share) {
    navigator.share({ title: "Rekor Selam PALUNG.IO", text }).catch(() => {});
  } else {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }
});

document.getElementById("btn-play-again").addEventListener("click", () => {
  playDiveLock();
  if (isLocalOfflineGame) {
    startLocalOfflineMatch({ isDaily: currentRoom && currentRoom.isDaily });
    return;
  }
  if (socket) socket.emit("game:start");
});

document.getElementById("btn-gameover-lobby").addEventListener("click", () => {
  if (isLocalOfflineGame) {
    showScreen("home");
    return;
  }
  if (socket) socket.emit("game:backToLobby");
});

document.getElementById("btn-gameover-home").addEventListener("click", () => {
  if (socket && !isLocalOfflineGame) socket.emit("room:leave");
  currentRoom = null;
  isLocalOfflineGame = false;
  showScreen("home");
  loadHomeInfo();
});

// ============================================================================
// UPDATE ROOM & REAKSI GELEMBUNG EMOJI REAL-TIME
// ============================================================================
if (socket) {
  socket.on("room:update", (room) => {
    currentRoom = room;
    if (room.state === "LOBBY") {
      renderLobby(room);
      showScreen("lobby");
    } else if (room.state === "PLAYING" || room.state === "REVEAL") {
      renderGameScreen(room);
    }
  });

  socket.on("room:reaction", ({ playerAvatar, playerName, emoji }) => {
    spawnFloatingReaction(playerAvatar, playerName, emoji);
  });
}

function spawnFloatingReaction(playerAvatar, playerName, emoji) {
  const container = document.getElementById("floating-reactions");
  const el = document.createElement("div");
  el.className = "reaction-bubble";
  el.innerHTML = `<span>${playerAvatar}</span> <strong>${escapeHtml(playerName)}:</strong> <span style="font-size:1.25rem">${escapeHtml(emoji || "🌊")}</span>`;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, 2600);
}

document.querySelectorAll(".react-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const emoji = btn.dataset.emoji;
    playSonarPing(880, 0.07);
    triggerHaptic(20);
    if (isLocalOfflineGame) {
      const { name, avatar } = getIdentity();
      spawnFloatingReaction(avatar, name, emoji);
    } else if (socket) {
      socket.emit("room:reaction", { emoji });
    }
  });
});

// ============================================================================
// WORKSHOP KATEGORI KUSTOM KOMUNITAS (ONLINE + LOCALSTORAGE OFFLINE)
// ============================================================================
const modalWorkshop = document.getElementById("modal-workshop");
let pendingAiSealed = null; // { token, count }

function setWorkshopAiSealed(sealedInfo, modelUsed = "AI") {
  const valid =
    sealedInfo && sealedInfo.token && Number(sealedInfo.count) >= 4
      ? { token: String(sealedInfo.token), count: Number(sealedInfo.count) }
      : null;
  pendingAiSealed = valid;

  const ansEl = document.getElementById("ws-answers");
  const sealedBox = document.getElementById("ws-ai-sealed-box");
  const sealedTitle = document.getElementById("ws-sealed-title");
  if (pendingAiSealed) {
    if (ansEl) {
      ansEl.value = "";
      ansEl.classList.add("hidden");
    }
    if (sealedTitle) {
      sealedTitle.textContent = `${pendingAiSealed.count} Jawaban Rahasia (${modelUsed}) Siap Dimainkan!`;
    }
    if (sealedBox) sealedBox.classList.remove("hidden");
  } else {
    if (ansEl) ansEl.classList.remove("hidden");
    if (sealedBox) sealedBox.classList.add("hidden");
  }
}

function switchWorkshopTab(tabName = "create") {
  const showList = tabName === "list";
  const createPanel = document.getElementById("ws-panel-create");
  const listPanel = document.getElementById("ws-panel-list");
  if (createPanel) createPanel.classList.toggle("hidden", showList);
  if (listPanel) listPanel.classList.toggle("hidden", !showList);

  document.querySelectorAll(".ws-tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.wsTab === (showList ? "list" : "create"));
  });
  if (showList) renderWorkshopCategoryList();
}

function openWorkshopModal(defaultTab = "create") {
  if (!modalWorkshop) return;
  const savePlayBtn = document.getElementById("btn-workshop-save-play");
  const myId = socket ? socket.id : "me";
  const inLobbyAsHost = Boolean(
    currentRoom && !isLocalOfflineGame && currentRoom.state === "LOBBY" && currentRoom.hostId === myId
  );
  if (savePlayBtn) {
    savePlayBtn.textContent = inLobbyAsHost ? "📌 Simpan & Pasang di Room" : "🚀 Simpan & Pakai di Game";
  }
  setWorkshopAiSealed(null);
  switchWorkshopTab(defaultTab);
  modalWorkshop.classList.remove("hidden");
  refreshWorkshopCategories();
}

function renderWorkshopCategoryList() {
  const container = document.getElementById("ws-category-list");
  if (!container) return;
  if (!workshopCategoriesCache || workshopCategoriesCache.length === 0) {
    container.innerHTML = `<div class="empty-state">Belum ada kategori Workshop. Buat kategori pertamamu di tab "Buat Baru"!</div>`;
    return;
  }

  const myId = socket ? socket.id : "me";
  const inLobbyAsHost = Boolean(
    currentRoom && !isLocalOfflineGame && currentRoom.state === "LOBBY" && currentRoom.hostId === myId
  );
  const pinnedSet = new Set(getLobbyPinnedIds());

  container.innerHTML = workshopCategoriesCache
    .map((cat) => {
      const cid = String(cat.id);
      const isPinned = inLobbyAsHost && pinnedSet.has(cid);
      const themeLabel = THEME_DISPLAY_NAMES[cat.theme] || cat.theme || "Umum";
      const playBtnText = isPinned
        ? "✅ Terpasang di Room"
        : inLobbyAsHost
        ? "📌 Pasang di Room"
        : "🚀 Mainkan";
      return `
        <div class="ws-cat-card">
          <div class="ws-cat-info">
            <div class="ws-cat-title">${escapeHtml(cat.title)}</div>
            <div class="ws-cat-meta">
              <span class="ws-cat-badge">${escapeHtml(themeLabel)}</span>
              <span>• ${Number(cat.answerCount) || (cat.answers ? cat.answers.length : 0)} jawaban</span>
              ${cat.createdBy ? `<span>• oleh ${escapeHtml(cat.createdBy)}</span>` : ""}
              ${cat.isLocalOnly ? `<span class="ws-cat-badge">📱 Lokal HP</span>` : ""}
            </div>
          </div>
          <div class="ws-cat-actions">
            <button type="button" class="ws-btn-play ${isPinned ? "ws-btn-pinned" : ""}" data-ws-action="play" data-cat-id="${escapeHtml(cid)}">${playBtnText}</button>
            ${
              cat.isLocalOnly
                ? `<button type="button" class="ws-btn-del" data-ws-action="delete" data-cat-id="${escapeHtml(cid)}" title="Hapus dari Daftar Lokal">🗑️</button>`
                : ""
            }
          </div>
        </div>
      `;
    })
    .join("");
}

async function useWorkshopCategoryInGame(cat) {
  if (!cat) return;
  const myId = socket ? socket.id : "me";
  const isOnline = Boolean(socket && socket.connected);

  if (currentRoom && !isLocalOfflineGame && currentRoom.state === "LOBBY") {
    const synced = await ensureCategorySyncedToServer(cat);
    const targetId = String((synced && synced.id) || cat.id);
    if (currentRoom.hostId === myId) {
      const nextPinned = [targetId, ...getLobbyPinnedIds().filter((id) => id !== targetId)];
      if (currentRoom.settings) currentRoom.settings.pinnedCategoryIds = nextPinned;
      renderLobbyWorkshopPicker(currentRoom, true);
      emitRoomSettingsUpdate(nextPinned);
      modalWorkshop.classList.add("hidden");
      showToast(`📌 "${cat.title}" dipasang di Room ini (Ronde 1)!`);
    } else {
      modalWorkshop.classList.add("hidden");
      showToast(`📋 "${cat.title}" tersimpan! Minta Host memilihnya di Daftar Workshop Lobby.`);
    }
    return;
  }

  if (isOnline) {
    const synced = await ensureCategorySyncedToServer(cat);
    const targetId = String((synced && synced.id) || cat.id);
    const { name, avatar } = getIdentity();
    isLocalOfflineGame = false;
    socket.emit(
      "room:create",
      {
        name,
        avatar,
        isPublic: true,
        clientId: getClientId(),
        settings: {
          lang: activeLang,
          pinnedCategoryIds: [targetId],
          themes: ["all"],
          roundsTotal: 5
        }
      },
      (res) => {
        if (res && res.success && res.room) {
          modalWorkshop.classList.add("hidden");
          currentRoom = res.room;
          renderLobby(currentRoom);
          showScreen("lobby");
          showToast(`🚀 Room siap! "${cat.title}" terpasang di Ronde 1 — klik MULAI MENYELAM!`);
        } else {
          showToast("❌ Gagal menyiapkan room dengan kategori ini.");
        }
      }
    );
    return;
  }

  // Fallback offline (Mode Mandiri HP)
  const localMatches = readLocalCustomCategories();
  const fullCat =
    (Array.isArray(cat.answers) && cat.answers.length >= 4 && cat) ||
    localMatches.find((lc) => String(lc.id) === String(cat.id) || normalizeText(lc.title) === normalizeText(cat.title)) ||
    cat;
  if (!Array.isArray(fullCat.answers) || fullCat.answers.length < 4) {
    showToast("⚠️ Kategori ini tersimpan di server. Hubungkan internet untuk memainkannya.");
    return;
  }
  modalWorkshop.classList.add("hidden");
  startLocalOfflineMatch({ isDaily: false, pinnedCategories: [fullCat] });
  showToast(`🚀 Langsung bermain dengan "${fullCat.title}" di Ronde 1!`);
}

async function handleWorkshopSubmit(mode = "play") {
  const title = document.getElementById("ws-title").value.trim();
  const theme = document.getElementById("ws-theme").value;
  const hint = document.getElementById("ws-hint").value.trim();
  const rawLines = document.getElementById("ws-answers").value.split("\n");

  if (!title) {
    showToast("⚠️ Masukkan Judul Pertanyaan Kategori terlebih dahulu!");
    document.getElementById("ws-title").focus();
    return;
  }

  const answers = [];
  const sealedToken = pendingAiSealed ? pendingAiSealed.token : null;
  if (!sealedToken) {
    rawLines.forEach((line) => {
      const parts = line.split("|").map((s) => s.trim());
      if (parts[0]) {
        answers.push({
          name: parts[0],
          score: Math.min(100, Math.max(10, Number(parts[1]) || 50)),
          fact: parts[2] || "Jawaban kategori komunitas Palung.io!"
        });
      }
    });
    if (answers.length < 4) {
      showToast("⚠️ Masukkan minimal 4 baris jawaban!");
      return;
    }
  }

  const btnPlay = document.getElementById("btn-workshop-save-play");
  const btnList = document.getElementById("btn-workshop-save-list");
  if (btnPlay) btnPlay.disabled = true;
  if (btnList) btnList.disabled = true;

  let savedCat = null;
  let savedOnline = false;

  try {
    const res = await fetch(`${apiBaseUrl}/api/categories/custom`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        theme,
        hint,
        lang: activeLang,
        createdBy: getIdentity().name,
        sealedToken,
        answers: sealedToken ? undefined : answers
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(`❌ ${data.error || "Gagal menyimpan kategori ke server."}`);
      return;
    }
    if (data && data.category) {
      savedCat = {
        ...data.category,
        answerCount: data.category.answers ? data.category.answers.length : answers.length,
        createdAt: data.category.createdAt || Date.now(),
        isLocalOnly: false
      };
      savedOnline = true;
    }
  } catch (err) {
    // Offline atau server tidak terjangkau — fallback ke LocalStorage HP
  } finally {
    if (btnPlay) btnPlay.disabled = false;
    if (btnList) btnList.disabled = false;
  }

  if (!savedCat) {
    savedCat = {
      id: "local-" + Date.now(),
      title,
      theme,
      hint: hint || "Kategori kreasi komunitas Palung.io!",
      educationalNote: "Kategori kreasi pemain Palung.io.",
      source: "workshop",
      createdBy: getIdentity().name,
      createdAt: Date.now(),
      isLocalOnly: true,
      answers
    };
  }

  const localCustom = readLocalCustomCategories();
  localCustom.push(savedCat);
  writeLocalCustomCategories(localCustom);

  playDiveLock();
  document.getElementById("form-workshop").reset();
  setWorkshopAiSealed(null);
  loadHomeInfo();
  await refreshWorkshopCategories();

  if (mode === "list") {
    switchWorkshopTab("list");
    showToast(
      savedOnline
        ? `📋 Kategori "${savedCat.title}" masuk ke Daftar Kategori Server & HP!`
        : `📋 Kategori "${savedCat.title}" disimpan ke Daftar Lokal HP!`
    );
    return;
  }

  await useWorkshopCategoryInGame(savedCat);
}

document.getElementById("btn-open-workshop").addEventListener("click", () => {
  openWorkshopModal("create");
});

document.getElementById("btn-close-workshop").addEventListener("click", () => {
  modalWorkshop.classList.add("hidden");
});

document.getElementById("btn-cancel-workshop").addEventListener("click", () => {
  modalWorkshop.classList.add("hidden");
});

const btnWsCloseFromList = document.getElementById("btn-ws-close-from-list");
if (btnWsCloseFromList) {
  btnWsCloseFromList.addEventListener("click", () => {
    modalWorkshop.classList.add("hidden");
  });
}

const btnWsNewFromList = document.getElementById("btn-ws-new-from-list");
if (btnWsNewFromList) {
  btnWsNewFromList.addEventListener("click", () => {
    switchWorkshopTab("create");
    const titleInp = document.getElementById("ws-title");
    if (titleInp) titleInp.focus();
  });
}

document.querySelectorAll(".ws-tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    switchWorkshopTab(btn.dataset.wsTab || "create");
  });
});

const wsCategoryList = document.getElementById("ws-category-list");
if (wsCategoryList) {
  wsCategoryList.addEventListener("click", async (e) => {
    const actionBtn = e.target.closest("[data-ws-action]");
    if (!actionBtn) return;
    const action = actionBtn.dataset.wsAction;
    const catId = actionBtn.dataset.catId;
    const cat = workshopCategoriesCache.find((c) => String(c.id) === String(catId));
    if (!cat) return;

    if (action === "delete" && cat.isLocalOnly) {
      const remaining = readLocalCustomCategories().filter((lc) => String(lc.id) !== String(catId));
      writeLocalCustomCategories(remaining);
      await refreshWorkshopCategories();
      showToast(`🗑️ Kategori "${cat.title}" dihapus dari daftar lokal.`);
      return;
    }

    if (action === "play") {
      await useWorkshopCategoryInGame(cat);
    }
  });
}

const btnWsAiGenerate = document.getElementById("btn-ws-ai-generate");
if (btnWsAiGenerate) {
  btnWsAiGenerate.addEventListener("click", async () => {
    const topic = document.getElementById("ws-title").value.trim();
    const theme = document.getElementById("ws-theme").value;
    if (!topic) {
      showToast("⚠️ Ketik Judul / Topik kategori di atas terlebih dahulu!");
      document.getElementById("ws-title").focus();
      return;
    }
    const origText = btnWsAiGenerate.textContent;
    btnWsAiGenerate.disabled = true;
    btnWsAiGenerate.textContent = "⏳ Meracik AI...";
    try {
      const res = await fetch(`${apiBaseUrl}/api/ai/generate-category`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, theme, lang: activeLang })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(`❌ ${data.error || "Gagal generate kategori AI"}`);
        return;
      }
      document.getElementById("ws-title").value = data.title || topic;
      if (data.hint) document.getElementById("ws-hint").value = data.hint;
      setWorkshopAiSealed({ token: data.sealedToken, count: data.answerCount || 0 }, data.modelUsed || "AI");
      playDiveLock();
      showToast(`🔒✨ ${data.answerCount || 0} jawaban rahasia diracik AI di server (0 spoiler)!`);
    } catch (err) {
      showToast("❌ Gagal menghubungi server AI.");
    } finally {
      btnWsAiGenerate.disabled = false;
      btnWsAiGenerate.textContent = origText;
    }
  });
}

const btnWsClearAi = document.getElementById("btn-ws-clear-ai");
if (btnWsClearAi) {
  btnWsClearAi.addEventListener("click", () => {
    setWorkshopAiSealed(null);
    const ansEl = document.getElementById("ws-answers");
    if (ansEl) ansEl.focus();
  });
}

const btnWorkshopSaveList = document.getElementById("btn-workshop-save-list");
if (btnWorkshopSaveList) {
  btnWorkshopSaveList.addEventListener("click", () => {
    handleWorkshopSubmit("list");
  });
}

document.getElementById("form-workshop").addEventListener("submit", async (e) => {
  e.preventDefault();
  await handleWorkshopSubmit("play");
});

// ============================================================================
// HELPER FORMAT
// ============================================================================
function formatMeters(m) {
  return Number(m || 0).toLocaleString("id-ID") + "m";
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ============================================================================
// DETEKSI KEYBOARD HP (SEMBUNYIKAN BOTTOM NAV & POSISIKAN INPUT DENGAN NYAMAN)
// ============================================================================
document.addEventListener("focusin", (e) => {
  const tag = e.target && e.target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") {
    document.body.classList.add("keyboard-open");
    setTimeout(() => {
      try {
        e.target.scrollIntoView({ behavior: "smooth", block: "center" });
      } catch (err) {}
    }, 180);
  }
});

document.addEventListener("focusout", () => {
  setTimeout(() => {
    const activeTag = document.activeElement && document.activeElement.tagName;
    if (activeTag !== "INPUT" && activeTag !== "TEXTAREA") {
      document.body.classList.remove("keyboard-open");
    }
  }, 120);
});

if (window.visualViewport) {
  const initialHeight = window.innerHeight;
  window.visualViewport.addEventListener("resize", () => {
    const isShrunk = window.visualViewport.height < initialHeight * 0.78;
    document.body.classList.toggle("keyboard-open", isShrunk);
  });
}


// ============================================================================
// OKSIGEN & SONAR PING (khas PALUNG.IO, hanya mode online)
// ============================================================================
function updateOxygenHud(room) {
  const hud = document.getElementById("oxygen-hud");
  if (!hud) return;
  const myHudId = isLocalOfflineGame ? "me" : socket ? socket.id : null;
  const me = myHudId && room && room.players ? room.players.find((p) => p.id === myHudId) : null;
  if (!me || typeof me.oxygen !== "number") {
    hud.classList.add("hidden");
    return;
  }
  if (room.settings && room.settings.gameMode === "tide") {
    hud.classList.add("hidden");
    return;
  }
  hud.classList.remove("hidden");
  const bar = document.getElementById("oxygen-bar");
  bar.style.width = me.oxygen + "%";
  bar.classList.toggle("low", me.oxygen <= 40 && me.oxygen > 15);
  bar.classList.toggle("critical", me.oxygen <= 15);
  document.getElementById("oxygen-value").textContent = me.oxygen + "%";
  document.getElementById("sonar-ping-count").textContent = me.sonarPings;
  document.getElementById("btn-sonar-ping").disabled = me.sonarPings <= 0 || me.oxygen < 15 || room.state !== "PLAYING" || me.readyInRound;
}

if (socket) {
  socket.on("room:update", (room) => updateOxygenHud(room));
  socket.on("round:start", () => {
    const r = document.getElementById("sonar-ping-result");
    if (r) r.textContent = "";
  });
  socket.on("round:reveal", (payload) => {
    const mine = (payload.results || []).find((r) => r.playerId === socket.id);
    if (mine && !(currentRoom && currentRoom.settings && currentRoom.settings.gameMode === "tide")) showOxygenToast(mine);
  });
}

function showOxygenToast(mine) {
  if (typeof mine.oxygenDelta !== "number") return;
  const sign = mine.oxygenDelta > 0 ? "+" : "";
  let msg = `🫧 Oksigen ${sign}${mine.oxygenDelta}% (sisa ${mine.oxygenAfter}%)`;
  if (mine.suffocating) msg = "😮‍💨 Sesak napas! Hasil selam −30%. " + msg;
  showToast(msg);
}

// Sinkronkan HUD dengan render layar (mode offline tidak memakai event room:update)
const _origRenderGameScreen = renderGameScreen;
renderGameScreen = function (room) {
  _origRenderGameScreen(room);
  updateOxygenHud(room);
};
const _origHandleRoundStartUI = handleRoundStartUI;
handleRoundStartUI = function (payload) {
  _origHandleRoundStartUI(payload);
  const r = document.getElementById("sonar-ping-result");
  if (r) r.textContent = "";
  const inp = document.getElementById("input-answer");
  const tide = currentRoom && currentRoom.settings && currentRoom.settings.gameMode === "tide";
  if (inp) inp.placeholder = tide ? "Ketik jawaban yang paling umum dipilih..." : "Ketik jawaban paling langka...";
};

function showSonarResult(res) {
  if (!res || !res.success) {
    showToast(res ? res.message : "Sonar Ping tidak tersedia.");
    return;
  }
  playSonarPing(880, 0.25);
  triggerSonarRipple("rgba(56, 189, 248, 0.6)");
  triggerHaptic(40);
  document.getElementById("sonar-ping-result").textContent =
    `📡 Ada jawaban ${res.tierName} berawalan "${res.firstLetter}" (${res.letters} huruf, ${res.words} kata)`;
}

document.getElementById("btn-sonar-ping").addEventListener("click", () => {
  if (isLocalOfflineGame) {
    const me = currentRoom.players.find((p) => p.id === "me");
    const cat = currentRoom.selectedCategories[currentRoom.currentRound - 1];
    if (!me || !cat || currentRoom.state !== "PLAYING") return;
    if (me.readyInRound) return showSonarResult({ success: false, message: "Jawabanmu sudah terkunci." });
    if (me.sonarUsedRound === currentRoom.currentRound) return showSonarResult({ success: false, message: "Sonar Ping hanya 1x per ronde." });
    if (me.sonarPings <= 0) return showSonarResult({ success: false, message: "Sonar Ping sudah habis." });
    if (me.oxygen < 15) return showSonarResult({ success: false, message: "Oksigen tidak cukup untuk Sonar Ping." });
    const rare = cat.answers.filter((a) => a.score >= 65);
    const pool = rare.length ? rare : [...cat.answers].sort((a, b) => b.score - a.score).slice(0, 3);
    const target = pool[Math.floor(Math.random() * pool.length)];
    const name = String(target.name).trim();
    me.sonarPings -= 1;
    me.sonarUsedRound = currentRoom.currentRound;
    me.oxygen = Math.max(0, me.oxygen - 15);
    renderGameScreen(currentRoom);
    showSonarResult({
      success: true,
      firstLetter: name.charAt(0).toUpperCase(),
      letters: name.replace(/[^\p{L}\p{N}]/gu, "").length,
      words: name.split(/\s+/).length,
      tierName: getTierInfo(target.score).name
    });
    return;
  }
  if (!socket) return;
  socket.emit("round:sonar", showSonarResult);
});
