// ============================================================================
// AI CLIENT — TERHUBUNG LANGSUNG KE CLOUDFLARE WORKER MULTI-PROVIDER PROXY
// Pemilihan model & fallback antar-provider (Groq, Gemini, NVIDIA, OpenRouter)
// sepenuhnya diatur oleh Cloudflare Worker di recall-ai-proxy.dev-weravens.workers.dev
// ============================================================================

const DEFAULT_PROXY_URL = "https://recall-ai-proxy.dev-weravens.workers.dev";

let lastUsedModel = null;
let totalSuccess = 0;
let totalError = 0;

function getProxyUrl() {
  return (process.env.AI_PROXY_URL || DEFAULT_PROXY_URL).trim();
}

function isEnabled() {
  return Boolean(getProxyUrl());
}

function extractJsonObject(text) {
  if (!text) return null;
  const cleaned = String(text)
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace === -1) return null;

  const slice =
    lastBrace > firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned.slice(firstBrace);

  try {
    return JSON.parse(slice);
  } catch (e) {
    // Coba perbaiki trailing comma sebelum ] atau }
    try {
      const fixed = slice.replace(/,\s*([\]}])/g, "$1");
      return JSON.parse(fixed);
    } catch (e2) {
      // Jika terpotong di tengah array answers, ekstrak semua objek jawaban yang utuh
      const answersMatch = slice.match(/"answers"\s*:\s*\[([\s\S]*)/);
      if (answersMatch) {
        const items = [];
        const itemRegex = /\{\s*"name"\s*:\s*"([^"]+)"\s*,\s*"score"\s*:\s*(\d+)\s*,\s*"fact"\s*:\s*"([^"]*)"\s*\}/g;
        let m;
        while ((m = itemRegex.exec(answersMatch[1])) !== null) {
          items.push({ name: m[1], score: Number(m[2]), fact: m[3] });
        }
        if (items.length >= 4) {
          return { answers: items };
        }
      }
      return null;
    }
  }
}

async function callCloudWorkerAI(messages, { temperature = 0.25, maxTokens = 800, timeoutMs = 15000, reasoningEffort = null } = {}) {
  const endpoint = getProxyUrl();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const payload = {
      messages,
      temperature,
      max_tokens: maxTokens
    };
    if (reasoningEffort) payload.reasoning_effort = reasoningEffort;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    clearTimeout(timeout);

    if (!res.ok) {
      totalError += 1;
      const errText = await res.text().catch(() => "");
      throw new Error(`Worker HTTP ${res.status}: ${errText.slice(0, 120)}`);
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content || "";
    const model = data?.model || "cloudflare-worker-auto";
    lastUsedModel = model;
    totalSuccess += 1;
    return { model, content };
  } catch (err) {
    clearTimeout(timeout);
    totalError += 1;
    throw err;
  }
}

