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
    synonymMeanings: {
      type: Type.ARRAY,
      description: "指定された類義語リストそれぞれの少し詳しい日本語訳とニュアンス補足（指定がない場合は空配列）",
      items: {
        type: Type.OBJECT,
        properties: {
          word: { type: Type.STRING, description: "類義語の英単語（入力そのまま）" },
          meaning: { type: Type.STRING, description: "主な意味に加え、ニュアンスや使われる文脈がわかる少し詳しい日本語解説（20〜45字程度）" },
        },
        required: ["word", "meaning"],
      },
    },
  },
  required: ["exampleEn", "exampleJa", "etymology", "nuance", "collocation", "synonymMeanings"],
};

// 2. AI長文生成の返却スキーマ
const PASSAGE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: "長文の内容を表す簡潔な英語タイトル" },
    passageEn: { type: Type.STRING, description: "指定単語をすべて自然に組み込んだ大学入試レベルの英語長文" },
    passageJa: { type: Type.STRING, description: "英語長文の自然な日本語全訳" },
    grammarPoint: { type: Type.STRING, description: "長文全体の重要構文や文脈読解のポイント解説（100〜150字）" },
    sentenceGuides: {
      type: Type.ARRAY,
      description: "長文内のすべての文についての1文ずつの精読・構文解釈ガイド",
      items: {
        type: Type.OBJECT,
        properties: {
          enSlash: { type: Type.STRING, description: "意味のまとまりごとにスラッシュ（/）で区切った英文" },
          structure: { type: Type.STRING, description: "SVOC・修飾関係・関係詞・分詞構文など、この文の文法・構文・解釈のポイント（30〜80字）" },
          ja: { type: Type.STRING, description: "この文の自然な日本語訳" },
        },
        required: ["enSlash", "structure", "ja"],
      },
    },
    keyExpressions: {
      type: Type.ARRAY,
      description: "長文内で使われている大学入試レベルの重要構文・熟語・文法表現（2〜4個）",
      items: {
        type: Type.OBJECT,
        properties: {
          expr: { type: Type.STRING, description: "長文中の重要構文・熟語・文法表現" },
          meaning: { type: Type.STRING, description: "その日本語の意味" },
          note: { type: Type.STRING, description: "入試で問われやすいポイントや用法の解説（25〜60字）" },
        },
        required: ["expr", "meaning", "note"],
      },
    },
  },
  required: ["title", "passageEn", "passageJa", "grammarPoint", "sentenceGuides", "keyExpressions"],
};

function buildPromptAndSchema(body) {
  const mode = body.mode || "word";

  if (mode === "passage") {
    const wordList = Array.isArray(body.words) ? body.words.map((w) => `${w.word}（${w.meaning}）`).join("、") : "";
    const targetLength =
      body.length === "mini" || body.length === "short"
        ? "80〜110語"
        : body.length === "long"
          ? "180〜220語"
          : "130〜160語";

    return {
      prompt: `あなたは日本の難関大学受験・英検2級指導のプロ英語講師です。
次のターゲット英単語をすべて自然な文脈で組み込み、${targetLength}の知的で読み応えのある英語長文（評論文・科学・社会テーマ）を作成してください。
さらに、受験生が英語のまま構文を理解し精読力を身につけられるよう、長文のすべての文について1文ずつスラッシュ区切り英文・構文解説・訳（sentenceGuides）を作成し、長文中の重要構文・熟語（keyExpressions）も2〜4個ピックアップしてください。
【必須使用単語】${wordList}`,
      schema: PASSAGE_SCHEMA,
      primaryTimeoutMs: 12000,
      fallbackTimeoutMs: 9000,
      maxOutputTokens: 3200,
    };
  }

  const synonymsList = Array.isArray(body.synonyms)
    ? body.synonyms.map((s) => (typeof s === "string" ? s.trim() : s?.word || "")).filter(Boolean)
    : [];
  const synonymInstruction =
    synonymsList.length > 0
      ? `\nまた、以下の類義語それぞれについて、単なる1語の訳にとどめず、主な意味・ニュアンスや元の単語との使い分け・使われる文脈がわかるように少し詳しく日本語で解説し、synonymMeanings に返してください。\n【類義語リスト】${synonymsList.join(", ")}`
      : `\n類義語リストの指定はないため、synonymMeanings は空配列 [] を返してください。`;

  return {
    prompt: `あなたは日本の難関大学受験・英検2級指導のプロ英語講師です。
英単語「${body.word}」（主な意味：${body.meaning}）について、受験生が記憶に定着しやすい実践的な解説を作成してください。${synonymInstruction}`,
    schema: WORD_SCHEMA,
    primaryTimeoutMs: 7000,
    fallbackTimeoutMs: 5500,
    maxOutputTokens: 1800,
  };
}

async function generateStructured(prompt, schema, { model, timeoutMs, maxOutputTokens = 1800 }) {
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
        maxOutputTokens,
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

    const { prompt, schema, primaryTimeoutMs, fallbackTimeoutMs, maxOutputTokens } = buildPromptAndSchema(body);

    const strategies = [
      { model: "gemini-3.5-flash", timeoutMs: primaryTimeoutMs, maxOutputTokens },
      { model: "gemini-3.5-flash-lite", timeoutMs: fallbackTimeoutMs, maxOutputTokens },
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
