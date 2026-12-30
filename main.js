let rangeAiPassageState = {
  active: false,
  words: [],
  currentData: null,
  showSlashed: false,
};

function openRangeAiPassageModal(words, rangeMeta) {
  rangeAiPassageState = {
    active: true,
    words: words,
    currentData: null,
    showSlashed: false,
  };

  const chipsEl = document.getElementById("ai-passage-target-chips");
  if (chipsEl) {
    let html = words.map((w) => `<span class="px-2 py-0.5 rounded-md bg-indigo-950 border border-indigo-500/40 text-indigo-300 text-[10px] font-black">${w.word}(${w.meaning})</span>`).join("");
    html += `<div class="text-[10px] text-indigo-400 mt-1 w-full font-bold">※指定範囲 (No.${rangeMeta.start}〜${rangeMeta.end}) から抽出した ${words.length}語で長文を生成中...</div>`;
    chipsEl.innerHTML = html;
  }

  const lenBox = document.querySelector("#ai-passage-modal .grid.grid-cols-2");
  if (lenBox) lenBox.classList.add("hidden");

  document.getElementById("ai-passage-modal")?.classList.remove("hidden");
  generateRangeAiPassage();
}

async function generateRangeAiPassage() {
  const bodyEl = document.getElementById("ai-passage-body");
  if (!bodyEl) return;

  bodyEl.innerHTML = `
    <div class="py-10 text-center space-y-2">
      <i class="fa-solid fa-spinner fa-spin text-2xl text-indigo-400"></i>
      <p class="text-xs font-black text-slate-300">Geminiが指定単語とコロケーションを組み込んだ高品質長文を執筆中...</p>
    </div>
  `;

  try {
    const data = await callGeminiBackend({
      mode: "range_passage",
      difficulty: homeAiDifficulty,
      words: rangeAiPassageState.words.map((w) => ({ word: w.word, meaning: w.meaning, pos: w.pos || "" })),
    });

    rangeAiPassageState.currentData = data;
    renderRangeAiPassageResult();
  } catch (err) {
    bodyEl.innerHTML = `<div class="p-4 rounded-xl bg-rose-950/50 border border-rose-500/50 text-xs font-bold text-rose-300 text-center">生成エラー: ${err.message || err}</div>`;
  }
}

function toggleRangePassageSlash() {
  rangeAiPassageState.showSlashed = !rangeAiPassageState.showSlashed;
  renderRangeAiPassageResult();
}

function renderRangeAiPassageResult() {
  const bodyEl = document.getElementById("ai-passage-body");
  if (!bodyEl || !rangeAiPassageState.currentData) return;
  const data = rangeAiPassageState.currentData;

  const displayEn = rangeAiPassageState.showSlashed ? data.slashed || data.english : data.english || "";
  const safeSpeechText = (data.english || "").replace(/\r?\n/g, " ").replace(/'/g, "\\'").replace(/"/g, "&quot;");

  const highlightedEn = highlightTargetWords(displayEn, rangeAiPassageState.words);

  const collocationsHtml =
    Array.isArray(data.collocations) && data.collocations.length > 0
      ? `
      <div class="space-y-1.5 pt-2">
        <div class="text-[11px] font-black text-sky-400 flex items-center gap-1.5">
          <i class="fa-solid fa-link"></i><span>本文中の重要コロケーション・熟語</span>
        </div>
        <div class="grid grid-cols-1 gap-1.5">
          ${data.collocations
            .map(
              (c) => `
            <div class="p-2.5 rounded-xl bg-[#0e121d] border border-sky-500/30 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="text-xs font-black text-white">${c.phrase}</div>
                <div class="text-[11px] font-bold text-slate-300 mt-0.5">${c.meaning}</div>
              </div>
              <span class="shrink-0 px-2 py-0.5 rounded-md bg-sky-950 border border-sky-500/40 text-sky-300 text-[10px] font-black">元: ${c.baseWord}</span>
            </div>
          `,
            )
            .join("")}
        </div>
      </div>
    `
      : "";

  bodyEl.innerHTML = `
    <div class="space-y-3">
      <div class="p-3.5 rounded-2xl bg-[#181d2c] border border-indigo-500/40 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[10px] font-black text-indigo-400 uppercase tracking-wider"><i class="fa-solid fa-book-open-reader mr-1"></i>生成された長文 (英語)</span>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              onclick="toggleRangePassageSlash()"
              class="px-2.5 py-1 rounded-lg ${rangeAiPassageState.showSlashed ? "bg-indigo-600 text-white" : "bg-[#10131e] border border-slate-700 text-slate-300"} text-[10px] font-black transition cursor-pointer"
            >
              <i class="fa-solid fa-slash mr-1"></i>スラッシュ ${rangeAiPassageState.showSlashed ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              onclick="playSpeech('${safeSpeechText}')"
              class="px-2.5 py-1 rounded-lg bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 text-[10px] font-black transition cursor-pointer"
            >
              <i class="fa-solid fa-volume-high mr-1"></i>音声
            </button>
          </div>
        </div>

        <p class="text-sm font-bold text-white leading-relaxed font-sans">${highlightedEn}</p>
      </div>

      <details class="rounded-2xl bg-[#181d2c] border border-slate-800 p-3">
        <summary class="text-xs font-black text-emerald-400 cursor-pointer select-none">
          <i class="fa-solid fa-language mr-1.5"></i>日本語全訳を表示・非表示
        </summary>
        <p class="mt-2 text-xs font-bold text-slate-300 leading-relaxed">${data.japanese || ""}</p>
      </details>

      ${collocationsHtml}
    </div>
  `;
}
// ==========================================
// フラッシュカード機能 (Task 2)
// ==========================================
let flashcardSession = {
  active: false,
  questions: [],
  currentIndex: 0,
  isFlipped: false,
  paused: false,
  remainingMs: 3000,
  timerInterval: null,
  timerStartTimestamp: 0,
};

function quitFlashcardSession() {
  clearFlashcardTimer();
  flashcardSession.active = false;
  document.getElementById("flashcard-screen")?.classList.add("hidden");
  showStartScreen();
}
function startFlashcardSession() {
  isFlashcardPending = false;
  clearFlashcardTimer();

  const { start, end } = getNormalizedRange("range-start", "range-end");
  const allWords = getAllWords();
  let basePool = allWords.filter((w) => {
    const no = Number(w.no);
    return !isNaN(no) && no >= start && no <= end;
  });
  if (quizConfig.posFilter && quizConfig.posFilter !== "all") {
    basePool = basePool.filter((w) => (w.pos || "").includes(quizConfig.posFilter));
  }

  if (basePool.length === 0) {
    alert("条件に一致する単語がありません！");
    return;
  }

  const countInput = document.getElementById("question-count-input");
  const count = parseInt(countInput?.value, 10) || quizConfig.count || 10;
  const order = quizConfig.order || "random";
  let questions = [];

  if (order === "weak_pool") {
    const flashWeakMap = appState.flashWeakMap || {};
    const weakPool = basePool.filter((w) => !!flashWeakMap[w.no]);
    if (weakPool.length === 0) {
      alert("苦手単語が指定範囲内にありません！");
      return;
    }
    questions = shuffleArray(weakPool).slice(0, count);
  } else if (order === "cover_all") {
    if (!appState.flashCoveredMap) appState.flashCoveredMap = {};
    const rangeKey = `${start}-${end}`;
    const coveredSet = new Set(appState.flashCoveredMap[rangeKey] || []);
    let uncovered = basePool.filter((w) => !coveredSet.has(w.no));
    if (uncovered.length === 0) {
      appState.flashCoveredMap[rangeKey] = [];
      if (!appState.flashCoveredLapMap) appState.flashCoveredLapMap = {};
      appState.flashCoveredLapMap[rangeKey] = (appState.flashCoveredLapMap[rangeKey] || 1) + 1;
      saveState(false);
      uncovered = [...basePool];
    }
    questions = shuffleArray(uncovered).slice(0, count);
  } else {
    questions = shuffleArray(basePool).slice(0, count);
  }

  flashcardSession = {
    active: true,
    questions: questions,
    currentIndex: 0,
    isFlipped: false,
    paused: false,
    remainingMs: 3000,
    timerInterval: null,
    timerStartTimestamp: 0,
    order: order,
    rangeStart: start,
    rangeEnd: end,
    count: questions.length,
    mistakes: [],
    correctCount: 0,
    source: "normal",
    unlimitedTimer: false,
  };

  hideAllScreens();
  hideAllOverlays();
  document.getElementById("flashcard-screen")?.classList.remove("hidden");

  renderCurrentFlashcard();
}

function launchFlashcardFromSettings() {
  startFlashcardSession();
}

function clearFlashcardTimer() {
  if (flashcardSession.timerInterval) {
    clearInterval(flashcardSession.timerInterval);
    flashcardSession.timerInterval = null;
  }
}

// ============================================================================
// 英単語ターゲット1900 Ultimate v9.0 - main.js
// ============================================================================

const firebaseConfig = {
  apiKey: "AIzaSyC76r8B4GursnhtJIQX-VciTAGhrmBPZA0",
  authDomain: "target1900-app-150dc.firebaseapp.com",
  projectId: "target1900-app-150dc",
  storageBucket: "target1900-app-150dc.firebasestorage.app",
};

let auth = null;
let db = null;
let currentUser = null;

try {
  if (typeof firebase !== "undefined") {
    if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
    auth = firebase.auth();
    db = firebase.firestore();
  }
} catch (e) {
  console.warn("Firebase初期化スキップ:", e);
}

const STORAGE_KEY = "target1900_ultimate_v9_state";
const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_MISTAKE_WINDOW_MS = 7 * DAY_MS;
// ★ここから追加
const AI_API_ENDPOINT = "https://target-1900-app.vercel.app/api/gemini";
const WORD_AI_CACHE_STORAGE_KEY = "target1900_word_ai_cache_v1";
const aiWordMemoryCache = {};
let aiPassageTargetWords = [];

/**
 * FirestoreのドキュメントIDおよびローカルキャッシュキーとして安全な文字列を生成する
 */
function getWordAiCacheKey(wordObj) {
  const rawKey = wordObj && wordObj.no != null ? String(wordObj.no) : String(wordObj?.word || "");
  return rawKey.trim().replace(/[\/\\#?\[\]]+/g, "_");
}

/**
 * キャッシュ保存用にAI解説データから必要なフィールドだけを抽出する
 */
function sanitizeWordAiData(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    exampleEn: raw.exampleEn || "",
    exampleJa: raw.exampleJa || "",
    exampleEn2: raw.exampleEn2 || "",
    exampleJa2: raw.exampleJa2 || "",
    etymology: raw.etymology || "",
    nuance: raw.nuance || "",
    collocation: raw.collocation || "",
    synonymMeanings: Array.isArray(raw.synonymMeanings) ? raw.synonymMeanings : [],
  };
}

/**
 * 起動時にlocalStorageから単語AIキャッシュをメモリへ読み込む
 */
function initWordAiLocalCache() {
  try {
    const raw = localStorage.getItem(WORD_AI_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      Object.assign(aiWordMemoryCache, parsed);
    }
  } catch (e) {
    console.warn("AIローカルキャッシュ読み込みスキップ:", e);
  }
}

function getLocalWordAiCache(wordObj) {
  const key = getWordAiCacheKey(wordObj);
  if (!key) return null;
  const cached = aiWordMemoryCache[key];
  return cached && cached.exampleEn ? cached : null;
}

function saveLocalWordAiCache(wordObj, data) {
  const key = getWordAiCacheKey(wordObj);
  const clean = sanitizeWordAiData(data);
  if (!key || !clean || !clean.exampleEn) return;
  aiWordMemoryCache[key] = clean;
  try {
    localStorage.setItem(WORD_AI_CACHE_STORAGE_KEY, JSON.stringify(aiWordMemoryCache));
  } catch (e) {
    console.warn("AIローカルキャッシュ保存スキップ:", e);
  }
}

initWordAiLocalCache();

async function callGeminiBackend(payload) {
  if (typeof google !== "undefined" && google.script && google.script.run) {
    return new Promise((resolve, reject) => {
      google.script.run
        .withSuccessHandler((res) => {
          if (res && res.error) {
            reject(new Error(res.error));
          } else {
            resolve(res);
          }
        })
        .withFailureHandler((err) => {
          reject(new Error(err?.message || "GAS側のAI呼び出しに失敗しました。"));
        })
        .callGeminiFromGas(payload);
    });
  }

  if (!currentUser) {
    throw new Error("AI機能を使うには右上の「ログイン」からログインしてください。");
  }
  const idToken = await currentUser.getIdToken();
  const res = await fetch(AI_API_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "AIの呼び出しに失敗しました。");
  }
  return data;
}

async function fetchWordAiExplanation(wordObj, forceRefresh = false) {
  const key = getWordAiCacheKey(wordObj);

  if (!forceRefresh) {
    const localCached = getLocalWordAiCache(wordObj);
    if (localCached) return localCached;

    if (db && key) {
      try {
        const doc = await db.collection("word_ai_cache").doc(key).get();
        if (doc.exists && doc.data()?.exampleEn) {
          const normalized = sanitizeWordAiData(doc.data());
          saveLocalWordAiCache(wordObj, normalized);
          return normalized;
        }
      } catch (e) {
        console.warn("Firestoreキャッシュ読み込み失敗（APIへフォールバック）:", e);
      }
    }
  }

  const synonyms = Array.isArray(wordObj.synonyms) ? wordObj.synonyms.map((s) => (typeof s === "string" ? s.trim() : s?.word || "")).filter(Boolean) : [];

  const result = await callGeminiBackend({
    mode: "word",
    word: wordObj.word,
    meaning: wordObj.meaning,
    synonyms,
  });

  const cleanResult = sanitizeWordAiData(result) || result;
  saveLocalWordAiCache(wordObj, cleanResult);

  if (db && key) {
    db.collection("word_ai_cache")
      .doc(key)
      .set({
        ...cleanResult,
        word: wordObj.word || "",
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
      })
      .catch((e) => {
        console.warn("Firestoreキャッシュ書き込み失敗:", e);
      });
  }

  return cleanResult;
}

async function regenerateWordAiExplanation(wordNo, btnEl) {
  const wordObj = getAllWords().find((w) => Number(w.no) === Number(wordNo));
  if (!wordObj) return;

  const cardContainer = btnEl.closest(".ai-word-card-root");
  if (!cardContainer) return;

  const originalHtml = btnEl.innerHTML;
  btnEl.disabled = true;
  btnEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin mr-1"></i>生成中...`;

  try {
    const newData = await fetchWordAiExplanation(wordObj, true);
    if (cardContainer.closest("#quiz-ai-side-slot") || cardContainer.closest("#quiz-ai-mobile-box")) {
      renderSynonymsPanels(wordObj);
    } else {
      cardContainer.outerHTML = buildAiWordCardHtml(newData, wordObj);
    }
  } catch (e) {
    alert(e.message || "再生成に失敗しました。");
    btnEl.disabled = false;
    btnEl.innerHTML = originalHtml;
  }
}

function buildAiWordCardHtml(data, wordObj = null) {
  const safeEx = (data.exampleEn || "").replace(/\r?\n/g, " ").replace(/'/g, "\\'").replace(/"/g, "&quot;");
  const hasSecondExample = Boolean(data.exampleEn2 && String(data.exampleEn2).trim());
  const safeEx2 = hasSecondExample ? String(data.exampleEn2).replace(/\r?\n/g, " ").replace(/'/g, "\\'").replace(/"/g, "&quot;") : "";
  const wordNo = wordObj ? wordObj.no : "";

  const regenButtonHtml = wordNo
    ? `<button type="button" onclick="event.stopPropagation(); regenerateWordAiExplanation(${wordNo}, this)" class="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-black cursor-pointer transition">
        <i class="fa-solid fa-rotate-right mr-1"></i>再生成
      </button>`
    : "";

  const exampleContentHtml = hasSecondExample
    ? `
        <div class="space-y-2 pt-0.5">
          <div class="space-y-0.5">
            <div class="flex items-start justify-between gap-2">
              <p class="font-bold text-white"><span class="text-indigo-400 mr-1">①</span>${data.exampleEn}</p>
              <button type="button" onclick="event.stopPropagation(); playSpeech('${safeEx}')" class="shrink-0 px-2 py-0.5 rounded-md bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 text-[10px] font-black cursor-pointer">
                <i class="fa-solid fa-volume-high mr-1"></i>音声
              </button>
            </div>
            <p class="text-slate-400">${data.exampleJa}</p>
          </div>
          <div class="space-y-0.5 pt-1.5 border-t border-slate-800/80">
            <div class="flex items-start justify-between gap-2">
              <p class="font-bold text-white"><span class="text-indigo-400 mr-1">②</span>${data.exampleEn2}</p>
              <button type="button" onclick="event.stopPropagation(); playSpeech('${safeEx2}')" class="shrink-0 px-2 py-0.5 rounded-md bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 text-[10px] font-black cursor-pointer">
                <i class="fa-solid fa-volume-high mr-1"></i>音声
              </button>
            </div>
            <p class="text-slate-400">${data.exampleJa2 || ""}</p>
          </div>
        </div>`
    : `
        <p class="font-bold text-white">${data.exampleEn}</p>
        <p class="text-slate-400">${data.exampleJa}</p>`;

  const headerSpeechButtonHtml = hasSecondExample
    ? ""
    : `<button type="button" onclick="event.stopPropagation(); playSpeech('${safeEx}')" class="px-2 py-0.5 rounded-md bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-300 text-[10px] font-black cursor-pointer">
              <i class="fa-solid fa-volume-high mr-1"></i>音声
            </button>`;

  return `
    <div class="ai-word-card-root space-y-2 text-[11px] leading-relaxed">
      <div class="p-2.5 rounded-xl bg-[#0e121d] border border-indigo-500/30 space-y-1">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[10px] font-black text-indigo-400"><i class="fa-solid fa-quote-left mr-1"></i>入試・英検2級レベル例文</span>
          <div class="flex items-center gap-1.5">
            ${regenButtonHtml}
            ${headerSpeechButtonHtml}
          </div>
        </div>
        ${exampleContentHtml}
      </div>

      <div class="p-2.5 rounded-xl bg-[#0e121d] border border-slate-800 space-y-0.5">
        <div class="text-[10px] font-black text-amber-400"><i class="fa-solid fa-lightbulb mr-1"></i>語源・コアイメージ</div>
        <p class="text-slate-200 font-bold">${data.etymology}</p>
      </div>

      <div class="p-2.5 rounded-xl bg-[#0e121d] border border-slate-800 space-y-0.5">
        <div class="text-[10px] font-black text-emerald-400"><i class="fa-solid fa-scale-balanced mr-1"></i>類義語ニュアンス・使い分け</div>
        <p class="text-slate-200 font-bold">${data.nuance}</p>
      </div>

      <div class="p-2.5 rounded-xl bg-[#0e121d] border border-slate-800 space-y-0.5">
        <div class="text-[10px] font-black text-sky-400"><i class="fa-solid fa-link mr-1"></i>頻出コロケーション・熟語</div>
        <p class="text-slate-200 font-bold">${data.collocation}</p>
      </div>
    </div>
  `;
}
// ★ここまで追加

const RANK_TIERS = [
  {
    id: "beginner",
    name: "ビギナー",
    min: 0,
    max: 3000,
    classes: 5,
    stepLabel: "600pt刻み",
    rangeText: "0 〜 2,999 pt",
    pillCls: "bg-white text-slate-900",
    desc: "基礎の土台作り。まずは毎日アプリを開く習慣をつけ、基礎単語を確実に固めよう。",
  },
  {
    id: "super",
    name: "スーパー",
    min: 3000,
    max: 10000,
    classes: 5,
    stepLabel: "1,400pt刻み",
    rangeText: "3,000 〜 9,999 pt",
    pillCls: "bg-emerald-950/90 border border-emerald-500/50 text-emerald-400",
    desc: "定着の初期段階。意味を見た瞬間に頭に浮かぶ3秒反射スピードを意識し始めよう。",
  },
  {
    id: "hyper",
    name: "ハイパー",
    min: 10000,
    max: 25000,
    classes: 5,
    stepLabel: "3,000pt刻み",
    rangeText: "10,000 〜 24,999 pt",
    pillCls: "bg-sky-950/90 border border-sky-500/50 text-sky-400",
    desc: "中堅へのステップ。忘却曲線（SRS）を活用し、記憶の定着率を高めるゾーン。",
  },
  {
    id: "elite",
    name: "エリート",
    min: 25000,
    max: 50000,
    classes: 5,
    stepLabel: "5,000pt刻み",
    rangeText: "25,000 〜 49,999 pt",
    pillCls: "bg-indigo-950/90 border border-indigo-500/50 text-indigo-400",
    desc: "本格的な実力者ゾーン。長文読解でも迷わない語彙力を手に入れ、模試の点数に繋げる。",
  },
  {
    id: "expert",
    name: "エキスパート",
    min: 50000,
    max: 100000,
    classes: 5,
    stepLabel: "10,000pt刻み",
    rangeText: "50,000 〜 99,999 pt",
    pillCls: "bg-rose-950/90 border border-rose-500/50 text-rose-400",
    desc: "上級者の壁。派生語や抽象語も網羅し、あらゆる入試問題に対応できる反射神経を養う。",
  },
  {
    id: "master",
    name: "マスター",
    min: 100000,
    max: 220000,
    classes: 5,
    stepLabel: "24,000pt刻み",
    rangeText: "100,000 〜 219,999 pt",
    pillCls: "bg-purple-950/90 border border-purple-500/50 text-purple-300",
    desc: "難関大合格水準の関門。No.1〜1900の全範囲をノーミス・3秒以内で叩き出す最終調整エリア。",
  },
  {
    id: "legend",
    name: "レジェンド",
    min: 220000,
    max: 400000,
    classes: 5,
    stepLabel: "36,000pt刻み",
    rangeText: "220,000 〜 399,999 pt",
    pillCls: "bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950",
    desc: "頂点目前の領域。すべての単語が脳に焼き付いた証。入試本番で英語を武器にする最強の称号。",
  },
  {
    id: "mythic",
    name: "ミシック",
    min: 400000,
    max: Infinity,
    classes: 1,
    stepLabel: "最高位到達",
    rangeText: "400,000 pt 以上",
    pillCls: "bg-gradient-to-r from-rose-500 via-fuchsia-500 to-amber-400 text-white",
    desc: "伝説を超えた最高到達点。圧倒的演習量と神速の反射神経を極めた者のみが辿り着く頂。",
  },
];

const DIFFICULTIES = {
  basic: { id: "basic", label: "基礎", time: 10, mult: 1.0, desc: "制限時間10秒・ポイント1.0倍（標準出題）" },
  applied: { id: "applied", label: "応用", time: 5, mult: 1.5, desc: "制限時間5秒・ポイント1.5倍（標準出題）" },
  advanced: { id: "advanced", label: "発展", time: 2, mult: 1.8, desc: "制限時間2秒・ポイント1.8倍（標準出題）" },
  tenfu: { id: "tenfu", label: "天賦", time: 2, mult: 2.4, desc: "制限時間2秒・ポイント2.4倍（7文字以上の長単語を優先出題）" },
  kiwami: { id: "kiwami", label: "極", time: 2, mult: 3.2, desc: "制限時間2秒・ポイント3.2倍（8文字以上の長単語のみ限定出題）" },
};

let appState = {
  totalScore: 0,
  carriedCombo: 0,
  seasonKey: "",
  weeklyKey: "",
  weeklyScore: 0,
  weeklyLearnedCount: 0,
  totalLearnedCount: 0,
  dailyKey: "",
  dailyCount: 0,
  dailyQuota: 30,
  streakDays: 1,
  lastStudyDate: "",
  saPersonalBest: 0,
  nickname: "",
  darkMode: true,
  soundEnabled: true,
  showKana: false,
  deviceViewMode: "auto",
  statsDisplayMode: "mastery",
  srsIntervals: [1, 3, 7, 14, 30],
  wordStats: {},
  coveredMap: {},
  coveredLapMap: {},
  flashWeakMap: {},
  flashCoveredMap: {},
  flashCoveredLapMap: {},
  savedQuizConfig: { rangeStart: 1, rangeEnd: getMaxWordNo(), order: "random", count: 10 },
  migratedTo1900: false,
};

let quizConfig = {
  direction: "en_ja",
  order: "random",
  mode: "choice",
  posFilter: "all",
  rangeStart: 1,
  rangeEnd: getMaxWordNo(),
  count: 10,
  difficulty: "basic",
};

