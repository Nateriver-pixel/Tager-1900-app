import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// 共通のシステム指示（プロンプトの重複を削り入力トークンを節約）
const SYSTEM_INSTRUCTION = "日本の難関大学受験・河合/進研模試・英検指導のプロ英語講師として、実際の入試や英検で出題される本格的で知的な英文と、英語の語順や無生物主語・関係詞を引きずらない自然でこなれた日本語訳（直訳調は厳禁）を含むJSONデータのみを出力してください。";

// 1. 単語深掘り解説の返却スキーマ（2文例文・類義語3〜4個対応）
const WORD_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    exampleEn: { type: Type.STRING, description: "大学入試・英検2級レベルの自然な英文（1文目）" },
    exampleJa: { type: Type.STRING, description: "1文目の自然な日本語訳" },
    exampleEn2: { type: Type.STRING, description: "1文目とは異なる文脈・用法を使った大学入試・英検2級レベルの自然な英文（2文目）" },
    exampleJa2: { type: Type.STRING, description: "2文目の自然な日本語訳" },
    etymology: { type: Type.STRING, description: "語源（接頭辞・語根）またはコアイメージの解説（70〜110字）" },
    nuance: { type: Type.STRING, description: "代表的な類義語とのニュアンス・使い分け（120〜170字・具体的な文脈や対象の違いも含めて解説）" },
    collocation: { type: Type.STRING, description: "入試頻出のコロケーション・熟語と意味・短い用例（4〜5個、「・英語表現（日本語訳）」の形式で列挙）" },
    synonymMeanings: {
      type: Type.ARRAY,
      description: "対象単語の大学入試・英検2級レベルの重要類義語（必ず3〜4個、重複なし）と、それぞれの意味・ニュアンス・使い分けの解説",
      items: {
        type: Type.OBJECT,
        properties: {
          word: { type: Type.STRING, description: "類義語の英単語（原形・小文字）" },
          meaning: { type: Type.STRING, description: "主な日本語の意味と、元の単語とのニュアンス・文脈・文体の違い（25〜45字）" },
        },
        required: ["word", "meaning"],
      },
    },
  },
  required: ["exampleEn", "exampleJa", "exampleEn2", "exampleJa2", "etymology", "nuance", "collocation", "synonymMeanings"],
};

// 2. AI長文生成の返却スキーマ（フロントエンド互換を完全維持）
const PASSAGE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: "長文の内容を表す簡潔な英語タイトル" },
    passageEn: { type: Type.STRING, description: "指定単語をすべて自然に組み込んだ大学入試レベルの英語長文" },
    passageJa: { type: Type.STRING, description: "英語長文の自然な日本語全訳" },
    grammarPoint: { type: Type.STRING, description: "長文全体の重要構文や文脈読解のポイント（90〜140字）" },
    sentenceGuides: {
      type: Type.ARRAY,
      description: "長文内のすべての文についての1文ずつの精読・構文解釈ガイド",
      items: {
        type: Type.OBJECT,
        properties: {
          enSlash: { type: Type.STRING, description: "意味のまとまりごとにスラッシュ（/）で区切った英文" },
          structure: { type: Type.STRING, description: "SVOC・修飾関係・関係詞・分詞構文などの構文ポイント（30〜70字）" },
          ja: { type: Type.STRING, description: "この文の自然な日本語訳" },
        },
        required: ["enSlash", "structure", "ja"],
      },
    },
    keyExpressions: {
      type: Type.ARRAY,
      description: "長文内の大学入試レベルの重要構文・熟語・文法表現（2〜4個）",
      items: {
        type: Type.OBJECT,
        properties: {
          expr: { type: Type.STRING, description: "重要構文・熟語・文法表現" },
          meaning: { type: Type.STRING, description: "日本語の意味" },
          note: { type: Type.STRING, description: "入試で問われるポイントや用法（25〜55字）" },
        },
        required: ["expr", "meaning", "note"],
      },
    },
  },
  required: ["title", "passageEn", "passageJa", "grammarPoint", "sentenceGuides", "keyExpressions"],
};

