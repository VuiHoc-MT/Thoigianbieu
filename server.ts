import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import admin from "firebase-admin";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.NODE_ENV === "production" ? Number(process.env.PORT) || 3000 : 3000;
const MAX_RAW_TEXT_LENGTH = 5000;
const FETCH_TIMEOUT_MS = 25_000;

const DEFAULT_DAILY_AI_LIMIT = Math.max(1, Math.min(50, Number(process.env.AI_DAILY_LIMIT) || 5));
const DEFAULT_MONTHLY_SCHEDULE_LIMIT = Math.max(
  1,
  Math.min(10, Number(process.env.AI_MONTHLY_SCHEDULE_LIMIT) || 1)
);

interface QuotaInfo {
  used: number;
  limit: number;
  remaining: number;
  month?: string;
}

const memoryDailyUsage = new Map<string, { date: string; count: number }>();
const memoryMonthlyScheduleUsage = new Map<string, { month: string; count: number }>();

function consumeInMemoryQuota(
  store: Map<string, { date?: string; month?: string; count: number }>,
  clientKey: string,
  periodKey: string,
  periodField: "date" | "month",
  limit: number
): { allowed: boolean; quota: QuotaInfo } {
  const existing = store.get(clientKey);
  const existingPeriod = periodField === "date" ? existing?.date : existing?.month;
  const currentCount = existing && existingPeriod === periodKey ? existing.count : 0;

  if (currentCount >= limit) {
    return {
      allowed: false,
      quota: {
        used: currentCount,
        limit,
        remaining: 0,
        ...(periodField === "month" ? { month: periodKey } : {}),
      },
    };
  }

  const nextCount = currentCount + 1;
  store.set(clientKey, { [periodField]: periodKey, count: nextCount });
  return {
    allowed: true,
    quota: {
      used: nextCount,
      limit,
      remaining: Math.max(0, limit - nextCount),
      ...(periodField === "month" ? { month: periodKey } : {}),
    },
  };
}

async function initializeFirebaseAdmin() {
  if (admin.apps.length > 0) {
    return admin.apps[0];
  }

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n');

  if (!projectId || !clientEmail || !privateKey) {
    return null;
  }

  try {
    return admin.initializeApp({
      credential: admin.credential.cert({
        projectId,
        clientEmail,
        privateKey,
      }),
    });
  } catch {
    return null;
  }
}

async function enforceFirebaseQuota(
  uid: string,
  quotaType: "daily" | "monthly",
  limit: number,
  exhaustedMessage: string
): Promise<{ ok: true; quota: QuotaInfo } | { ok: false; status: number; error: string; quota?: QuotaInfo }> {
  const app = await initializeFirebaseAdmin();
  
  if (!app) {
    const periodField = quotaType === "monthly" ? "month" : "date";
    const periodKey =
      periodField === "month"
        ? new Date().toISOString().slice(0, 7)
        : new Date().toISOString().slice(0, 10);
    const store =
      periodField === "month"
        ? memoryMonthlyScheduleUsage
        : memoryDailyUsage;

    const mem = consumeInMemoryQuota(store, uid, periodKey, periodField, limit);
    if (!mem.allowed) {
      return { ok: false, status: 429, error: exhaustedMessage, quota: mem.quota };
    }
    return { ok: true, quota: mem.quota };
  }

  const db = admin.firestore(app);
  const now = new Date();
  const periodKey = quotaType === "monthly" 
    ? now.toISOString().slice(0, 7) 
    : now.toISOString().slice(0, 10);
  const collectionName = quotaType === "monthly" ? "ai_schedule_usage" : "ai_parse_usage";
  const docId = `${uid}_${periodKey}`;
  const docRef = db.collection(collectionName).doc(docId);

  try {
    const result = await db.runTransaction(async (transaction) => {
      const docSnap = await transaction.get(docRef);
      const currentUsed = docSnap.exists ? (docSnap.data()?.request_count ?? 0) : 0;

      if (currentUsed >= limit) {
        return {
          allowed: false,
          quota: {
            used: currentUsed,
            limit,
            remaining: 0,
            ...(quotaType === "monthly" ? { month: periodKey } : {}),
          },
        };
      }

      const newUsed = currentUsed + 1;
      transaction.set(docRef, {
        user_id: uid,
        [quotaType === "monthly" ? "usage_month" : "usage_date"]: periodKey,
        request_count: newUsed,
        updated_at: admin.firestore.FieldValue.serverTimestamp(),
      });

      return {
        allowed: true,
        quota: {
          used: newUsed,
          limit,
          remaining: Math.max(0, limit - newUsed),
          ...(quotaType === "monthly" ? { month: periodKey } : {}),
        },
      };
    });

    if (!result.allowed) {
      return { ok: false, status: 429, error: exhaustedMessage, quota: result.quota };
    }
    return { ok: true, quota: result.quota };
  } catch {
    const periodField = quotaType === "monthly" ? "month" : "date";
    const store = periodField === "month" ? memoryMonthlyScheduleUsage : memoryDailyUsage;
    const mem = consumeInMemoryQuota(store, uid, periodKey, periodField, limit);
    if (!mem.allowed) {
      return { ok: false, status: 429, error: exhaustedMessage, quota: mem.quota };
    }
    return { ok: true, quota: mem.quota };
  }
}

