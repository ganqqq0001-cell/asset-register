import "server-only";
import { ApiError, GoogleGenAI } from "@google/genai";

export const geminiModel = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";

export function connectGemini() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "YOUR_GEMINI_API_KEY") return null;
  return new GoogleGenAI({
    apiKey,
    vertexai: false,
    httpOptions: { apiVersion: "v1beta", timeout: 24_000 },
  });
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function getJson(request: Request, maxBytes: number): Promise<unknown> {
  if (Number(request.headers.get("content-length")) > maxBytes) {
    throw new HttpError(413, "傳送的資料超過大小上限。");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "請提供 JSON 資料。");

  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new HttpError(413, "傳送的資料超過大小上限。");
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "無法讀取 JSON 資料。");
  } finally {
    reader.releaseLock();
  }
}

type ImageAnalysisStage = "查證設備與市價" | "整理辨識結果";

function googleErrorDetails(error: ApiError) {
  let message = error.message;
  let code: string | undefined;
  try {
    const { error: payload } = JSON.parse(error.message) as {
      error?: { message?: unknown; status?: unknown; details?: { reason?: unknown }[] };
    };
    if (typeof payload?.message === "string") message = payload.message;
    const reason = Array.isArray(payload?.details)
      ? payload.details.find((detail) => typeof detail?.reason === "string")?.reason
      : undefined;
    const status = reason ?? payload?.status;
    if (typeof status === "string" && /^[A-Z][A-Z0-9_]{1,79}$/.test(status)) code = status;
  } catch {
    // Some upstream failures return text instead of a Google JSON error.
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey) message = message.replaceAll(apiKey, "[金鑰已遮蔽]");
  return {
    code,
    message: message
      .replace(/\b(?:AQ\.[\w.-]{8,}|AIza[\w-]{20,})/g, "[金鑰已遮蔽]")
      .replace(/\bBearer\s+[^\s,;"']+/gi, "Bearer [已遮蔽]")
      .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, "[郵件已遮蔽]")
      .replace(/\bprojects\/[\w.-]+/gi, "projects/[已遮蔽]")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 400),
  };
}

export function apiFailure(error: unknown, stage?: ImageAnalysisStage) {
  if (error instanceof HttpError) {
    return Response.json({ error: error.message }, { status: error.status });
  }

  if (stage && error instanceof ApiError) {
    const { code, message } = googleErrorDetails(error);
    const providerStatus = error.status;
    const label = [`HTTP ${providerStatus}`, code].filter(Boolean).join(" · ");
    const status = providerStatus === 429 ? 429 : providerStatus === 504 ? 504 : 502;
    return Response.json({
      error: `Gemini「${stage}」失敗（${label}）${message ? `：${message}` : "。"}`,
      stage,
      providerStatus,
      providerCode: code,
    }, { status });
  }

  const status = typeof error === "object" && error !== null && "status" in error
    ? error.status : undefined;
  if (status === 429) {
    return Response.json({ error: "AI 額度不足或請求過於頻繁。請確認 Gemini 帳單及配額後再試。" }, { status: 429 });
  }
  if (status === 401 || status === 403 || status === 404) {
    return Response.json({ error: "目前無法存取 Gemini。請檢查金鑰、模型及專案權限。" }, { status: 502 });
  }
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
    return Response.json({ error: "Gemini 回應逾時，請稍後重試。" }, { status: 504 });
  }
  return Response.json({ error: "Gemini 暫時無法完成請求，請稍後重試。" }, { status: 502 });
}