// 3. 指定範囲・コロケーション・スラッシュ対応AI長文生成の返却スキーマ
const RANGE_PASSAGE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    english: { type: Type.STRING, description: "1つの一貫したテーマを深掘りし、指定単語を文脈に自然に溶け込ませた論理的な英文（150〜230語程度）" },
    slashed: { type: Type.STRING, description: "意味のまとまりごとに / （スラッシュ）を入れた英文（前置詞句・接続詞・関係詞節・長い主語の後で区切り、他動詞と直後の目的語の間では切らない）" },
    japanese: { type: Type.STRING, description: "英語長文の自然な全訳" },
    collocations: {
      type: Type.ARRAY,
      description: "本文中で使われた重要コロケーション・熟語の配列（3〜5個）",
      items: {
        type: Type.OBJECT,
        properties: {
          phrase: { type: Type.STRING, description: "文中で使われたコロケーション・熟語の英語表現" },
          meaning: { type: Type.STRING, description: "日本語の意味" },
          baseWord: { type: Type.STRING, description: "もとのターゲット単語" },
        },
        required: ["phrase", "meaning", "baseWord"],
      },
    },
  },
  required: ["english", "slashed", "japanese", "collocations"],
};

/**
 * モードに応じたプロンプト・スキーマ・最適戦略を構築する
 */
function getDifficultyInstruction(difficulty) {
  if (difficulty === "easy") {
    return "【難易度設定：英検準2級相当（やさしい）】テーマは英検準2級の長文読解で頻出の「身近な社会習慣・異文化理解・環境保護・テクノロジーと日常の変化・健康・ボランティア」から1つ選んでください。指定単語以外は中学〜高校基礎レベルの平易な語彙のみを使用し、1文は10〜16語程度と短めに抑え、多重修飾を避けた読みやすい英文にしてください。";
  }
  if (difficulty === "hard") {
    return "【難易度設定：共通テスト標準〜難関私大（GMARCH・早慶基礎）・河合/進研模試レベル（むずかしい）】テーマは河合全統記述・進研模試・難関私大入試で頻出の「認知心理学・行動経済学・AIと倫理・言語学と文化・科学哲学・環境倫理・歴史的パラダイムシフト」から1つ選び、本格的で論理的な評論文にしてください。分詞構文・関係詞節・無生物主語・強調・挿入などの重要構文を自然に織り交ぜ、精読しがいのある骨太な文章にしてください。";
  }
  return "【難易度設定：英検2級〜共通テスト寸前レベル（ふつう）】テーマは英検2級や共通テストリーディングで頻出の「SNSとコミュニケーション・都市と自然の共生・教育や働き方の変化・科学の発見や技術革新・消費者心理」から1つ選んでください。指定単語以外は高校標準レベルの語彙を使用し、1文は15〜22語程度を目安に、基本的な関係代名詞・接続詞・不定詞を自然な範囲で使い、論旨が明確な標準的説明文にしてください。";
}

const NATURAL_JA_INSTRUCTION = "【日本語訳の厳守事項】英語の語順や無生物主語・受動態・関係代名詞をそのまま直訳した不自然な翻訳調は絶対に避け、日本語として違和感なくスッと頭に入る自然で洗練された文章に意訳・整形してください。";

