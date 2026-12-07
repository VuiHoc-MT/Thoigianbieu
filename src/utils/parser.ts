import type {
  CognitiveLoad,
  FixedBusySlot,
  ImportanceLevel,
  ParsedTaskDraft,
  TaskItem,
  TimeSlot,
} from '../types/scheduler';
import { getAuth } from 'firebase/auth';
import {
  formatLocalDateKey,
  type AiScheduleAssignment,
  type HorizonDaySlot,
} from './schedulerEngine';
import {
  getFirestoreDb,
  type AiDailyQuota,
  type AiMonthlyScheduleQuota,
} from './firebaseClient';

export const MAX_TXT_CHARS = 5000;
export const MAX_TXT_BYTES = 50 * 1024; // 50KB
const CLIENT_FETCH_TIMEOUT_MS = 28_000;

interface SubjectRule {
  keys: string[];
  name: string;
  defaultLoad: CognitiveLoad;
  tech: string;
}

const SUBJECT_DICT: SubjectRule[] = [
  { keys: ['toán', 'math', 'hình học', 'đại số'], name: 'Toán', defaultLoad: 'high', tech: 'Deep Work (60p)' },
  { keys: ['hóa', 'chemistry', 'phản ứng', 'este'], name: 'Hóa học', defaultLoad: 'high', tech: 'Feynman Technique' },
  { keys: ['lý', 'vật lý', 'physics', 'động lực'], name: 'Vật lý', defaultLoad: 'high', tech: 'Deep Work (60p)' },
  { keys: ['anh', 'english', 'từ vựng', 'ngữ pháp'], name: 'Tiếng Anh', defaultLoad: 'low', tech: 'Active Recall' },
  { keys: ['văn', 'ngữ văn', 'nghị luận', 'tác phẩm'], name: 'Ngữ văn', defaultLoad: 'medium', tech: 'Spaced Repetition' },
  { keys: ['sử', 'lịch sử', 'địa', 'địa lý'], name: 'Lịch Sử', defaultLoad: 'medium', tech: 'Spaced Repetition' },
  { keys: ['tin', 'ict', 'code', 'lập trình', 'web'], name: 'ICT', defaultLoad: 'medium', tech: 'Pomodoro (25/5)' },
  { keys: ['sinh', 'sinh học'], name: 'Sinh học', defaultLoad: 'medium', tech: 'Feynman Technique' },
];

function extractDeadlineFromLine(lower: string, now: Date = new Date()): string | null {
  if (lower.includes('hôm nay')) {
    return formatLocalDateKey(now);
  }
  if (lower.includes('ngày mai')) {
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return formatLocalDateKey(tomorrow);
  }
  const isoMatch = lower.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) {
    const y = isoMatch[1];
    const m = isoMatch[2].padStart(2, '0');
    const d = isoMatch[3].padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const dmyMatch = lower.match(/\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](20\d{2}))?\b/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = dmyMatch[3] ? Number(dmyMatch[3]) : now.getFullYear();
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return null;
}

export function deterministicTxtParser(text: string): ParsedTaskDraft[] {
  const now = new Date();
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*•\d.)]+\s*/, '').trim())
    .filter((l) => l.length > 2);

  return lines.map((line) => {
    const lower = line.toLowerCase();
    let matchedSub: { name: string; defaultLoad: CognitiveLoad; tech: string } = {
      name: 'Tự học chung',
      defaultLoad: 'medium',
      tech: 'Pomodoro (25/5)',
    };

    for (const s of SUBJECT_DICT) {
      if (s.keys.some((k) => lower.includes(k))) {
        matchedSub = s;
        break;
      }
    }

    let duration = 45;
    const minMatch = lower.match(/(\d+)\s*(p|phút|min)/);
    const hrMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(h|giờ|tiếng)/);
    if (minMatch) {
      duration = Math.min(180, Math.max(15, parseInt(minMatch[1], 10)));
    } else if (hrMatch) {
      duration = Math.min(180, Math.max(15, Math.round(parseFloat(hrMatch[1].replace(',', '.')) * 60)));
    }

    let load: CognitiveLoad = matchedSub.defaultLoad;
    if (
      lower.includes('khó') ||
      lower.includes('gấp') ||
      lower.includes('đề thi') ||
      lower.includes('vận dụng cao')
    ) {
      load = 'high';
    } else if (lower.includes('nhẹ') || lower.includes('từ vựng') || lower.includes('chép')) {
      load = 'low';
    }

    let importance: ImportanceLevel = 'medium';
    if (lower.includes('rất quan trọng') || lower.includes('khẩn') || lower.includes('thi thử') || lower.includes('thi ')) {
      importance = 'critical';
    } else if (lower.includes('quan trọng') || lower.includes('gấp') || lower.includes('ưu tiên')) {
      importance = 'high';
    } else if (lower.includes('nhẹ') || lower.includes('tùy')) {
      importance = 'low';
    }

    const deadline = extractDeadlineFromLine(lower, now);

    return {
      title: line.split(',')[0].trim(),
      subject: matchedSub.name,
      duration,
      load,
      importance,
      deadline,
      technique: matchedSub.tech,
    };
  });
}

export interface ParseTasksAiResult {
  tasks: ParsedTaskDraft[];
  quota?: AiDailyQuota;
}