async function enforceFirebaseQuotaFromRequest(
  req: express.Request,
  quotaType: "daily" | "monthly",
  limitValue: number,
  exhaustedMessage: string
): Promise<{ ok: true; quota: QuotaInfo } | { ok: false; status: number; error: string; quota?: QuotaInfo }> {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: "Vui lòng đăng nhập tài khoản để sử dụng tính năng AI này.",
    };
  }

  const app = await initializeFirebaseAdmin();
  if (!app) {
    return {
      ok: false,
      status: 500,
      error: "Firebase Admin SDK chưa được cấu hình. Vui lòng thiết lập FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, FIREBASE_ADMIN_PRIVATE_KEY.",
    };
  }

  const auth = admin.auth(app);
  let uid: string;
  try {
    const decodedToken = await auth.verifyIdToken(token);
    uid = decodedToken.uid;
  } catch {
    return {
      ok: false,
      status: 401,
      error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.",
    };
  }

  return enforceFirebaseQuota(uid, quotaType, limitValue, exhaustedMessage);
}

function looksLikeSecret(value: string): boolean {
  return /^(sk-|AIza|sb_|ghp_|gho_)/i.test(value.trim());
}

function getProviderConfig() {
  const openRouterKey = (process.env.OPENROUTER_API_KEY || "").trim();
  const geminiKey = (process.env.GEMINI_API_KEY || "").trim();
  const rawOpenRouterModel = (process.env.OPENROUTER_MODEL || "").trim();
  const rawGeminiModel = (process.env.GEMINI_MODEL || "").trim();

  const safeOpenRouterModel =
    (rawOpenRouterModel && !looksLikeSecret(rawOpenRouterModel) ? rawOpenRouterModel : "") ||
    (rawGeminiModel && !looksLikeSecret(rawGeminiModel) ? rawGeminiModel : "") ||
    "liquid/lfm-3-1.7b:free";

  const safeGeminiModel =
    (rawGeminiModel && !looksLikeSecret(rawGeminiModel) ? rawGeminiModel : "") ||
    "gemini-4-hydrogen";

  const openRouterBase = (
    process.env.OPENROUTER_BASE_URL ||
    (process.env.APP_URL?.includes("openrouter.ai") ? process.env.APP_URL : "") ||
    "https://openrouter.ai/api/v1"
  )
    .trim()
    .replace(/\/+$/, "");

  const useOpenRouter = Boolean(
    openRouterKey ||
      (geminiKey && geminiKey.startsWith("sk-or-")) ||
      (process.env.OPENROUTER_BASE_URL || "").trim() ||
      process.env.APP_URL?.includes("openrouter.ai")
  );

  const activeOpenRouterKey = openRouterKey || (geminiKey.startsWith("sk-or-") ? geminiKey : "");
  const hasGeminiKey = Boolean(
    geminiKey && geminiKey !== "MY_GEMINI_API_KEY" && !geminiKey.startsWith("sk-or-")
  );
  const hasOpenRouterKey = Boolean(
    activeOpenRouterKey && activeOpenRouterKey !== "MY_OPENROUTER_API_KEY" && activeOpenRouterKey !== "My-API"
  );

  return {
    useOpenRouter,
    openRouterBase,
    activeOpenRouterKey,
    openRouterModel: safeOpenRouterModel,
    geminiModel: safeGeminiModel,
    hasGeminiKey,
    hasOpenRouterKey,
    configured: useOpenRouter ? hasOpenRouterKey : hasGeminiKey,
  };
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("GEMINI_API_KEY chưa được cấu hình trên máy chủ.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function extractJsonArrayFromText(rawOutput: string): unknown[] {
  const cleaned = rawOutput
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    const direct = JSON.parse(cleaned || "[]");
    if (Array.isArray(direct)) return direct;
    if (direct && typeof direct === "object" && Array.isArray((direct as { tasks?: unknown[] }).tasks)) {
      return (direct as { tasks: unknown[] }).tasks;
    }
  } catch {
    const startIdx = cleaned.indexOf("[");
    const endIdx = cleaned.lastIndexOf("]");
    if (startIdx !== -1 && endIdx > startIdx) {
      const sliced = cleaned.slice(startIdx, endIdx + 1);
      const parsed = JSON.parse(sliced);
      if (Array.isArray(parsed)) return parsed;
    }
    throw new Error("AI trả về định dạng không phải JSON hợp lệ.");
  }

  throw new Error("Dữ liệu trả về từ AI không phải danh sách nhiệm vụ.");
}