let reviewConfig = {
  filter: "all_weak",
  order: "priority",
  mode: "choice",
  rangeStart: 1,
  rangeEnd: getMaxWordNo(),
  count: 20,
  difficulty: "basic",
};

let session = {
  active: false,
  type: "normal",
  activeDirection: "en_ja",
  activeMode: "choice",
  activeDifficulty: "basic",
  questions: [],
  currentIndex: 0,
  score: 0,
  correctCount: 0,
  combo: 0,
  maxCombo: 0,
  sessionMistakes: [],
  answeredMap: {},
  isPaused: false,
  questionStartTime: 0,
  questionTimeLimit: 10,
  questionRemainingSec: 10,
  autoNextRemainingMs: 0,
  autoNextTargetTime: 0,
  saRemainingSec: 60,
  currentRankingTab: "all",
  refFilter: "all",
};

let timers = {
  questionInterval: null,
  saInterval: null,
  autoNextTimeout: null,
  autoNextCountdownInterval: null,
};

let sharedAudioCtx = null;

document.addEventListener("DOMContentLoaded", () => {
  loadState();
  syncMaxWordNoToUI();
  checkPeriodicResets();
  applyTheme();
  applySoundUI();
  applyKanaToggleUI();
  applyDeviceViewUI();
  renderDifficultyButtons();
  if (appState.savedQuizConfig) {
    const cfg = appState.savedQuizConfig;
    if (typeof cfg.rangeStart === "number") quizConfig.rangeStart = cfg.rangeStart;
    if (typeof cfg.rangeEnd === "number") quizConfig.rangeEnd = cfg.rangeEnd;
    if (cfg.order) quizConfig.order = cfg.order;
    if (typeof cfg.count === "number") quizConfig.count = cfg.count;
    const rsEl = document.getElementById("range-start");
    const reEl = document.getElementById("range-end");
    if (rsEl) rsEl.value = quizConfig.rangeStart;
    if (reEl) reEl.value = quizConfig.rangeEnd;
    setAllQuestionCountDisplays(quizConfig.count);
    selectQuizOrder(quizConfig.order);
  }
  updateDashboardUI();
  updateOrderUI();
  updateReviewTargetPreview();
  initFirebaseAuthListener();
  setupKeyboardShortcuts();
});

function getAllWords() {
  if (typeof wordsDataSet !== "undefined" && Array.isArray(wordsDataSet)) {
    return wordsDataSet;
  }
  return [];
}

// 全単語データから最大の単語番号を動的に取得（未ロード時は1900をフォールバック）
function getMaxWordNo() {
  const all = getAllWords();
  let maxNo = 0;
  for (const w of all) {
    const n = Number(w && w.no);
    if (Number.isFinite(n) && n > maxNo) maxNo = n;
  }
  return maxNo > 0 ? maxNo : 1900;
}

// 画面上の各範囲入力・出題数入力のmax属性や表示ラベルを最大単語番号と同期する
function syncMaxWordNoToUI() {
  const maxNo = getMaxWordNo();
  const maxStr = String(maxNo);
  const inputIds = [
    "home-ai-range-start",
    "home-ai-range-end",
    "home-ai-range-count",
    "range-start",
    "range-end",
    "question-count-input",
    "review-range-start",
    "review-range-end",
    "review-count-input",
    "result-fc-range-start",
    "result-fc-range-end",
  ];
  for (const id of inputIds) {
    const el = document.getElementById(id);
    if (el) el.max = maxStr;
  }
  const homeAiRangeLabel = document.getElementById("home-ai-range-max-label");
  if (homeAiRangeLabel) homeAiRangeLabel.textContent = `1 〜 ${maxNo}`;
  const homeAiCountLabel = document.getElementById("home-ai-count-max-label");
  if (homeAiCountLabel) homeAiCountLabel.textContent = `抽出単語数 (1〜${maxNo}語)`;
  const quizRangeLabel = document.getElementById("quiz-range-max-label");
  if (quizRangeLabel) quizRangeLabel.textContent = `出題範囲 (1〜${maxNo})`;
  const saRangeDesc = document.getElementById("sa-range-desc");
  if (saRangeDesc) saRangeDesc.textContent = `No.1〜${maxNo}全範囲・60秒制限・4択・天賦(2.4倍)固定`;
  const refCountLabel = document.getElementById("ref-count-label");
  if (refCountLabel) refCountLabel.textContent = `${getAllWords().length || maxNo}語`;
}

/**
 * HTML特殊文字をエスケープする（XSS対策）
 */
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * プレーンテキスト内のターゲット単語をHTMLタグ破壊なしで1回だけ <mark> ハイライトする
 */
function highlightTargetWords(text, words) {
  const safeText = escapeHtml(text || "");
  if (!safeText || !Array.isArray(words) || words.length === 0) return safeText;

  const roots = Array.from(
    new Set(
      words
        .map((w) => (w && w.word ? String(w.word).trim() : ""))
        .filter(Boolean)
        .map((w) => w.slice(0, Math.max(4, w.length - 1)))
        .filter(Boolean)
        .map((r) => r.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    ),
  ).sort((a, b) => b.length - a.length);

  if (roots.length === 0) return safeText;
  const regex = new RegExp(`\\b((?:${roots.join("|")})[a-zA-Z]*)\\b`, "gi");
  return safeText.replace(regex, `<mark class="bg-indigo-500/30 text-indigo-200 px-1 rounded font-black">$1</mark>`);
}

function getWordStat(no) {
  if (!appState.wordStats[no]) {
    appState.wordStats[no] = {
      correct: 0,
      wrong: 0,
      streak: 0,
      mastered: false,
      lastMistakeAt: 0,
      nextReviewAt: 0,
      bookmarked: false,
      updatedAt: 0,
    };
  }
  return appState.wordStats[no];
}

// 読み取り専用（appState.wordStats に空オブジェクトを作成しない）
const EMPTY_WORD_STAT = Object.freeze({
  correct: 0,
  wrong: 0,
  streak: 0,
  mastered: false,
  lastMistakeAt: 0,
  nextReviewAt: 0,
  bookmarked: false,
  updatedAt: 0,
});

function peekWordStat(no) {
  const st = appState.wordStats && appState.wordStats[no];
  return st ? st : EMPTY_WORD_STAT;
}

function computeTotalAnswersFromStats(wordStatsObj) {
  if (!wordStatsObj) return 0;
  let sum = 0;
  for (const st of Object.values(wordStatsObj)) {
    sum += (st.correct || 0) + (st.wrong || 0);
  }
  return sum;
}

// 単語統計データの整合性を正規化（数値化・非負化・連続2回正解での習得判定統一）
function normalizeWordStats(wordStatsObj) {
  if (!wordStatsObj || typeof wordStatsObj !== "object") return {};
  for (const st of Object.values(wordStatsObj)) {
    if (!st || typeof st !== "object") continue;
    st.correct = Math.max(0, Math.floor(Number(st.correct) || 0));
    st.wrong = Math.max(0, Math.floor(Number(st.wrong) || 0));
    st.streak = Math.max(0, Math.floor(Number(st.streak) || 0));
    st.updatedAt = Math.max(0, Number(st.updatedAt) || 0);
    // 連続2回以上正解（streak >= 2）していない単語は習得済みとみなさない
    if (st.streak < 2) {
      st.mastered = false;
    } else {
      st.mastered = Boolean(st.mastered);
    }
  }
  return wordStatsObj;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      appState = { ...appState, ...parsed };
      appState.wordStats = normalizeWordStats(appState.wordStats);
      if (!appState.coveredMap) appState.coveredMap = {};
      if (!appState.coveredLapMap) appState.coveredLapMap = {};
      if (!appState.flashWeakMap) appState.flashWeakMap = {};
      if (!appState.flashCoveredMap) appState.flashCoveredMap = {};
      if (!appState.flashCoveredLapMap) appState.flashCoveredLapMap = {};
      appState.savedQuizConfig = {
        rangeStart: 1,
        rangeEnd: getMaxWordNo(),
        order: "random",
        count: 10,
        ...(appState.savedQuizConfig || {}),
      };
      // 既存ユーザー向け初回移行: 旧上限1500のまま保存されている場合のみ新上限へ自動引き上げ
      if (!appState.migratedTo1900) {
        if (appState.savedQuizConfig.rangeEnd === 1500) {
          appState.savedQuizConfig.rangeEnd = getMaxWordNo();
        }
        appState.migratedTo1900 = true;
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
        } catch {}
      }
      if (!Array.isArray(appState.srsIntervals)) appState.srsIntervals = [1, 3, 7, 14, 30];
      const statsSum = computeTotalAnswersFromStats(appState.wordStats);
      appState.totalLearnedCount = Math.max(appState.totalLearnedCount || 0, statsSum);
    } else {
      // 新規ユーザーは最初から移行済み扱いとし、後から手動で1500に設定しても上書きしない
      appState.migratedTo1900 = true;
    }
  } catch (e) {
    console.warn("読み込みエラー:", e);
  }
}

let cloudSyncTimer = null;

function saveState(syncCloud = true) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
  } catch (e) {
    console.warn("保存エラー:", e);
  }
  if (syncCloud && currentUser && db) {
    clearTimeout(cloudSyncTimer);
    cloudSyncTimer = setTimeout(() => {
      syncToFirestore().catch(() => {});
    }, 1500);
  }
}

// ページを閉じる・別アプリへ切り替える直前に未送信分を即同期
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && cloudSyncTimer && currentUser && db) {
    clearTimeout(cloudSyncTimer);
    cloudSyncTimer = null;
    syncToFirestore().catch(() => {});
  }
});

// 別タブでの更新を即座にメモリへ反映
window.addEventListener("storage", (e) => {
  if (e.key === STORAGE_KEY && e.newValue) {
    loadState();
    updateDashboardUI();
  }
});

function getTodayDateKey(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function getSeasonInfo(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  let startYear = year;
  let startMonth = month % 2 === 0 ? month : month - 1;
  if (startMonth === 0) {
    startMonth = 12;
    startYear = year - 1;
  }
  let endYear = startYear;
  let endMonth = startMonth + 2;
  if (endMonth > 12) {
    endMonth -= 12;
    endYear += 1;
  }
  const seasonEnd = new Date(endYear, endMonth - 1, 1, 0, 0, 0, 0);
  const daysLeft = Math.ceil(Math.max(0, seasonEnd.getTime() - now.getTime()) / DAY_MS);
  return { seasonKey: `${startYear}-${String(startMonth).padStart(2, "0")}`, daysLeft };
}

function getMondayWeekKey(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return getTodayDateKey(d);
}

function checkPeriodicResets() {
  const { seasonKey } = getSeasonInfo();
  const weekKey = getMondayWeekKey();
  const todayKey = getTodayDateKey();
  let changed = false;

  if (appState.seasonKey !== seasonKey) {
    if (appState.seasonKey !== "") {
      appState.totalScore = 0;
      appState.carriedCombo = 0;
    }
    appState.seasonKey = seasonKey;
    changed = true;
  }

  if (appState.weeklyKey !== weekKey) {
    appState.weeklyKey = weekKey;
    appState.weeklyScore = 0;
    appState.weeklyLearnedCount = 0;
    changed = true;
  }

  if (appState.dailyKey !== todayKey) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = getTodayDateKey(yesterday);
    if (appState.lastStudyDate !== yesterdayKey && appState.lastStudyDate !== todayKey && appState.lastStudyDate !== "") {
      appState.streakDays = 1;
    }
    appState.dailyKey = todayKey;
    appState.dailyCount = 0;
    changed = true;
  }

  if (changed) saveState(false);
}

function recordDailyProgress() {
  const todayKey = getTodayDateKey();
  if (appState.lastStudyDate !== todayKey) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = getTodayDateKey(yesterday);
    if (appState.lastStudyDate === yesterdayKey) {
      appState.streakDays = (appState.streakDays || 1) + 1;
    } else {
      appState.streakDays = 1;
    }
    appState.lastStudyDate = todayKey;
  }
  appState.dailyCount = (appState.dailyCount || 0) + 1;
}

// ランク＆ポイント計算
function getRankDetails(score) {
  const safeScore = Math.max(0, Math.floor(score || 0));
  let tier = RANK_TIERS[0];
  for (const t of RANK_TIERS) {
    if (safeScore >= t.min && safeScore < t.max) {
      tier = t;
      break;
    }
  }
  if (tier.id === "mythic") {
    return {
      tierId: tier.id,
      classNum: null,
      fullName: "ミシック",
      nextPtText: "最高ランク到達！",
      progressPct: 100,
    };
  }
  const span = tier.max - tier.min;
  const classStep = span / tier.classes;
  const offset = safeScore - tier.min;
  const classIndex = Math.min(tier.classes - 1, Math.floor(offset / classStep));
  const classNum = tier.classes - classIndex;
  const currentClassMin = tier.min + classIndex * classStep;
  const nextClassTarget = Math.round(currentClassMin + classStep);
  const remain = Math.max(0, nextClassTarget - safeScore);
  const pct = Math.min(100, Math.max(0, ((safeScore - currentClassMin) / classStep) * 100));
  return {
    tierId: tier.id,
    classNum,
    fullName: `${tier.name} クラス${classNum}`,
    nextPtText: `あと ${remain.toLocaleString()} pt`,
    progressPct: pct,
  };
}

function getComboMultiplier(combo) {
  if (combo >= 50) return 5.0;
  if (combo >= 41) return 3.5;
  if (combo >= 31) return 3.0;
  if (combo >= 26) return 2.5;
  if (combo >= 21) return 2.0;
  if (combo >= 11) return 1.5;
  if (combo >= 6) return 1.2;
  if (combo >= 3) return 1.1;
  return 1.0;
}

function calculateQuestionPoints(word, elapsedSec, comboAfterAnswer, diffId, mode) {
  const typingBonus = mode === "typing" ? (word.word ? word.word.length * 0.4 : 0) : 0;
  const effectiveElapsed = Math.max(0, elapsedSec - typingBonus);

  let basePt = 8;
  if (effectiveElapsed <= 2.0) basePt = 25;
  else if (effectiveElapsed <= 3.0) basePt = 15;
  else if (effectiveElapsed <= 5.0) basePt = 10;

  const comboMult = getComboMultiplier(comboAfterAnswer);
  const diffMult = (DIFFICULTIES[diffId] || DIFFICULTIES.basic).mult;
  const styleMult = mode === "typing" ? 1.4 : 1.0;

  return {
    earnedPt: Math.round(basePt * comboMult * diffMult * styleMult),
    isGodSpeed: effectiveElapsed <= 2.0,
  };
}

function resetRankScore() {
  if (!confirm("シーズンポイントとランクを 0 pt に初期化しますか？")) return;
  appState.totalScore = 0;
  appState.carriedCombo = 0;
  saveState(true);
  updateDashboardUI();
}

// ダッシュボード描画
function getSrsDueWords() {
  const now = Date.now();
  return getAllWords().filter((w) => {
    const st = appState.wordStats[w.no];
    return st && st.nextReviewAt > 0 && st.nextReviewAt <= now;
  });
}

function getBookmarkedWords() {
  return getAllWords().filter((w) => appState.wordStats[w.no]?.bookmarked);
}

function getFilteredReviewWords(filterType, rangeStart = 1, rangeEnd = getMaxWordNo()) {
  const all = getAllWords().filter((w) => w.no >= rangeStart && w.no <= rangeEnd);
  const now = Date.now();
  return all.filter((w) => {
    const st = appState.wordStats[w.no];
    if (!st) return false;
    const total = (st.correct || 0) + (st.wrong || 0);
    if (total === 0) return false;
    if (filterType === "recent_miss") {
      return (st.wrong || 0) > 0 && !st.mastered && st.lastMistakeAt > 0 && now - st.lastMistakeAt <= RECENT_MISTAKE_WINDOW_MS;
    }
    if (filterType === "low_accuracy") {
      return st.correct / total <= 0.5 && (st.wrong || 0) > 0;
    }
    return (st.wrong || 0) > 0 && !st.mastered;
  });
}

function getTierInfoByScore(score) {
  const safeScore = Math.max(0, Math.floor(score || 0));
  for (const t of RANK_TIERS) {
    if (safeScore >= t.min && safeScore < t.max) return t;
  }
  return RANK_TIERS[0];
}

function getTierPillClassByRankName(rankName = "") {
  for (const t of RANK_TIERS) {
    if (rankName.startsWith(t.name)) return t.pillCls;
  }
  return RANK_TIERS[0].pillCls;
}

function updateDashboardUI() {
  checkPeriodicResets();
  const rank = getRankDetails(appState.totalScore);
  const tier = getTierInfoByScore(appState.totalScore);
  const { daysLeft } = getSeasonInfo();

  const rankBadgeEl = document.getElementById("user-rank-badge");
  if (rankBadgeEl) {
    rankBadgeEl.className = `inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black whitespace-nowrap shrink-0 shadow-sm hover:brightness-110 transition cursor-pointer ${tier.pillCls}`;
  }

  const rankNameEl = document.getElementById("rank-name-text");
  if (rankNameEl) rankNameEl.textContent = rank.fullName;

  const scoreEl = document.getElementById("total-score-display");
  if (scoreEl) {
    scoreEl.innerHTML = `${appState.totalScore.toLocaleString()} <span class="text-xs font-extrabold text-indigo-500 dark:text-indigo-400">pt</span>`;
  }

  const headerScoreEl = document.getElementById("rank-header-score-display");
  if (headerScoreEl) {
    headerScoreEl.innerHTML = `${appState.totalScore.toLocaleString()} <span class="text-[10px] font-extrabold text-indigo-500 dark:text-indigo-400">pt</span>`;
  }

  const seasonEl = document.getElementById("season-days-left");
  if (seasonEl) seasonEl.textContent = `シーズン残り: ${daysLeft}日 (12/1起点)`;

  const pctTextEl = document.getElementById("rank-progress-pct-text");
  if (pctTextEl) {
    pctTextEl.textContent = rank.tierId === "mythic" ? "最高ランク到達" : `次のクラスまで ${Math.floor(rank.progressPct)}%`;
  }

  const nextPtEl = document.getElementById("next-rank-pt");
  if (nextPtEl) nextPtEl.textContent = rank.nextPtText;

  const barEl = document.getElementById("rank-progress-bar");
  if (barEl) barEl.style.width = `${rank.progressPct}%`;

  const weeklyCountEl = document.getElementById("weekly-learned-count");
  if (weeklyCountEl) weeklyCountEl.textContent = `${(appState.weeklyLearnedCount || 0).toLocaleString()} 語`;

  const totalLearnedEl = document.getElementById("total-learned-count");
  if (totalLearnedEl) {
    const totalWords = Math.max(appState.totalLearnedCount || 0, computeTotalAnswersFromStats(appState.wordStats));
    totalLearnedEl.textContent = `${totalWords.toLocaleString()} 語`;
  }

  const weeklyScoreEl = document.getElementById("weekly-score-display");
  if (weeklyScoreEl) weeklyScoreEl.textContent = `${(appState.weeklyScore || 0).toLocaleString()} pt`;

  const streakEl = document.getElementById("streak-days-text");
  if (streakEl) streakEl.textContent = `${appState.streakDays || 1}日 連続学習`;

  const quotaEl = document.getElementById("daily-quota-text");
  const quotaBar = document.getElementById("daily-quota-bar");
  const dCount = appState.dailyCount || 0;
  const dQuota = appState.dailyQuota || 30;
  if (quotaEl) quotaEl.textContent = dCount;
  if (quotaBar) quotaBar.style.width = `${Math.min(100, (dCount / dQuota) * 100)}%`;

  const srsDue = getSrsDueWords().length;
  const bmCount = getBookmarkedWords().length;
  const weakCount = getFilteredReviewWords("all_weak", 1, getMaxWordNo()).length;

  const srsBadge = document.getElementById("srs-due-badge");
  if (srsBadge) srsBadge.textContent = `${srsDue}語 期限`;

  const bmBadge = document.getElementById("bookmark-count-badge");
  if (bmBadge) bmBadge.textContent = `${bmCount}語 登録`;

  const weakBadge = document.getElementById("weak-candidate-badge");
  if (weakBadge) weakBadge.textContent = `${weakCount}語 候補`;

  const weakBarLabel = document.getElementById("weak-bar-label");
  if (weakBarLabel) weakBarLabel.textContent = `弱点即復習 (${weakCount}問)`;

  const weakCheckCount = document.getElementById("weak-check-count");
  if (weakCheckCount) weakCheckCount.textContent = weakCount;

  const flashWeakCheckCount = document.getElementById("flash-weak-check-count");
  if (flashWeakCheckCount) {
    flashWeakCheckCount.textContent = Object.keys(appState.flashWeakMap || {}).length;
  }

  setStatsDisplayMode(appState.statsDisplayMode || "mastery", false);
}

function toggleRankCardAccordion() {
  const body = document.getElementById("rank-card-body");
  const icon = document.getElementById("rank-card-chevron");
  if (body) body.classList.toggle("hidden");
  if (icon) icon.classList.toggle("rotate-180");
}

function toggleWeeklyDetail() {
  const box = document.getElementById("weekly-detail-box");
  const icon = document.getElementById("weekly-chevron");
  if (box) box.classList.toggle("hidden");
  if (icon) icon.classList.toggle("rotate-180");
}

function toggleAnalyticsAccordion() {
  const body = document.getElementById("analytics-body");
  const icon = document.getElementById("analytics-chevron");
  if (body) body.classList.toggle("hidden");
  if (icon) icon.classList.toggle("rotate-180");
}

function setStatsDisplayMode(mode, shouldSave = true) {
  const normalizedMode = mode === "accuracy" ? "accuracy" : "mastery";
  appState.statsDisplayMode = normalizedMode;
  if (shouldSave) saveState(false);

  const tabM = document.getElementById("stats-tab-mastery");
  const tabA = document.getElementById("stats-tab-accuracy");
  if (tabM && tabA) {
    if (normalizedMode === "mastery") {
      tabM.className = "px-2.5 py-1 rounded-md bg-indigo-600 text-white cursor-pointer";
      tabA.className = "px-2.5 py-1 rounded-md text-slate-400 cursor-pointer";
    } else {
      tabA.className = "px-2.5 py-1 rounded-md bg-indigo-600 text-white cursor-pointer";
      tabM.className = "px-2.5 py-1 rounded-md text-slate-400 cursor-pointer";
    }
  }
  renderAnalyticsGraph();
}

function renderAnalyticsGraph() {
  const container = document.getElementById("stats-graph-container");
  if (!container) return;
  const all = getAllWords();
  if (all.length === 0) {
    container.innerHTML = `<div class="py-4 text-center text-[11px] font-bold text-slate-400">単語データが見つかりません</div>`;
    return;
  }

  // 全単語から最大の単語番号を安全に算出（1501〜1900語追加時も自動追従）
  let maxNo = 0;
  for (const w of all) {
    const n = Number(w && w.no);
    if (Number.isFinite(n) && n > maxNo) maxNo = n;
  }
  if (maxNo <= 0) {
    container.innerHTML = `<div class="py-4 text-center text-[11px] font-bold text-slate-400">集計対象の単語がありません</div>`;
    return;
  }

  const blocks = Math.ceil(maxNo / 100);
  const wordStatsMap = appState.wordStats || {};
  const mode = appState.statsDisplayMode === "accuracy" ? "accuracy" : "mastery";
  let html = "";

  for (let b = 0; b < blocks; b++) {
    const start = b * 100 + 1;
    const end = Math.min(maxNo, (b + 1) * 100);
    const blockWords = all.filter((w) => {
      const n = Number(w && w.no);
      return Number.isFinite(n) && n >= start && n <= end;
    });
    const denom = blockWords.length;
    let pct = 0;
    let labelRight = "";

    if (mode === "mastery") {
      let masteredCount = 0;
      for (const w of blockWords) {
        const st = wordStatsMap[w.no] ?? wordStatsMap[String(w.no)];
        const streak = Math.max(0, Math.floor(Number(st?.streak) || 0));
        if (st && Boolean(st.mastered) && streak >= 2) masteredCount++;
      }
      pct = denom > 0 ? Math.min(100, Math.max(0, Math.round((masteredCount / denom) * 100))) : 0;
      labelRight = denom > 0 ? `${masteredCount}/${denom}語 (${pct}%)` : "対象なし";
    } else {
      let tc = 0;
      let ta = 0;
      let attemptedWords = 0;
      for (const w of blockWords) {
        const st = wordStatsMap[w.no] ?? wordStatsMap[String(w.no)];
        if (st) {
          const c = Math.max(0, Math.floor(Number(st.correct) || 0));
          const wr = Math.max(0, Math.floor(Number(st.wrong) || 0));
          if (c + wr > 0) attemptedWords++;
          tc += c;
          ta += c + wr;
        }
      }
      pct = ta > 0 ? Math.min(100, Math.max(0, Math.round((tc / ta) * 100))) : 0;
      labelRight = denom === 0 ? "対象なし" : ta > 0 ? `${pct}% (${tc}/${ta}) ・ 挑戦済 ${attemptedWords}/${denom}語` : "未挑戦";
    }

    html += `
      <div class="text-[10px]">
        <div class="flex justify-between font-bold text-slate-400 mb-0.5">
          <span>No.${start}〜${end}</span>
          <span class="text-indigo-400 font-black">${labelRight}</span>
        </div>
        <div class="w-full bg-slate-200 dark:bg-[#10131e] rounded-full h-1.5 overflow-hidden">
          <div class="bg-gradient-to-r from-indigo-500 to-purple-500 h-full rounded-full transition-all duration-300" style="width: ${pct}%; min-width: ${pct > 0 ? "4px" : "0px"};"></div>
        </div>
      </div>
    `;
  }
  container.innerHTML = html;
}