export async function parseTasksWithGeminiProxy(
  rawText: string,
  edgeEndpoint?: string
): Promise<ParseTasksAiResult> {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Vui lòng nhập nội dung hoặc tải file .txt trước.');
  }
  if (trimmed.length > MAX_TXT_CHARS) {
    throw new Error(`Nội dung vượt quá giới hạn ${MAX_TXT_CHARS.toLocaleString()} ký tự.`);
  }

  const customEndpoint = edgeEndpoint?.trim() || '';
  const endpoint = customEndpoint || './api/parse-tasks';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };

  // Firebase auth token
  const auth = getAuth();
  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ rawText: trimmed }),
    signal: AbortSignal.timeout(CLIENT_FETCH_TIMEOUT_MS),
  });

  if (!customEndpoint && (response.status === 404 || response.status === 405)) {
    throw new Error(
      'Web đang chạy dạng tĩnh (không có backend Node). Hãy cấu hình VITE_PARSE_TASKS_EDGE_URL hoặc dùng nút "Phân tích Offline (NLP cục bộ)".'
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || `Lỗi máy chủ (${response.status})`);
  }

  if (!Array.isArray(data?.tasks)) {
    throw new Error('Dữ liệu trả về từ AI không đúng định dạng danh sách.');
  }

  const tasks: ParsedTaskDraft[] = data.tasks.map((item: Partial<ParsedTaskDraft>) => ({
    title: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : 'Nhiệm vụ tự học',
    subject: typeof item.subject === 'string' && item.subject.trim() ? item.subject.trim() : 'Tự học chung',
    duration:
      typeof item.duration === 'number' && Number.isFinite(item.duration)
        ? Math.min(180, Math.max(15, Math.round(item.duration)))
        : 45,
    load: item.load === 'high' || item.load === 'medium' || item.load === 'low' ? item.load : 'medium',
    importance:
      item.importance === 'critical' ||
      item.importance === 'high' ||
      item.importance === 'medium' ||
      item.importance === 'low'
        ? item.importance
        : 'medium',
    deadline: typeof item.deadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.deadline) ? item.deadline : null,
    technique: typeof item.technique === 'string' && item.technique.trim() ? item.technique.trim() : 'Pomodoro (25/5)',
  }));

  const quota: AiDailyQuota | undefined =
    data?.quota && typeof data.quota.remaining === 'number'
      ? {
          used: Number(data.quota.used ?? 0),
          limit: Number(data.quota.limit ?? 5),
          remaining: Number(data.quota.remaining ?? 0),
        }
      : undefined;

  return { tasks, quota };
}

export interface AutoScheduleAiInput {
  todayDateKey: string;
  todayDayKey: string;
  allowedSlot: TimeSlot;
  goldenSlot: TimeSlot;
  avoidLateNight: boolean;
  fixedBusySlots: FixedBusySlot[];
  horizonDays: HorizonDaySlot[];
  tasks: Array<Pick<TaskItem, 'id' | 'title' | 'subject' | 'duration' | 'load' | 'importance' | 'deadline'>>;
}

export interface AutoScheduleAiResult {
  assignments: AiScheduleAssignment[];
  note?: string;
  quota?: AiMonthlyScheduleQuota;
}

export function resolveAutoScheduleEdgeUrl(): string {
  const explicit = (import.meta.env.VITE_AUTO_SCHEDULE_EDGE_URL || '').trim();
  if (explicit) return explicit;
  const parseUrl = (import.meta.env.VITE_PARSE_TASKS_EDGE_URL || '').trim();
  if (parseUrl && parseUrl.includes('/parse-tasks')) {
    return parseUrl.replace(/\/parse-tasks\/?$/, '/auto-schedule');
  }
  return '';
}

export async function requestAiAutoSchedule(
  payload: AutoScheduleAiInput,
  edgeEndpoint?: string
): Promise<AutoScheduleAiResult> {
  const customEndpoint = (edgeEndpoint || resolveAutoScheduleEdgeUrl()).trim();
  const endpoint = customEndpoint || './api/auto-schedule';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };

  // Firebase auth token
  const auth = getAuth();
  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(CLIENT_FETCH_TIMEOUT_MS),
  });

  if (!customEndpoint && (response.status === 404 || response.status === 405)) {
    throw new Error(
      'Web đang chạy dạng tĩnh chưa gắn Edge Function xếp lịch (VITE_AUTO_SCHEDULE_EDGE_URL). Hãy dùng "Bộ Máy Hệ Thống" (miễn phí).'
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || `Lỗi máy chủ (${response.status})`);
  }

  const assignments: AiScheduleAssignment[] = Array.isArray(data?.assignments) ? data.assignments : [];
  const quota: AiMonthlyScheduleQuota | undefined =
    data?.quota && typeof data.quota.remaining === 'number'
      ? {
          used: Number(data.quota.used ?? 1),
          limit: Number(data.quota.limit ?? 1),
          remaining: Number(data.quota.remaining ?? 0),
          month: typeof data.quota.month === 'string' ? data.quota.month : new Date().toISOString().slice(0, 7),
        }
      : undefined;

  return {
    assignments,
    note: typeof data?.note === 'string' ? data.note : '',
    quota,
  };
}
