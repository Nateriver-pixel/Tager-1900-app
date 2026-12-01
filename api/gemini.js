import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

async function generateBalanced(prompt, { model, thinkingBudget, timeoutMs }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingBudget },
        temperature: 0.7,
        maxOutputTokens: 1200,
      },
      requestOptions: { signal: controller.signal },
    });
    return response.text;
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
    const authHeader = req.headers.authorization || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    if (!idToken) {
      return res.status(401).json({ error: "ログインが必要です。" });
    }

    // 文字列で送られてきた場合もオブジェクトの場合もすべて吸収
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const prompt =
      body.prompt ||
      body.message ||
      body.query ||
      body.text ||
      body.contents ||
      (body.word ? `英単語「${body.word}」のコアイメージ、語源、入試レベルの例文と和訳、類義語とのニュアンスの違いを簡潔に解説してください。` : "");

    if (!prompt) {
      console.error("Received empty body:", body);
      return res.status(400).json({ error: "プロンプトが空です。" });
    }

    const strategies = [
      { model: "gemini-2.5-flash", thinkingBudget: 512, timeoutMs: 5500 },
      { model: "gemini-2.5-flash-lite", thinkingBudget: 256, timeoutMs: 4000 },
    ];

    let text = null;
    let lastError = null;

    for (const strategy of strategies) {
      try {
        text = await generateBalanced(prompt, strategy);
        if (text) break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!text) {
      throw lastError || new Error("Empty response");
    }

    // フロントエンド側が text / result / reply のどれを期待していても返せるようにする
    return res.status(200).json({ text, result: text, reply: text });
  } catch (error) {
    console.error("Gemini API Error:", error);
    return res.status(500).json({
      error: "サーバーが混雑しています。数秒おいて再度お試しください。",
    });
  }
}