function resetTodaySrsReview() {
  if (!confirm("本日の復習リストをリセットしますか？")) return;
  const dueWords = getSrsDueWords();
  dueWords.forEach((w) => {
    if (appState.wordStats[w.no]) {
      appState.wordStats[w.no].nextReviewAt = 0;
      appState.wordStats[w.no].updatedAt = Date.now();
    }
  });
  // 1. メモリ上の復習データは上でループ初期化済み。
  // 2. localStorage 内の該当キーを更新（saveState(true) で強制保存＋storageイベント発火等）
  saveState(true);
  // 3. Firebaseログイン中（Firestore同期有効時）はクラウド側にも空/初期化データを上書き保存
  if (typeof syncToFirestore === "function") {
    syncToFirestore().catch((e) => console.error("SRSリセット同期エラー:", e));
  }
  // 4. ホーム画面の「今日の復習」件数バッジ・ボタン活性状態の即時再描画
  updateDashboardUI();
}

let currentWeakModalTab = "quiz";

function openWeakWordsModal(defaultTab = "quiz") {
  const modal = document.getElementById("weak-words-modal");
  if (!modal) return;
  modal.classList.remove("hidden");
  switchWeakModalTab(defaultTab);
}

function switchWeakModalTab(tab = "quiz") {
  currentWeakModalTab = tab;
  const tabQuiz = document.getElementById("weak-modal-tab-quiz");
  const tabFlash = document.getElementById("weak-modal-tab-flash");
  const listEl = document.getElementById("weak-words-modal-list");
  const startBtn = document.getElementById("weak-words-modal-start-btn");
  const startBtnText = document.getElementById("weak-words-modal-start-btn-text");

  if (tabQuiz && tabFlash) {
    if (tab === "quiz") {
      tabQuiz.className = "flex-1 py-1.5 rounded-lg bg-indigo-600 text-white font-black text-center transition cursor-pointer";
      tabFlash.className = "flex-1 py-1.5 rounded-lg text-slate-400 hover:text-white font-bold text-center transition cursor-pointer";
    } else {
      tabFlash.className = "flex-1 py-1.5 rounded-lg bg-indigo-600 text-white font-black text-center transition cursor-pointer";
      tabQuiz.className = "flex-1 py-1.5 rounded-lg text-slate-400 hover:text-white font-bold text-center transition cursor-pointer";
    }
  }

  if (startBtnText) {
    startBtnText.textContent = tab === "quiz" ? "4択・スペルで復習スタート" : "フラッシュカードで復習スタート";
  }

  if (!listEl) return;

  if (tab === "quiz") {
    const weakWords = getFilteredReviewWords("all_weak", 1, getMaxWordNo());
    if (weakWords.length === 0) {
      listEl.innerHTML = `<div class="py-8 text-center text-xs font-bold text-slate-400">現在4択・スペルの苦手単語はありません</div>`;
      if (startBtn) startBtn.classList.add("hidden");
    } else {
      listEl.innerHTML = weakWords
        .map((w) => {
          const st = peekWordStat(w.no);
          const wrongCount = st.wrong || 0;
          return `
            <div class="p-2.5 rounded-xl bg-[#181d2c] border border-slate-800 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="text-[10px] font-black text-indigo-400">No.${w.no}</span>
                  <span class="text-xs font-black text-white truncate">${w.word}</span>
                </div>
                <div class="text-[11px] font-bold text-slate-400 truncate mt-0.5">${w.meaning}</div>
              </div>
              <span class="shrink-0 px-2 py-0.5 rounded-lg bg-rose-500/15 text-rose-400 text-[10px] font-black">ミス ${wrongCount}回</span>
            </div>
          `;
        })
        .join("");
      if (startBtn) startBtn.classList.remove("hidden");
    }
  } else {
    renderFlashWeakList(listEl, startBtn);
  }
}

function renderFlashWeakList(listEl, startBtn) {
  const flashWeak = appState.flashWeakMap || {};
  const wordMap = new Map(getAllWords().map((w) => [Number(w.no), w]));
  const entries = Object.entries(flashWeak)
    .map(([noStr, info]) => ({ no: Number(noStr), info, wordObj: wordMap.get(Number(noStr)) }))
    .filter((item) => item.wordObj)
    .sort((a, b) => a.no - b.no);

  if (entries.length === 0) {
    listEl.innerHTML = `<div class="py-8 text-center text-xs font-bold text-slate-400">現在フラッシュカードの苦手単語はありません</div>`;
    if (startBtn) startBtn.classList.add("hidden");
  } else {
    listEl.innerHTML = entries
      .map(({ no, info, wordObj }) => {
        const wrongCount = info.wrongCount || 1;
        const streak = info.streak || 0;
        const remaining = Math.max(1, 2 - streak);
        return `
          <div class="p-2.5 rounded-xl bg-[#181d2c] border border-slate-800 flex items-center justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span class="text-[10px] font-black text-indigo-400">No.${no}</span>
                <span class="text-xs font-black text-white truncate">${wordObj.word}</span>
              </div>
              <div class="text-[11px] font-bold text-slate-400 truncate mt-0.5">${wordObj.meaning}</div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="px-2 py-0.5 rounded-lg bg-rose-500/15 text-rose-400 text-[10px] font-black">ミス ${wrongCount}回</span>
              <span class="px-2 py-0.5 rounded-lg bg-indigo-500/15 text-indigo-400 text-[10px] font-black">あと${remaining}回で解除</span>
              <button
                type="button"
                onclick="removeFlashWeakWord(${no})"
                class="p-1 px-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/40 text-slate-400 hover:text-rose-300 text-[10px] font-bold transition cursor-pointer"
                title="苦手リストから解除"
              >
                <i class="fa-solid fa-trash-can"></i>
              </button>
            </div>
          </div>
        `;
      })
      .join("");
    if (startBtn) startBtn.classList.remove("hidden");
  }
}

function removeFlashWeakWord(no) {
  if (!appState.flashWeakMap) return;
  delete appState.flashWeakMap[no];
  saveState(true);
  updateDashboardUI();
  switchWeakModalTab("flash");
}

function startWeakModalReview() {
  closeWeakWordsModal();
  if (currentWeakModalTab === "flash") {
    startFlashWeakReview();
  } else {
    startQuickWeakReview();
  }
}

function startFlashWeakReview() {
  const flashWeak = appState.flashWeakMap || {};
  const wordMap = new Map(getAllWords().map((w) => [Number(w.no), w]));
  const weakWords = Object.keys(flashWeak)
    .map((no) => wordMap.get(Number(no)))
    .filter(Boolean);

  if (weakWords.length === 0) {
    alert("現在フラッシュカードの苦手単語はありません！");
    return;
  }

  clearFlashcardTimer();
  flashcardSession = {
    active: true,
    questions: shuffleArray([...weakWords]),
    currentIndex: 0,
    isFlipped: false,
    paused: false,
    remainingMs: 3000,
    timerInterval: null,
    timerStartTimestamp: 0,
    order: "weak_pool",
    rangeStart: 1,
    rangeEnd: getMaxWordNo(),
    count: weakWords.length,
    mistakes: [],
    correctCount: 0,
  };

  hideAllScreens();
  hideAllOverlays();
  document.getElementById("flashcard-screen")?.classList.remove("hidden");
  renderCurrentFlashcard();
}

function closeWeakWordsModal() {
  const modal = document.getElementById("weak-words-modal");
  if (modal) modal.classList.add("hidden");
}

async function resetStatsData() {
  if (!confirm("すべての単語習得履歴・SRS予定・網羅進捗をリセットしますか？")) return;
  clearTimeout(cloudSyncTimer);
  cloudSyncTimer = null;
  appState.wordStats = {};
  appState.coveredMap = {};
  appState.coveredLapMap = {};
  appState.flashWeakMap = {};
  appState.flashCoveredMap = {};
  appState.flashCoveredLapMap = {};
  saveState(false);
  updateDashboardUI();
  updateOrderUI();
  updateReviewTargetPreview();

  if (currentUser && db) {
    await db
      .collection("users")
      .doc(currentUser.uid)
      .update({
        wordStats: {},
        coveredMap: {},
        coveredLapMap: {},
        flashWeakMap: {},
        flashCoveredMap: {},
        flashCoveredLapMap: {},
      })
      .catch(() => {});
  }
}

// 画面遷移・テーマ・表示切替
function hideAllScreens() {
  ["dashboard-screen", "review-config-screen", "config-screen", "quiz-screen", "result-screen", "flashcard-screen"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.classList.add("hidden");
  });
}

function hideAllOverlays() {
  const pauseOverlay = document.getElementById("pause-overlay");
  if (pauseOverlay) pauseOverlay.style.display = "none";
  const quitModal = document.getElementById("quit-modal");
  if (quitModal) quitModal.style.display = "none";
  const fcPauseOverlay = document.getElementById("fc-pause-overlay");
  if (fcPauseOverlay) fcPauseOverlay.style.display = "none";
}

function clearAutoNextTimers() {
  if (timers.autoNextTimeout) {
    clearTimeout(timers.autoNextTimeout);
    timers.autoNextTimeout = null;
  }
  if (timers.autoNextCountdownInterval) {
    clearInterval(timers.autoNextCountdownInterval);
    timers.autoNextCountdownInterval = null;
  }
}

function clearAllQuizTimers() {
  if (timers.questionInterval) {
    clearInterval(timers.questionInterval);
    timers.questionInterval = null;
  }
  if (timers.saInterval) {
    clearInterval(timers.saInterval);
    timers.saInterval = null;
  }
  clearAutoNextTimers();
  session.autoNextRemainingMs = 0;
}

function showStartScreen() {
  session.active = false;
  session.isPaused = false;
  flashcardSession.active = false;
  flashcardSession.paused = false;
  isFlashcardPending = false;
  if (quizConfig.mode === "flashcard") {
    selectQuizMode("choice");
  }
  clearFlashcardTimer();
  clearAllQuizTimers();
  hideAllOverlays();
  hideAllScreens();
  applyDeviceViewUI();
  document.getElementById("dashboard-screen")?.classList.remove("hidden");
  updateDashboardUI();
}

let isFlashcardPending = false;

function openConfigScreen(isFc = false) {
  isFlashcardPending = isFc;
  if (!isFc && quizConfig.mode === "flashcard") {
    selectQuizMode("choice");
  } else if (isFc) {
    quizConfig.mode = "flashcard";
  }
  const fcTimerSel = document.getElementById("fc-timer-select");
  if (fcTimerSel) {
    fcTimerSel.value = localStorage.getItem("fc_timer_duration_sec") || "3";
  }
  updateFcTimerVisibility();
  session.active = false;
  session.isPaused = false;
  clearAllQuizTimers();
  hideAllOverlays();
  hideAllScreens();
  applyDeviceViewUI();
  document.getElementById("config-screen")?.classList.remove("hidden");
  updateOrderUI();
  renderDifficultyButtons();

  // フラッシュカード経由の場合は出題方向・出題スタイルをロック（自動音声・品詞絞り込みは操作可能）
  // 難易度セクションはフラッシュカード時に非表示へ切替
  const configScreen = document.getElementById("config-screen");
  if (configScreen) {
    const isFcMode = isFlashcardPending || quizConfig.mode === "flashcard";
    const lockBlocks = configScreen.querySelectorAll("div:has(> #direction-select-home), div:has(> .grid-cols-3 > #mode-btn-choice)");
    lockBlocks.forEach((block) => {
      const inputs = block.querySelectorAll("input, select, button");
      if (isFcMode) {
        block.classList.add("opacity-50", "pointer-events-none");
        inputs.forEach((el) => {
          el.disabled = true;
        });
      } else {
        block.classList.remove("opacity-50", "pointer-events-none");
        inputs.forEach((el) => {
          el.disabled = false;
        });
      }
    });
    const diffBlock = configScreen.querySelector("div:has(#home-diff-container)");
    if (diffBlock) {
      diffBlock.classList.toggle("hidden", isFcMode);
    }
  }
  selectQuizOrder(quizConfig.order || "random");
}

function openReviewConfigScreen() {
  session.active = false;
  session.isPaused = false;
  clearAllQuizTimers();
  hideAllOverlays();
  hideAllScreens();
  applyDeviceViewUI();
  document.getElementById("review-config-screen")?.classList.remove("hidden");
  selectReviewQuizMode(reviewConfig.mode || "choice");
  updateReviewTargetPreview();
}

function toggleDarkMode() {
  appState.darkMode = !appState.darkMode;
  saveState(false);
  applyTheme();
}

function applyTheme() {
  const htmlEl = document.documentElement;
  const iconEl = document.getElementById("theme-icon");
  if (appState.darkMode) {
    htmlEl.classList.remove("light");
    htmlEl.classList.add("dark");
    if (iconEl) iconEl.className = "fa-solid fa-sun text-xs";
  } else {
    htmlEl.classList.remove("dark");
    htmlEl.classList.add("light");
    if (iconEl) iconEl.className = "fa-solid fa-moon text-xs";
  }
}

function toggleSound() {
  appState.soundEnabled = !appState.soundEnabled;
  saveState(false);
  applySoundUI();
}

function applySoundUI() {
  const icon = document.getElementById("sound-icon");
  const label = document.getElementById("sound-label");
  if (appState.soundEnabled) {
    if (icon) icon.className = "fa-solid fa-volume-high text-[11px]";
    if (label) label.textContent = "ON";
  } else {
    if (icon) icon.className = "fa-solid fa-volume-xmark text-[11px] text-slate-500";
    if (label) label.textContent = "OFF";
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }
}

function toggleKanaSetting(checked) {
  appState.showKana = checked;
  saveState(false);
}

function applyKanaToggleUI() {
  const toggle = document.getElementById("kana-display-toggle");
  if (toggle) toggle.checked = !!appState.showKana;
}

function toggleKanaInQuiz() {
  appState.showKana = !appState.showKana;
  applyKanaToggleUI();
  saveState(false);
  const word = session.questions[session.currentIndex];
  if (word) updateQuizKanaDisplay(word);
}

function updateQuizKanaDisplay(word) {
  const kanaEl = document.getElementById("word-kana");
  const btnEl = document.getElementById("quiz-kana-toggle-btn");
  const isEnToJa = session.activeDirection === "en_ja";

  if (!kanaEl || !btnEl) return;
  if (!isEnToJa) {
    kanaEl.classList.add("hidden");
    btnEl.classList.add("hidden");
    return;
  }

  kanaEl.classList.remove("hidden");
  btnEl.classList.remove("hidden");
  if (appState.showKana) {
    kanaEl.textContent = word.kana ? `[ ${word.kana} ]` : "[ 読みなし ]";
    btnEl.innerHTML = `<i class="fa-solid fa-eye mr-0.5"></i>読みON`;
  } else {
    kanaEl.textContent = "[ カタカナ非表示 ]";
    btnEl.innerHTML = `<i class="fa-solid fa-eye-slash mr-0.5"></i>読みOFF`;
  }
}

function toggleDeviceViewMode() {
  const order = ["auto", "desktop", "mobile"];
  const nextIdx = (order.indexOf(appState.deviceViewMode) + 1) % order.length;
  appState.deviceViewMode = order[nextIdx];
  saveState(false);
  applyDeviceViewUI();
}

function isDesktopWideActive() {
  if (appState.deviceViewMode === "desktop") return true;
  if (appState.deviceViewMode === "mobile") return false;
  return window.innerWidth >= 768;
}

function applyDeviceViewUI() {
  const mainEl = document.getElementById("main-container");
  const iconEl = document.getElementById("device-icon");
  const labelEl = document.getElementById("device-label");
  const sidePanel = document.getElementById("synonyms-side-panel");
  const mobileSyn = document.getElementById("synonyms-container");

  const isWide = isDesktopWideActive();
  const isAnswered = session.active && !!session.answeredMap[session.currentIndex];

  if (iconEl && labelEl) {
    if (appState.deviceViewMode === "desktop") {
      iconEl.className = "fa-solid fa-desktop text-[11px]";
      labelEl.textContent = "PC幅";
    } else if (appState.deviceViewMode === "mobile") {
      iconEl.className = "fa-solid fa-mobile-screen text-[11px]";
      labelEl.textContent = "スマホ";
    } else {
      iconEl.className = isWide ? "fa-solid fa-desktop text-[11px]" : "fa-solid fa-mobile-screen text-[11px]";
      labelEl.textContent = "自動";
    }
  }

  if (mainEl) {
    if (isWide) {
      mainEl.classList.remove("max-w-md", "mobile-view-active");
      mainEl.classList.add("max-w-4xl");
    } else {
      mainEl.classList.remove("max-w-4xl");
      mainEl.classList.add("max-w-md", "mobile-view-active");
    }
  }

  if (sidePanel) {
    if (isWide && isAnswered) {
      sidePanel.classList.remove("hidden");
      sidePanel.classList.add("flex");
    } else {
      sidePanel.classList.add("hidden");
      sidePanel.classList.remove("flex");
    }
  }

  if (mobileSyn) {
    if (!isWide && isAnswered) {
      mobileSyn.classList.remove("hidden");
    } else {
      mobileSyn.classList.add("hidden");
    }
  }
}

window.addEventListener("resize", () => {
  if (appState.deviceViewMode === "auto") applyDeviceViewUI();
});

// 設定コントロール
function renderDifficultyButtons() {
  const containers = [
    { id: "home-diff-container", context: "normal" },
    { id: "review-diff-container", context: "review" },
    { id: "result-diff-container", context: "result" },
  ];

  containers.forEach(({ id, context }) => {
    const el = document.getElementById(id);
    if (!el) return;
    const isFcMode = context === "normal" && (isFlashcardPending || quizConfig.mode === "flashcard");
    if (context === "normal") {
      const diffBlock = document.querySelector("#config-screen div:has(#home-diff-container)");
      if (diffBlock) {
        diffBlock.classList.toggle("hidden", isFcMode);
      }
    }
    const selectedDiff = context === "review" ? reviewConfig.difficulty : quizConfig.difficulty;
    const activeCls = context === "review" ? "bg-rose-600 text-white" : "bg-indigo-600 text-white";

    el.innerHTML = Object.values(DIFFICULTIES)
      .map((d) => {
        const isSel = d.id === selectedDiff;
        const cls = isSel ? activeCls : "bg-white dark:bg-[#22283a] text-slate-600 dark:text-slate-300";
        return `
          <button type="button" onclick="selectDifficulty('${d.id}', '${context}')" class="rounded-xl py-2 px-1 text-center transition cursor-pointer ${cls}">
            <div class="font-black text-xs leading-tight">${d.label}</div>
            <div class="text-[9px] opacity-85 font-bold mt-0.5">${d.time}秒</div>
          </button>
        `;
      })
      .join("");

    const descEl = document.getElementById(context === "review" ? "review-diff-desc" : "home-diff-desc");
    if (descEl && DIFFICULTIES[selectedDiff]) {
      descEl.textContent = DIFFICULTIES[selectedDiff].desc;
    }
  });
}

function selectDifficulty(diffId, context) {
  if (context === "review") reviewConfig.difficulty = diffId;
  else quizConfig.difficulty = diffId;
  renderDifficultyButtons();
}

function setQuizDirection(dir) {
  quizConfig.direction = dir;
  ["direction-select-home", "review-direction-select", "direction-select-result"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = dir;
  });
  if (dir === "en_ja") {
    if (quizConfig.mode === "typing") selectQuizMode("choice");
    if (reviewConfig.mode === "typing") selectReviewQuizMode("choice");
  }
}

function selectQuizOrder(order) {
  quizConfig.order = order;
  appState.savedQuizConfig = {
    ...(appState.savedQuizConfig || {}),
    order,
  };
  saveState(false);
  const isFc = isFlashcardPending || quizConfig.mode === "flashcard";
  const descs = {
    random: "毎回範囲内からランダムに抽出します",
    cover_all: "指定範囲の未出題単語を優先し、抜け漏れなく1周網羅します",
    weak_pool: isFc ? "過去に「まだ（不正解扱い）」に分類した英単語のみ出題します" : "指定範囲内のミス履歴・未定着単語だけを集中出題します",
  };
  ["random", "cover_all", "weak_pool"].forEach((o) => {
    const btn = document.getElementById(`order-btn-${o}`);
    if (!btn) return;
    btn.className =
      o === order
        ? "py-2 px-1.5 rounded-xl bg-indigo-600 text-white font-black text-[11px] flex items-center justify-center gap-1 cursor-pointer"
        : "py-2 px-1.5 rounded-xl bg-white dark:bg-[#22283a] text-slate-700 dark:text-slate-200 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer";
  });
  const descEl = document.getElementById("order-desc-text");
  if (descEl) descEl.textContent = descs[order] || "";
  updateOrderUI();
}

function updateOrderUI() {
  const badge = document.getElementById("order-progress-badge");
  const resetBtn = document.getElementById("reset-coverage-btn");
  if (!badge) return;
  const { start, end } = getNormalizedRange("range-start", "range-end");
  const rangeKey = `${start}-${end}`;
  let rangeWords = getAllWords().filter((w) => w.no >= start && w.no <= end);
  if (quizConfig.posFilter && quizConfig.posFilter !== "all") {
    rangeWords = rangeWords.filter((w) => (w.pos || "").includes(quizConfig.posFilter));
  }

  if (quizConfig.order === "cover_all") {
    const coveredMap = quizConfig.mode === "flashcard" ? appState.flashCoveredMap || {} : appState.coveredMap || {};
    const lapMap = quizConfig.mode === "flashcard" ? appState.flashCoveredLapMap || {} : appState.coveredLapMap || {};
    const lap = lapMap[rangeKey] || 1;
    const covered = new Set(coveredMap[rangeKey] || []);
    const validCovered = rangeWords.filter((w) => covered.has(w.no)).length;
    badge.textContent = `${lap}周目・網羅済: ${validCovered}/${rangeWords.length}語`;
    badge.classList.remove("hidden");
    if (resetBtn) resetBtn.classList.remove("hidden");
  } else if (quizConfig.order === "weak_pool") {
    let weakCount = 0;
    if (quizConfig.mode === "flashcard") {
      const flashWeakMap = appState.flashWeakMap || {};
      weakCount = rangeWords.filter((w) => !!flashWeakMap[w.no]).length;
    } else {
      weakCount = getFilteredReviewWords("all_weak", start, end).length;
    }
    badge.textContent = `弱点: ${weakCount}語`;
    badge.classList.remove("hidden");
    if (resetBtn) resetBtn.classList.add("hidden");
  } else {
    badge.classList.add("hidden");
    if (resetBtn) resetBtn.classList.add("hidden");
  }
}

// ▼▼▼ ここから挿入 ▼▼▼
function resetCurrentRangeCoverage() {
  const { start, end } = getNormalizedRange("range-start", "range-end");
  const rangeKey = `${start}-${end}`;
  if (!confirm(`No.${start}〜${end} の網羅進捗をリセットしますか？`)) return;
  if (quizConfig.mode === "flashcard") {
    if (!appState.flashCoveredMap) appState.flashCoveredMap = {};
    appState.flashCoveredMap[rangeKey] = [];
    if (!appState.flashCoveredLapMap) appState.flashCoveredLapMap = {};
    appState.flashCoveredLapMap[rangeKey] = 1;
  } else {
    appState.coveredMap[rangeKey] = [];
    if (!appState.coveredLapMap) appState.coveredLapMap = {};
    appState.coveredLapMap[rangeKey] = 1;
  }
  saveState(true);
  updateOrderUI();
}