function extractJsonObjectFromText(rawOutput: string): Record<string, unknown> {
  const cleaned = rawOutput
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    const direct = JSON.parse(cleaned || "{}");
    if (direct && typeof direct === "object" && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
    if (Array.isArray(direct)) {
      return { assignments: direct };
    }
  } catch {
    const startIdx = cleaned.indexOf("{");
    const endIdx = cleaned.lastIndexOf("}");
    if (startIdx !== -1 && endIdx > startIdx) {
      const parsed = JSON.parse(cleaned.slice(startIdx, endIdx + 1));
      if (parsed && typeof parsed === "object") {
        return parsed as Record<string, unknown>;
      }
    }
    throw new Error("AI trả về kết quả xếp lịch không phải JSON hợp lệ.");
  }

  throw new Error("AI không trả về cấu trúc xếp lịch hợp lệ.");
}

async function callOpenRouterCompletion(
  systemPrompt: string,
  userPrompt: string,
  apiKey: string,
  baseUrl: string,
  model: string
): Promise<string> {
  if (!apiKey || apiKey === "My-API" || apiKey === "MY_OPENROUTER_API_KEY") {
    throw new Error("OPENROUTER_API_KEY chưa được cấu hình hợp lệ trong .env.");
  }

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      "HTTP-Referer":
        process.env.APP_URL?.startsWith("http") && !process.env.APP_URL.includes("openrouter.ai")
          ? process.env.APP_URL
          : "http://localhost:3000",
      "X-Title": "AI Scheduler Pro",
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.2,
    }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string } | string;
    choices?: Array<{ message?: { content?: string } }>;
  };

  if (!res.ok) {
    const errDetail =
      typeof data?.error === "string"
        ? data.error
        : data?.error?.message || `OpenRouter HTTP ${res.status}`;
    const err = new Error(errDetail) as Error & { statusCode?: number };
    err.statusCode = res.status;
    throw err;
  }

  return data?.choices?.[0]?.message?.content ?? "{}";
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "150kb" }));

  app.get("/api/health", (_req, res) => {
    const cfg = getProviderConfig();
    res.json({
      ok: true,
      aiConfigured: cfg.configured,
      dailyAiLimit: DEFAULT_DAILY_AI_LIMIT,
      monthlyScheduleLimit: DEFAULT_MONTHLY_SCHEDULE_LIMIT,
    });
  });

  app.post("/api/parse-tasks", async (req, res) => {
    try {
      const rawText = typeof req.body?.rawText === "string" ? req.body.rawText.trim() : "";
      if (!rawText) {
        return res.status(400).json({ error: "Nội dung văn bản không được để trống." });
      }
      if (rawText.length > MAX_RAW_TEXT_LENGTH) {
        return res.status(413).json({
          error: `Nội dung vượt quá giới hạn ${MAX_RAW_TEXT_LENGTH.toLocaleString()} ký tự.`,
        });
      }

      const cfg = getProviderConfig();
      if (!cfg.configured) {
        return res.status(503).json({
          error:
            "Chế độ cục bộ hiện không nạp AI API Key để bảo mật. Hãy dùng 'Phân tích Offline (NLP cục bộ)' hoặc cấu hình Edge Function khi deploy.",
        });
      }

      const gate = await enforceFirebaseQuotaFromRequest(
        req,
        "daily",
        DEFAULT_DAILY_AI_LIMIT,
        `Bạn đã dùng hết ${DEFAULT_DAILY_AI_LIMIT}/${DEFAULT_DAILY_AI_LIMIT} lượt Phân tích bằng AI hôm nay. Hãy dùng "Phân tích Offline (NLP cục bộ)" hoặc quay lại vào ngày mai.`
      );
      if (gate.ok === false) {
        return res.status(gate.status).json({ error: gate.error, quota: gate.quota });
      }

      let parsed: unknown[] = [];

      if (cfg.useOpenRouter) {
        const systemPrompt =
          "Bạn là trợ lý bóc tách nhiệm vụ học tập. Chỉ trả về DUY NHẤT một mảng JSON hợp lệ (không giải thích thêm, không markdown). " +
          'Mỗi phần tử gồm: {"title": string, "subject": string, "duration": number (15..180), "load": "high"|"medium"|"low", "importance": "critical"|"high"|"medium"|"low", "deadline": "YYYY-MM-DD" hoặc null, "technique": "Deep Work (60p)"|"Feynman Technique"|"Active Recall"|"Spaced Repetition"|"Pomodoro (25/5)"}.';
        const content = await callOpenRouterCompletion(
          systemPrompt,
          `Hãy phân tích các dòng ghi chú sau thành mảng JSON các nhiệm vụ:\n${rawText}`,
          cfg.activeOpenRouterKey,
          cfg.openRouterBase,
          cfg.openRouterModel
        );
        parsed = extractJsonArrayFromText(content);
      } else {
        const ai = getGeminiClient();
        const promptContents = `Phân tích đoạn ghi chú học tập/công việc sau thành danh sách các nhiệm vụ có cấu trúc JSON.
Với mỗi dòng hoặc mỗi việc, hãy suy luận:
- title: tên nhiệm vụ ngắn gọn, rõ ràng
- subject: tên môn học hoặc lĩnh vực (VD: Toán, Hóa học, Vật lý, Tiếng Anh, Ngữ văn, Lịch Sử, ICT, Sinh học, Tự học chung)
- duration: thời lượng ước tính bằng phút (số nguyên từ 15 đến 180)
- load: tải lượng nhận thức ("high", "medium", hoặc "low")
- importance: mức độ quan trọng ("critical", "high", "medium", hoặc "low")
- deadline: ngày hạn chót định dạng YYYY-MM-DD nếu ghi chú có nhắc ngày, ngược lại để chuỗi rỗng ""
- technique: kỹ thuật học phù hợp ("Deep Work (60p)", "Feynman Technique", "Active Recall", "Spaced Repetition", hoặc "Pomodoro (25/5)")

Nội dung đầu vào:
${rawText}`;

        const schemaConfig = {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                subject: { type: Type.STRING },
                duration: { type: Type.INTEGER },
                load: { type: Type.STRING, enum: ["high", "medium", "low"] },
                importance: { type: Type.STRING, enum: ["critical", "high", "medium", "low"] },
                deadline: { type: Type.STRING },
                technique: { type: Type.STRING },
              },
              required: ["title", "subject", "duration", "load", "importance", "technique"],
            },
          },
        };

        const primaryModel = cfg.geminiModel;
        let response;
        try {
          response = await ai.models.generateContent({
            model: primaryModel,
            contents: promptContents,
            config: schemaConfig,
          });
        } catch (primaryErr) {
          const errMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
          const isModelNotFound =
            errMsg.includes("404") ||
            errMsg.toUpperCase().includes("NOT_FOUND") ||
            errMsg.toLowerCase().includes("not found");
          if (isModelNotFound && primaryModel !== "gemini-2.5-flash") {
            response = await ai.models.generateContent({
              model: "gemini-2.5-flash",
              contents: promptContents,
              config: schemaConfig,
            });
          } else {
            throw primaryErr;
          }
        }

        parsed = extractJsonArrayFromText(response.text ?? "[]");
      }

      const tasks = parsed.map((rawItem) => {
        const item = (rawItem && typeof rawItem === "object" ? rawItem : {}) as Record<string, unknown>;
        const rawDeadline = typeof item?.deadline === "string" ? item.deadline.trim() : "";
        return {
          title:
            typeof item?.title === "string" && item.title.trim()
              ? item.title.trim()
              : "Nhiệm vụ tự học",
          subject:
            typeof item?.subject === "string" && item.subject.trim()
              ? item.subject.trim()
              : "Tự học chung",
          duration:
            typeof item?.duration === "number" && Number.isFinite(item.duration)
              ? Math.min(180, Math.max(15, Math.round(item.duration)))
              : 45,
          load:
            item?.load === "high" || item?.load === "medium" || item?.load === "low"
              ? item.load
              : "medium",
          importance:
            item?.importance === "critical" ||
            item?.importance === "high" ||
            item?.importance === "medium" ||
            item?.importance === "low"
              ? item.importance
              : "medium",
          deadline: /^\d{4}-\d{2}-\d{2}$/.test(rawDeadline) ? rawDeadline : null,
          technique:
            typeof item?.technique === "string" && item.technique.trim()
              ? item.technique.trim()
              : "Pomodoro (25/5)",
        };
      });

      return res.json({ tasks, quota: gate.quota });
    } catch (error) {
      const errObj = error as Error & { statusCode?: number };
      const message = errObj instanceof Error ? errObj.message : "Lỗi máy chủ khi gọi AI API.";
      let status = errObj?.statusCode || 500;
      if (message.includes("API_KEY") && message.includes("chưa được cấu hình")) status = 503;
      else if (message.includes("API_KEY_INVALID") || message.includes("400")) status = 400;
      else if (message.includes("PERMISSION_DENIED") || message.includes("403")) status = 403;
      else if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) status = 429;
      return res.status(status).json({ error: message });
    }
  });

  app.post("/api/auto-schedule", async (req, res) => {
    try {
      const payload = req.body && typeof req.body === "object" ? req.body : null;
      const tasks = Array.isArray(payload?.tasks) ? payload.tasks : [];
      const horizonDays = Array.isArray(payload?.horizonDays) ? payload.horizonDays : [];

      if (tasks.length === 0 || horizonDays.length === 0) {
        return res.status(400).json({ error: "Thiếu danh sách nhiệm vụ hoặc khung ngày hợp lệ để xếp lịch." });
      }

      const cfg = getProviderConfig();
      if (!cfg.configured) {
        return res.status(503).json({
          error:
            "Chế độ cục bộ hiện không nạp AI API Key để bảo mật. Hãy dùng 'Phân công bằng Bộ Máy Hệ Thống' (miễn phí, không giới hạn).",
        });
      }

      const gate = await enforceFirebaseQuotaFromRequest(
        req,
        "monthly",
        DEFAULT_MONTHLY_SCHEDULE_LIMIT,
        `Bạn đã dùng hết ${DEFAULT_MONTHLY_SCHEDULE_LIMIT}/${DEFAULT_MONTHLY_SCHEDULE_LIMIT} lượt Phân công bằng AI trong tháng này. Hãy dùng "Phân công bằng Bộ Máy Hệ Thống" (miễn phí, không giới hạn) hoặc quay lại vào tháng sau.`
      );
      if (gate.ok === false) {
        return res.status(gate.status).json({ error: gate.error, quota: gate.quota });
      }

      const promptData = JSON.stringify({
        todayDateKey: payload.todayDateKey,
        todayDayKey: payload.todayDayKey,
        allowedSlot: payload.allowedSlot,
        goldenSlot: payload.goldenSlot,
        avoidLateNight: Boolean(payload.avoidLateNight),
        fixedBusySlots: payload.fixedBusySlots || [],
        horizonDays,
        tasks: tasks.slice(0, 40),
      });

      const systemInstruction =
        "Bạn là bộ lập lịch học tập thông minh. Nhiệm vụ của bạn là sắp xếp tất cả các task vào các ngày trong horizonDays (từ hôm nay qua tuần tiếp theo). " +
        "QUY TẮC BẮT BUỘC:\n" +
        "1. Không xếp vào ngày quá khứ hoặc trước minAllowedStartMin của từng ngày.\n" +
        "2. Không trùng vào fixedBusySlots và nằm trong [minAllowedStartMin, maxAllowedEndMin].\n" +
        "3. Ưu tiên tuyệt đối deadline gần nhất trước và không trễ deadline.\n" +
        "4. Sau deadline, ưu tiên mức độ quan trọng (critical > high > medium > low) và độ khó (high vào goldenSlot).\n" +
        "5. Nếu avoidLateNight = true, không xếp task load='high' sau 21:00 (1260 phút).\n" +
        "6. Chỉ trả về DUY NHẤT 1 JSON object hợp lệ dạng: " +
        '{"assignments":[{"taskId":"...","weekKey":"YYYY-MM-DD","day":"T2|T3|T4|T5|T6|T7|CN","startMin":number}],"note":"..."}';

      let resultObj: Record<string, unknown> = {};

      if (cfg.useOpenRouter) {
        const content = await callOpenRouterCompletion(
          systemInstruction,
          `Dữ liệu lập lịch:\n${promptData}`,
          cfg.activeOpenRouterKey,
          cfg.openRouterBase,
          cfg.openRouterModel
        );
        resultObj = extractJsonObjectFromText(content);
      } else {
        const ai = getGeminiClient();
        const schemaConfig = {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              assignments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    taskId: { type: Type.STRING },
                    weekKey: { type: Type.STRING },
                    day: { type: Type.STRING, enum: ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] },
                    startMin: { type: Type.INTEGER },
                  },
                  required: ["taskId", "weekKey", "day", "startMin"],
                },
              },
              note: { type: Type.STRING },
            },
            required: ["assignments"],
          },
        };

        const primaryModel = cfg.geminiModel;
        let response;
        try {
          response = await ai.models.generateContent({
            model: primaryModel,
            contents: `${systemInstruction}\n\nDữ liệu lập lịch:\n${promptData}`,
            config: schemaConfig,
          });
        } catch (primaryErr) {
          const errMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
          const isModelNotFound =
            errMsg.includes("404") ||
            errMsg.toUpperCase().includes("NOT_FOUND") ||
            errMsg.toLowerCase().includes("not found");
          if (isModelNotFound && primaryModel !== "gemini-2.5-flash") {
            response = await ai.models.generateContent({
              model: "gemini-2.5-flash",
              contents: `${systemInstruction}\n\nDữ liệu lập lịch:\n${promptData}`,
              config: schemaConfig,
            });
          } else {
            throw primaryErr;
          }
        }
        resultObj = extractJsonObjectFromText(response.text ?? "{}");
      }

      const rawAssignments = Array.isArray(resultObj?.assignments) ? resultObj.assignments : [];
      const validDays = new Set(["T2", "T3", "T4", "T5", "T6", "T7", "CN"]);
      const assignments = rawAssignments
        .filter((a) => a && typeof a === "object")
        .map((a) => {
          const item = a as Record<string, unknown>;
          return {
            taskId: typeof item.taskId === "string" ? item.taskId : "",
            weekKey: typeof item.weekKey === "string" ? item.weekKey : "",
            day: typeof item.day === "string" && validDays.has(item.day) ? item.day : "T2",
            startMin:
              typeof item.startMin === "number" && Number.isFinite(item.startMin)
                ? Math.round(item.startMin)
                : 420,
          };
        })
        .filter((a) => a.taskId && a.weekKey);

      return res.json({
        assignments,
        note: typeof resultObj?.note === "string" ? resultObj.note : "",
        quota: gate.quota,
      });
    } catch (error) {
      const errObj = error as Error & { statusCode?: number };
      const message = errObj instanceof Error ? errObj.message : "Lỗi máy chủ khi xếp lịch bằng AI.";
      const status = errObj?.statusCode || 500;
      return res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AI Scheduler Pro server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();