function buildRequestConfig(body) {
  const mode = body.mode || "word";
  const diffInstruction = getDifficultyInstruction(body.difficulty);

  if (mode === "range_passage") {
    const wordList = Array.isArray(body.words) ? body.words.map((w) => `${w.word}(${w.meaning}${w.pos ? "/" + w.pos : ""})`).join("、") : "";
    return {
      prompt: `以下の指定単語リストを活用し、模試・入試・英検本番さながらの自然で論理的な英文（150〜230語程度）を作成してください。\n${diffInstruction}\n${NATURAL_JA_INSTRUCTION}\n【最優先ルール：テーマの一貫性と単語の厳選】\n1. 1文ごとに話題が変わる「単語詰め込み文」は厳禁です。最初に決めた1つのテーマ（話題）について、導入→具体例・根拠→結論へと最初から最後まで一貫した論理展開で書いてください。\n2. 指定単語リストからそのテーマに自然に溶け込む単語を優先的に組み込み（可能な限り自然なコロケーションや熟語で使用）、文脈に全く合わない単語は無理に使わず除外して構いません（目安としてリストの6〜8割以上を自然に消化）。\n【指定単語リスト】${wordList}`,
      schema: RANGE_PASSAGE_SCHEMA,
      maxOutputTokens: 3000,
      thinkingLevel: "low",
      strategies: [
        { model: "gemini-3.8-flash", timeoutMs: 14000 },
        { model: "gemini-3.5-flash-lite", timeoutMs: 11000 },
        { model: "gemini-3.6-flash", timeoutMs: 11000 },
      ],
    };
  }

  if (mode === "passage") {
    const wordList = Array.isArray(body.words) ? body.words.map((w) => `${w.word}(${w.meaning})`).join("、") : "";
    const targetLength = body.length === "mini" || body.length === "short" ? "80〜110語" : body.length === "long" ? "180〜220語" : "130〜160語";

    return {
      prompt: `次の英単語をすべて自然に組み込んだ${targetLength}の模試・入試・英検レベルの英語長文を作成し、全訳・読解ポイント・全1文ずつの精読ガイド(sentenceGuides)・重要表現2〜4個(keyExpressions)を出力してください。\n${diffInstruction}\n${NATURAL_JA_INSTRUCTION}\n【必須単語】${wordList}`,
      schema: PASSAGE_SCHEMA,
      maxOutputTokens: 2800,
      thinkingLevel: "low",
      strategies: [
        { model: "gemini-3.8-flash", timeoutMs: 14000 },
        { model: "gemini-3.5-flash-lite", timeoutMs: 11000 },
        { model: "gemini-3.6-flash", timeoutMs: 11000 },
      ],
    };
  }

  // 単語解説モード（word：単語リファレンス・クイズ後解説共通）
  const synonymsList = Array.isArray(body.synonyms) ? body.synonyms.map((s) => (typeof s === "string" ? s.trim() : s?.word || "")).filter(Boolean) : [];

  const synonymInstruction =
    synonymsList.length > 0
      ? `\n類義語解説（synonymMeanings）には、指定された類義語 [${synonymsList.join(", ")}] をすべて含めたうえで、合計3〜4個になるよう大学入試・英検2級レベルの重要類義語を補い、各語の意味と元の単語とのニュアンス・文脈の違いを出力してください。`
      : `\n類義語解説（synonymMeanings）には、大学入試・英検2級レベルの重要類義語を必ず3〜4個選定し、各語の意味と元の単語とのニュアンス・文脈の違いを出力してください。`;

  return {
    prompt: `英単語「${body.word}」（意味：${body.meaning}）の解説を作成してください。例文は異なる文脈・用法で2文（exampleEn/exampleJa と exampleEn2/exampleJa2）作成してください。${synonymInstruction}`,
    schema: WORD_SCHEMA,
    maxOutputTokens: 2000, // 2文例文＋類義語3〜4個＋コロケーション増量に合わせて十分な上限を確保
    thinkingLevel: "low",
    strategies: [
      { model: "gemini-3.5-flash-lite", timeoutMs: 9000 },
      { model: "gemini-3.8-flash", timeoutMs: 9000 },
      { model: "gemini-3.6-flash", timeoutMs: 9000 },
    ],
  };
}

/**
 * Gemini API への構造化リクエスト実行
 */
async function generateStructured(prompt, schema, { model, timeoutMs, maxOutputTokens, thinkingLevel }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const config = {
      abortSignal: controller.signal,
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: "application/json",
      responseSchema: schema,
      temperature: 0.5,
      maxOutputTokens,
    };

    if (!model.includes("lite")) {
      config.thinkingConfig = { thinkingLevel };
    }

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config,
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

    let body = {};
    if (typeof req.body === "string") {
      try {
        body = JSON.parse(req.body);
      } catch {
        return res.status(400).json({ error: "リクエスト形式（JSON）が不正です。" });
      }
    } else if (req.body && typeof req.body === "object") {
      body = req.body;
    }

    if (body.mode === "word" && !body.word) {
      return res.status(400).json({ error: "単語が指定されていません。" });
    }
    if ((body.mode === "passage" || body.mode === "range_passage") && (!Array.isArray(body.words) || body.words.length === 0)) {
      return res.status(400).json({ error: "長文生成用の単語リストが空です。" });
    }

    const { prompt, schema, maxOutputTokens, thinkingLevel, strategies } = buildRequestConfig(body);

    let parsedData = null;
    let lastError = null;

    for (const strategy of strategies) {
      try {
        parsedData = await generateStructured(prompt, schema, {
          ...strategy,
          maxOutputTokens,
          thinkingLevel,
        });
        if (parsedData) break;
      } catch (err) {
        lastError = err;
        const errMsg = err?.message || String(err);
        if (errMsg.includes("400") || errMsg.includes("401") || errMsg.includes("403")) {
          break;
        }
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