function checkAndPromptCoverageComplete(modeType, start, end) {
  const rangeKey = `${start}-${end}`;
  let rangeWords = getAllWords().filter((w) => w.no >= start && w.no <= end);
  if ((modeType === "quiz" || modeType === "flashcard") && quizConfig.posFilter && quizConfig.posFilter !== "all") {
    rangeWords = rangeWords.filter((w) => (w.pos || "").includes(quizConfig.posFilter));
  }
  if (rangeWords.length === 0) return;

  let coveredMap, lapMap;
  if (modeType === "quiz") {
    if (!appState.coveredMap) appState.coveredMap = {};
    if (!appState.coveredLapMap) appState.coveredLapMap = {};
    coveredMap = appState.coveredMap;
    lapMap = appState.coveredLapMap;
  } else if (modeType === "flashcard") {
    if (!appState.flashCoveredMap) appState.flashCoveredMap = {};
    if (!appState.flashCoveredLapMap) appState.flashCoveredLapMap = {};
    coveredMap = appState.flashCoveredMap;
    lapMap = appState.flashCoveredLapMap;
  } else {
    return;
  }

  const coveredSet = new Set(coveredMap[rangeKey] || []);
  if (rangeWords.every((w) => coveredSet.has(w.no))) {
    const currentLap = lapMap[rangeKey] || 1;
    const ok = confirm(`指定範囲 (No.${start}〜${end}) がすべて網羅できました！！\n周数を1追加して（${currentLap + 1}周目）、進捗をリセットしますか？`);
    if (ok) {
      lapMap[rangeKey] = currentLap + 1;
      coveredMap[rangeKey] = [];
      saveState(true);
      updateOrderUI();
    }
  }
}

function openFlashcardConfigFromHome() {
  selectQuizMode("flashcard");
  openConfigScreen(true);
}

function selectQuizMode(mode) {
  quizConfig.mode = mode;
  if (mode === "typing" && quizConfig.direction !== "ja_en") {
    quizConfig.direction = "ja_en";
    ["direction-select-home", "review-direction-select", "direction-select-result"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "ja_en";
    });
  }
  ["choice", "typing", "flashcard"].forEach((m) => {
    const btn = document.getElementById(`mode-btn-${m}`);
    if (!btn) return;
    btn.className =
      m === mode
        ? "py-2.5 px-2 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
        : "py-2.5 px-2 rounded-xl bg-white dark:bg-[#22283a] text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer";
  });
  renderDifficultyButtons();
  selectQuizOrder(quizConfig.order || "random");
  updateOrderUI();
  updateFcTimerVisibility();
}

function selectPosFilter(pos) {
  quizConfig.posFilter = pos;
  const label = document.getElementById("pos-filter-label");
  if (label) label.textContent = pos === "all" ? "すべて" : pos;

  ["all", "動詞", "名詞", "形容詞", "副詞"].forEach((p) => {
    const btn = document.getElementById(`pos-btn-${p}`);
    if (!btn) return;
    btn.className =
      p === pos
        ? "py-1.5 rounded-lg bg-indigo-600 text-white text-[10px] font-black cursor-pointer"
        : "py-1.5 rounded-lg bg-white dark:bg-[#22283a] text-slate-600 dark:text-slate-300 text-[10px] font-bold cursor-pointer";
  });
  updateOrderUI();
}

function getNormalizedRange(startId, endId) {
  const maxNo = getMaxWordNo();
  let start = parseInt(document.getElementById(startId)?.value, 10) || 1;
  let end = parseInt(document.getElementById(endId)?.value, 10) || maxNo;
  start = Math.max(1, Math.min(maxNo, start));
  end = Math.max(1, Math.min(maxNo, end));
  if (start > end) [start, end] = [end, start];
  return { start, end };
}

function onRangeInputChange() {
  const { start, end } = getNormalizedRange("range-start", "range-end");
  quizConfig.rangeStart = start;
  quizConfig.rangeEnd = end;
  appState.savedQuizConfig = {
    ...(appState.savedQuizConfig || {}),
    rangeStart: start,
    rangeEnd: end,
  };
  saveState(false);
  updateOrderUI();
}

function setAllQuestionCountDisplays(n) {
  const safeN = Math.max(1, Math.min(getMaxWordNo(), parseInt(n, 10) || 10));
  quizConfig.count = safeN;
  appState.savedQuizConfig = {
    ...(appState.savedQuizConfig || {}),
    count: safeN,
  };
  saveState(false);
  const input = document.getElementById("question-count-input");
  if (input) input.value = safeN;
  const slider = document.getElementById("question-count-slider");
  if (slider) slider.value = Math.min(200, Math.max(10, safeN));
  const resSlider = document.getElementById("result-count-slider");
  if (resSlider) resSlider.value = Math.min(200, safeN);
  const resDisp = document.getElementById("result-count-display");
  if (resDisp) resDisp.textContent = `${safeN}問`;

  document.querySelectorAll(".quick-count-btn").forEach((btn) => {
    const num = parseInt(btn.textContent, 10);
    btn.className =
      num === safeN
        ? "quick-count-btn py-1.5 rounded-lg bg-indigo-600 text-white text-[10px] font-black cursor-pointer"
        : "quick-count-btn py-1.5 rounded-lg bg-white dark:bg-[#22283a] text-slate-500 dark:text-slate-300 text-[10px] font-bold cursor-pointer";
  });
}

function syncCountFromInput(val) {
  setAllQuestionCountDisplays(val);
}
function syncCountFromSlider(val) {
  setAllQuestionCountDisplays(val);
}
function setQuickQuestionCount(count) {
  setAllQuestionCountDisplays(count);
}

// 復習設定
function selectReviewFilter(filter) {
  reviewConfig.filter = filter;
  const descs = {
    all_weak: "ミス履歴がある未定着単語をすべて対象にします",
    recent_miss: "直近7日以内に間違えた単語に絞り、新しく間違えた順に出題します",
    low_accuracy: "累計正答率が50%以下の特に苦手な単語に絞ります",
  };
  ["all_weak", "recent_miss", "low_accuracy"].forEach((f) => {
    const btn = document.getElementById(`rev-filter-btn-${f}`);
    if (!btn) return;
    btn.className =
      f === filter
        ? "py-2 px-1 rounded-xl bg-rose-600 text-white font-black text-[11px] cursor-pointer"
        : "py-2 px-1 rounded-xl bg-white dark:bg-[#22283a] text-slate-300 font-bold text-[11px] cursor-pointer";
  });
  const descEl = document.getElementById("rev-filter-desc");
  if (descEl) descEl.textContent = descs[filter] || "";
  updateReviewTargetPreview();
}

function selectReviewOrder(order) {
  reviewConfig.order = order;
  const descs = {
    priority: "ミス回数が多い単語から優先して出題します",
    loop_unmastered: "間違えた単語を末尾に再追加し、全問正解するまで周回します",
    random: "抽出された復習単語をランダムな順番で出題します",
  };
  ["priority", "loop_unmastered", "random"].forEach((o) => {
    const btn = document.getElementById(`rev-order-btn-${o}`);
    if (!btn) return;
    btn.className =
      o === order
        ? "py-2 px-1 rounded-xl bg-rose-600 text-white font-black text-[11px] cursor-pointer"
        : "py-2 px-1 rounded-xl bg-white dark:bg-[#22283a] text-slate-300 font-bold text-[11px] cursor-pointer";
  });
  const descEl = document.getElementById("rev-order-desc");
  if (descEl) descEl.textContent = descs[order] || "";
}

function selectReviewQuizMode(mode) {
  reviewConfig.mode = mode;
  const revDirSel = document.getElementById("review-direction-select");
  const diffBlock = document.getElementById("review-diff-block");
  const fcNoteBlock = document.getElementById("review-fc-note-block");

  if (mode === "typing" && quizConfig.direction !== "ja_en") {
    quizConfig.direction = "ja_en";
    ["direction-select-home", "review-direction-select", "direction-select-result"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "ja_en";
    });
  } else if (mode === "flashcard") {
    if (revDirSel) {
      revDirSel.value = "en_ja";
      revDirSel.disabled = true;
      revDirSel.classList.add("opacity-50", "cursor-not-allowed");
    }
  }

  if (mode !== "flashcard" && revDirSel) {
    revDirSel.disabled = false;
    revDirSel.classList.remove("opacity-50", "cursor-not-allowed");
    revDirSel.value = quizConfig.direction || "en_ja";
  }

  if (diffBlock) diffBlock.classList.toggle("hidden", mode === "flashcard");
  if (fcNoteBlock) fcNoteBlock.classList.toggle("hidden", mode !== "flashcard");

  ["choice", "typing", "flashcard"].forEach((m) => {
    const btn = document.getElementById(`rev-mode-btn-${m}`);
    if (!btn) return;
    btn.className =
      m === mode
        ? "py-1.5 rounded-lg bg-rose-600 text-white font-black text-[11px] cursor-pointer"
        : "py-1.5 rounded-lg bg-white dark:bg-[#22283a] text-slate-300 font-bold text-[11px] cursor-pointer";
  });
}

function updateReviewTargetPreview() {
  const { start, end } = getNormalizedRange("review-range-start", "review-range-end");
  reviewConfig.rangeStart = start;
  reviewConfig.rangeEnd = end;
  const targets = getFilteredReviewWords(reviewConfig.filter, start, end);
  const badge = document.getElementById("review-target-count-badge");
  if (badge) badge.textContent = `対象: ${targets.length}語`;
}

function syncReviewCount(val) {
  reviewConfig.count = Math.max(1, Math.min(getMaxWordNo(), parseInt(val, 10) || 20));
}

function setReviewQuickCount(val) {
  const { start, end } = getNormalizedRange("review-range-start", "review-range-end");
  const targets = getFilteredReviewWords(reviewConfig.filter, start, end);
  const count = val === "all" ? Math.max(1, targets.length) : val;
  reviewConfig.count = count;
  const input = document.getElementById("review-count-input");
  if (input) input.value = count;
}

function applyRecommendedPlan(plan) {
  if (plan === "royal") {
    selectQuizOrder("cover_all");
    setQuickQuestionCount(25);
    selectDifficulty("applied", "normal");
  } else {
    selectQuizOrder("weak_pool");
    setQuickQuestionCount(20);
    selectDifficulty("basic", "normal");
  }
  closeGuideModal();
}

// クイズ出題・進行
function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function applyDifficultyWordFilter(pool, diffId) {
  if (diffId === "kiwami") {
    return pool.filter((w) => (w.word || "").replace(/[^a-zA-Z]/g, "").length >= 8);
  }
  if (diffId === "tenfu") {
    const longW = shuffleArray(pool.filter((w) => (w.word || "").replace(/[^a-zA-Z]/g, "").length >= 7));
    const shortW = shuffleArray(pool.filter((w) => (w.word || "").replace(/[^a-zA-Z]/g, "").length < 7));
    return [...longW, ...shortW];
  }
  return pool;
}

function buildNormalQuestions() {
  const { start, end } = getNormalizedRange("range-start", "range-end");
  quizConfig.rangeStart = start;
  quizConfig.rangeEnd = end;
  const count = Math.max(1, quizConfig.count || 10);

  let basePool = getAllWords().filter((w) => w.no >= start && w.no <= end);
  if (quizConfig.posFilter !== "all") {
    basePool = basePool.filter((w) => (w.pos || "").includes(quizConfig.posFilter));
  }
  if (basePool.length === 0) {
    alert("指定された範囲・品詞に一致する単語がありません。");
    return [];
  }

  if (quizConfig.difficulty === "kiwami") {
    basePool = applyDifficultyWordFilter(basePool, "kiwami");
    if (basePool.length === 0) {
      alert("この条件には「極（8文字以上限定）」対象の単語がありません。");
      return [];
    }
  }

  if (quizConfig.order === "weak_pool") {
    let weakPool = getFilteredReviewWords("all_weak", start, end);
    if (quizConfig.posFilter !== "all") {
      weakPool = weakPool.filter((w) => (w.pos || "").includes(quizConfig.posFilter));
    }
    if (weakPool.length === 0) {
      alert("この範囲に該当する弱点単語がありません！");
      return [];
    }
    const ordered = quizConfig.difficulty === "tenfu" ? applyDifficultyWordFilter(weakPool, "tenfu") : shuffleArray(weakPool);
    return ordered.slice(0, Math.min(count, ordered.length));
  }

  if (quizConfig.order === "cover_all") {
    const rangeKey = `${start}-${end}`;
    const coveredSet = new Set(appState.coveredMap[rangeKey] || []);
    let uncovered = basePool.filter((w) => !coveredSet.has(w.no));
    if (uncovered.length === 0) {
      appState.coveredMap[rangeKey] = [];
      if (!appState.coveredLapMap) appState.coveredLapMap = {};
      appState.coveredLapMap[rangeKey] = (appState.coveredLapMap[rangeKey] || 1) + 1;
      saveState(false);
      uncovered = [...basePool];
    }
    const ordered = quizConfig.difficulty === "tenfu" ? applyDifficultyWordFilter(uncovered, "tenfu") : shuffleArray(uncovered);
    return ordered.slice(0, Math.min(count, ordered.length));
  }

  const ordered = quizConfig.difficulty === "tenfu" ? applyDifficultyWordFilter(basePool, "tenfu") : shuffleArray(basePool);
  if (ordered.length >= count) return ordered.slice(0, count);
  const res = [];
  while (res.length < count) res.push(...shuffleArray(ordered));
  return res.slice(0, count);
}

function startQuiz(type = "normal") {
  if (isFlashcardPending) {
    launchFlashcardFromSettings();
    return;
  }
  clearAllQuizTimers();
  if (quizConfig.mode === "flashcard") {
    startFlashcardSession();
    return;
  }
  let questions = [];
  const activeMode = quizConfig.mode;
  const activeDiff = quizConfig.difficulty;
  const activeDir = activeMode === "typing" ? "ja_en" : quizConfig.direction;
  let badgeLabel = "通常モード";

  if (type === "session_review") {
    if (!session.sessionMistakes || session.sessionMistakes.length === 0) {
      alert("直前のクイズで間違えた単語はありません！");
      return;
    }
    questions = shuffleArray([...session.sessionMistakes]);
    badgeLabel = "直前ミス復習";
  } else {
    questions = buildNormalQuestions();
    if (questions.length === 0) return;
    if (quizConfig.order === "cover_all") {
      const rangeKey = `${quizConfig.rangeStart}-${quizConfig.rangeEnd}`;
      const lap = (appState.coveredLapMap && appState.coveredLapMap[rangeKey]) || 1;
      badgeLabel = `網羅モード (${lap}周目)`;
    } else if (quizConfig.order === "weak_pool") badgeLabel = "弱点プール";
  }

  initQuizSession({ type, questions, direction: activeDir, mode: activeMode, difficulty: activeDiff, badgeLabel, carryCombo: true });
}

function startSrsReviewQuiz() {
  const due = getSrsDueWords();
  if (due.length === 0) {
    alert("現在、復習期限が来ている単語はありません！");
    return;
  }
  initQuizSession({
    type: "srs_review",
    questions: shuffleArray(due).slice(0, 30),
    direction: quizConfig.direction === "ja_en" && quizConfig.mode === "typing" ? "ja_en" : "en_ja",
    mode: "choice",
    difficulty: "basic",
    badgeLabel: "本日のSRS復習",
    carryCombo: true,
  });
}

function startBookmarkQuiz() {
  const bms = getBookmarkedWords();
  if (bms.length === 0) {
    alert("My単語帳（★）に登録された単語がまだありません。\nクイズ中や辞書で★をタップして登録できます！");
    return;
  }
  initQuizSession({
    type: "bookmark_review",
    questions: shuffleArray(bms),
    direction: "en_ja",
    mode: "choice",
    difficulty: "basic",
    badgeLabel: "My単語帳",
    carryCombo: true,
  });
}

function startQuickWeakReview() {
  const weak = getFilteredReviewWords("all_weak", 1, getMaxWordNo());
  if (weak.length === 0) {
    alert("現在、弱点候補の単語はありません！");
    return;
  }
  initQuizSession({
    type: "custom_review",
    questions: shuffleArray(weak).slice(0, 20),
    direction: "en_ja",
    mode: "choice",
    difficulty: "basic",
    badgeLabel: "弱点集中復習",
    carryCombo: true,
  });
}

function startCustomReviewQuiz() {
  clearAllQuizTimers();
  const { start, end } = getNormalizedRange("review-range-start", "review-range-end");
  const count = Math.max(1, parseInt(document.getElementById("review-count-input")?.value, 10) || reviewConfig.count);

  let targets = getFilteredReviewWords(reviewConfig.filter, start, end);
  if (reviewConfig.difficulty === "kiwami") targets = applyDifficultyWordFilter(targets, "kiwami");
  if (targets.length === 0) {
    alert("条件に一致する復習対象単語がありません！");
    return;
  }

  if (reviewConfig.filter === "recent_miss") {
    targets.sort((a, b) => (peekWordStat(b.no).lastMistakeAt || 0) - (peekWordStat(a.no).lastMistakeAt || 0));
  } else if (reviewConfig.order === "priority") {
    targets.sort((a, b) => (peekWordStat(b.no).wrong || 0) - (peekWordStat(a.no).wrong || 0));
  } else {
    targets = shuffleArray(targets);
  }

  const questions = targets.slice(0, Math.min(count, targets.length));

  if (reviewConfig.mode === "flashcard") {
    clearFlashcardTimer();
    flashcardSession = {
      active: true,
      questions: [...questions],
      currentIndex: 0,
      isFlipped: false,
      paused: false,
      remainingMs: 0,
      timerInterval: null,
      timerStartTimestamp: 0,
      order: reviewConfig.order,
      rangeStart: start,
      rangeEnd: end,
      count: questions.length,
      mistakes: [],
      correctCount: 0,
      source: "custom_review",
      unlimitedTimer: true,
    };
    const modeBadge = document.getElementById("fc-mode-badge");
    if (modeBadge) modeBadge.textContent = "苦手特訓フラッシュ";
    hideAllScreens();
    hideAllOverlays();
    document.getElementById("flashcard-screen")?.classList.remove("hidden");
    renderCurrentFlashcard();
    return;
  }

  const activeDir = reviewConfig.mode === "typing" ? "ja_en" : quizConfig.direction;

  initQuizSession({
    type: "custom_review",
    questions,
    direction: activeDir,
    mode: reviewConfig.mode,
    difficulty: reviewConfig.difficulty,
    badgeLabel: reviewConfig.order === "loop_unmastered" ? "苦手特訓・完璧周回" : "苦手特訓",
    carryCombo: true,
  });
}

function startScoreAttackMode() {
  clearAllQuizTimers();
  const all = getAllWords();
  if (all.length === 0) return;
  const pool = applyDifficultyWordFilter(all, "tenfu");

  initQuizSession({
    type: "score_attack",
    questions: pool,
    direction: "en_ja",
    mode: "choice",
    difficulty: "tenfu",
    badgeLabel: "スコアアタック (60秒)",
    carryCombo: false,
  });

  session.saRemainingSec = 60;
  updateScoreAttackTimerDisplay();
  timers.saInterval = setInterval(() => {
    if (!session.active || session.isPaused) return;
    session.saRemainingSec = Math.max(0, +(session.saRemainingSec - 0.1).toFixed(1));
    updateScoreAttackTimerDisplay();
    if (session.saRemainingSec <= 0) {
      clearAllQuizTimers();
      finishQuiz();
    }
  }, 100);
}

function updateScoreAttackTimerDisplay() {
  const secEl = document.getElementById("timer-sec");
  const barEl = document.getElementById("timer-bar");
  if (secEl) secEl.textContent = Math.ceil(session.saRemainingSec);
  if (barEl) barEl.style.width = `${Math.max(0, Math.min(100, (session.saRemainingSec / 60) * 100))}%`;
}

function updateLiveCoverageBadge(modeType) {
  let badge = null;
  let start = 0;
  let end = 0;
  let coveredMap = {};

  if (modeType === "quiz") {
    badge = document.getElementById("quiz-coverage-live-badge");
    if (!badge) return;
    if (!(session.active && session.type === "normal" && quizConfig.order === "cover_all")) {
      badge.classList.add("hidden");
      return;
    }
    start = quizConfig.rangeStart;
    end = quizConfig.rangeEnd;
    coveredMap = appState.coveredMap || {};
  } else if (modeType === "flashcard") {
    badge = document.getElementById("fc-coverage-live-badge");
    if (!badge) return;
    if (!(flashcardSession.active && flashcardSession.order === "cover_all")) {
      badge.classList.add("hidden");
      return;
    }
    start = flashcardSession.rangeStart;
    end = flashcardSession.rangeEnd;
    coveredMap = appState.flashCoveredMap || {};
  } else {
    return;
  }

  let rangeWords = getAllWords().filter((w) => Number(w.no) >= start && Number(w.no) <= end);
  if ((modeType === "quiz" || modeType === "flashcard") && quizConfig.posFilter && quizConfig.posFilter !== "all") {
    rangeWords = rangeWords.filter((w) => (w.pos || "").includes(quizConfig.posFilter));
  }
  const total = rangeWords.length;
  if (total === 0) {
    badge.classList.add("hidden");
    return;
  }

  const rangeKey = `${start}-${end}`;
  const coveredSet = new Set(coveredMap[rangeKey] || []);
  const done = rangeWords.filter((w) => coveredSet.has(w.no)).length;
  const remain = Math.max(0, total - done);

  badge.classList.remove("hidden");
  badge.textContent = remain === 0 ? `${done}/${total} (範囲網羅達成!!)` : `${done}/${total} (あと${remain}単語で網羅!!)`;
}

function initQuizSession({ type, questions, direction, mode, difficulty, badgeLabel, carryCombo }) {
  hideAllOverlays();
  hideAllScreens();
  document.getElementById("quiz-screen")?.classList.remove("hidden");

  session.active = true;
  session.type = type;
  session.activeDirection = mode === "typing" ? "ja_en" : direction || "en_ja";
  session.activeMode = mode;
  session.activeDifficulty = difficulty;
  session.questions = questions.map((w) => ({ ...w, _cachedChoices: null, _cachedDir: null }));
  session.currentIndex = 0;
  session.score = 0;
  session.correctCount = 0;
  session.combo = carryCombo ? appState.carriedCombo || 0 : 0;
  session.maxCombo = session.combo;
  session.sessionMistakes = [];
  session.answeredMap = {};
  session.isPaused = false;
  session.autoNextRemainingMs = 0;

  const modeBadge = document.getElementById("quiz-mode-badge");
  if (modeBadge) modeBadge.textContent = badgeLabel;
  updateLiveCoverageBadge("quiz");

  renderCurrentQuestion();
}

