import { GoogleGenerativeAI } from "@google/generative-ai";

interface MessageItem {
  role: "user" | "assistant" | "model";
  content?: string;
  parts?: Array<{ text: string }>;
}

interface LLMRequest {
  systemPrompt: string;
  userPrompt: string;
  isJson: boolean;
  history?: MessageItem[];
  geminiKey?: string;
}

async function callGemini(
  apiKey: string,
  modelName: string,
  systemPrompt: string,
  userPrompt: string,
  isJson: boolean,
  history: MessageItem[] = []
) {
  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({
    model: modelName,
    generationConfig: {
      responseMimeType: isJson ? "application/json" : undefined,
      maxOutputTokens: 8192,
    },
  });

  // Map history format to Gemini format
  const formattedHistory = history.map((m) => {
    const role = m.role === "user" ? "user" : "model";
    const text = m.content || (m.parts && m.parts[0]?.text) || "";
    return {
      role,
      parts: [{ text }],
    };
  });

  const contents = [
    { role: "user", parts: [{ text: systemPrompt }] },
    { role: "model", parts: [{ text: "Understood. I will act as Monsoon Mitra and follow these instructions." }] },
    ...formattedHistory,
    { role: "user", parts: [{ text: userPrompt }] },
  ];

  const result = await model.generateContent({ contents });
  return result.response.text();
}

export async function generateLLMResponse({
  systemPrompt,
  userPrompt,
  isJson,
  history = [],
  geminiKey,
}: LLMRequest): Promise<{ provider: "gemini"; text: string }> {
  // Resolve API key (prefer client-supplied header key, fall back to process.env)
  const resolvedGeminiKey = geminiKey || process.env.GEMINI_API_KEY;

  if (!resolvedGeminiKey) {
    throw new Error("Gemini API key is not configured. Please set it in your .env.local file or provide it in the settings.");
  }

  const errors: string[] = [];

  try {
    // Try standard gemini-3.5-flash
    const text = await callGemini(
      resolvedGeminiKey,
      "gemini-3.5-flash",
      systemPrompt,
      userPrompt,
      isJson,
      history
    );
    return { provider: "gemini", text };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.warn("Gemini 3.5 execution failed, trying fallback model. Error:", errMsg);
    errors.push(`Gemini 3.5: ${errMsg}`);

    // Try gemini-2.5-flash as a fallback model
    try {
      console.log("Trying gemini-2.5-flash as model fallback...");
      const text = await callGemini(
        resolvedGeminiKey,
        "gemini-2.5-flash",
        systemPrompt,
        userPrompt,
        isJson,
        history
      );
      return { provider: "gemini", text };
    } catch (subErr: unknown) {
      const subErrMsg = subErr instanceof Error ? subErr.message : String(subErr);
      errors.push(`Gemini (fallback): ${subErrMsg}`);
    }
  }

  // If all attempts failed
  throw new Error(`Gemini API execution failed. Errors:\n- ${errors.join("\n- ")}`);
}

