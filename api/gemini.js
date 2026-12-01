import { GoogleGenAI, Type } from "@google/genai";
import admin from "firebase-admin";

// Firebase Admin SDK の初期化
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

// アクセスを許可するドメイン（あとで自分のVercel・GitHub PagesのURLに合わせて調整可能）
const ALLOWED_ORIGINS = [
  "https://script.google.com",
  "https://script.googleusercontent.com",
  // ↓ 自分のGitHub PagesやVercelのURLがあればここに追加（例: "https://ユーザー名.github.io"）
];

export default async function handler(req, res) {
  const origin = req.headers.origin;
  // VercelのプレビューURLや許可リストからのアクセスを許可
  if (origin && (ALLOWED_ORIGINS.includes(origin) || origin.endsWith(".vercel.app"))) {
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
      return res.status(401).json({ error: "認証トークンがありません。ログインしてください。" });
    }
    const idToken = authHeader.split("Bearer ")[1];
    await admin.auth().verifyIdToken(idToken);

    // 2. リクエストデータの取得
    const { word, meaning } = req.body;
    if (!word) {
      return res.status(400).json({ error: "英単語が指定されていません。" });
    }

    // 3. Gemini 3.8 Flash 呼び出し（構造化JSON出力）
    const prompt = `
あなたは日本の高校生（英検2級〜大学受験レベル）向けの英語講師です。
英単語「${word}」（意味：${meaning || "文脈による"}）について、記憶に定着しやすい解説を作成してください。
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.8-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            exampleEn: { type: Type.STRING, description: "大学入試・英検2級レベルの自然な英語例文（1文）" },
            exampleJa: { type: Type.STRING, description: "例文の自然な日本語訳" },
            etymology: { type: Type.STRING, description: "語源（接頭辞・語根）やコアイメージに基づく覚え方" },
            nuance: { type: Type.STRING, description: "類義語とのニュアンスの違い・使い分け" },
          },
          required: ["exampleEn", "exampleJa", "etymology", "nuance"],
        },
      },
    });

    const resultData = JSON.parse(response.text);
    return res.status(200).json(resultData);
  } catch (error) {
    console.error("API Error:", error);
    if (error.code && error.code.startsWith("auth/")) {
      return res.status(401).json({ error: "認証に失敗しました。再ログインしてください。" });
    }
    return res.status(500).json({ error: "AI解説の生成中にエラーが発生しました。" });
  }
}