function renderCurrentQuestion() {
  if (!session.active) return;

  if (timers.questionInterval) {
    clearInterval(timers.questionInterval);
    timers.questionInterval = null;
  }
  clearAutoNextTimers();
  session.autoNextRemainingMs = 0;

  if (session.type === "score_attack" && session.currentIndex >= session.questions.length - 2) {
    const more = applyDifficultyWordFilter(getAllWords(), "tenfu").map((w) => ({ ...w, _cachedChoices: null, _cachedDir: null }));
    session.questions.push(...more);
  }

  if (session.currentIndex >= session.questions.length) {
    finishQuiz();
    return;
  }

  const word = session.questions[session.currentIndex];
  const totalQ = session.questions.length;
  const answeredRecord = session.answeredMap[session.currentIndex];
  const isAnswered = !!answeredRecord;
  const isScoreAttack = session.type === "score_attack";

  applyDeviceViewUI();

  const progressText = document.getElementById("progress-text");
  if (progressText) {
    progressText.textContent = isScoreAttack ? `SOLVED: ${session.correctCount}` : `Q ${session.currentIndex + 1} / ${totalQ}`;
  }

  updateComboBadge();
  const scoreText = document.getElementById("score-text");
  if (scoreText) scoreText.textContent = `SCORE: ${session.score.toLocaleString()}`;

  const noEl = document.getElementById("word-no");
  const posEl = document.getElementById("word-pos");
  const wordTextEl = document.getElementById("word-text");
  const hintEl = document.getElementById("typing-hint");

  if (noEl) noEl.textContent = `No. ${word.no}`;
  if (posEl) posEl.textContent = word.pos || "語句";
  updateQuizBookmarkIcon(word.no);

  const isEnToJa = session.activeDirection === "en_ja";
  if (wordTextEl) wordTextEl.textContent = isEnToJa ? word.word : word.meaning;
  updateQuizKanaDisplay(word);

  const prevBtn = document.getElementById("prev-btn");
  const nextBtn = document.getElementById("next-btn");
  if (prevBtn) prevBtn.disabled = isScoreAttack || session.currentIndex === 0;
  if (nextBtn) nextBtn.disabled = isScoreAttack;

  const feedbackBox = document.getElementById("feedback-box");
  const autoNextBadge = document.getElementById("auto-next-countdown");
  if (isAnswered) {
    showFeedbackAndSynonyms(word, answeredRecord.isCorrect, answeredRecord.correctDisplay, answeredRecord.earnedPt, answeredRecord.ptDetail);
    if (autoNextBadge) autoNextBadge.classList.add("hidden");
  } else {
    if (feedbackBox) feedbackBox.classList.add("hidden");
    // ★ここから追加
    const mobileAiBox = document.getElementById("quiz-ai-mobile-box");
    if (mobileAiBox) {
      mobileAiBox.classList.add("hidden");
      mobileAiBox.innerHTML = "";
    }
    // ★ここまで追加
  }

  const optionsContainer = document.getElementById("options-container");
  const typingContainer = document.getElementById("typing-container");
  const typingInput = document.getElementById("typing-input");

  if (session.activeMode === "typing") {
    if (optionsContainer) optionsContainer.classList.add("hidden");
    if (typingContainer) typingContainer.classList.remove("hidden");
    if (hintEl) {
      const firstChar = (word.word || "")[0] || "";
      const len = (word.word || "").length;
      hintEl.textContent = `ヒント: ${firstChar}${" _".repeat(Math.max(0, len - 1))} (${len}文字)`;
      hintEl.classList.remove("hidden");
    }
    if (typingInput) {
      typingInput.value = isAnswered ? answeredRecord.userAnswer || "" : "";
      typingInput.disabled = isAnswered;
      if (!isAnswered) setTimeout(() => typingInput.focus(), 30);
    }
  } else {
    if (typingContainer) typingContainer.classList.add("hidden");
    if (hintEl) hintEl.classList.add("hidden");
    if (optionsContainer) {
      optionsContainer.classList.remove("hidden");
      renderChoiceOptions(word, isAnswered);
    }
  }

  const autoSpeech = document.getElementById("auto-speech-toggle")?.checked ?? true;
  if (!isAnswered && isEnToJa && autoSpeech) {
    playSpeech(word.word);
  }

  setupQuestionTimer(word, isAnswered);
}

function renderChoiceOptions(word, isAnswered) {
  const container = document.getElementById("options-container");
  if (!container) return;

  const isEnToJa = session.activeDirection === "en_ja";
  const correctValue = isEnToJa ? word.meaning : word.word;

  if (!word._cachedChoices || word._cachedDir !== session.activeDirection) {
    const all = getAllWords();
    const samePos = all.filter((w) => w.no !== word.no && w.pos === word.pos);
    const others = samePos.length >= 10 ? samePos : all.filter((w) => w.no !== word.no);
    const distractors = shuffleArray(others)
      .slice(0, 3)
      .map((w) => (isEnToJa ? w.meaning : w.word));
    word._cachedChoices = shuffleArray([correctValue, ...distractors]);
    word._cachedDir = session.activeDirection;
  }

  const prevRecord = session.answeredMap[session.currentIndex];
  const shouldAnimate = isAnswered && prevRecord && !prevRecord.animated;
  if (shouldAnimate) prevRecord.animated = true;

  container.innerHTML = word._cachedChoices
    .map((choice) => {
      let cardCls = "bg-slate-50 dark:bg-[#181d2c] hover:bg-indigo-50 dark:hover:bg-[#1f263b] active:scale-[0.98] border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100";
      let iconHtml = `<span class="option-radio-dot w-4 h-4 rounded-full border-2 border-slate-400 dark:border-slate-600 shrink-0"></span>`;

      if (isAnswered) {
        if (choice === correctValue) {
          const popAnim = shouldAnimate ? "animate-correct-pop ring-2 ring-emerald-300" : "ring-1 ring-emerald-400/60";
          cardCls = `bg-gradient-to-r from-emerald-600 to-teal-500 border-emerald-400 text-white ${popAnim}`;
          iconHtml = `<span class="option-result-icon w-5 h-5 rounded-full bg-white text-emerald-600 flex items-center justify-center shrink-0 text-[11px] font-black"><i class="fa-solid fa-check"></i></span>`;
        } else if (prevRecord && choice === prevRecord.userAnswer) {
          const shakeAnim = shouldAnimate ? "animate-wrong-shake" : "";
          cardCls = `bg-rose-600 border-rose-400 text-white ${shakeAnim}`;
          iconHtml = `<span class="option-result-icon w-5 h-5 rounded-full bg-white text-rose-600 flex items-center justify-center shrink-0 text-[11px] font-black"><i class="fa-solid fa-xmark"></i></span>`;
        } else {
          cardCls = "bg-slate-100 dark:bg-[#141824] border-slate-200 dark:border-slate-800/60 text-slate-400 opacity-45";
        }
      }

      const safeChoice = choice.replace(/"/g, "&quot;");
      return `
        <button type="button" ${isAnswered ? "disabled" : ""} data-choice="${safeChoice}" onclick="handleChoiceAnswer(this.getAttribute('data-choice'))"
          class="option-choice-btn w-full text-left px-4 py-3.5 rounded-2xl border font-bold text-sm transition-all duration-200 flex items-center justify-between gap-3 cursor-pointer ${cardCls}">
          <span class="flex-1 break-words">${choice}</span>
          ${iconHtml}
        </button>
      `;
    })
    .join("");
}

function setupQuestionTimer(word, isAnswered) {
  const baseLimit = (DIFFICULTIES[session.activeDifficulty] || DIFFICULTIES.basic).time;
  const typingBonus = session.activeMode === "typing" ? (word.word ? word.word.length * 0.4 : 0) : 0;
  const totalLimit = +(baseLimit + typingBonus).toFixed(1);

  session.questionTimeLimit = totalLimit;
  session.questionRemainingSec = isAnswered ? 0 : totalLimit;
  session.questionStartTime = performance.now();

  // 赤線＝2.0秒経過（神速ライン）、黄線＝3.0秒経過（準神速ライン）
  const pct2s = ((totalLimit - (2.0 + typingBonus)) / totalLimit) * 100;
  const pct3s = ((totalLimit - (3.0 + typingBonus)) / totalLimit) * 100;
  const redLine = document.getElementById("timer-marker-3s"); // 赤線 (bg-rose-500)
  const yellowLine = document.getElementById("timer-marker-5s"); // 黄線 (bg-amber-400)

  if (session.type === "score_attack") {
    if (redLine) redLine.style.display = "none";
    if (yellowLine) yellowLine.style.display = "none";
    return;
  }

  if (redLine) {
    if (pct2s > 0 && pct2s < 100) {
      redLine.style.display = "block";
      redLine.style.left = `${pct2s}%`;
    } else {
      redLine.style.display = "none";
    }
  }

  if (yellowLine) {
    if (pct3s > 0 && pct3s < 100) {
      yellowLine.style.display = "block";
      yellowLine.style.left = `${pct3s}%`;
    } else {
      yellowLine.style.display = "none";
    }
  }

  const secEl = document.getElementById("timer-sec");
  const barEl = document.getElementById("timer-bar");
  if (secEl) secEl.textContent = Math.ceil(isAnswered ? 0 : totalLimit);
  if (barEl) barEl.style.width = isAnswered ? "0%" : "100%";

  if (isAnswered) return;

  timers.questionInterval = setInterval(() => {
    if (!session.active || session.isPaused) return;
    const elapsed = (performance.now() - session.questionStartTime) / 1000;
    const remain = Math.max(0, totalLimit - elapsed);
    session.questionRemainingSec = remain;
    if (secEl) secEl.textContent = Math.ceil(remain);
    if (barEl) barEl.style.width = `${(remain / totalLimit) * 100}%`;

    if (remain <= 0) {
      clearInterval(timers.questionInterval);
      timers.questionInterval = null;
      evaluateAnswer(false, "(時間切れ)", totalLimit);
    }
  }, 50);
}

function handleChoiceAnswer(selectedChoice) {
  if (!session.active || session.isPaused || session.answeredMap[session.currentIndex]) return;
  const elapsed = (performance.now() - session.questionStartTime) / 1000;
  const word = session.questions[session.currentIndex];
  const isEnToJa = session.activeDirection === "en_ja";
  const correctValue = isEnToJa ? word.meaning : word.word;
  evaluateAnswer(selectedChoice === correctValue, selectedChoice, elapsed);
}

function submitTypingAnswer(event) {
  if (event) event.preventDefault();
  if (!session.active || session.isPaused || session.answeredMap[session.currentIndex]) return;
  const inputEl = document.getElementById("typing-input");
  const userVal = (inputEl?.value || "").trim();
  if (!userVal) return;

  const elapsed = (performance.now() - session.questionStartTime) / 1000;
  const word = session.questions[session.currentIndex];
  const isCorrect = userVal.toLowerCase() === (word.word || "").trim().toLowerCase();
  evaluateAnswer(isCorrect, userVal, elapsed);
}

function evaluateAnswer(isCorrect, userAnswer, elapsedSec) {
  if (timers.questionInterval) {
    clearInterval(timers.questionInterval);
    timers.questionInterval = null;
  }

  const word = session.questions[session.currentIndex];
  const isScoreAttack = session.type === "score_attack";
  // スコアアタックはポイントと自己ベストのみ記録し、wordStats（範囲別アナリティクス・苦手・SRS）へは書き込まない
  const st = isScoreAttack ? null : getWordStat(word.no);
  const isEnToJa = session.activeDirection === "en_ja";
  const correctDisplay = isEnToJa ? word.meaning : word.word;

  recordDailyProgress();
  appState.weeklyLearnedCount = (appState.weeklyLearnedCount || 0) + 1;
  appState.totalLearnedCount = (appState.totalLearnedCount || 0) + 1;

  if (isCorrect && quizConfig.order === "cover_all" && session.type === "normal") {
    const rangeKey = `${quizConfig.rangeStart}-${quizConfig.rangeEnd}`;
    if (!appState.coveredMap[rangeKey]) appState.coveredMap[rangeKey] = [];
    if (!appState.coveredMap[rangeKey].includes(word.no)) appState.coveredMap[rangeKey].push(word.no);
    updateLiveCoverageBadge("quiz");
  }

  let earnedPt = 0;
  let ptDetail = null;

  if (isCorrect) {
    session.correctCount++;
    session.combo++;
    if (session.combo > session.maxCombo) session.maxCombo = session.combo;

    ptDetail = calculateQuestionPoints(word, elapsedSec, session.combo, session.activeDifficulty, session.activeMode);
    earnedPt = ptDetail.earnedPt;
    session.score += earnedPt;

    appState.totalScore += earnedPt;
    appState.weeklyScore = (appState.weeklyScore || 0) + earnedPt;

    if (st) {
      st.correct = (st.correct || 0) + 1;
      st.streak = (st.streak || 0) + 1;
      if (st.streak >= 2) st.mastered = true;

      const intervals = appState.srsIntervals || [1, 3, 7, 14, 30];
      const stepDays = intervals[Math.min(intervals.length - 1, Math.max(0, st.streak - 1))] || 1;
      st.nextReviewAt = Date.now() + stepDays * DAY_MS;
      st.updatedAt = Date.now();
    }

    playTone(true, ptDetail?.isGodSpeed);
  } else {
    session.combo = 0;
    if (st) {
      st.wrong = (st.wrong || 0) + 1;
      st.streak = 0;
      st.mastered = false;
      st.lastMistakeAt = Date.now();
      st.nextReviewAt = Date.now();
      st.updatedAt = Date.now();
    }

    if (!session.sessionMistakes.some((m) => m.no === word.no)) {
      session.sessionMistakes.push(word);
    }

    if (session.type === "custom_review" && reviewConfig.order === "loop_unmastered") {
      session.questions.push({ ...word, _cachedChoices: null, _cachedDir: null });
    }

    if (session.activeMode === "typing") {
      const typingInput = document.getElementById("typing-input");
      if (typingInput) {
        typingInput.classList.remove("animate-wrong-shake", "border-rose-500");
        void typingInput.offsetWidth;
        typingInput.classList.add("animate-wrong-shake", "border-rose-500");
      }
    }

    playTone(false, false);
  }

  if (session.type !== "score_attack") {
    appState.carriedCombo = session.combo;
  }

  session.answeredMap[session.currentIndex] = { isCorrect, userAnswer, earnedPt, ptDetail, correctDisplay };

  // 1. まず見た目・スコア・選択肢の色だけを即座に更新（体感ラグ0ms）
  updateComboBadge();
  const scoreText = document.getElementById("score-text");
  if (scoreText) scoreText.textContent = `SCORE: ${session.score.toLocaleString()}`;

  if (session.activeMode === "choice") {
    renderChoiceOptions(word, true);
  } else {
    const typingInput = document.getElementById("typing-input");
    if (typingInput) typingInput.disabled = true;
  }

  applyDeviceViewUI();
  showFeedbackAndSynonyms(word, isCorrect, correctDisplay, earnedPt, ptDetail);

  const delayMs = session.type === "score_attack" ? 400 : isCorrect ? 2000 : 3000;
  startAutoNextCountdown(delayMs);

  // 2. 画面が描画された直後に、データ保存・クラウド同期・音声読み上げを裏で実行
  setTimeout(() => {
    saveState(true);
    const autoSpeech = document.getElementById("auto-speech-toggle")?.checked ?? true;
    if (!isEnToJa && autoSpeech) playSpeech(word.word);
  }, 30);
}

function updateComboBadge() {
  const badge = document.getElementById("combo-badge");
  const countEl = document.getElementById("combo-count");
  if (!badge || !countEl) return;
  if (session.combo >= 2) {
    countEl.textContent = session.combo;
    badge.classList.remove("hidden", "animate-combo");
    void badge.offsetWidth;
    badge.classList.add("animate-combo");
  } else {
    badge.classList.add("hidden");
  }
}

function showFeedbackAndSynonyms(word, isCorrect, correctDisplay, earnedPt, ptDetail) {
  const box = document.getElementById("feedback-box");
  const textEl = document.getElementById("feedback-text");
  if (box && textEl) {
    box.classList.remove("hidden");
    if (isCorrect) {
      box.className = "p-3 rounded-2xl text-xs font-black flex items-center justify-between gap-2 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300";
      const godTag = ptDetail?.isGodSpeed ? " ⚡神速!" : "";
      textEl.innerHTML = `<i class="fa-solid fa-circle-check mr-1"></i>正解！ +${earnedPt} pt${godTag}`;
    } else {
      box.className = "p-3 rounded-2xl text-xs font-black flex items-center justify-between gap-2 bg-rose-500/20 border border-rose-500/40 text-rose-300";
      textEl.innerHTML = `<i class="fa-solid fa-circle-xmark mr-1"></i>不正解… 正解: <span class="underline">${correctDisplay}</span>`;
    }
  }
  renderSynonymsPanels(word);
}

// 類義語・関連語パネル
function extractRelatedWords(word) {
  const items = [];
  const cachedAi = getLocalWordAiCache(word);
  const synonymMeaningMap = {};
  if (Array.isArray(cachedAi?.synonymMeanings)) {
    cachedAi.synonymMeanings.forEach((item) => {
      if (item?.word && item?.meaning) {
        synonymMeaningMap[String(item.word).trim().toLowerCase()] = item.meaning;
      }
    });
  }

  if (Array.isArray(word.synonyms) && word.synonyms.length > 0) {
    word.synonyms.forEach((s) => {
      if (typeof s === "string" && s.trim()) {
        const wText = s.trim();
        const aiMeaning = synonymMeaningMap[wText.toLowerCase()];
        items.push({ word: wText, meaning: aiMeaning || "類義語", tag: aiMeaning ? "AI補填" : "類義" });
      } else if (s && s.word) {
        const wText = String(s.word).trim();
        const aiMeaning = synonymMeaningMap[wText.toLowerCase()];
        items.push({ word: wText, meaning: aiMeaning || s.meaning || "類義語", tag: aiMeaning ? "AI補填" : "類義" });
      }
    });
  }
  if (Array.isArray(cachedAi?.synonymMeanings)) {
    cachedAi.synonymMeanings.forEach((item) => {
      const wText = String(item?.word || "").trim();
      if (!wText) return;
      const alreadyExists = items.some((i) => i.word.toLowerCase() === wText.toLowerCase());
      if (!alreadyExists) {
        items.push({ word: wText, meaning: item.meaning || "類義語", tag: "AI補填" });
      }
    });
  }
  if (items.length < 3) {
    const clean = (word.meaning || "").replace(/[（(][^）)]*[）)]/g, "");
    const kws = clean
      .split(/[、，,・\s]/)
      .map((k) => k.trim())
      .filter((k) => k.length >= 2);
    for (const c of getAllWords()) {
      if (c.no === word.no || items.some((i) => i.word === c.word)) continue;
      if (kws.some((kw) => (c.meaning || "").includes(kw))) {
        items.push({ word: c.word, meaning: c.meaning, tag: `No.${c.no}` });
        if (items.length >= 4) break;
      }
    }
  }
  return items;
}

// ★ここから差し替え
function renderSynonymsPanels(word) {
  const related = extractRelatedWords(word);
  const sideList = document.getElementById("synonyms-side-list");
  const mobileList = document.getElementById("synonyms-list");
  const mobileAiBox = document.getElementById("quiz-ai-mobile-box");
  const encoded = encodeURIComponent(word.word || "");
  const weblioUrl = "https:" + "/" + "/ejje.weblio.jp/content/" + encoded;

  const cachedAi = getLocalWordAiCache(word);
  const aiSlotHtml = cachedAi
    ? `<div id="quiz-ai-side-slot" class="pt-1">${buildAiWordCardHtml(cachedAi, word)}</div>`
    : `<div id="quiz-ai-side-slot" class="pt-1">
         <button type="button" onclick="triggerQuizAiExplanation()" class="w-full py-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/40 text-indigo-300 font-black text-[11px] flex items-center justify-center gap-1.5 cursor-pointer">
           <i class="fa-solid fa-wand-magic-sparkles text-[10px]"></i><span>AIで例文・語源を解説</span>
         </button>
       </div>`;

  if (mobileAiBox) {
    if (cachedAi && !isDesktopWideActive()) {
      mobileAiBox.innerHTML = buildAiWordCardHtml(cachedAi, word);
      mobileAiBox.classList.remove("hidden");
    } else {
      mobileAiBox.classList.add("hidden");
      mobileAiBox.innerHTML = "";
    }
  }

  const weblioLink = `
    <div class="pt-2 mt-2 border-t border-slate-800 flex gap-1.5" onclick="event.stopPropagation()">
      <button type="button"
              data-url="${weblioUrl}"
              onclick="event.stopPropagation(); if (typeof togglePause === 'function') togglePause(); window.open(this.dataset.url, '_blank', 'noopener,noreferrer')"
              class="inline-flex items-center px-2.5 py-1 rounded-lg bg-indigo-950 hover:bg-indigo-900 text-indigo-300 text-[10px] font-bold cursor-pointer">
        <i class="fa-solid fa-arrow-up-right-from-square mr-1"></i>Weblioで詳細
      </button>
    </div>
  `;

  if (sideList) {
    let html = `
      <div class="p-2.5 rounded-xl bg-[#121622] border border-slate-800">
        <div class="text-[10px] font-black text-indigo-400">No.${word.no} ・ ${word.pos || ""}</div>
        <div class="text-sm font-black text-white mt-0.5">${word.word}</div>
        <div class="text-xs font-bold text-slate-300 mt-0.5">${word.meaning}</div>
      </div>
      ${aiSlotHtml}
    `;
    html += related
      .map(
        (r) => `
        <div class="p-2 rounded-xl bg-[#121622] border border-slate-800/80">
          <div class="flex justify-between">
            <span class="font-black text-xs text-white">${r.word}</span>
            <span class="text-[9px] font-bold text-indigo-400">${r.tag}</span>
          </div>
          <div class="text-[11px] text-slate-400">${r.meaning}</div>
        </div>
      `,
      )
      .join("");
    sideList.innerHTML = html + weblioLink;
  }

  if (mobileList) {
    mobileList.innerHTML =
      (related.length > 0
        ? related
            .map(
              (r) =>
                `<span class="px-2 py-1 rounded-lg bg-[#121622] border border-slate-800 text-[11px] font-bold text-slate-200"><strong class="text-indigo-400">${r.word}</strong> (${r.meaning})</span>`,
            )
            .join("")
        : `<span class="text-[11px] text-slate-400">関連語なし</span>`) + weblioLink;
  }
}

async function triggerQuizAiExplanation() {
  const word = session.questions[session.currentIndex];
  if (!word) return;

  clearAutoNextTimers();
  session.autoNextRemainingMs = 0;
  const autoBadge = document.getElementById("auto-next-countdown");
  if (autoBadge) autoBadge.classList.add("hidden");

  const sideSlot = document.getElementById("quiz-ai-side-slot");
  const mobileBox = document.getElementById("quiz-ai-mobile-box");
  const loadingHtml = `<div class="p-3 rounded-xl bg-[#0e121d] border border-indigo-500/30 text-center text-[11px] font-bold text-indigo-300"><i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Geminiが例文と語源を生成中...</div>`;

  if (sideSlot) sideSlot.innerHTML = loadingHtml;
  if (mobileBox && !isDesktopWideActive()) {
    mobileBox.innerHTML = loadingHtml;
    mobileBox.classList.remove("hidden");
  }

  try {
    await fetchWordAiExplanation(word);
    renderSynonymsPanels(word);
  } catch (e) {
    const errHtml = `<div class="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-[11px] font-bold text-rose-300">${e.message}</div>`;
    if (sideSlot) sideSlot.innerHTML = errHtml;
    if (mobileBox && !isDesktopWideActive()) {
      mobileBox.innerHTML = errHtml;
      mobileBox.classList.remove("hidden");
    }
  }
}
// ★ここまで差し替え

function updateQuizBookmarkIcon(no) {
  const icon = document.getElementById("quiz-bookmark-icon");
  if (!icon) return;
  const isBm = !!peekWordStat(no).bookmarked;
  icon.className = isBm ? "fa-solid fa-star text-sm text-amber-400" : "fa-regular fa-star text-sm";
}

function toggleCurrentWordBookmark() {
  const word = session.questions[session.currentIndex];
  if (!word) return;
  const st = getWordStat(word.no);
  st.bookmarked = !st.bookmarked;
  st.updatedAt = Date.now();
  saveState(true);
  updateQuizBookmarkIcon(word.no);
}

// 自動進行・中断（一時停止）・終了モーダル
function startAutoNextCountdown(delayMs) {
  clearAutoNextTimers();
  const safeDelay = Math.max(50, delayMs);
  session.autoNextRemainingMs = safeDelay;
  session.autoNextTargetTime = performance.now() + safeDelay;

  const badge = document.getElementById("auto-next-countdown");
  const secEl = document.getElementById("auto-next-sec");
  if (badge && secEl) {
    if (session.type === "score_attack") badge.classList.add("hidden");
    else {
      badge.classList.remove("hidden");
      secEl.textContent = Math.max(1, Math.ceil(safeDelay / 1000));
    }
  }

  timers.autoNextCountdownInterval = setInterval(() => {
    if (!session.active || session.isPaused) return;
    const rem = Math.max(0, session.autoNextTargetTime - performance.now());
    session.autoNextRemainingMs = rem;
    if (secEl) secEl.textContent = Math.max(1, Math.ceil(rem / 1000));
  }, 200);

  timers.autoNextTimeout = setTimeout(() => {
    if (!session.active || session.isPaused) return;
    session.autoNextRemainingMs = 0;
    nextQuestion();
  }, safeDelay);
}

function prevQuestion() {
  if (!session.active || session.type === "score_attack" || session.currentIndex <= 0) return;
  session.currentIndex--;
  renderCurrentQuestion();
}

function nextQuestion() {
  if (!session.active) return;
  session.currentIndex++;
  renderCurrentQuestion();
}

function pauseSessionTimers() {
  session.isPaused = true;
  if (timers.autoNextTimeout) {
    session.autoNextRemainingMs = Math.max(0, session.autoNextTargetTime - performance.now());
    clearAutoNextTimers();
  }
}