async function validateAnswerWithAI(categoryTitle, categoryHint, rawInput, { timeoutMs = 6000, lang = "id" } = {}) {
  if (!isEnabled()) return null;

  const isEn = lang === "en";
  const systemPrompt = isEn
    ? "You are the PALUNG.IO rarity trivia referee. " +
      "Judge whether the player's answer is FACTUALLY VALID for the given category. " +
      "CRITICAL: Never alter or replace the player's answer with a different entity (for example, never turn 'Austria' into 'Australia', or 'Iran' into 'Iraq'). Only fix minor spelling/capitalization of the exact same entity; if the player's entity does not fit the category, return valid: false. " +
      "Reply ONLY with valid JSON and no extra text: " +
      '{"valid": true/false, "canonicalName": "Clean Standard Name", "score": integer_10_to_100, "fact": "1 short interesting fact in English"}. ' +
      "Rarity score guide: 10-34 = very common, 35-64 = moderately unique, 65-88 = rare/specific, 89-100 = ultra-rare yet factually accurate."
    : "Kamu adalah wasit kuis trivia kelangkaan berbahasa Indonesia bernama PALUNG.IO. " +
      "Tugasmu menilai apakah jawaban pemain BENAR dan SAH untuk kategori yang diberikan. " +
      "PENTING: Jangan pernah mengubah atau mengganti jawaban pemain menjadi entitas/kata lain yang berbeda (misalnya jangan pernah mengubah 'Austria' menjadi 'Australia', atau 'Iran' menjadi 'Irak'). Hanya perbaiki ejaan/kapitalisasi dari entitas yang sama persis; jika entitas yang dimaksud pemain tidak cocok dengan kategori, balas valid: false. " +
      "Balas HANYA dalam format JSON valid tanpa teks lain: " +
      '{"valid": true/false, "canonicalName": "Nama Baku Rapi", "score": angka_10_sampai_100, "fact": "1 kalimat fakta edukatif menarik dalam bahasa Indonesia"}. ' +
      "Panduan skor kelangkaan: 10-34 = sangat umum/pasaran, 35-64 = cukup unik, 65-88 = langka/spesifik, 89-100 = sangat langka namun faktual benar.";

  const userPrompt = isEn
    ? `Category: "${categoryTitle}"\nHint: "${categoryHint || "-"}"\nPlayer answer: "${rawInput}"\nIs this answer factually valid?`
    : `Kategori: "${categoryTitle}"\nPetunjuk: "${categoryHint || "-"}"\nJawaban pemain: "${rawInput}"\nApakah jawaban ini benar secara faktual?`;

  const budgetMs = Math.max(2500, Math.min(8000, Math.round(Number(timeoutMs)) || 6000));
  const startedAt = Date.now();
  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const remaining = budgetMs - (Date.now() - startedAt);
    if (attempt > 1 && remaining < 1800) break;
    try {
      const { model, content } = await callCloudWorkerAI(
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        { temperature: 0.15, maxTokens: 700, timeoutMs: Math.max(2000, remaining) }
      );

      const parsed = extractJsonObject(content);
      if (!parsed || typeof parsed.valid !== "boolean") {
        throw new Error("Format respons AI tidak valid saat menilai jawaban.");
      }

      if (!parsed.valid) {
        return { valid: false, modelUsed: model };
      }

      return {
        valid: true,
        canonicalName: String(parsed.canonicalName || rawInput).trim(),
        score: Math.min(100, Math.max(10, Math.round(Number(parsed.score) || 55))),
        fact: String(parsed.fact || "Fakta menarik yang ditemukan bersama Sonar AI Palung.io!").trim(),
        modelUsed: model
      };
    } catch (err) {
      lastErr = err;
      if (err && err.name === "AbortError") break;
    }
  }
  throw lastErr;
}

