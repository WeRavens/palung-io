// ============================================================================
// Lapisan Penyimpanan PALUNG.IO (Hybrid: Turso Cloud SQLite + Local SQLite/JSON)
// - Jika TURSO_DATABASE_URL & TURSO_AUTH_TOKEN diisi, data otomatis sinkron
//   secara online & permanen ke Turso Cloud (Gratis 5GB).
// - customCategories dipecah per-chunk agar import ratusan soal (1MB+) tidak
//   pernah gagal kena batas payload HTTP Turso dan tidak memblokir kunci kecil
//   seperti deletedCategoryIds.
// - Jika belum diisi, otomatis memakai SQLite lokal (data/palung.sqlite) / JSON.
// ============================================================================
const fs = require("fs");
const path = require("path");

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const JSON_FILE = path.join(DATA_DIR, "runtime_stats.json");
const DB_FILE = path.join(DATA_DIR, "palung.sqlite");
const KEYS = [
  "answerCounts",
  "dailyLeaderboard",
  "customCategories",
  "aiLearnedAnswers",
  "deletedCategoryIds",
  "customThemes"
];
const SMALL_KEYS = [
  "deletedCategoryIds",
  "customThemes",
  "answerCounts",
  "dailyLeaderboard",
  "aiLearnedAnswers"
];
const CATEGORY_CHUNK_SIZE = 20;

const DEFAULTS = () => ({
  answerCounts: {},
  dailyLeaderboard: {},
  customCategories: [],
  aiLearnedAnswers: {},
  deletedCategoryIds: [],
  customThemes: []
});

fs.mkdirSync(DATA_DIR, { recursive: true });

let db = null;
try {
  const { DatabaseSync } = require("node:sqlite");
  db = new DatabaseSync(DB_FILE);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)");
} catch (err) {
  db = null;
  console.warn("[storage] node:sqlite tidak tersedia, memakai berkas JSON:", err.message);
}

const cloudStatus = {
  configured: Boolean((process.env.TURSO_DATABASE_URL || "").trim() && (process.env.TURSO_AUTH_TOKEN || "").trim()),
  hydrated: false,
  lastSyncOk: null,
  lastSyncAt: null,
  lastError: null
};