function resumeSessionTimers() {
  session.isPaused = false;
  if (!session.answeredMap[session.currentIndex]) {
    const elapsedAlready = session.questionTimeLimit - session.questionRemainingSec;
    session.questionStartTime = performance.now() - elapsedAlready * 1000;
  } else if (session.autoNextRemainingMs > 0) {
    startAutoNextCountdown(session.autoNextRemainingMs);
  }
}

function togglePause() {
  if (!session.active) return;
  const overlay = document.getElementById("pause-overlay");
  if (!session.isPaused) {
    pauseSessionTimers();
    if (overlay) overlay.style.display = "flex";
  } else {
    if (overlay) overlay.style.display = "none";
    resumeSessionTimers();
  }
}

function openQuitModal() {
  pauseSessionTimers();
  const modal = document.getElementById("quit-modal");
  if (modal) modal.style.display = "flex";
}

function closeQuitModal() {
  const modal = document.getElementById("quit-modal");
  if (modal) modal.style.display = "none";
  const pauseOverlay = document.getElementById("pause-overlay");
  if (!pauseOverlay || pauseOverlay.style.display === "none") resumeSessionTimers();
}

function forceQuit(dest) {
  const prevType = session.type;
  session.active = false;
  session.isPaused = false;
  clearAllQuizTimers();
  hideAllOverlays();
  if (dest === "config") {
    if (prevType === "custom_review") openReviewConfigScreen();
    else if (prevType === "score_attack" || prevType === "srs_review" || prevType === "bookmark_review") showStartScreen();
    else openConfigScreen();
  } else {
    showStartScreen();
  }
}

function finishQuiz() {
  const finishedType = session.type;
  window.lastQuizType = finishedType;
  session.active = false;
  session.isPaused = false;
  clearAllQuizTimers();
  hideAllOverlays();

  let isNewSaRecord = false;
  if (finishedType === "score_attack" && session.score > (appState.saPersonalBest || 0)) {
    appState.saPersonalBest = session.score;
    isNewSaRecord = true;
  }

  saveState(true);
  hideAllScreens();
  window.resultScreenMode = "quiz";
  document.getElementById("result-screen")?.classList.remove("hidden");
  document.getElementById("result-combo-badge")?.classList.remove("hidden");
  document.getElementById("result-review-btn")?.classList.remove("hidden");
  const reviewBtnText = document.getElementById("result-review-btn-text");
  if (reviewBtnText) reviewBtnText.textContent = "今回間違えた単語だけすぐ復習";
  const retryBtnText = document.getElementById("result-retry-btn-text");
  if (retryBtnText) retryBtnText.textContent = "同じ条件でもう1セット挑戦！";
  const quickToggleText = document.getElementById("result-quick-config-toggle-text");
  if (quickToggleText) quickToggleText.textContent = "出題数・難易度・方向を変更";
  document.getElementById("direction-select-result")?.classList.remove("hidden");
  document.getElementById("result-diff-container")?.classList.remove("hidden");
  document.getElementById("result-fc-config")?.classList.add("hidden");

  const finalScoreEl = document.getElementById("final-score");
  const rangeInfoEl = document.getElementById("result-range-info");
  const maxComboEl = document.getElementById("max-combo-num");
  const commentEl = document.getElementById("result-comment");
  if (maxComboEl) maxComboEl.textContent = session.maxCombo;

  if (finishedType === "score_attack") {
    if (finalScoreEl) finalScoreEl.textContent = `${session.score.toLocaleString()} pt`;
    if (rangeInfoEl) rangeInfoEl.textContent = `スコアアタック公式戦（正解数: ${session.correctCount}問）`;
    if (commentEl) {
      commentEl.textContent = isNewSaRecord
        ? `🎉 自己ベスト新記録達成！（${session.score.toLocaleString()} pt）`
        : `獲得スコア ${session.score.toLocaleString()} pt（自己ベスト: ${appState.saPersonalBest.toLocaleString()} pt）`;
    }
  } else {
    const totalAnswered = Object.keys(session.answeredMap).length || session.questions.length;
    const rate = totalAnswered > 0 ? Math.round((session.correctCount / totalAnswered) * 100) : 0;
    if (finalScoreEl) finalScoreEl.textContent = `${session.correctCount} / ${totalAnswered}`;
    if (rangeInfoEl) rangeInfoEl.textContent = `獲得ポイント: +${session.score.toLocaleString()} pt（正答率 ${rate}%）`;
    if (commentEl) {
      commentEl.textContent = rate === 100 ? "パーフェクト達成！圧倒的な語彙力です！" : "ナイスファイト！間違えた単語を復習して定着させましょう。";
    }
  }
  const resAiBtn = document.getElementById("result-ai-passage-btn");
  if (resAiBtn) {
    if (finishedType !== "score_attack" && session.sessionMistakes.length > 0) {
      resAiBtn.classList.remove("hidden");
    } else {
      resAiBtn.classList.add("hidden");
    }
  }

  if (finishedType === "normal" && quizConfig.order === "cover_all") {
    setTimeout(() => {
      checkAndPromptCoverageComplete("quiz", quizConfig.rangeStart, quizConfig.rangeEnd);
    }, 150);
  }
}

// ==========================================
// ホーム画面AI長文生成アコーディオン＆指定範囲モード制御 (Task 3-A)
// ==========================================
let homeAiMode = "weak"; // "weak" or "range"
let homeAiDifficulty = "normal"; // "easy" | "normal" | "hard"

function setHomeAiDifficulty(diff) {
  homeAiDifficulty = diff;
  const levels = ["easy", "normal", "hard"];
  const descMap = {
    easy: "英検準2級相当（平易・短め）",
    normal: "英検2級〜共通テスト寸前",
    hard: "共通テスト標準〜難関私大レベル",
  };
  levels.forEach((lv) => {
    const btn = document.getElementById(`home-ai-diff-btn-${lv}`);
    if (!btn) return;
    if (lv === diff) {
      btn.className = "py-2 px-1.5 rounded-xl bg-indigo-600 text-white font-black text-[11px] flex flex-col items-center justify-center leading-tight cursor-pointer";
    } else {
      btn.className =
        "py-2 px-1.5 rounded-xl bg-slate-100 dark:bg-[#181d2c] text-slate-600 dark:text-slate-300 font-bold text-[11px] flex flex-col items-center justify-center leading-tight cursor-pointer";
    }
  });
  const descEl = document.getElementById("home-ai-diff-desc");
  if (descEl) {
    descEl.textContent = descMap[diff] || descMap.normal;
  }
}

function setHomeAiMode(mode) {
  homeAiMode = mode;
  const btnWeak = document.getElementById("home-ai-mode-btn-weak");
  const btnRange = document.getElementById("home-ai-mode-btn-range");
  const rangeBox = document.getElementById("home-ai-range-config-box");

  if (btnWeak && btnRange) {
    if (mode === "weak") {
      btnWeak.className = "py-2 px-2 rounded-xl bg-indigo-600 text-white font-black text-[11px] flex items-center justify-center gap-1 cursor-pointer";
      btnRange.className = "py-2 px-2 rounded-xl bg-slate-100 dark:bg-[#181d2c] text-slate-600 dark:text-slate-300 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer";
    } else {
      btnRange.className = "py-2 px-2 rounded-xl bg-indigo-600 text-white font-black text-[11px] flex items-center justify-center gap-1 cursor-pointer";
      btnWeak.className = "py-2 px-2 rounded-xl bg-slate-100 dark:bg-[#181d2c] text-slate-600 dark:text-slate-300 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer";
    }
  }
  if (rangeBox) {
    rangeBox.classList.toggle("hidden", mode === "weak");
  }
}

async function submitHomeAiPassageGeneration() {
  if (homeAiMode === "weak") {
    openAiPassageModal("weak");
    return;
  }

  const startInput = document.getElementById("home-ai-range-start");
  const endInput = document.getElementById("home-ai-range-end");
  const countInput = document.getElementById("home-ai-range-count");

  const maxNo = getMaxWordNo();
  let startNo = Math.max(1, Math.min(maxNo, parseInt(startInput?.value, 10) || 1));
  let endNo = Math.max(1, Math.min(maxNo, parseInt(endInput?.value, 10) || 200));
  let sampleCount = Math.max(1, Math.min(maxNo, parseInt(countInput?.value, 10) || 10));

  if (startNo > endNo) {
    const temp = startNo;
    startNo = endNo;
    endNo = temp;
    if (startInput) startInput.value = startNo;
    if (endInput) endInput.value = endNo;
  }

  const allWords = getAllWords();
  const rangeWords = allWords.filter((w) => Number(w.no) >= startNo && Number(w.no) <= endNo);

  if (rangeWords.length === 0) {
    alert(`指定範囲 (No.${startNo} 〜 ${endNo}) 内に単語が存在しません。`);
    return;
  }

  const actualCount = Math.min(sampleCount, rangeWords.length);
  const shuffled = shuffleArray([...rangeWords]);
  const selectedWords = shuffled.slice(0, actualCount);

  openRangeAiPassageModal(selectedWords, { start: startNo, end: endNo });
}

function openAiPassageModal(source = "session") {
  document.querySelector("#ai-passage-modal .grid.grid-cols-2")?.classList.remove("hidden");
  let targets = [];
  let isRandomFallback = false;
  if (source === "session" && session.sessionMistakes.length > 0) {
    targets = session.sessionMistakes.slice(0, 5);
  } else {
    const weak = getFilteredReviewWords("all_weak", 1, getMaxWordNo());
    if (weak.length === 0) {
      isRandomFallback = true;
    }
    const pool = weak.length > 0 ? weak : getAllWords();
    targets = shuffleArray(pool).slice(0, 5);
  }

  if (targets.length === 0) {
    alert("対象の単語がありません。");
    return;
  }

  aiPassageTargetWords = targets;
  const chipsEl = document.getElementById("ai-passage-target-chips");
  if (chipsEl) {
    let html = targets.map((w) => `<span class="px-2 py-0.5 rounded-md bg-indigo-950 border border-indigo-500/40 text-indigo-300 text-[10px] font-black">${w.word}</span>`).join("");
    if (isRandomFallback) {
      html += `<div class="text-[10px] text-slate-400 mt-1 w-full">※現在苦手単語が0件のため、全範囲からランダムに5語選出しました</div>`;
    }
    chipsEl.innerHTML = html;
  }

  document.getElementById("ai-passage-modal")?.classList.remove("hidden");
  generateAiPassage("mini");
}

function closeAiPassageModal() {
  document.getElementById("ai-passage-modal")?.classList.add("hidden");
}

async function generateAiPassage(lengthType = "mini") {
  const miniBtn = document.getElementById("ai-len-btn-mini");
  const longBtn = document.getElementById("ai-len-btn-long");
  const bodyEl = document.getElementById("ai-passage-body");
  if (!bodyEl) return;

  if (miniBtn && longBtn) {
    if (lengthType === "mini") {
      miniBtn.className = "py-2 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer";
      longBtn.className = "py-2 rounded-xl bg-[#181d2c] hover:bg-[#22283a] border border-slate-700 text-slate-200 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer";
    } else {
      longBtn.className = "py-2 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer";
      miniBtn.className = "py-2 rounded-xl bg-[#181d2c] hover:bg-[#22283a] border border-slate-700 text-slate-200 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer";
    }
  }

  bodyEl.innerHTML = `
    <div class="py-10 text-center space-y-2">
      <i class="fa-solid fa-spinner fa-spin text-2xl text-indigo-400"></i>
      <p class="text-xs font-black text-slate-300">Geminiがターゲット単語を組み込んだ${lengthType === "long" ? "標準長文" : "ミニ長文"}を執筆中...</p>
    </div>
  `;

  try {
    const data = await callGeminiBackend({
      mode: "passage",
      difficulty: homeAiDifficulty,
      words: aiPassageTargetWords.map((w) => ({ word: w.word, meaning: w.meaning })),
      length: lengthType,
    });

    const highlightedEn = highlightTargetWords(data.passageEn || "", aiPassageTargetWords);

    const safeSpeechText = (data.passageEn || "").replace(/\r?\n/g, " ").replace(/'/g, "\\'").replace(/"/g, "&quot;");

    const sentenceGuidesHtml =
      Array.isArray(data.sentenceGuides) && data.sentenceGuides.length > 0
        ? `
      <details class="rounded-2xl bg-[#181d2c] border border-indigo-500/30 p-3">
        <summary class="text-xs font-black text-indigo-300 cursor-pointer select-none">
          <i class="fa-solid fa-magnifying-glass-chart mr-1.5"></i>1文ごとの精読・スラッシュリーディング（タップで開閉）
        </summary>
        <div class="mt-2.5 space-y-2.5">
          ${data.sentenceGuides
            .map(
              (sg, idx) => `
            <div class="p-2.5 rounded-xl bg-[#0e121d] border border-slate-800 space-y-1">
              <div class="text-[10px] font-black text-indigo-400">第${idx + 1}文</div>
              <p class="text-xs font-bold text-white leading-relaxed">${sg.enSlash || ""}</p>
              <p class="text-[11px] font-bold text-amber-300/90 leading-relaxed"><i class="fa-solid fa-diagram-project mr-1 text-[10px]"></i>${sg.structure || ""}</p>
              <p class="text-[11px] font-bold text-slate-300 leading-relaxed">${sg.ja || ""}</p>
            </div>
          `,
            )
            .join("")}
        </div>
      </details>
    `
        : "";

    const keyExpressionsHtml =
      Array.isArray(data.keyExpressions) && data.keyExpressions.length > 0
        ? `
      <div class="p-3 rounded-2xl bg-[#181d2c] border border-slate-800 space-y-2">
        <div class="text-[10px] font-black text-sky-400"><i class="fa-solid fa-bookmark mr-1"></i>重要構文・表現ピックアップ</div>
        <div class="space-y-1.5">
          ${data.keyExpressions
            .map(
              (ke) => `
            <div class="p-2 rounded-xl bg-[#0e121d] border border-slate-800/80 space-y-0.5">
              <div class="flex flex-wrap items-baseline justify-between gap-1">
                <span class="text-xs font-black text-white">${ke.expr || ""}</span>
                <span class="text-[11px] font-bold text-emerald-400">${ke.meaning || ""}</span>
              </div>
              <p class="text-[11px] font-bold text-slate-400 leading-relaxed">${ke.note || ""}</p>
            </div>
          `,
            )
            .join("")}
        </div>
      </div>
    `
        : "";

    bodyEl.innerHTML = `
      <div class="p-3.5 rounded-2xl bg-[#181d2c] border border-slate-800 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <h4 class="font-black text-xs text-indigo-300">${data.title || "AI Reading Passage"}</h4>
          <button type="button" onclick="playSpeech('${safeSpeechText}')" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-black shrink-0 cursor-pointer">
            <i class="fa-solid fa-volume-high mr-1"></i>全文読み上げ
          </button>
        </div>
        <p class="text-xs sm:text-sm font-bold text-white leading-relaxed tracking-wide">${highlightedEn}</p>
      </div>

      ${sentenceGuidesHtml}

      ${keyExpressionsHtml}

      <details class="rounded-2xl bg-[#181d2c] border border-slate-800 p-3">
        <summary class="text-xs font-black text-emerald-400 cursor-pointer select-none">
          <i class="fa-solid fa-language mr-1.5"></i>日本語全訳を見る（タップで開閉）
        </summary>
        <p class="mt-2 text-xs font-bold text-slate-300 leading-relaxed">${data.passageJa}</p>
      </details>

      <div class="p-3 rounded-2xl bg-[#181d2c] border border-slate-800 space-y-1">
        <div class="text-[10px] font-black text-amber-400"><i class="fa-solid fa-graduation-cap mr-1"></i>文脈・構文ワンポイント</div>
        <p class="text-[11px] font-bold text-slate-300 leading-relaxed">${data.grammarPoint}</p>
      </div>
    `;
  } catch (e) {
    bodyEl.innerHTML = `<div class="p-4 rounded-2xl bg-rose-950/60 border border-rose-500/40 text-xs font-bold text-rose-300 text-center">${e.message}</div>`;
  }
}
function toggleResultQuickConfig() {
  document.getElementById("result-quick-config")?.classList.toggle("hidden");
}
function syncResultCount(val) {
  setAllQuestionCountDisplays(val);
}

