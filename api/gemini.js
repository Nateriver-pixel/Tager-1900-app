import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// 1. 単語深掘り解説の返却スキーマ
const WORD_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    exampleEn: { type: Type.STRING, description: "大学入試・英検2級レベルの自然な英文（1文）" },
    exampleJa: { type: Type.STRING, description: "例文の自然な日本語訳" },
    etymology: { type: Type.STRING, description: "語源（接頭辞・語根）またはコアイメージの分かりやすい解説（80〜120字）" },
    nuance: { type: Type.STRING, description: "代表的な類義語とのニュアンス・使い分け（80〜120字）" },
    collocation: { type: Type.STRING, description: "入試頻出のコロケーション・熟語と意味（2〜3個）" },
  },
  required: ["exampleEn", "exampleJa", "etymology", "nuance", "collocation"],
};

// 2. AI長文生成の返却スキーマ
const PASSAGE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: "長文の内容を表す簡潔な英語タイトル" },
    passageEn: { type: Type.STRING, description: "指定単語をすべて自然に組み込んだ大学入試レベルの英語長文" },
    passageJa: { type: Type.STRING, description: "英語長文の自然な日本語全訳" },
    grammarPoint: { type: Type.STRING, description: "長文中の重要構文や文脈読解のポイント解説（100〜150字）" },
  },
  required: ["title", "passageEn", "passageJa", "grammarPoint"],
};

function buildPromptAndSchema(body) {
  const mode = body.mode || "word";

  if (mode === "passage") {
    const wordList = Array.isArray(body.words) ? body.words.map((w) => `${w.word}（${w.meaning}）`).join("、") : "";
    const targetLength = body.length === "short" ? "80〜110語" : body.length === "long" ? "180〜220語" : "130〜160語";

    return {
      prompt: `あなたは日本の難関大学受験・英検2級指導のプロ英語講師です。
次のターゲット英単語をすべて自然な文脈で組み込み、${targetLength}の知的で読み応えのある英語長文（評論文・科学・社会テーマ）を作成してください。
【必須使用単語】${wordList}`,
      schema: PASSAGE_SCHEMA,
      primaryTimeoutMs: 8500,
    };
  }

  return {
    prompt: `あなたは日本の難関大学受験・英検2級指導のプロ英語講師です。
英単語「${body.word}」（主な意味：${body.meaning}）について、受験生が記憶に定着しやすい実践的な解説を作成してください。`,
    schema: WORD_SCHEMA,
    primaryTimeoutMs: 6000,
  };
}

async function generateStructured(prompt, schema, { model, timeoutMs }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        abortSignal: controller.signal,
        responseMimeType: "application/json",
        responseSchema: schema,
        temperature: 0.6,
        maxOutputTokens: 1500,
      },
    });

    const raw = (response.text || "")
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");

    return JSON.parse(raw);
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: "サーバー側の API キーが未設定です。" });
    }

    const authHeader = req.headers.authorization || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    if (!idToken) {
      return res.status(401).json({ error: "ログインが必要です。" });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    if (body.mode === "word" && !body.word) {
      return res.status(400).json({ error: "単語が指定されていません。" });
    }
    if (body.mode === "passage" && (!Array.isArray(body.words) || body.words.length === 0)) {
      return res.status(400).json({ error: "長文生成用の単語リストが空です。" });
    }

    const { prompt, schema, primaryTimeoutMs } = buildPromptAndSchema(body);

    const strategies = [
      { model: "gemini-3.5-flash", timeoutMs: primaryTimeoutMs },
      { model: "gemini-3.5-flash-lite", timeoutMs: 5000 },
    ];

    let parsedData = null;
    let lastError = null;

    for (const strategy of strategies) {
      try {
        parsedData = await generateStructured(prompt, schema, strategy);
        if (parsedData) break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!parsedData) {
      throw lastError || new Error("Empty structured response");
    }

    return res.status(200).json(parsedData);
  } catch (error) {
    console.error("Gemini API Error:", error);
    const msg = error?.message || String(error);
    if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
      return res.status(429).json({ error: "アクセスが集中しています。10秒ほど待ってから再度お試しください。" });
    }
    return res.status(500).json({
      error: "AI解説の生成に失敗しました。数秒おいて再度お試しください。",
    });
  }
}
