import { GoogleGenAI, Type } from "@google/genai";
import admin from "firebase-admin";

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    }),
  });
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const ALLOWED_ORIGINS = ["https://target-1900-app.vercel.app", "https://script.google.com", "https://script.googleusercontent.com"];

export default async function handler(req, res) {
  const origin = req.headers.origin;
  if (origin && (ALLOWED_ORIGINS.includes(origin) || origin.endsWith(".vercel.app") || origin.endsWith(".github.io"))) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  try {
    // 1. Firebase IDトークンの検証
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "AI機能を使うにはログインしてください。" });
    }
    const idToken = authHeader.split("Bearer ")[1];
    await admin.auth().verifyIdToken(idToken);

    const { mode = "word", word, meaning, words, length = "mini" } = req.body;

    // 2A. 単語深掘り解説モード
    if (mode === "word") {
      if (!word) return res.status(400).json({ error: "英単語が指定されていません。" });

      const prompt = `
あなたは日本の高校生（英検2級〜大学受験レベル）向けの優秀な英語講師です。
英単語「${word}」（主な意味：${meaning || "文脈による"}）について、丸暗記ではなく理屈で記憶に定着する解説を作成してください。
`;

      const response = await ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              exampleEn: { type: Type.STRING, description: "大学入試・英検2級レベルの自然で実用的な英語例文（1文）" },
              exampleJa: { type: Type.STRING, description: "例文の自然な日本語訳" },
              etymology: { type: Type.STRING, description: "語源（接頭辞・語根・接尾辞の分解）やコアイメージに基づく論理的な覚え方" },
              nuance: { type: Type.STRING, description: "似た意味の類義語とのニュアンスの違い・使い分けのポイント" },
              collocation: { type: Type.STRING, description: "入試頻出の熟語・コロケーション・前置詞との組み合わせ（1〜2個、日本語訳付き）" },
            },
            required: ["exampleEn", "exampleJa", "etymology", "nuance", "collocation"],
          },
        },
      });

      return res.status(200).json(JSON.parse(response.text));
    }

    // 2B. オリジナル長文生成モード（ミニ長文 / 標準長文）
    if (mode === "passage") {
      if (!Array.isArray(words) || words.length === 0) {
        return res.status(400).json({ error: "長文に組み込む単語リストがありません。" });
      }
      const targetList = words
        .slice(0, 6)
        .map((w) => `${w.word}（${w.meaning}）`)
        .join("、");
      const wordCountRule =
        length === "long" ? "150〜180語程度の大学入試共通テスト・英検2級レベルの読み応えのある1〜2パラグラフの英文" : "70〜90語程度のテンポ良く読めるコンパクトな1パラグラフのミニ英文";

      const prompt = `
あなたは日本の高校生向けの英語教材ライターです。
次のターゲット英単語をすべて自然な文脈で組み込んだ、${wordCountRule}を作成してください。
【必須使用単語】：${targetList}
※指定された英単語（活用形も可）はすべて必ず1回以上文章中に登場させてください。
`;

      const response = await ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: "英文の短い英語タイトル" },
              passageEn: { type: Type.STRING, description: "指定単語をすべて含んだ英語長文" },
              passageJa: { type: Type.STRING, description: "英語長文の自然な全訳（日本語）" },
              grammarPoint: { type: Type.STRING, description: "この英文中の重要な構文やターゲット単語の文脈上の使われ方のワンポイント解説" },
            },
            required: ["title", "passageEn", "passageJa", "grammarPoint"],
          },
        },
      });

      return res.status(200).json(JSON.parse(response.text));
    }

    return res.status(400).json({ error: "不正なリクエストモードです。" });
  } catch (error) {
    console.error("API Error:", error);
    if (error.code && error.code.startsWith("auth/")) {
      return res.status(401).json({ error: "認証に失敗しました。再ログインしてください。" });
    }
    return res.status(500).json({ error: "AIの生成中にエラーが発生しました。" });
  }
}