// バックアップ保存・復元 ＆ SRS設定
function exportBackupJson() {
  const blob = new Blob([JSON.stringify(appState, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `target1900_backup_${getTodayDateKey()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function triggerImportBackup() {
  document.getElementById("backup-file-input")?.click();
}

function importBackupJson(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const imported = JSON.parse(e.target.result);
      if (imported && typeof imported === "object") {
        appState = { ...appState, ...imported };
        appState.wordStats = normalizeWordStats(appState.wordStats);
        saveState(true);
        updateDashboardUI();
        alert("バックアップデータを復元しました！");
      }
    } catch {
      alert("ファイルの読み込みに失敗しました。正しいJSONファイルを選択してください。");
    }
  };
  reader.readAsText(file);
}

function openSrsConfigModal() {
  const intervals = Array.isArray(appState.srsIntervals) && appState.srsIntervals.length > 0 ? appState.srsIntervals : [1, 3, 7, 14, 30];
  const input = document.getElementById("srs-custom-input");
  if (input) input.value = intervals.join(", ");
  document.getElementById("srs-config-modal")?.classList.remove("hidden");
}

function closeSrsConfigModal() {
  document.getElementById("srs-config-modal")?.classList.add("hidden");
}

function applySrsPreset(type) {
  const presets = {
    standard: [1, 3, 7, 14, 30],
    short: [1, 2, 4, 7, 14],
    long: [1, 4, 10, 25, 60],
  };
  const selected = presets[type] || presets.standard;
  const input = document.getElementById("srs-custom-input");
  if (input) input.value = selected.join(", ");
}

function saveSrsConfig() {
  const raw = document.getElementById("srs-custom-input")?.value || "";
  const parsed = raw
    .split(",")
    .map((s) => parseInt(s.trim(), 10))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 365);

  if (parsed.length === 0) {
    alert("1以上の半角数字をカンマ区切りで入力してください（例: 1, 3, 7, 14, 30）");
    return;
  }
  appState.srsIntervals = parsed;
  saveState(true);
  closeSrsConfigModal();
}

function openAboutModal() {
  document.getElementById("about-modal")?.classList.remove("hidden");
}

function closeAboutModal() {
  document.getElementById("about-modal")?.classList.add("hidden");
}

// 全単語辞書
function openReferenceModal() {
  document.getElementById("reference-modal")?.classList.remove("hidden");
  renderReferenceList();
}
function closeReferenceModal() {
  document.getElementById("reference-modal")?.classList.add("hidden");
}

function setRefStatusFilter(filter) {
  session.refFilter = filter;
  ["all", "weak", "unmastered", "bookmarked"].forEach((f) => {
    const btn = document.getElementById(`ref-filter-${f}`);
    if (!btn) return;
    btn.className = f === filter ? "px-2.5 py-1 rounded-lg bg-indigo-600 text-white cursor-pointer" : "px-2.5 py-1 rounded-lg bg-[#181d2c] text-slate-400 cursor-pointer";
  });
  renderReferenceList();
}

// ★ここから差し替え
let refFilteredCache = [];
let refRenderedCount = 0;

function renderReferenceList() {
  const container = document.getElementById("reference-list-container");
  const countLabel = document.getElementById("ref-count-label");
  const query = (document.getElementById("ref-search-input")?.value || "").trim().toLowerCase();
  if (!container) return;

  let list = getAllWords();
  if (session.refFilter === "weak") {
    list = list.filter((w) => {
      const st = appState.wordStats[w.no];
      return st && (st.wrong || 0) > 0 && !st.mastered;
    });
  } else if (session.refFilter === "unmastered") {
    list = list.filter((w) => !appState.wordStats[w.no]?.mastered);
  } else if (session.refFilter === "bookmarked") {
    list = list.filter((w) => !!appState.wordStats[w.no]?.bookmarked);
  }

  if (query) {
    list = list.filter((w) => String(w.no) === query || (w.word || "").toLowerCase().includes(query) || (w.meaning || "").includes(query));
  }

  refFilteredCache = list;
  refRenderedCount = 0;
  container.innerHTML = "";
  container.scrollTop = 0;

  if (countLabel) countLabel.textContent = `${list.length}語`;
  if (list.length === 0) {
    container.innerHTML = `<p class="text-xs text-slate-400 text-center py-8 font-bold">該当する単語が見つかりませんでした</p>`;
    return;
  }

  appendMoreReferenceItems(100);
  container.onscroll = () => {
    if (refRenderedCount < refFilteredCache.length && container.scrollTop + container.clientHeight >= container.scrollHeight - 200) {
      appendMoreReferenceItems(100);
    }
  };
}

function appendMoreReferenceItems(batchSize = 100) {
  const container = document.getElementById("reference-list-container");
  if (!container || refRenderedCount >= refFilteredCache.length) return;

  const nextSlice = refFilteredCache.slice(refRenderedCount, refRenderedCount + batchSize);
  refRenderedCount += nextSlice.length;

  const html = nextSlice
    .map((w) => {
      const st = peekWordStat(w.no);
      const star = st.bookmarked ? `<i class="fa-solid fa-star text-amber-400 text-[10px]"></i>` : "";
      return `
        <div onclick="openWordDetailModal(${w.no})" class="p-2.5 rounded-xl bg-[#181d2c] hover:bg-[#1f263b] border border-slate-800 flex items-center justify-between gap-2 cursor-pointer">
          <div class="min-w-0 text-left">
            <div class="flex items-center gap-1.5">
              <span class="text-[10px] font-black text-indigo-400">No.${w.no}</span>
              <span class="font-black text-xs text-white">${w.word}</span>
              ${star}
            </div>
            <div class="text-[11px] text-slate-400 truncate">${w.meaning}</div>
          </div>
          <button type="button" onclick="event.stopPropagation(); playSpeech('${(w.word || "").replace(/'/g, "\\'")}')" class="w-7 h-7 rounded-lg bg-[#121622] text-indigo-400 flex items-center justify-center shrink-0 cursor-pointer">
            <i class="fa-solid fa-volume-high text-[10px]"></i>
          </button>
        </div>
      `;
    })
    .join("");

  container.insertAdjacentHTML("beforeend", html);
}

function openWordDetailModal(no) {
  const word = getAllWords().find((w) => w.no === no);
  if (!word) return;
  const st = peekWordStat(no);
  const content = document.getElementById("word-detail-content");
  if (!content) return;

  const cachedAi = getLocalWordAiCache(word);
  const aiAreaHtml = cachedAi
    ? `<div id="modal-ai-explain-area" class="mt-3 text-left">${buildAiWordCardHtml(cachedAi, word)}</div>`
    : `<div id="modal-ai-explain-area" class="mt-3">
         <button type="button" onclick="triggerModalAiExplanation(${word.no})" class="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:brightness-110 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer">
           <i class="fa-solid fa-wand-magic-sparkles"></i><span>AIで例文・語源を深掘り解説</span>
         </button>
       </div>`;

  content.innerHTML = `
    <span class="px-2.5 py-0.5 rounded-full bg-indigo-950 text-indigo-300 text-xs font-black">No.${word.no} ・ ${word.pos || ""}</span>
    <h3 class="text-2xl font-black text-white mt-2">${word.word}</h3>
    <p class="text-xs text-slate-400 mb-3">${word.kana ? `[ ${word.kana} ]` : ""}</p>
    <div class="p-3 rounded-2xl bg-[#181d2c] font-black text-sm text-white mb-3">${word.meaning}</div>
    <p class="text-xs font-bold text-slate-400 mb-3">正解 ${st.correct || 0}回 / ミス ${st.wrong || 0}回</p>
    <div class="grid grid-cols-2 gap-2">
      <button type="button" onclick="playSpeech('${(word.word || "").replace(/'/g, "\\'")}')" class="py-2 rounded-xl bg-indigo-600 text-white font-black text-xs cursor-pointer">発音</button>
      <button type="button" onclick="toggleBookmarkInModal(${word.no})" class="py-2 rounded-xl bg-[#181d2c] text-amber-400 font-black text-xs cursor-pointer">${st.bookmarked ? "★解除" : "☆My単語帳"}</button>
    </div>
    ${aiAreaHtml}
  `;
  document.getElementById("word-detail-modal")?.classList.remove("hidden");
}

async function triggerModalAiExplanation(no) {
  const word = getAllWords().find((w) => w.no === no);
  const area = document.getElementById("modal-ai-explain-area");
  if (!word || !area) return;

  area.innerHTML = `<div class="p-3 rounded-xl bg-[#181d2c] border border-indigo-500/30 text-center text-xs font-bold text-indigo-300"><i class="fa-solid fa-spinner fa-spin mr-1.5"></i>Geminiが解説を生成中...</div>`;
  try {
    const data = await fetchWordAiExplanation(word);
    area.innerHTML = `<div class="text-left">${buildAiWordCardHtml(data, word)}</div>`;
  } catch (e) {
    area.innerHTML = `<div class="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs font-bold text-rose-300">${e.message}</div>`;
  }
}
// ★ここまで差し替え

function closeWordDetailModal() {
  document.getElementById("word-detail-modal")?.classList.add("hidden");
  if (flashcardSession.active && flashcardSession.paused) {
    const pauseOverlay = document.getElementById("fc-pause-overlay");
    const isOverlayHidden = !pauseOverlay || getComputedStyle(pauseOverlay).display === "none";
    if (isOverlayHidden) {
      flashcardSession.paused = false;
      if (!flashcardSession.isFlipped) {
        startFlashcardTimer(true);
      }
    }
  }
}

function toggleBookmarkInModal(no) {
  const st = getWordStat(no);
  st.bookmarked = !st.bookmarked;
  st.updatedAt = Date.now();
  saveState(true);
  openWordDetailModal(no);
  renderReferenceList();
}

// ★ 新・ランク＆クラス仕様モーダル
function renderRankRulesModal() {
  const listEl = document.getElementById("rank-rules-list");
  if (!listEl) return;
  const curRank = getRankDetails(appState.totalScore);

  const orderedTiers = [...RANK_TIERS].reverse();
  listEl.innerHTML = orderedTiers
    .map((tier) => {
      const isCurrentTier = tier.id === curRank.tierId;
      const cardBorder = isCurrentTier ? "border-indigo-500 bg-gradient-to-br from-indigo-950/60 via-[#171c2e] to-[#131726] shadow-lg shadow-indigo-500/15" : "border-slate-800/90 bg-[#161b29]";
      const currentBadge = isCurrentTier
        ? `<span class="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-black whitespace-nowrap shrink-0 shadow-sm">${curRank.classNum ? `現在 クラス${curRank.classNum}` : "現在到達中"}</span>`
        : "";
      const stepNote = tier.id === "mythic" ? "最高位" : tier.stepLabel;

      return `
        <div class="p-3.5 rounded-2xl border ${cardBorder} space-y-2 text-left transition">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 shrink-0">
              <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black whitespace-nowrap shrink-0 shadow-sm ${tier.pillCls}">
                <i class="fa-solid fa-crown text-[10px]"></i>
                <span>${tier.name}</span>
              </span>
              ${currentBadge}
            </div>
            <div class="text-right shrink-0">
              <div class="text-xs font-black text-white whitespace-nowrap tabular-nums">${tier.rangeText}</div>
              <div class="text-[10px] font-bold text-indigo-400 whitespace-nowrap">${stepNote}</div>
            </div>
          </div>
          <p class="text-[11px] font-bold text-slate-400 leading-relaxed">${tier.desc}</p>
        </div>
      `;
    })
    .join("");
}

function openScoreAttackModal() {
  const el = document.getElementById("sa-personal-best");
  if (el) el.textContent = `${(appState.saPersonalBest || 0).toLocaleString()} pt`;
  document.getElementById("score-attack-modal")?.classList.remove("hidden");
}
function closeScoreAttackModal() {
  document.getElementById("score-attack-modal")?.classList.add("hidden");
}
function openGuideModal() {
  document.getElementById("guide-modal")?.classList.remove("hidden");
}
function closeGuideModal() {
  document.getElementById("guide-modal")?.classList.add("hidden");
}
function openRankRulesModal() {
  renderRankRulesModal();
  document.getElementById("rank-rules-modal")?.classList.remove("hidden");
}
function closeRankRulesModal() {
  document.getElementById("rank-rules-modal")?.classList.add("hidden");
}

// 音声＆効果音
function playSpeech(customWord) {
  if (!appState.soundEnabled || typeof speechSynthesis === "undefined") return;
  const wordObj = session.questions[session.currentIndex];
  const text = customWord || (wordObj ? wordObj.word : "");
  if (!text) return;
  try {
    speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    utter.rate = 0.95;
    speechSynthesis.speak(utter);
  } catch {}
}

function playTone(isSuccess, isGodSpeed = false) {
  if (!appState.soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === "suspended") sharedAudioCtx.resume().catch(() => {});

    const now = sharedAudioCtx.currentTime;

    const triggerNote = (freq, startOffset, duration, type = "triangle", peakGain = 0.14) => {
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    if (isSuccess) {
      // C5〜C6 の Cメジャーペンタトニック（6音で上限固定）
      const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
      const stepIdx = Math.min(scale.length - 1, Math.max(0, session.combo - 1));
      const baseFreq = scale[stepIdx];
      const milestones = [3, 6, 11, 16, 21, 26, 31, 41, 50];
      const isMilestone = milestones.includes(session.combo) || (session.combo > 50 && session.combo % 10 === 0);

      if (isMilestone) {
        // 現在音域に応じてスケール準拠の上昇アルペジオを鳴らす（各音 gain 0.07〜0.10）
        const chord = baseFreq >= 1046.5
          ? [1046.5, 1318.51, 1567.98, 2093.0]
          : [523.25, 659.25, 783.99, 1046.5];
        triggerNote(chord[0], 0.0, 0.18, "sine", 0.09);
        triggerNote(chord[1], 0.04, 0.18, "sine", 0.085);
        triggerNote(chord[2], 0.08, 0.2, "triangle", 0.075);
        triggerNote(chord[3], 0.12, 0.3, "sine", 0.1);
      } else if (session.combo >= 20) {
        // 20コンボ以上：C6上限の3音＋オクターブ下の厚み
        triggerNote(523.25, 0.0, 0.2, "triangle", 0.06);
        triggerNote(1046.5, 0.0, 0.18, "sine", 0.085);
        triggerNote(1318.51, 0.035, 0.2, "sine", 0.075);
        triggerNote(1567.98, 0.07, 0.24, "triangle", 0.06);
      } else if (session.combo >= 10) {
        // 10〜19コンボ：C6上限の3音アルペジオ
        triggerNote(1046.5, 0.0, 0.16, "sine", 0.095);
        triggerNote(1318.51, 0.035, 0.18, "sine", 0.08);
        triggerNote(1567.98, 0.07, 0.22, "triangle", 0.065);
      } else if (session.combo >= 6) {
        // 6〜9コンボ：C6上限の完全五度2音
        triggerNote(1046.5, 0.0, 0.15, "sine", 0.11);
        triggerNote(1567.98, 0.04, 0.2, "triangle", 0.07);
      } else {
        // 1〜5コンボ：ペンタトニック準拠の2音構成
        triggerNote(baseFreq, 0.0, 0.15, "sine", 0.13);
        triggerNote(scale[Math.min(scale.length - 1, stepIdx + 2)], 0.045, 0.18, "triangle", 0.07);
      }

      if (isGodSpeed) {
        // 神速時はオクターブ上（上限C7）を軽く添える
        triggerNote(Math.min(2093.0, baseFreq * 2), 0.05, 0.22, "sine", 0.045);
      }
    } else {
      // 不正解時：落ち着いた低い2音（sawtooth廃止）
      triggerNote(196.0, 0.0, 0.14, "triangle", 0.09);
      triggerNote(146.83, 0.09, 0.22, "sine", 0.1);
    }
  } catch {}
}

// キーボードショートカット
function setupKeyboardShortcuts() {
  document.addEventListener("keydown", (e) => {
    if (!session.active || session.isPaused) return;

    // 解答済みの状態で Enter キーを押したら次の問題へ（日本語変換中のEnterは除外）
    if (e.key === "Enter" && !e.isComposing && session.answeredMap[session.currentIndex]) {
      if (session.type !== "score_attack") {
        e.preventDefault();
        nextQuestion();
      }
      return;
    }

    if (document.activeElement && ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) return;

    if (session.activeMode === "choice" && !session.answeredMap[session.currentIndex]) {
      const keyMap = { 1: 0, 2: 1, 3: 2, 4: 3 };
      if (e.key in keyMap) {
        const btns = document.querySelectorAll(".option-choice-btn");
        if (btns[keyMap[e.key]] && !btns[keyMap[e.key]].disabled) btns[keyMap[e.key]].click();
      }
    }
    if (e.code === "Space") {
      e.preventDefault();
      playSpeech();
    }
  });
}

// Firebase同期＆ランキング
function initFirebaseAuthListener() {
  if (!auth) return;
  auth.onAuthStateChanged(async (user) => {
    currentUser = user;
    updateAuthHeaderUI();
    if (user) {
      await pullFromFirestore();
      await syncToFirestore();
    }
  });
}

function updateAuthHeaderUI() {
  const label = document.getElementById("auth-header-label");
  const syncBadge = document.getElementById("sync-status-badge");
  const guestView = document.getElementById("auth-guest-view");
  const userView = document.getElementById("auth-user-view");
  const emailEl = document.getElementById("auth-user-email");

  if (currentUser) {
    const disp = appState.nickname || currentUser.displayName || (currentUser.email ? currentUser.email.split("@")[0] : "ログイン中");
    if (label) label.textContent = disp;
    if (syncBadge) syncBadge.innerHTML = `<i class="fa-solid fa-cloud"></i> クラウド同期中`;
    guestView?.classList.add("hidden");
    userView?.classList.remove("hidden");
    if (emailEl) emailEl.textContent = currentUser.email || "Google連携済み";
  } else {
    if (label) label.textContent = "ログイン";
    if (syncBadge) syncBadge.innerHTML = `<i class="fa-solid fa-hard-drive"></i> ローカル保存`;
    guestView?.classList.remove("hidden");
    userView?.classList.add("hidden");
  }
}

function openAuthModal() {
  updateAuthHeaderUI();
  document.getElementById("auth-error-msg")?.classList.add("hidden");
  document.getElementById("auth-modal")?.classList.remove("hidden");
}
function closeAuthModal() {
  document.getElementById("auth-modal")?.classList.add("hidden");
}

async function loginWithGoogle() {
  if (!auth) return;
  try {
    await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
    closeAuthModal();
  } catch (e) {
    const errEl = document.getElementById("auth-error-msg");
    if (errEl) {
      errEl.textContent = e.message;
      errEl.classList.remove("hidden");
    }
  }
}

async function submitEmailAuth(event) {
  event.preventDefault();
  if (!auth) return;
  const email = document.getElementById("auth-email")?.value.trim();
  const pw = document.getElementById("auth-password")?.value;
  try {
    if (window._authAction === "signup") await auth.createUserWithEmailAndPassword(email, pw);
    else await auth.signInWithEmailAndPassword(email, pw);
    closeAuthModal();
  } catch (e) {
    const errEl = document.getElementById("auth-error-msg");
    if (errEl) {
      errEl.textContent = e.message;
      errEl.classList.remove("hidden");
    }
  }
}

async function logoutFirebase() {
  clearTimeout(cloudSyncTimer);
  if (auth) await auth.signOut();
  localStorage.removeItem(STORAGE_KEY);
  appState.ownerUid = "";
  appState.totalScore = 0;
  appState.carriedCombo = 0;
  appState.weeklyScore = 0;
  appState.weeklyLearnedCount = 0;
  appState.totalLearnedCount = 0;
  appState.dailyCount = 0;
  appState.streakDays = 1;
  appState.saPersonalBest = 0;
  appState.nickname = "";
  appState.wordStats = {};
  appState.coveredMap = {};
  appState.coveredLapMap = {};
  appState.flashWeakMap = {};
  appState.flashCoveredMap = {};
  appState.flashCoveredLapMap = {};
  updateAuthHeaderUI();
  showStartScreen();
  closeAuthModal();
}

async function manualSyncNow() {
  if (!currentUser || !db) return;
  await pullFromFirestore();
  await syncToFirestore();
  const el = document.getElementById("auth-last-sync");
  if (el) el.textContent = `最終同期: ${new Date().toLocaleTimeString()}`;
}

async function pullFromFirestore() {
  if (!currentUser || !db) return;
  // 別アカウントのローカルデータが残っていた場合はリセットしてから読み込む
  if (appState.ownerUid && appState.ownerUid !== currentUser.uid) {
    localStorage.removeItem(STORAGE_KEY);
    appState.totalScore = 0;
    appState.weeklyScore = 0;
    appState.weeklyLearnedCount = 0;
    appState.totalLearnedCount = 0;
    appState.saPersonalBest = 0;
    appState.wordStats = {};
    appState.coveredMap = {};
    appState.coveredLapMap = {};
    appState.flashWeakMap = {};
    appState.flashCoveredMap = {};
    appState.flashCoveredLapMap = {};
  }
  appState.ownerUid = currentUser.uid;
  try {
    const doc = await db.collection("users").doc(currentUser.uid).get();
    if (!doc.exists) return;
    const d = doc.data();
    if (!d.seasonKey || d.seasonKey === appState.seasonKey) {
      appState.totalScore = Math.max(appState.totalScore, d.totalScore || 0);
    }
    if (d.weeklyKey === appState.weeklyKey) {
      appState.weeklyScore = Math.max(appState.weeklyScore || 0, d.weeklyScore || 0);
      appState.weeklyLearnedCount = Math.max(appState.weeklyLearnedCount || 0, d.weeklyLearnedCount || 0);
    }
    appState.totalLearnedCount = Math.max(appState.totalLearnedCount || 0, d.totalLearnedCount || 0);
    appState.saPersonalBest = Math.max(appState.saPersonalBest || 0, d.saPersonalBest || 0);
    if (!appState.nickname && d.nickname) appState.nickname = d.nickname;

    if (d.dailyKey === appState.dailyKey) {
      appState.dailyCount = Math.max(appState.dailyCount || 0, d.dailyCount || 0);
    }
    if (typeof d.dailyQuota === "number") appState.dailyQuota = d.dailyQuota;
    if (typeof d.streakDays === "number") appState.streakDays = Math.max(appState.streakDays || 1, d.streakDays);
    if (d.lastStudyDate && d.lastStudyDate > (appState.lastStudyDate || "")) {
      appState.lastStudyDate = d.lastStudyDate;
    }
    if (typeof d.darkMode === "boolean") appState.darkMode = d.darkMode;
    if (typeof d.soundEnabled === "boolean") appState.soundEnabled = d.soundEnabled;
    if (typeof d.showKana === "boolean") appState.showKana = d.showKana;
    if (typeof d.deviceViewMode === "string") appState.deviceViewMode = d.deviceViewMode;
    if (typeof d.statsDisplayMode === "string") appState.statsDisplayMode = d.statsDisplayMode;
    if (Array.isArray(d.srsIntervals) && d.srsIntervals.length > 0) appState.srsIntervals = d.srsIntervals;

    if (d.wordStats) {
      for (const [no, rSt] of Object.entries(d.wordStats)) {
        if (!rSt || typeof rSt !== "object") continue;
        const lExists = Object.prototype.hasOwnProperty.call(appState.wordStats, no) && appState.wordStats[no];
        const lSt = lExists ? appState.wordStats[no] : null;
        const lTs = Number(lSt?.updatedAt) || 0;
        const rTs = Number(rSt.updatedAt) || 0;

        if (!lSt) {
          const streak = Math.max(0, Math.floor(Number(rSt.streak) || 0));
          appState.wordStats[no] = {
            correct: Math.max(0, Math.floor(Number(rSt.correct) || 0)),
            wrong: Math.max(0, Math.floor(Number(rSt.wrong) || 0)),
            streak,
            mastered: streak >= 2 && Boolean(rSt.mastered),
            bookmarked: Boolean(rSt.bookmarked),
            lastMistakeAt: Number(rSt.lastMistakeAt) || 0,
            nextReviewAt: Number(rSt.nextReviewAt) || 0,
            updatedAt: rTs,
          };
        } else if (rTs > lTs) {
          const streak = Math.max(0, Math.floor(Number(rSt.streak) || 0));
          lSt.correct = Math.max(0, Math.floor(Number(rSt.correct) || 0));
          lSt.wrong = Math.max(0, Math.floor(Number(rSt.wrong) || 0));
          lSt.streak = streak;
          lSt.mastered = streak >= 2 && Boolean(rSt.mastered);
          lSt.bookmarked = Boolean(rSt.bookmarked);
          lSt.lastMistakeAt = Number(rSt.lastMistakeAt) || 0;
          lSt.nextReviewAt = Number(rSt.nextReviewAt) || 0;
          lSt.updatedAt = rTs;
        }
        // lTs >= rTs の場合はローカルの新しい状態を維持する（旧データ巻き戻り防止）
      }
    }
    if (d.flashWeakMap && typeof d.flashWeakMap === "object") {
      if (!appState.flashWeakMap) appState.flashWeakMap = {};
      for (const [no, rData] of Object.entries(d.flashWeakMap)) {
        if (!rData) continue;
        const lData = appState.flashWeakMap[no];
        if (!lData) {
          appState.flashWeakMap[no] = {
            streak: rData.streak || 0,
            wrongCount: rData.wrongCount || 0,
            lastMistakeAt: rData.lastMistakeAt || 0,
          };
        } else {
          lData.wrongCount = Math.max(lData.wrongCount || 0, rData.wrongCount || 0);
          lData.lastMistakeAt = Math.max(lData.lastMistakeAt || 0, rData.lastMistakeAt || 0);
          lData.streak = Math.max(lData.streak || 0, rData.streak || 0);
        }
      }
    }
    if (d.coveredMap && typeof d.coveredMap === "object") {
      if (!appState.coveredMap) appState.coveredMap = {};
      for (const [rangeKey, arr] of Object.entries(d.coveredMap)) {
        if (!Array.isArray(arr)) continue;
        const existing = appState.coveredMap[rangeKey] || [];
        appState.coveredMap[rangeKey] = Array.from(new Set([...existing, ...arr]));
      }
    }
    if (d.coveredLapMap && typeof d.coveredLapMap === "object") {
      if (!appState.coveredLapMap) appState.coveredLapMap = {};
      for (const [rangeKey, lap] of Object.entries(d.coveredLapMap)) {
        if (typeof lap !== "number") continue;
        appState.coveredLapMap[rangeKey] = Math.max(appState.coveredLapMap[rangeKey] || 1, lap);
      }
    }
    if (d.flashCoveredMap && typeof d.flashCoveredMap === "object") {
      if (!appState.flashCoveredMap) appState.flashCoveredMap = {};
      for (const [rangeKey, arr] of Object.entries(d.flashCoveredMap)) {
        if (!Array.isArray(arr)) continue;
        const existing = appState.flashCoveredMap[rangeKey] || [];
        appState.flashCoveredMap[rangeKey] = Array.from(new Set([...existing, ...arr]));
      }
    }
    if (d.flashCoveredLapMap && typeof d.flashCoveredLapMap === "object") {
      if (!appState.flashCoveredLapMap) appState.flashCoveredLapMap = {};
      for (const [rangeKey, lap] of Object.entries(d.flashCoveredLapMap)) {
        if (typeof lap !== "number") continue;
        appState.flashCoveredLapMap[rangeKey] = Math.max(appState.flashCoveredLapMap[rangeKey] || 1, lap);
      }
    }
    appState.totalLearnedCount = Math.max(appState.totalLearnedCount || 0, computeTotalAnswersFromStats(appState.wordStats));
    saveState(false);
    updateDashboardUI();
    updateAuthHeaderUI();
    syncToFirestore().catch((e) => console.error("自動移行同期エラー:", e));
  } catch {}
}

async function syncToFirestore() {
  if (!currentUser || !db) return;
  const nick = appState.nickname || currentUser.displayName || (currentUser.email ? currentUser.email.split("@")[0] : "学習者");
  const rank = getRankDetails(appState.totalScore);
  const totalWords = Math.max(appState.totalLearnedCount || 0, computeTotalAnswersFromStats(appState.wordStats));
  appState.totalLearnedCount = totalWords;
  const publicRankingData = {
    uid: currentUser.uid,
    nickname: nick,
    rankName: rank.fullName,
    totalScore: appState.totalScore,
    seasonKey: appState.seasonKey,
    weeklyKey: appState.weeklyKey,
    weeklyScore: appState.weeklyScore || 0,
    weeklyLearnedCount: appState.weeklyLearnedCount || 0,
    totalLearnedCount: totalWords,
    saPersonalBest: appState.saPersonalBest || 0,
    lastLoginAt: Date.now(),
    updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
  };

  await Promise.all([
    db
      .collection("users")
      .doc(currentUser.uid)
      .set(
        {
          ...publicRankingData,
          dailyKey: appState.dailyKey || "",
          dailyCount: appState.dailyCount || 0,
          dailyQuota: appState.dailyQuota || 30,
          streakDays: appState.streakDays || 1,
          lastStudyDate: appState.lastStudyDate || "",
          darkMode: appState.darkMode !== false,
          soundEnabled: appState.soundEnabled !== false,
          showKana: !!appState.showKana,
          deviceViewMode: appState.deviceViewMode || "auto",
          statsDisplayMode: appState.statsDisplayMode || "mastery",
          srsIntervals: Array.isArray(appState.srsIntervals) ? appState.srsIntervals : [1, 3, 7, 14, 30],
          wordStats: appState.wordStats,
          coveredMap: appState.coveredMap || {},
          coveredLapMap: appState.coveredLapMap || {},
          flashWeakMap: appState.flashWeakMap || {},
          flashCoveredMap: appState.flashCoveredMap || {},
          flashCoveredLapMap: appState.flashCoveredLapMap || {},
        },
        { merge: true },
      ),
    db.collection("leaderboard").doc(currentUser.uid).set(publicRankingData, { merge: true }),
  ]);
}

function formatLastLogin(lastLoginAt, updatedAt) {
  let ts = typeof lastLoginAt === "number" && lastLoginAt > 0 ? lastLoginAt : 0;
  if (!ts && updatedAt) {
    if (typeof updatedAt.toMillis === "function") ts = updatedAt.toMillis();
    else if (typeof updatedAt.seconds === "number") ts = updatedAt.seconds * 1000;
  }
  if (!ts) return { text: "記録なし", isRecent: false };

  const diffMs = Math.max(0, Date.now() - ts);
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return { text: "たった今", isRecent: true };
  if (diffMin < 15) return { text: `${diffMin}分前`, isRecent: true };
  if (diffMin < 60) return { text: `${diffMin}分前`, isRecent: false };

  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return { text: `${diffHour}時間前`, isRecent: false };

  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return { text: `${diffDay}日前`, isRecent: false };

  const d = new Date(ts);
  return {
    text: `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
    isRecent: false,
  };
}

function openScoreAttackRanking() {
  openRankingModal();
  switchRankingTab("score_attack");
}

function openRankingModal() {
  document.getElementById("ranking-modal")?.classList.remove("hidden");
  if (!currentUser) {
    document.getElementById("ranking-guest-notice")?.classList.remove("hidden");
    document.getElementById("ranking-member-area")?.classList.add("hidden");
  } else {
    document.getElementById("ranking-guest-notice")?.classList.add("hidden");
    document.getElementById("ranking-member-area")?.classList.remove("hidden");
    const nickInput = document.getElementById("ranking-nickname-input");
    if (nickInput) nickInput.value = appState.nickname || currentUser.displayName || "";
    loadLeaderboard();
  }
}

function closeRankingModal() {
  document.getElementById("ranking-modal")?.classList.add("hidden");
}

function switchRankingTab(tab) {
  session.currentRankingTab = tab;
  ["all", "weekly", "score_attack"].forEach((t) => {
    const btn = document.getElementById(`rank-tab-${t}`);
    if (!btn) return;
    btn.className = t === tab ? "py-1.5 rounded-lg bg-indigo-600 text-white shadow-sm transition cursor-pointer" : "py-1.5 rounded-lg text-slate-400 hover:text-white transition cursor-pointer";
  });
  loadLeaderboard();
}

async function saveRankingNickname(event) {
  event.preventDefault();
  const val = (document.getElementById("ranking-nickname-input")?.value || "").trim().slice(0, 12);
  if (!val) return;
  appState.nickname = val;
  saveState(false);
  updateAuthHeaderUI();
  await syncToFirestore();
  await loadLeaderboard();
}

async function loadLeaderboard() {
  const listEl = document.getElementById("leaderboard-list");
  const countLabel = document.getElementById("ranking-count-label");
  if (!listEl || !db) return;

  listEl.innerHTML = `<p class="text-xs text-slate-400 text-center py-8 font-bold"><i class="fa-solid fa-spinner fa-spin mr-1.5"></i>ランキングを読み込み中...</p>`;
  try {
    // 新leaderboardと旧usersの両方を並列取得し、未移行ユーザーも自動で補完する
    const [lbSnap, userSnap] = await Promise.all([
      db.collection("leaderboard").limit(100).get(),
      db
        .collection("users")
        .limit(100)
        .get()
        .catch(() => ({ forEach: () => {} })),
    ]);

    const mergedMap = new Map();
    userSnap.forEach((doc) => mergedMap.set(doc.id, doc.data()));
    lbSnap.forEach((doc) => mergedMap.set(doc.id, doc.data()));

    const curSeason = getSeasonInfo().seasonKey;
    const curWeek = getMondayWeekKey();
    const rows = [];

    mergedMap.forEach((d, docId) => {
      const seasonScore = !d.seasonKey || d.seasonKey === curSeason ? d.totalScore || 0 : 0;
      const weeklyScore = d.weeklyKey === curWeek ? d.weeklyScore || 0 : 0;
      const weeklyWords = d.weeklyKey === curWeek ? d.weeklyLearnedCount || 0 : 0;
      const statsWords = typeof computeTotalAnswersFromStats === "function" ? computeTotalAnswersFromStats(d.wordStats) : 0;
      const totalWords = Math.max(d.totalLearnedCount || 0, statsWords);
      const dynamicRank = getRankDetails(seasonScore).fullName;
      let metric = 0;
      if (session.currentRankingTab === "all") metric = seasonScore;
      else if (session.currentRankingTab === "weekly") metric = weeklyScore;
      else metric = d.saPersonalBest || 0;

      rows.push({
        uid: d.uid || docId,
        nickname: d.nickname || "名無し",
        rankName: dynamicRank,
        metric,
        seasonScore,
        weeklyWords,
        totalWords,
        lastLogin: formatLastLogin(d.lastLoginAt, d.updatedAt),
      });
    });

    rows.sort((a, b) => b.metric - a.metric);
    if (countLabel) {
      countLabel.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>参加: ${rows.length} 名`;
    }

    listEl.innerHTML = rows
      .map((r, idx) => {
        const isMe = currentUser && r.uid === currentUser.uid;
        const pillCls = getTierPillClassByRankName(r.rankName);

        let cardStyle = "bg-[#161b29] border-slate-800/90";
        let rankBadgeHtml = `<span class="w-7 h-7 rounded-xl bg-[#1f263a] text-slate-300 font-black text-xs flex items-center justify-center shrink-0">${idx + 1}</span>`;

        if (idx === 0) {
          cardStyle = "bg-gradient-to-r from-amber-500/15 via-[#181d2e] to-[#161b29] border-amber-400/60 shadow-md shadow-amber-500/10";
          rankBadgeHtml = `<span class="w-7 h-7 rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 font-black text-xs flex items-center justify-center shrink-0 shadow">1</span>`;
        } else if (idx === 1) {
          cardStyle = "bg-gradient-to-r from-slate-300/10 via-[#181d2e] to-[#161b29] border-slate-400/50";
          rankBadgeHtml = `<span class="w-7 h-7 rounded-xl bg-gradient-to-br from-slate-200 to-slate-400 text-slate-900 font-black text-xs flex items-center justify-center shrink-0 shadow">2</span>`;
        } else if (idx === 2) {
          cardStyle = "bg-gradient-to-r from-orange-500/10 via-[#181d2e] to-[#161b29] border-orange-400/50";
          rankBadgeHtml = `<span class="w-7 h-7 rounded-xl bg-gradient-to-br from-orange-300 to-amber-600 text-slate-950 font-black text-xs flex items-center justify-center shrink-0 shadow">3</span>`;
        }

        if (isMe) {
          cardStyle += " ring-2 ring-indigo-500/80";
        }

        const meTag = isMe ? `<span class="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[9px] font-black whitespace-nowrap shrink-0">YOU</span>` : "";

        const loginDot = r.lastLogin.isRecent
          ? `<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>`
          : `<i class="fa-regular fa-clock text-[9px] text-slate-500 shrink-0"></i>`;

        const subScoreText = session.currentRankingTab !== "all" ? `<div class="text-[10px] font-bold text-slate-400 tabular-nums">累計 ${r.seasonScore.toLocaleString()} pt</div>` : "";

        return `
          <div class="p-3 rounded-2xl border ${cardStyle} space-y-2 transition">
            <!-- 上段：順位 ＋ ニックネーム ＋ ランク ＋ ポイント -->
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2.5 min-w-0">
                ${rankBadgeHtml}
                <div class="min-w-0 text-left space-y-1">
                  <div class="flex items-center gap-1.5">
                    <span class="font-black text-sm text-white truncate">${escapeHtml(r.nickname)}</span>
                    ${meTag}
                  </div>
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black whitespace-nowrap ${pillCls}">
                      <i class="fa-solid fa-crown text-[8px]"></i>
                      <span>${r.rankName}</span>
                    </span>
                  </div>
                </div>
              </div>

              <div class="text-right shrink-0">
                <div class="font-black text-base text-indigo-400 tabular-nums leading-tight">
                  ${r.metric.toLocaleString()} <span class="text-[10px] font-extrabold">pt</span>
                </div>
                ${subScoreText}
              </div>
            </div>

            <!-- 下段：最終ログイン時間 ＆ 総合・週間単語数 -->
            <div class="pt-1.5 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[10px] font-bold text-slate-400">
              <div class="flex items-center gap-1.5">
                ${loginDot}
                <span>最終: <strong class="${r.lastLogin.isRecent ? "text-emerald-400" : "text-slate-300"}">${r.lastLogin.text}</strong></span>
              </div>
              <div class="flex items-center gap-2.5 tabular-nums">
                <span>総合: <strong class="text-slate-200">${r.totalWords.toLocaleString()}語</strong></span>
                <span class="text-slate-600">|</span>
                <span>今週: <strong class="text-sky-400">${r.weeklyWords.toLocaleString()}語</strong></span>
              </div>
            </div>
          </div>
        `;
      })
      .join("");
  } catch (e) {
    console.error("ランキング取得エラー:", e);
    listEl.innerHTML = `<p class="text-xs text-rose-400 text-center py-6">ランキング取得失敗<br><span class="text-[10px] opacity-80">${e.code || e.message}</span></p>`;
  }
}
function getFcTimerDurationSec() {
  const val = parseInt(localStorage.getItem("fc_timer_duration_sec"), 10);
  if (isNaN(val)) return 3;
  return val;
}

function getFcTimerDurationMs() {
  const sec = getFcTimerDurationSec();
  return sec === 0 ? 0 : sec * 1000;
}

function updateFcTimerVisibility() {
  const container = document.getElementById("fc-timer-setting-container");
  if (container) {
    if (quizConfig.mode === "flashcard") {
      container.classList.remove("hidden");
    } else {
      container.classList.add("hidden");
    }
  }
}

window.onFcTimerSelectChange = function (val) {
  localStorage.setItem("fc_timer_duration_sec", val);
};

function renderCurrentFlashcard() {
  clearFlashcardTimer();
  const q = flashcardSession.questions[flashcardSession.currentIndex];
  if (!q) {
    alert("フラッシュカードが完了しました！お疲れ様でした。");
    quitFlashcardSession();
    return;
  }

  flashcardSession.isFlipped = false;
  flashcardSession.remainingMs = getFcTimerDurationMs();
  flashcardSession.paused = false;

  const progressEl = document.getElementById("fc-progress-text");
  if (progressEl) {
    if (flashcardSession.order === "cover_all") {
      const rangeKey = `${flashcardSession.rangeStart}-${flashcardSession.rangeEnd}`;
      const lap = (appState.flashCoveredLapMap && appState.flashCoveredLapMap[rangeKey]) || 1;
      progressEl.textContent = `${flashcardSession.currentIndex + 1} / ${flashcardSession.questions.length} (${lap}周目)`;
    } else {
      progressEl.textContent = `${flashcardSession.currentIndex + 1} / ${flashcardSession.questions.length}`;
    }
  }
  updateLiveCoverageBadge("flashcard");

  const noEl = document.getElementById("fc-word-no");
  if (noEl) noEl.textContent = `No. ${q.no}`;

  const posEl = document.getElementById("fc-pos-badge");
  if (posEl) posEl.textContent = q.pos || "名詞";

  const wordEl = document.getElementById("fc-word-text");
  if (wordEl) wordEl.textContent = q.word;

  const kanaEl = document.getElementById("fc-kana-text");
  if (kanaEl) {
    kanaEl.textContent = q.kana || "";
    kanaEl.style.display = appState.showKana && q.kana ? "block" : "none";
  }

  const meaningEl = document.getElementById("fc-meaning-text");
  if (meaningEl) meaningEl.textContent = q.meaning;

  const frontEl = document.getElementById("fc-front-content");
  const backEl = document.getElementById("fc-back-content");
  const actionBtns = document.getElementById("fc-action-buttons");

  if (frontEl) frontEl.classList.remove("hidden");
  if (backEl) backEl.classList.add("hidden");
  if (actionBtns) actionBtns.classList.add("hidden");

  const autoSpeech = document.getElementById("auto-speech-toggle")?.checked ?? true;
  if (autoSpeech && typeof playSpeech === "function") {
    playSpeech(q.word);
  }

  startFlashcardTimer();
}

function startFlashcardTimer(isResume = false) {
  clearFlashcardTimer();
  const durationSec = getFcTimerDurationSec();
  const badgeEl = document.getElementById("fc-timer-badge");
  const timerBar = document.getElementById("fc-timer-bar");

  const modeBadge = document.getElementById("fc-mode-badge");
  if (modeBadge) {
    modeBadge.textContent = flashcardSession.source === "custom_review" ? "苦手特訓フラッシュ" : "フラッシュカード";
  }

  if (flashcardSession.unlimitedTimer || durationSec === 0) {
    if (badgeEl) badgeEl.textContent = "無制限";
    if (timerBar) timerBar.style.width = "100%";
    return;
  }

  const totalMs = durationSec * 1000;
  const remainingMs = isResume ? Math.max(0, Math.min(totalMs, flashcardSession.remainingMs)) : totalMs;
  flashcardSession.remainingMs = remainingMs;
  flashcardSession.timerStartTimestamp = Date.now() - (totalMs - remainingMs);

  if (badgeEl) badgeEl.textContent = `${durationSec}秒`;
  if (timerBar) timerBar.style.width = `${totalMs > 0 ? (remainingMs / totalMs) * 100 : 100}%`;

  flashcardSession.timerInterval = setInterval(() => {
    if (flashcardSession.paused || flashcardSession.isFlipped) return;

    const elapsed = Date.now() - flashcardSession.timerStartTimestamp;
    const currentRemaining = Math.max(0, totalMs - elapsed);
    flashcardSession.remainingMs = currentRemaining;

    const pct = totalMs > 0 ? (currentRemaining / totalMs) * 100 : 100;
    if (timerBar) timerBar.style.width = `${pct}%`;

    if (currentRemaining <= 0) {
      clearFlashcardTimer();
      flipFlashcard();
    }
  }, 50);
}

function flipFlashcard() {
  if (!flashcardSession.active || flashcardSession.isFlipped || flashcardSession.paused) return;
  clearFlashcardTimer();
  flashcardSession.isFlipped = true;

  const frontEl = document.getElementById("fc-front-content");
  const backEl = document.getElementById("fc-back-content");
  const actionBtns = document.getElementById("fc-action-buttons");
  const timerBar = document.getElementById("fc-timer-bar");

  if (frontEl) frontEl.classList.add("hidden");
  if (backEl) backEl.classList.remove("hidden");
  if (actionBtns) actionBtns.classList.remove("hidden");
  if (timerBar) timerBar.style.width = "0%";
}

function toggleFlashcardPause() {
  if (!flashcardSession.active) return;
  const overlay = document.getElementById("fc-pause-overlay");
  if (!flashcardSession.paused) {
    flashcardSession.paused = true;
    clearFlashcardTimer();
    if (overlay) overlay.style.display = "flex";
  } else {
    flashcardSession.paused = false;
    if (overlay) overlay.style.display = "none";
    if (!flashcardSession.isFlipped) {
      startFlashcardTimer(true);
    }
  }
}

function forceFlashcardQuit(dest) {
  const prevSource = flashcardSession.source || "normal";
  clearFlashcardTimer();
  flashcardSession.active = false;
  flashcardSession.paused = false;
  const overlay = document.getElementById("fc-pause-overlay");
  if (overlay) overlay.style.display = "none";

  document.getElementById("flashcard-screen")?.classList.add("hidden");

  if (dest === "config") {
    if (prevSource === "custom_review") {
      openReviewConfigScreen();
    } else {
      document.getElementById("dashboard-screen")?.classList.remove("hidden");
      openConfigScreen(true);
    }
  } else {
    showStartScreen();
  }
}

function playFlashcardSpeech() {
  const q = flashcardSession.questions[flashcardSession.currentIndex];
  if (q && typeof playSpeech === "function") {
    playSpeech(q.word);
  }
}

function openFlashcardAiExplanation() {
  const q = flashcardSession.questions[flashcardSession.currentIndex];
  if (!q) return;
  flashcardSession.paused = true;
  clearFlashcardTimer();
  if (typeof openWordDetailModal === "function") {
    openWordDetailModal(q.no);
  }
}

function answerFlashcard(isCorrect) {
  if (!flashcardSession.active) return;
  const q = flashcardSession.questions[flashcardSession.currentIndex];
  if (!q) return;

  if (!appState.flashWeakMap) appState.flashWeakMap = {};
  const isCustomReviewFc = flashcardSession.source === "custom_review";
  const st = isCustomReviewFc ? getWordStat(q.no) : null;

  if (isCorrect) {
    flashcardSession.correctCount = (flashcardSession.correctCount || 0) + 1;
    if (appState.flashWeakMap[q.no]) {
      appState.flashWeakMap[q.no].streak = (appState.flashWeakMap[q.no].streak || 0) + 1;
      if (appState.flashWeakMap[q.no].streak >= 2) {
        delete appState.flashWeakMap[q.no];
      }
    }
    if (st) {
      st.correct = (st.correct || 0) + 1;
      st.streak = (st.streak || 0) + 1;
      if (st.streak >= 2) st.mastered = true;
      const intervals = appState.srsIntervals || [1, 3, 7, 14, 30];
      const stepDays = intervals[Math.min(intervals.length - 1, Math.max(0, st.streak - 1))] || 1;
      st.nextReviewAt = Date.now() + stepDays * DAY_MS;
      st.updatedAt = Date.now();
    }
  } else {
    const prev = appState.flashWeakMap[q.no];
    appState.flashWeakMap[q.no] = {
      streak: 0,
      wrongCount: (prev?.wrongCount || 0) + 1,
      lastMistakeAt: Date.now(),
    };
    if (st) {
      st.wrong = (st.wrong || 0) + 1;
      st.streak = 0;
      st.mastered = false;
      st.lastMistakeAt = Date.now();
      st.nextReviewAt = Date.now();
      st.updatedAt = Date.now();
    }
    if (!flashcardSession.mistakes) flashcardSession.mistakes = [];
    if (!flashcardSession.mistakes.some((m) => m.no === q.no)) {
      flashcardSession.mistakes.push(q);
    }
  }

  if (isCorrect && flashcardSession.order === "cover_all") {
    if (!appState.flashCoveredMap) appState.flashCoveredMap = {};
    const rangeKey = `${flashcardSession.rangeStart}-${flashcardSession.rangeEnd}`;
    if (!appState.flashCoveredMap[rangeKey]) appState.flashCoveredMap[rangeKey] = [];
    if (!appState.flashCoveredMap[rangeKey].includes(q.no)) {
      appState.flashCoveredMap[rangeKey].push(q.no);
    }
    updateLiveCoverageBadge("flashcard");
  }

  recordDailyProgress();
  appState.weeklyLearnedCount = (appState.weeklyLearnedCount || 0) + 1;
  appState.totalLearnedCount = (appState.totalLearnedCount || 0) + 1;

  saveState(true);

  flashcardSession.currentIndex++;
  if (flashcardSession.currentIndex >= flashcardSession.questions.length) {
    finishFlashcardSession();
    return;
  }
  renderCurrentFlashcard();
}

function finishFlashcardSession() {
  clearFlashcardTimer();
  const finishedSource = flashcardSession.source || "normal";
  window.lastFlashcardSource = finishedSource;
  flashcardSession.active = false;
  hideAllScreens();
  window.resultScreenMode = "flashcard";
  document.getElementById("result-screen")?.classList.remove("hidden");

  const total = flashcardSession.questions.length;
  const correct = flashcardSession.correctCount || 0;
  const rate = total > 0 ? Math.round((correct / total) * 100) : 0;

  const finalScoreEl = document.getElementById("final-score");
  const rangeInfoEl = document.getElementById("result-range-info");
  const commentEl = document.getElementById("result-comment");
  if (finalScoreEl) finalScoreEl.textContent = `${correct} / ${total}`;
  if (rangeInfoEl) rangeInfoEl.textContent = `フラッシュカード完了（ポイント加算対象外・正答率 ${rate}%）`;
  if (commentEl) {
    commentEl.textContent = rate === 100 ? "パーフェクト！すべて「覚えた」を達成しました！" : "お疲れ様でした！「まだ」の単語を復習して定着させましょう。";
  }

  document.getElementById("result-combo-badge")?.classList.add("hidden");
  document.getElementById("result-ai-passage-btn")?.classList.add("hidden");

  const reviewBtn = document.getElementById("result-review-btn");
  const reviewBtnText = document.getElementById("result-review-btn-text");
  if (reviewBtn) {
    if (flashcardSession.mistakes && flashcardSession.mistakes.length > 0) {
      reviewBtn.classList.remove("hidden");
    } else {
      reviewBtn.classList.add("hidden");
    }
  }
  if (reviewBtnText) reviewBtnText.textContent = "今回「まだ」にした単語だけすぐ復習";

  const retryBtnText = document.getElementById("result-retry-btn-text");
  if (retryBtnText) retryBtnText.textContent = "この設定でもう1セット挑戦！";

  const quickToggleText = document.getElementById("result-quick-config-toggle-text");
  const quickToggleBtn = document.getElementById("result-quick-config-toggle");
  const isCustomReviewFc = finishedSource === "custom_review";
  if (quickToggleText) quickToggleText.textContent = "出題数・範囲・出題順を変更";
  if (quickToggleBtn) quickToggleBtn.classList.toggle("hidden", isCustomReviewFc);

  document.getElementById("direction-select-result")?.classList.add("hidden");
  document.getElementById("result-diff-container")?.classList.add("hidden");
  document.getElementById("result-fc-config")?.classList.toggle("hidden", isCustomReviewFc);

  const startInput = document.getElementById("result-fc-range-start");
  const endInput = document.getElementById("result-fc-range-end");
  if (startInput) startInput.value = flashcardSession.rangeStart || quizConfig.rangeStart || 1;
  if (endInput) endInput.value = flashcardSession.rangeEnd || quizConfig.rangeEnd || getMaxWordNo();

  const currentOrder = flashcardSession.order === "weak_pool" ? "weak_pool" : flashcardSession.order === "cover_all" ? "cover_all" : "random";
  setResultFlashcardOrder(currentOrder);

  if (flashcardSession.order === "cover_all") {
    setTimeout(() => {
      checkAndPromptCoverageComplete("flashcard", flashcardSession.rangeStart, flashcardSession.rangeEnd);
    }, 150);
  }
}

function setResultFlashcardOrder(order) {
  window.resultFcOrder = order;
  const randomBtn = document.getElementById("result-fc-order-random");
  const coverBtn = document.getElementById("result-fc-order-cover");
  const inactiveCls = "py-1.5 rounded-xl bg-[#121622] border border-slate-700 text-slate-300 font-bold text-xs cursor-pointer";
  const activeCls = "py-1.5 rounded-xl bg-indigo-600 text-white font-black text-xs cursor-pointer";
  if (randomBtn && coverBtn) {
    if (order === "cover_all") {
      randomBtn.className = inactiveCls;
      coverBtn.className = activeCls;
    } else {
      randomBtn.className = activeCls;
      coverBtn.className = inactiveCls;
    }
  }
}

function startFlashcardSessionReview() {
  if (!flashcardSession.mistakes || flashcardSession.mistakes.length === 0) return;
  clearFlashcardTimer();
  const questions = shuffleArray([...flashcardSession.mistakes]);
  flashcardSession = {
    active: true,
    questions: questions,
    currentIndex: 0,
    isFlipped: false,
    paused: false,
    remainingMs: 3000,
    timerInterval: null,
    timerStartTimestamp: 0,
    order: "session_review",
    rangeStart: flashcardSession.rangeStart || 1,
    rangeEnd: flashcardSession.rangeEnd || getMaxWordNo(),
    count: questions.length,
    mistakes: [],
    correctCount: 0,
    source: flashcardSession.source || "normal",
    unlimitedTimer: !!flashcardSession.unlimitedTimer,
  };
  hideAllScreens();
  document.getElementById("flashcard-screen")?.classList.remove("hidden");
  renderCurrentFlashcard();
}

function handleResultReviewClick() {
  if (window.resultScreenMode === "flashcard") {
    startFlashcardSessionReview();
  } else {
    startQuiz("session_review");
  }
}

function handleResultRetryClick() {
  if (window.resultScreenMode === "flashcard") {
    if (window.lastFlashcardSource === "custom_review") {
      startCustomReviewQuiz();
      return;
    }
    const { start: startVal, end: endVal } = getNormalizedRange("result-fc-range-start", "result-fc-range-end");
    const resStartEl = document.getElementById("result-fc-range-start");
    const resEndEl = document.getElementById("result-fc-range-end");
    if (resStartEl) resStartEl.value = startVal;
    if (resEndEl) resEndEl.value = endVal;
    const rsEl = document.getElementById("range-start");
    const reEl = document.getElementById("range-end");
    if (rsEl) rsEl.value = startVal;
    if (reEl) reEl.value = endVal;
    quizConfig.rangeStart = startVal;
    quizConfig.rangeEnd = endVal;
    if (window.resultFcOrder) {
      quizConfig.order = window.resultFcOrder;
    }
    appState.savedQuizConfig = {
      ...(appState.savedQuizConfig || {}),
      rangeStart: quizConfig.rangeStart,
      rangeEnd: quizConfig.rangeEnd,
      order: quizConfig.order,
      count: quizConfig.count,
    };
    saveState(false);
    startFlashcardSession();
  } else {
    appState.savedQuizConfig = {
      ...(appState.savedQuizConfig || {}),
      rangeStart: quizConfig.rangeStart,
      rangeEnd: quizConfig.rangeEnd,
      order: quizConfig.order,
      count: quizConfig.count,
    };
    saveState(false);
    if (window.lastQuizType === "custom_review") startCustomReviewQuiz();
    else if (window.lastQuizType === "srs_review") startSrsReviewQuiz();
    else if (window.lastQuizType === "bookmark_review") startBookmarkQuiz();
    else if (window.lastQuizType === "score_attack") startScoreAttackMode();
    else startQuiz("normal");
  }
}

function handleResultConfigClick() {
  if (window.resultScreenMode === "flashcard") {
    if (window.lastFlashcardSource === "custom_review") openReviewConfigScreen();
    else openFlashcardConfigFromHome();
  } else if (window.lastQuizType === "custom_review") {
    openReviewConfigScreen();
  } else if (window.lastQuizType === "srs_review" || window.lastQuizType === "bookmark_review" || window.lastQuizType === "score_attack") {
    showStartScreen();
  } else {
    openConfigScreen();
  }
}

document.addEventListener("keydown", (e) => {
  const fcScreen = document.getElementById("flashcard-screen");
  if (!fcScreen || fcScreen.classList.contains("hidden") || !flashcardSession.active) return;
  if (flashcardSession.paused) return;
  const detailModal = document.getElementById("word-detail-modal");
  if (detailModal && !detailModal.classList.contains("hidden")) return;

  if (e.code === "Space") {
    e.preventDefault();
    if (!flashcardSession.isFlipped) {
      flipFlashcard();
    }
  } else if (e.code === "ArrowLeft") {
    e.preventDefault();
    if (flashcardSession.isFlipped) {
      answerFlashcard(false);
    }
  } else if (e.code === "ArrowRight") {
    e.preventDefault();
    if (flashcardSession.isFlipped) {
      answerFlashcard(true);
    }
  }
});