// ============================================================================
// TURSO CLOUD SQLITE (HTTP PIPELINE API - ZERO EXTRA DEPENDENCIES)
// ============================================================================
function getTursoConfig() {
  const rawUrl = (process.env.TURSO_DATABASE_URL || "").trim();
  const token = (process.env.TURSO_AUTH_TOKEN || "").trim();
  if (!rawUrl || !token) return null;
  const httpUrl = rawUrl.replace(/^libsql:\/\//i, "https://").replace(/\/+$/, "");
  return { httpUrl: `${httpUrl}/v2/pipeline`, token };
}

async function tursoExecute(statements) {
  const cfg = getTursoConfig();
  if (!cfg) return null;
  const requests = statements.map((s) =>
    typeof s === "string"
      ? { type: "execute", stmt: { sql: s } }
      : { type: "execute", stmt: { sql: s.sql, args: s.args || [] } }
  );
  requests.push({ type: "close" });

  const res = await fetch(cfg.httpUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.token}`
    },
    body: JSON.stringify({ requests })
  });
  if (!res.ok) {
    let bodyText = "";
    try {
      bodyText = (await res.text()).slice(0, 200);
    } catch (e) {}
    throw new Error(`Turso HTTP ${res.status}${bodyText ? `: ${bodyText}` : ""}`);
  }
  const json = await res.json();
  if (json && Array.isArray(json.results)) {
    for (const r of json.results) {
      if (r && r.type === "error") {
        throw new Error(`Turso SQL error: ${r.error?.message || "unknown"}`);
      }
    }
  }
  return json;
}

function saveLocal(data) {
  try {
    if (!db) {
      fs.writeFileSync(JSON_FILE, JSON.stringify(data, null, 2), "utf8");
    } else {
      const stmt = db.prepare(
        "INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
      );
      db.exec("BEGIN");
      try {
        const now = Date.now();
        for (const k of KEYS) stmt.run(k, JSON.stringify(data[k] ?? DEFAULTS()[k]), now);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    }
  } catch (err) {
    console.error("[storage] Gagal menyimpan lokal:", err.message);
  }
}

async function initCloudAndHydrate(runtimeData) {
  const cfg = getTursoConfig();
  cloudStatus.configured = Boolean(cfg);
  if (!cfg) return false;
  try {
    await tursoExecute([
      "CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)"
    ]);
    const resp = await tursoExecute(["SELECT key, value FROM kv"]);
    const rows = resp?.results?.[0]?.response?.result?.rows || [];
    if (rows.length > 0) {
      const kvMap = new Map();
      for (const row of rows) {
        const k = row[0]?.value;
        const v = row[1]?.value;
        if (k && typeof v === "string") kvMap.set(k, v);
      }

      for (const k of SMALL_KEYS) {
        if (kvMap.has(k)) {
          try {
            runtimeData[k] = JSON.parse(kvMap.get(k));
          } catch (e) {}
        }
      }

      // Muat customCategories dari format chunk v2 jika ada, atau fallback ke key tunggal lama
      if (kvMap.has("customCategories:meta")) {
        try {
          const meta = JSON.parse(kvMap.get("customCategories:meta"));
          const chunkCount = Number(meta && meta.chunks) || 0;
          const merged = [];
          for (let i = 0; i < chunkCount; i++) {
            const rawChunk = kvMap.get(`customCategories:chunk:${i}`);
            if (rawChunk) {
              const arr = JSON.parse(rawChunk);
              if (Array.isArray(arr)) merged.push(...arr);
            }
          }
          runtimeData.customCategories = merged;
        } catch (e) {
          console.warn("[storage] Gagal membaca chunk customCategories:", e.message);
        }
      } else if (kvMap.has("customCategories")) {
        try {
          const parsed = JSON.parse(kvMap.get("customCategories"));
          if (Array.isArray(parsed)) runtimeData.customCategories = parsed;
        } catch (e) {}
      }

      saveLocal(runtimeData);
      cloudStatus.hydrated = true;
      cloudStatus.lastSyncOk = true;
      cloudStatus.lastSyncAt = Date.now();
      cloudStatus.lastError = null;
      console.log(
        `[storage] Data berhasil dimuat dari Turso Cloud SQLite (custom: ${(runtimeData.customCategories || []).length}, deletedBuiltin: ${(runtimeData.deletedCategoryIds || []).length}).`
      );
    } else {
      await saveToCloud(runtimeData);
      cloudStatus.hydrated = true;
      console.log("[storage] Inisialisasi awal data ke Turso Cloud SQLite selesai.");
    }
    return true;
  } catch (err) {
    cloudStatus.lastSyncOk = false;
    cloudStatus.lastError = err.message;
    console.warn("[storage] Gagal sinkron Turso Cloud, memakai lokal:", err.message);
    return false;
  }
}

let cloudSaveChain = Promise.resolve({ ok: true, cloudSynced: false, error: null });

function makeUpsertStmt(key, valueStr, nowStr) {
  return {
    sql: "INSERT INTO kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
    args: [
      { type: "text", value: key },
      { type: "text", value: valueStr },
      { type: "integer", value: nowStr }
    ]
  };
}

async function performCloudSave(data) {
  const cfg = getTursoConfig();
  cloudStatus.configured = Boolean(cfg);
  if (!cfg) return { ok: true, cloudSynced: false, error: null };

  const defaults = DEFAULTS();
  const now = String(Date.now());

  try {
    // 1. Simpan kunci-kunci kecil terlebih dahulu agar deletedCategoryIds & customThemes
    //    selalu tersimpan aman meskipun customCategories berukuran besar.
    const smallStmts = SMALL_KEYS.map((k) =>
      makeUpsertStmt(k, JSON.stringify(data[k] ?? defaults[k]), now)
    );
    await tursoExecute(smallStmts);

    // 2. Pecah customCategories menjadi chunk kecil (maks 20 kategori / chunk)
    const cats = Array.isArray(data.customCategories) ? data.customCategories : [];
    const chunks = [];
    for (let i = 0; i < cats.length; i += CATEGORY_CHUNK_SIZE) {
      chunks.push(cats.slice(i, i + CATEGORY_CHUNK_SIZE));
    }

    // Kirim maksimal 2 chunk per request agar ukuran body HTTP selalu ringan
    for (let i = 0; i < chunks.length; i += 2) {
      const batch = [];
      for (let j = i; j < Math.min(i + 2, chunks.length); j++) {
        batch.push(makeUpsertStmt(`customCategories:chunk:${j}`, JSON.stringify(chunks[j]), now));
      }
      await tursoExecute(batch);
    }

    // 3. Perbarui metadata chunk & bersihkan key lama / chunk berlebih
    const cleanupStmts = [
      makeUpsertStmt(
        "customCategories:meta",
        JSON.stringify({ version: 2, chunks: chunks.length, count: cats.length }),
        now
      ),
      { sql: "DELETE FROM kv WHERE key = 'customCategories'" }
    ];
    // Hapus chunk sisa jika jumlah kategori menyusut
    const staleResp = await tursoExecute([
      "SELECT key FROM kv WHERE key LIKE 'customCategories:chunk:%'"
    ]);
    const staleRows = staleResp?.results?.[0]?.response?.result?.rows || [];
    for (const row of staleRows) {
      const k = row[0]?.value || "";
      const idx = Number(k.replace("customCategories:chunk:", ""));
      if (Number.isFinite(idx) && idx >= chunks.length) {
        cleanupStmts.push({
          sql: "DELETE FROM kv WHERE key = ?",
          args: [{ type: "text", value: k }]
        });
      }
    }
    await tursoExecute(cleanupStmts);

    cloudStatus.lastSyncOk = true;
    cloudStatus.lastSyncAt = Date.now();
    cloudStatus.lastError = null;
    return { ok: true, cloudSynced: true, error: null };
  } catch (err) {
    cloudStatus.lastSyncOk = false;
    cloudStatus.lastError = err.message;
    console.warn("[storage] Gagal menyimpan ke Turso Cloud:", err.message);
    return { ok: false, cloudSynced: false, error: err.message };
  }
}

function saveToCloud(data) {
  // Buat snapshot agar mutasi berikutnya tidak merusak payload yang sedang dikirim
  const snapshot = {
    answerCounts: data.answerCounts,
    dailyLeaderboard: data.dailyLeaderboard,
    customCategories: Array.isArray(data.customCategories) ? data.customCategories.slice() : [],
    aiLearnedAnswers: data.aiLearnedAnswers,
    deletedCategoryIds: Array.isArray(data.deletedCategoryIds) ? data.deletedCategoryIds.slice() : [],
    customThemes: Array.isArray(data.customThemes) ? data.customThemes.slice() : []
  };
  cloudSaveChain = cloudSaveChain
    .catch(() => ({ ok: false, cloudSynced: false, error: null }))
    .then(() => performCloudSave(snapshot));
  return cloudSaveChain;
}

// ============================================================================
// LOCAL SQLITE / JSON FALLBACK
// ============================================================================
function readJsonFile() {
  try {
    if (fs.existsSync(JSON_FILE)) return JSON.parse(fs.readFileSync(JSON_FILE, "utf8"));
  } catch (err) {
    console.error("[storage] Gagal membaca runtime_stats.json:", err.message);
  }
  return null;
}

function load() {
  const data = DEFAULTS();
  if (!db) {
    return Object.assign(data, readJsonFile() || {});
  }
  const rows = db.prepare("SELECT key, value FROM kv").all();
  if (rows.length === 0) {
    const legacy = readJsonFile();
    if (legacy) {
      Object.assign(data, legacy);
      saveLocal(data);
      console.log("[storage] Data lama dimigrasikan ke SQLite.");
    }
    return data;
  }
  for (const row of rows) {
    if (!KEYS.includes(row.key)) continue;
    try {
      data[row.key] = JSON.parse(row.value);
    } catch (e) {
      console.error("[storage] Data rusak untuk kunci", row.key);
    }
  }
  return data;
}

function save(data) {
  saveLocal(data);
  if (getTursoConfig()) {
    saveToCloud(data);
  }
}

async function saveNow(data) {
  saveLocal(data);
  if (getTursoConfig()) {
    return await saveToCloud(data);
  }
  return { ok: true, cloudSynced: false, error: null };
}

function getStatus() {
  return {
    backend: getTursoConfig() ? "turso-cloud+sqlite" : db ? "sqlite" : "json",
    ...cloudStatus
  };
}

module.exports = {
  load,
  save,
  saveNow,
  initCloudAndHydrate,
  getStatus,
  backend: getTursoConfig() ? "turso-cloud+sqlite" : db ? "sqlite" : "json"
};