async function generateCategoryWithAI(topic, theme = "umum", lang = "id") {
  const isEn = lang === "en";
  const systemPrompt = isEn
    ? "You are a trivia content curator for PALUNG.IO in English. " +
      "Create an open-ended trivia category with 12 factual answers evenly spread across 4 rarity tiers: " +
      "3 common (score 12-32), 3 uncommon (36-62), 3 rare (66-86), 3 ultra-rare (90-99). " +
      'The "title" must be a concise natural question starting with "Name ..." (without mentioning 12). ' +
      "Reply ONLY with valid JSON: " +
      '{"title": "Name ...", "hint": "Short hint", "educationalNote": "1 short educational intro sentence", "answers": [{"name": "...", "score": 15, "fact": "1 short fact"}]}.'
    : "Kamu adalah kurator konten kuis edukasi PALUNG.IO berbahasa Indonesia. " +
      "Buatlah kategori trivia terbuka dengan 12 jawaban faktual yang tersebar merata di 4 tingkat kelangkaan: " +
      "3 jawaban umum (skor 12-32), 3 cukup unik (36-62), 3 langka (66-86), 3 sangat langka (90-99). " +
      'Judul "title" harus berupa pertanyaan singkat yang alami dimulai dengan "Sebutkan ..." (tanpa menyebut angka 12 atau kata "sesuai fakta"). ' +
      "Balas HANYA JSON valid tanpa teks pembuka/penutup: " +
      '{"title": "Sebutkan ...", "hint": "Petunjuk singkat", "educationalNote": "1 kalimat pengantar edukasi", "answers": [{"name": "...", "score": 15, "fact": "1 kalimat fakta singkat"}]}.';

  const userPrompt = isEn
    ? `Create a trivia category about: "${topic}" (theme: ${theme}). Keep all facts accurate, concise, and family-friendly.`
    : `Buat kategori kuis tentang topik: "${topic}" (tema: ${theme}). Pastikan seluruh fakta akurat, singkat, dan ramah semua umur.`;

  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const { model, content } = await callCloudWorkerAI(
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        { temperature: 0.3, maxTokens: 2800, timeoutMs: 25000 }
      );

      const parsed = extractJsonObject(content);
      if (!parsed || !Array.isArray(parsed.answers) || parsed.answers.length < 4) {
        throw new Error("AI tidak mengembalikan format kategori yang valid.");
      }

      let cleanTitle = String(parsed.title || `Sebutkan ${topic}`)
        .replace(/^Sebutkan\s+\d+\s+/i, "Sebutkan ")
        .trim();
      cleanTitle = cleanTitle.replace(/^Sebutkan\s+([a-z])/, (_, ch) => `Sebutkan ${ch.toUpperCase()}`);

      return {
        modelUsed: model,
        title: cleanTitle,
        hint: String(parsed.hint || `Kategori seputar ${topic}`).trim(),
        educationalNote: String(parsed.educationalNote || `Kategori edukasi tentang ${topic}.`).trim(),
        answers: parsed.answers
          .filter((a) => a && a.name)
          .map((a) => ({
            name: String(a.name).trim(),
            score: Math.min(100, Math.max(10, Math.round(Number(a.score) || 50))),
            fact: String(a.fact || "Fakta menarik!").trim()
          }))
      };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

const RANDOM_TOPIC_SEEDS = [
  { topic: "Satelit Alami & Bulan di Tata Surya", theme: "sains" },
  { topic: "Tanaman Obat & Bahan Jamu Tradisional Nusantara", theme: "nusantara" },
  { topic: "Pelukis & Seniman Terkenal Dunia", theme: "umum" },
  { topic: "Festival Budaya Terkenal di Dunia & Indonesia", theme: "umum" },
  { topic: "Istilah Pelayaran, Kapal Laut & Navigasi", theme: "umum" },
  { topic: "Roti & Kue Tradisional Berbagai Negara", theme: "umum" },
  { topic: "Atlet & Legenda Olahraga Dunia", theme: "umum" },
  { topic: "Kerajinan Tangan Khas Daerah Indonesia", theme: "nusantara" },
  { topic: "Fenomena Optik & Pemandangan Langit Langka", theme: "sains" },
  { topic: "Paus & Mamalia Laut Dalam", theme: "sains" },
  { topic: "Perangkat Fotografi & Istilah Film", theme: "umum" },
  { topic: "Cabang Olahraga Bela Diri Dunia", theme: "umum" },
  { topic: "Bahan Tekstil, Serat & Kain Dunia", theme: "umum" },
  { topic: "Bahasa Resmi Negara-Negara di Dunia", theme: "geografi" },
  { topic: "Jembatan & Terowongan Terkenal di Dunia", theme: "geografi" },
  { topic: "Air Terjun Terkenal di Indonesia & Dunia", theme: "geografi" },
  { topic: "Kawah & Gunung Berapi Aktif di Dunia", theme: "geografi" },
  { topic: "Makanan Fermentasi dari Berbagai Negara", theme: "umum" },
  { topic: "Jamur Konsumsi & Jamur Unik di Alam", theme: "sains" },
  { topic: "Bakteri, Virus & Mikroorganisme Penting", theme: "sains" },
  { topic: "Partikel Subatom & Hukum Fisika Terkenal", theme: "sains" },
  { topic: "Kopi & Varietas Teh Terkenal Dunia", theme: "umum" },
  { topic: "Rumah Ibadah Bersejarah di Indonesia", theme: "nusantara" },
  { topic: "Selat, Teluk & Semenanjung di Indonesia", theme: "nusantara" },
  { topic: "Hewan Endemik Langka Indonesia Selain Komodo", theme: "nusantara" },
  { topic: "Pelabuhan & Bandara Tersibuk di Dunia", theme: "geografi" },
  { topic: "Komposer Musik Klasik & Soundtrack Dunia", theme: "umum" },
  { topic: "Istilah Arsitektur & Bagian Bangunan", theme: "umum" }
];

const RANDOM_TOPIC_SEEDS_EN = [
  { topic: "Moons & Natural Satellites in the Solar System", theme: "sains" },
  { topic: "Famous Painters & Classical Artists", theme: "umum" },
  { topic: "Famous Bridges & Tunnels Around the World", theme: "geografi" },
  { topic: "Fermented Foods Around the World", theme: "umum" },
  { topic: "Active Volcanoes Around the World", theme: "geografi" },
  { topic: "Deep-Sea Whales & Marine Mammals", theme: "sains" }
];

async function generateRandomCategoryWithAI(existingTitles = [], preferredTheme = "all", lang = "id") {
  const lowerSet = new Set(existingTitles.map((t) => String(t).toLowerCase()));
  const baseSeeds = lang === "en" ? RANDOM_TOPIC_SEEDS_EN : RANDOM_TOPIC_SEEDS;
  let pool = baseSeeds.filter((s) => {
    if (preferredTheme !== "all" && s.theme !== preferredTheme) return false;
    const prefix = s.topic.split(" ").slice(0, 2).join(" ").toLowerCase();
    return !lowerSet.has(s.topic.toLowerCase()) && ![...lowerSet].some((ex) => ex.includes(prefix));
  });
  if (pool.length === 0) {
    pool =
      preferredTheme === "all"
        ? baseSeeds
        : baseSeeds.filter((s) => s.theme === preferredTheme);
  }
  if (pool.length === 0) pool = baseSeeds;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const result = await generateCategoryWithAI(pick.topic, pick.theme, lang);
  return { ...result, theme: pick.theme, lang: lang === "en" ? "en" : "id" };
}

function parseAnswersTextPairs(rawText) {
  if (!rawText) return [];
  const entries = [];
  const seen = new Set();
  const parts = String(rawText)
    .replace(/\*\*/g, "")
    .replace(/\r?\n/g, ",")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  for (const part of parts) {
    const cleaned = part
      .replace(/^["'\[\]\-\*\u2022\d\.\)\s]+|["'\[\]\s]+$/g, "")
      .trim();
    if (!cleaned) continue;
    const match =
      cleaned.match(/^(.+?)\s*:\s*(\d{1,3})$/) ||
      cleaned.match(/^(.+?)\s+-\s+(\d{1,3})$/) ||
      cleaned.match(/^(.+?)\s*\((\d{1,3})\)$/);
    if (!match) continue;
    const score = Math.min(100, Math.max(10, Math.round(Number(match[2]) || 50)));
    // Jika model sempat menggabung sinonim dengan "/", pecah jadi entri terpisah dengan skor sama
    const subNames = match[1].split(/\s*\/\s*/);
    for (const rawName of subNames) {
      const name = rawName.replace(/^["'\*\s]+|["'\*\s]+$/g, "").trim();
      if (!name || name.length < 2 || name.length > 80) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push({ name, score });
    }
  }

  entries.sort((a, b) => a.score - b.score);
  return entries;
}

function parseLabeledAdminResponse(text) {
  if (!text) return null;
  const cleaned = String(text)
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/```[a-z]*\r?\n?/gi, "")
    .replace(/```/g, "")
    .trim();

  const grabLine = (label) => {
    const m = cleaned.match(new RegExp(`^${label}\\s*:\\s*(.+)$`, "im"));
    return m ? m[1].trim() : "";
  };

  let answersRaw = "";
  const ansIdx = cleaned.search(/^ANSWERS\s*:/im);
  if (ansIdx !== -1) {
    const colonIdx = cleaned.indexOf(":", ansIdx);
    answersRaw = cleaned.slice(colonIdx + 1).trim();
  } else {
    // Fallback jika AI langsung menulis daftar Name:Score tanpa header ANSWERS:
    answersRaw = cleaned;
  }

  const pairs = parseAnswersTextPairs(answersRaw);
  return {
    titleId: grabLine("TITLE_ID"),
    titleEn: grabLine("TITLE_EN"),
    theme: grabLine("THEME").toLowerCase(),
    hint: grabLine("HINT"),
    educationalNote: grabLine("NOTE"),
    pairs
  };
}

async function generateAdminSoalWithAI({
  titleId = "",
  titleEn = "",
  availableThemes = [],
  existingAnswers = "",
  mode = "full"
} = {}) {
  if (!isEnabled()) {
    throw new Error("Layanan AI belum aktif.");
  }

  const cleanId = String(titleId || "").trim();
  const cleanEn = String(titleEn || "").trim();
  if (!cleanId && !cleanEn) {
    throw new Error("Isi minimal satu judul soal (Indonesia atau English) terlebih dahulu.");
  }

  const themeListStr = (Array.isArray(availableThemes) ? availableThemes : [])
    .map((t) => `${t.id} (${t.label})`)
    .join(", ");

  const isExpand = mode === "expand";

  async function requestExpansion(targetTitleId, targetTitleEn, currentPairs, scoreRange = "10-100") {
    // Kirim maksimal 65 sampel agar model reasoning tidak kehabisan token hanya untuk memindai daftar lama
    const existingNames = currentPairs.slice(0, 65).map((p) => p.name).join(", ");
    const expSystem =
      "Output ONLY one line starting with ANSWERS:, no extra text, no markdown:\n" +
      `ANSWERS: <comma-separated Name:Score pairs in score range ${scoreRange}, NOT repeating existing answers. ` +
      "Include Indonesian, English, regional, and scientific synonyms as separate entries with same score, no slashes. " +
      "Example: Chernozem:58, Black Earth:58, Mollisol:58, Tanah Hitam Stepa:58, Anthrosol:100, Tanah Rekayasa Manusia:100>";

    let lastErr = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const targetCount = attempt === 1 ? 45 : 30;
      const expUser =
        `Title ID: ${targetTitleId || "-"}\n` +
        `Title EN: ${targetTitleEn || "-"}\n` +
        `Score range: ${scoreRange} (10=common, 100=ultra-rare)\n` +
        `Avoid repeating these (sample of ${currentPairs.length} existing): ${existingNames || "-"}\n` +
        `Give ${targetCount} NEW real factual bilingual Name:Score entries (focus on rare, specific, regional, or scientific synonyms not listed yet).`;

      try {
        const { model, content } = await callCloudWorkerAI(
          [
            { role: "system", content: expSystem },
            { role: "user", content: expUser }
          ],
          { temperature: attempt === 1 ? 0.35 : 0.45, maxTokens: 5500, timeoutMs: 45000, reasoningEffort: "low" }
        );
        const parsed = parseLabeledAdminResponse(content);
        const pairs = (parsed && parsed.pairs) || [];
        if (pairs.length >= 3) return { model, pairs };
        lastErr = new Error("Respons AI kosong atau belum sesuai format pada percobaan ini.");
      } catch (e) {
        lastErr = e && e.name === "AbortError"
          ? new Error("Koneksi ke AI terlalu lama (timeout saat fallback provider). Silakan coba klik sekali lagi.")
          : e;
      }
    }
    if (lastErr) throw lastErr;
    return { model: lastUsedModel || "ai", pairs: [] };
  }

  if (isExpand) {
    const existingPairs = parseAnswersTextPairs(existingAnswers);
    const { model, pairs } = await requestExpansion(cleanId, cleanEn, existingPairs, "10-100");
    if (pairs.length < 3) {
      throw new Error("AI tidak menemukan tambahan jawaban baru. Silakan coba klik ulang.");
    }
    const mergedMap = new Map();
    for (const p of existingPairs) mergedMap.set(p.name.toLowerCase(), p);
    let addedCount = 0;
    for (const p of pairs) {
      const k = p.name.toLowerCase();
      if (!mergedMap.has(k)) {
        mergedMap.set(k, p);
        addedCount++;
      }
    }
    const merged = Array.from(mergedMap.values()).sort((a, b) => a.score - b.score);
    return {
      modelUsed: model,
      answersText: merged.map((p) => `${p.name}:${p.score}`).join(", "),
      answerCount: merged.length,
      addedCount
    };
  }

  const fullSystem =
    "Output ONLY these 6 lines, no extra text:\n" +
    "TITLE_ID: <natural Indonesian question>\n" +
    "TITLE_EN: <accurate natural English translation>\n" +
    `THEME: <one id from: ${themeListStr || "sains, nusantara, geografi, umum"}>\n` +
    "HINT: <short Indonesian hint without revealing any answer>\n" +
    "NOTE: <1 short Indonesian educational sentence>\n" +
    "ANSWERS: <comma-separated Name:Score pairs from 10 (most common) to 58 (medium), include Indonesian, English, and scientific synonyms as separate entries with same score, no slashes, no duplicate names. Example: Tanah Aluvial:10, Alluvial Soil:10, Fluvisol:10, Tanah Gambut:16, Peat Soil:16, Histosol:16>";

  const fullUser =
    `Title ID: ${cleanId || "(empty — translate from Title EN)"}\n` +
    `Title EN: ${cleanEn || "(empty — translate from Title ID)"}\n` +
    "Give 50 real factual bilingual Name:Score entries (scores 10 to 58).";

  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { model, content } = await callCloudWorkerAI(
        [
          { role: "system", content: fullSystem },
          { role: "user", content: fullUser }
        ],
        { temperature: 0.25, maxTokens: 5500, timeoutMs: 45000, reasoningEffort: "low" }
      );

      const parsed = parseLabeledAdminResponse(content);
      let pairs = (parsed && parsed.pairs) || [];
      if (pairs.length < 5) {
        lastErr = new Error("AI mengembalikan terlalu sedikit jawaban pada percobaan ini.");
        continue;
      }

      const finalTitleId = cleanId || parsed.titleId || "";
      const finalTitleEn = cleanEn || parsed.titleEn || "";

      // Pass 2: otomatis lengkapi jawaban langka hingga ultra-langka (skor 60-100) agar spektrum 10-100 penuh!
      try {
        const exp = await requestExpansion(finalTitleId, finalTitleEn, pairs, "60-100");
        if (exp.pairs.length > 0) {
          const map = new Map();
          for (const p of pairs) map.set(p.name.toLowerCase(), p);
          for (const p of exp.pairs) {
            const k = p.name.toLowerCase();
            if (!map.has(k)) map.set(k, p);
          }
          pairs = Array.from(map.values()).sort((a, b) => a.score - b.score);
        }
      } catch (e) {
        // Jika pass 2 gagal/timeout, hasil pass 1 tetap valid dipakai
      }

      return {
        modelUsed: model,
        titleId: finalTitleId,
        titleEn: finalTitleEn,
        theme: parsed.theme || "",
        hint: parsed.hint || "",
        educationalNote: parsed.educationalNote || "",
        answersText: pairs.map((p) => `${p.name}:${p.score}`).join(", "),
        answerCount: pairs.length
      };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("Gagal menghasilkan soal dengan AI. Silakan coba klik ulang.");
}

function getAiStatus() {
  return {
    enabled: isEnabled(),
    proxyUrl: getProxyUrl(),
    routing: "managed-by-cloudflare-worker",
    lastUsedModel,
    totalSuccess,
    totalError
  };
}

module.exports = {
  isEnabled,
  validateAnswerWithAI,
  generateCategoryWithAI,
  generateRandomCategoryWithAI,
  generateAdminSoalWithAI,
  getAiStatus
};
