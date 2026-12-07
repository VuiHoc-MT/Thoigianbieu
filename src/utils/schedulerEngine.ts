import type {
  BufferBlock,
  DayKey,
  FixedBusySlot,
  ImportanceLevel,
  RelaxBlock,
  RelaxTaskItem,
  RolePresetKey,
  SchedulerDataState,
  TaskItem,
  TimeSlot,
} from '../types/scheduler';

export const DAYS: DayKey[] = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export const DAY_LABELS: Record<DayKey, string> = {
  T2: 'Thứ 2',
  T3: 'Thứ 3',
  T4: 'Thứ 4',
  T5: 'Thứ 5',
  T6: 'Thứ 6',
  T7: 'Thứ 7',
  CN: 'Chủ Nhật',
};

const FULL_DAY_NAMES = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const JS_DAY_TO_KEY: DayKey[] = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export const DAY_START_MIN = 7 * 60; // 07:00 (420)
export const DAY_END_MIN = 23 * 60; // 23:00 (1380)
export const GRID_STEP_MIN = 30; // 30-minute timeline slots

export const HALF_HOUR_SLOTS: number[] = Array.from(
  { length: (DAY_END_MIN - DAY_START_MIN) / GRID_STEP_MIN },
  (_, i) => DAY_START_MIN + i * GRID_STEP_MIN
);

export const DEFAULT_RELAX_TASKS: RelaxTaskItem[] = [
  {
    id: 'relax_1',
    title: 'Nghe nhạc thư giãn / Nhắm mắt nghỉ ngơi',
    duration: 30,
    preferredPeriod: 'afternoon',
    enabled: true,
  },
  {
    id: 'relax_2',
    title: 'Đi bộ / Giãn cơ nhẹ nhàng',
    duration: 30,
    preferredPeriod: 'evening',
    enabled: true,
  },
  {
    id: 'relax_3',
    title: 'Đọc sách giải trí / Uống trà thư giãn',
    duration: 45,
    preferredPeriod: 'any',
    enabled: true,
  },
];

// -------------------------------------------------------------------------
// DATE & MULTI-WEEK HELPERS
// -------------------------------------------------------------------------
export function getMondayOfWeek(date: Date = new Date()): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0 = Sun, 1 = Mon...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatWeekKey(monday: Date): string {
  return formatLocalDateKey(monday);
}

export function getCurrentWeekKey(now: Date = new Date()): string {
  return formatWeekKey(getMondayOfWeek(now));
}

export function getTodayDayKey(now: Date = new Date()): DayKey {
  return JS_DAY_TO_KEY[now.getDay()];
}

export function parseWeekKey(weekKey: string): Date {
  const [y, m, d] = weekKey.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return getMondayOfWeek();
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

export function addWeeksToKey(weekKey: string, deltaWeeks: number): string {
  const monday = parseWeekKey(weekKey);
  monday.setDate(monday.getDate() + deltaWeeks * 7);
  return formatWeekKey(monday);
}

export function getDateForWeekDay(weekKey: string, day: DayKey): Date {
  const monday = parseWeekKey(weekKey);
  const offset = DAYS.indexOf(day);
  const result = new Date(monday);
  result.setDate(monday.getDate() + (offset >= 0 ? offset : 0));
  return result;
}

export function getDateKeyForWeekDay(weekKey: string, day: DayKey): string {
  return formatLocalDateKey(getDateForWeekDay(weekKey, day));
}

export function formatShortDate(date: Date): string {
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}/${m}`;
}

export function formatDeadlineDisplay(dateKey?: string | null): string | null {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [, m, d] = dateKey.split('-');
  return `${d}/${m}`;
}

export function formatWeekRangeLabel(weekKey: string): string {
  const monday = parseWeekKey(weekKey);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return `${formatShortDate(monday)} – ${formatShortDate(sunday)}/${sunday.getFullYear()}`;
}

export function formatVietnameseToday(now: Date = new Date()): string {
  const dayName = FULL_DAY_NAMES[now.getDay()];
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();
  return `${dayName}, ${d}/${m}/${y}`;
}

export interface WeekDayMeta {
  day: DayKey;
  label: string;
  dateStr: string;
  dateKey: string;
  dateObj: Date;
  isToday: boolean;
  isPast: boolean;
}

export function getWeekDaysMeta(weekKey: string, now: Date = new Date()): WeekDayMeta[] {
  const monday = parseWeekKey(weekKey);
  const todayKey = formatLocalDateKey(now);
  return DAYS.map((day, idx) => {
    const dateObj = new Date(monday);
    dateObj.setDate(monday.getDate() + idx);
    const dateKey = formatLocalDateKey(dateObj);
    const isToday = dateKey === todayKey;
    const isPast = dateKey < todayKey;

    return {
      day,
      label: DAY_LABELS[day],
      dateStr: formatShortDate(dateObj),
      dateKey,
      dateObj,
      isToday,
      isPast,
    };
  });
}

export function getWeekOffsetFromCurrent(weekKey: string, currentWeekKey: string): number {
  const target = parseWeekKey(weekKey);
  const current = parseWeekKey(currentWeekKey);
  const targetUtc = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
  const currentUtc = Date.UTC(current.getFullYear(), current.getMonth(), current.getDate());
  return Math.round((targetUtc - currentUtc) / (7 * 24 * 60 * 60 * 1000));
}

export function getRelativeWeekLabel(weekKey: string, currentWeekKey: string): string {
  const diff = getWeekOffsetFromCurrent(weekKey, currentWeekKey);
  if (diff === 0) return 'Tuần này';
  if (diff === 1) return 'Tuần sau';
  if (diff === -1) return 'Tuần trước';
  if (diff > 1) return `+${diff} tuần`;
  return `${diff} tuần`;
}

export interface WeekColumnMeta extends WeekDayMeta {
  weekKey: string;
  weekLabel: string;
  isWeekStart: boolean;
}

export function buildContinuousWeekColumns(
  anchorWeekKey: string,
  weeksBefore: number,
  weeksAfter: number,
  now: Date,
  currentWeekKey: string
): WeekColumnMeta[] {
  const columns: WeekColumnMeta[] = [];
  for (let offset = -weeksBefore; offset <= weeksAfter; offset++) {
    const wk = addWeeksToKey(anchorWeekKey, offset);
    const weekLabel = getRelativeWeekLabel(wk, currentWeekKey);
    const daysMeta = getWeekDaysMeta(wk, now);
    daysMeta.forEach((meta, dayIdx) => {
      columns.push({
        ...meta,
        weekKey: wk,
        weekLabel,
        isWeekStart: dayIdx === 0,
      });
    });
  }
  return columns;
}

export function getTaskWeekKey(task: TaskItem, fallbackWeekKey: string): string | null {
  if (!task.scheduledDay) return null;
  return task.scheduledWeek || fallbackWeekKey;
}

export function getBufferWeekKey(buf: BufferBlock, fallbackWeekKey: string): string {
  return buf.weekKey || fallbackWeekKey;
}

export function getRelaxWeekKey(rel: RelaxBlock, fallbackWeekKey: string): string {
  return rel.weekKey || fallbackWeekKey;
}

// -------------------------------------------------------------------------
// TIME & INTERVAL HELPERS
// -------------------------------------------------------------------------
export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.trim().split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return DAY_START_MIN;
  return h * 60 + m;
}

export function parseSlotRange(slot: TimeSlot): { startMin: number; endMin: number } {
  const parts = slot.split('-');
  if (parts.length !== 2) {
    return { startMin: DAY_START_MIN, endMin: DAY_END_MIN };
  }
  const startMin = Math.max(DAY_START_MIN, Math.min(DAY_END_MIN, parseTimeToMinutes(parts[0])));
  const endMin = Math.max(DAY_START_MIN, Math.min(DAY_END_MIN, parseTimeToMinutes(parts[1])));
  return {
    startMin,
    endMin: endMin > startMin ? endMin : Math.min(DAY_END_MIN, startMin + 30),
  };
}

export function formatMinutes(totalMin: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMin)));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function formatMinuteRange(startMin: number, durationMin: number): string {
  return `${formatMinutes(startMin)}-${formatMinutes(startMin + durationMin)}`;
}

export function roundUpToStep(totalMin: number, step = 15): number {
  return Math.ceil(totalMin / step) * step;
}

export function getTaskStartMin(task: TaskItem): number | null {
  if (!task.scheduledDay) return null;
  if (typeof task.scheduledStartMin === 'number') return task.scheduledStartMin;
  if (task.scheduledSlot) return parseSlotRange(task.scheduledSlot).startMin;
  return null;
}

export function getBufferStartMin(buf: BufferBlock): number {
  if (typeof buf.startMin === 'number') return buf.startMin;
  return parseSlotRange(buf.slot).startMin;
}

export function getBufferDuration(buf: BufferBlock): number {
  return typeof buf.duration === 'number' && buf.duration > 0 ? buf.duration : 45;
}

export function intervalsOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export interface OccupiedInterval {
  startMin: number;
  endMin: number;
  kind: 'busy' | 'task' | 'buffer';
}

export function getOccupiedIntervalsForDay(
  fixedBusySlots: FixedBusySlot[],
  tasks: TaskItem[],
  bufferBlocks: BufferBlock[],
  day: DayKey,
  targetWeekKey: string,
  currentWeekKey: string,
  ignoreTaskId?: string
): OccupiedInterval[] {
  const list: OccupiedInterval[] = [];

  for (const b of fixedBusySlots) {
    if (b.days.includes(day)) {
      const { startMin, endMin } = parseSlotRange(b.slot);
      list.push({ startMin, endMin, kind: 'busy' });
    }
  }

  for (const t of tasks) {
    if (t.id === ignoreTaskId || t.scheduledDay !== day) continue;
    if (getTaskWeekKey(t, currentWeekKey) !== targetWeekKey) continue;
    const startMin = getTaskStartMin(t);
    if (startMin !== null) {
      list.push({ startMin, endMin: startMin + t.duration, kind: 'task' });
    }
  }

  for (const buf of bufferBlocks) {
    if (buf.day !== day) continue;
    if (getBufferWeekKey(buf, currentWeekKey) !== targetWeekKey) continue;
    const startMin = getBufferStartMin(buf);
    const dur = getBufferDuration(buf);
    list.push({ startMin, endMin: startMin + dur, kind: 'buffer' });
  }

  return list.sort((a, b) => a.startMin - b.startMin);
}

export function findAvailableStartInWindow(
  state: SchedulerDataState,
  day: DayKey,
  targetStartMin: number,
  duration: number,
  targetWeekKey: string,
  currentWeekKey: string,
  ignoreTaskId?: string
): { ok: true; startMin: number } | { ok: false; reason: string } {
  const occupied = getOccupiedIntervalsForDay(
    state.fixedBusySlots,
    state.tasks,
    state.bufferBlocks,
    day,
    targetWeekKey,
    currentWeekKey,
    ignoreTaskId
  );

  const hittingBusy = occupied.find(
    (o) => o.kind === 'busy' && targetStartMin >= o.startMin && targetStartMin < o.endMin
  );
  if (hittingBusy) {
    return { ok: false, reason: 'Không thể xếp vào khung giờ bận cố định của Role!' };
  }

  const isRangeFree = (start: number, end: number) => {
    if (start < DAY_START_MIN || end > DAY_END_MIN) return false;
    return !occupied.some((o) => intervalsOverlap(start, end, o.startMin, o.endMin));
  };

  if (isRangeFree(targetStartMin, targetStartMin + duration)) {
    return { ok: true, startMin: targetStartMin };
  }

  const overlappingNonBusy = occupied.filter(
    (o) =>
      o.kind !== 'busy' &&
      intervalsOverlap(targetStartMin, targetStartMin + GRID_STEP_MIN, o.startMin, o.endMin)
  );
  for (const block of overlappingNonBusy) {
    const candidateStart = block.endMin;
    if (
      candidateStart >= targetStartMin &&
      candidateStart < targetStartMin + GRID_STEP_MIN &&
      isRangeFree(candidateStart, candidateStart + duration)
    ) {
      return { ok: true, startMin: candidateStart };
    }
  }

  const futureBusy = occupied.find(
    (o) => o.kind === 'busy' && intervalsOverlap(targetStartMin, targetStartMin + duration, o.startMin, o.endMin)
  );
  if (futureBusy) {
    return {
      ok: false,
      reason: `Nhiệm vụ dài ${duration}p bị chạm vào giờ bận (${formatMinutes(futureBusy.startMin)}-${formatMinutes(futureBusy.endMin)}).`,
    };
  }

  return {
    ok: false,
    reason: `Không đủ ${duration} phút trống liên tiếp từ ${formatMinutes(targetStartMin)}.`,
  };
}

export function createInitialSchedulerState(now: Date = new Date()): SchedulerDataState {
  const plusDays = (days: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
    return formatLocalDateKey(d);
  };

  return {
    role: 'student_hs',
    roleName: 'Học sinh THPT (10A7)',
    goldenSlot: '19:00-21:00',
    allowedSlot: '07:00-23:00',
    bufferCount: 2,
    lastRawTxt: '',
    fixedBusySlots: [
      { id: 'b1', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '07:00-09:00', label: 'Học chính khóa Sáng' },
      { id: 'b2', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '09:00-11:00', label: 'Học chính khóa Sáng' },
      { id: 'b3', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '13:30-15:30', label: 'Học chính khóa Chiều' },
    ],
    relaxTasks: DEFAULT_RELAX_TASKS.map((r) => ({ ...r })),
    aiBrain: {
      sessionsAnalyzed: 39,
      timeMultiplier: 1.1,
      avoidLateNight: true,
      subjectTechniques: {
        'Hóa học': 'Feynman Technique',
        Toán: 'Deep Work (60p)',
        'Tiếng Anh': 'Active Recall',
        'Ngữ văn': 'Spaced Repetition',
        ICT: 'Pomodoro (25/5)',
      },
      learnedRules: [
        'Khung 21:00–23:00 có tỷ lệ suy giảm chú ý 66,7% -> Hạn chế xếp môn tư duy nặng.',
        'Tự động nhân hệ số 1.10x vào thời lượng ước tính để tránh ảo tưởng lập kế hoạch.',
        'Bắt buộc chèn 2 khung Buffer Time (45p) và lấp ô trống bằng Nhiệm vụ Relax cố định.',
      ],
    },
    tasks: [
      {
        id: 't1',
        title: 'Giải trọn vẹn 1 đề thi thử Toán HKI',
        subject: 'Toán',
        duration: 60,
        load: 'high',
        importance: 'critical',
        deadline: plusDays(2),
        technique: 'Deep Work (60p)',
        scheduledDay: null,
        scheduledSlot: null,
        scheduledStartMin: null,
        scheduledWeek: null,
      },
      {
        id: 't2',
        title: 'Hệ thống sơ đồ phản ứng & 3 bài tập Hóa',
        subject: 'Hóa học',
        duration: 45,
        load: 'high',
        importance: 'high',
        deadline: plusDays(3),
        technique: 'Feynman Technique',
        scheduledDay: null,
        scheduledSlot: null,
        scheduledStartMin: null,
        scheduledWeek: null,
      },
      {
        id: 't3',
        title: 'Thuộc 20 từ vựng mới & đặt câu Tiếng Anh',
        subject: 'Tiếng Anh',
        duration: 45,
        load: 'low',
        importance: 'medium',
        deadline: plusDays(4),
        technique: 'Active Recall',
        scheduledDay: null,
        scheduledSlot: null,
        scheduledStartMin: null,
        scheduledWeek: null,
      },
      {
        id: 't4',
        title: 'Lập dàn ý nghị luận & thuộc dẫn chứng Văn',
        subject: 'Ngữ văn',
        duration: 45,
        load: 'medium',
        importance: 'high',
        deadline: plusDays(5),
        technique: 'Spaced Repetition',
        scheduledDay: null,
        scheduledSlot: null,
        scheduledStartMin: null,
        scheduledWeek: null,
      },
      {
        id: 't5',
        title: 'Hoàn thiện module code dự án ICT',
        subject: 'ICT',
        duration: 45,
        load: 'medium',
        importance: 'critical',
        deadline: plusDays(6),
        technique: 'Pomodoro (25/5)',
        scheduledDay: null,
        scheduledSlot: null,
        scheduledStartMin: null,
        scheduledWeek: null,
      },
      {
        id: 't6',
        title: 'Ôn tập 10 bài Vật lý vận dụng cao',
        subject: 'Vật lý',
        duration: 60,
        load: 'high',
        importance: 'medium',
        deadline: plusDays(8),
        technique: 'Deep Work (60p)',
        scheduledDay: null,
        scheduledSlot: null,
        scheduledStartMin: null,
        scheduledWeek: null,
      },
    ],
    bufferBlocks: [],
    relaxBlocks: [],
    feedbackLogs: [
      {
        subject: 'Tiếng Anh',
        slot: '07:00-09:00',
        focus: 3,
        completion: 40,
        cause: 'Thông báo MXH / Game',
        adjustment: 'Bật Pomodoro 25/5 & khóa thông báo',
      },
      {
        subject: 'Toán',
        slot: '19:00-21:00',
        focus: 9,
        completion: 100,
        cause: 'Tập trung tốt',
        adjustment: 'Xác nhận 19:00-21:00 là Giờ Vàng',
      },
    ],
    sharedUsers: [],
  };
}

// -------------------------------------------------------------------------
// DATE-AWARE HORIZON (FROM TODAY THROUGH NEXT WEEK)
// -------------------------------------------------------------------------
export interface HorizonDaySlot {
  weekKey: string;
  day: DayKey;
  dateKey: string;
  isToday: boolean;
  minAllowedStartMin: number; // clamped to current time on today, otherwise allowedStartMin
  maxAllowedEndMin: number;
}

export function buildSchedulingHorizon(
  selectedWeekKey: string,
  now: Date,
  allowedSlot: TimeSlot
): {
  horizonDays: HorizonDaySlot[];
  horizonWeekKeys: string[];
  todayDateKey: string;
  todayDayKey: DayKey;
} {
  const currentWeekKey = getCurrentWeekKey(now);
  const todayDateKey = formatLocalDateKey(now);
  const todayDayKey = getTodayDayKey(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const roundedNowMin = roundUpToStep(nowMin, 15);
  const allowedRange = parseSlotRange(allowedSlot || '07:00-23:00');

  // If viewing current week or past week, anchor scheduling strictly from TODAY through end of NEXT week.
  // If viewing a future week, start from Monday of selectedWeekKey through end of the following week.
  const baseWeekKey = selectedWeekKey > currentWeekKey ? selectedWeekKey : currentWeekKey;
  const nextWeekKey = addWeeksToKey(baseWeekKey, 1);
  const candidateWeeks = [baseWeekKey, nextWeekKey];

  const horizonDays: HorizonDaySlot[] = [];
  for (const wk of candidateWeeks) {
    for (const day of DAYS) {
      const dateKey = getDateKeyForWeekDay(wk, day);
      if (dateKey < todayDateKey) continue; // Never schedule in the past
      const isToday = dateKey === todayDateKey;
      // Always include today (if not past), even if no time left.
      // minAllowedStartMin will be clamped by placement logic.
      const minStart = isToday
        ? Math.max(allowedRange.startMin, Math.min(roundedNowMin, allowedRange.endMin))
        : allowedRange.startMin;

      horizonDays.push({
        weekKey: wk,
        day,
        dateKey,
        isToday,
        minAllowedStartMin: minStart,
        maxAllowedEndMin: allowedRange.endMin,
      });
    }
  }

  return {
    horizonDays,
    horizonWeekKeys: Array.from(new Set(horizonDays.map((d) => d.weekKey))),
    todayDateKey,
    todayDayKey,
  };
}

function findFirstFreeStartInRange(
  occupied: OccupiedInterval[],
  windowStart: number,
  windowEnd: number,
  duration: number
): number | null {
  if (windowEnd - windowStart < duration) return null;

  const sorted = occupied
    .filter((o) => intervalsOverlap(windowStart, windowEnd, o.startMin, o.endMin))
    .sort((a, b) => a.startMin - b.startMin);

  let cursor = windowStart;
  for (const block of sorted) {
    if (block.startMin - cursor >= duration) {
      return cursor;
    }
    if (block.endMin > cursor) {
      cursor = block.endMin;
    }
  }
  if (windowEnd - cursor >= duration) {
    return cursor;
  }
  return null;
}

function getAllFreeIntervalsInRange(
  occupied: OccupiedInterval[],
  windowStart: number,
  windowEnd: number
): Array<{ startMin: number; endMin: number }> {
  if (windowEnd <= windowStart) return [];
  const sorted = occupied
    .filter((o) => intervalsOverlap(windowStart, windowEnd, o.startMin, o.endMin))
    .sort((a, b) => a.startMin - b.startMin);

  const gaps: Array<{ startMin: number; endMin: number }> = [];
  let cursor = windowStart;
  for (const block of sorted) {
    if (block.startMin > cursor) {
      gaps.push({ startMin: cursor, endMin: block.startMin });
    }
    if (block.endMin > cursor) {
      cursor = block.endMin;
    }
  }
  if (cursor < windowEnd) {
    gaps.push({ startMin: cursor, endMin: windowEnd });
  }
  return gaps;
}

const IMPORTANCE_RANK: Record<ImportanceLevel, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

const LOAD_RANK = { high: 3, medium: 2, low: 1 };

export function compareTasksForPriority(a: TaskItem, b: TaskItem): number {
  const aDeadline = a.deadline && /^\d{4}-\d{2}-\d{2}$/.test(a.deadline) ? a.deadline : '9999-12-31';
  const bDeadline = b.deadline && /^\d{4}-\d{2}-\d{2}$/.test(b.deadline) ? b.deadline : '9999-12-31';

  // 1. Earliest deadline first (tasks with explicit deadlines come before tasks without deadlines)
  if (aDeadline !== bDeadline) {
    return aDeadline.localeCompare(bDeadline);
  }

  // 2. Importance level descending
  const aImp = IMPORTANCE_RANK[a.importance ?? 'medium'];
  const bImp = IMPORTANCE_RANK[b.importance ?? 'medium'];
  if (aImp !== bImp) return bImp - aImp;

  // 3. Cognitive load descending
  if (LOAD_RANK[a.load] !== LOAD_RANK[b.load]) {
    return LOAD_RANK[b.load] - LOAD_RANK[a.load];
  }

  // 4. Longer sessions first for better bin-packing
  return b.duration - a.duration;
}

function getPeriodFromStartMin(startMin: number): 'morning' | 'afternoon' | 'evening' {
  if (startMin < 12 * 60) return 'morning';
  if (startMin < 18 * 60) return 'afternoon';
  return 'evening';
}

export function populateRelaxBlocksForHorizon(
  fixedBusySlots: FixedBusySlot[],
  tasks: TaskItem[],
  bufferBlocks: BufferBlock[],
  existingRelaxBlocks: RelaxBlock[],
  relaxTasks: RelaxTaskItem[],
  horizonDays: HorizonDaySlot[],
  horizonWeekKeys: string[],
  currentWeekKey: string
): RelaxBlock[] {
  const preservedRelax = existingRelaxBlocks.filter(
    (r) => !horizonWeekKeys.includes(getRelaxWeekKey(r, currentWeekKey))
  );

  const enabledRelax = (relaxTasks || []).filter((r) => r.enabled && r.title.trim() && r.duration >= 15);
  if (enabledRelax.length === 0) {
    return preservedRelax;
  }

  const nextRelax: RelaxBlock[] = [...preservedRelax];
  let rrIndex = 0;

  for (const daySlot of horizonDays) {
    const occ = getOccupiedIntervalsForDay(
      fixedBusySlots,
      tasks,
      bufferBlocks,
      daySlot.day,
      daySlot.weekKey,
      currentWeekKey
    );

    const freeGaps = getAllFreeIntervalsInRange(
      occ,
      daySlot.minAllowedStartMin,
      daySlot.maxAllowedEndMin
    );

    const usedPeriods = new Set<string>();
    let placedToday = 0;

    for (const gap of freeGaps) {
      let cursor = gap.startMin;
      while (cursor + 15 <= gap.endMin && placedToday < 3) {
        const period = getPeriodFromStartMin(cursor);
        if (usedPeriods.has(period)) {
          // Move cursor to next period boundary if gap spans across periods
          if (period === 'morning' && gap.endMin > 12 * 60) {
            cursor = Math.max(cursor, 12 * 60);
            continue;
          }
          if (period === 'afternoon' && gap.endMin > 18 * 60) {
            cursor = Math.max(cursor, 18 * 60);
            continue;
          }
          break;
        }

        const remainingGap = gap.endMin - cursor;
        // Prefer a relax task matching period & fitting remaining gap
        const matchingPeriod = enabledRelax.filter(
          (rt) =>
            rt.duration <= remainingGap &&
            (rt.preferredPeriod === period || rt.preferredPeriod === 'any')
        );
        const candidates =
          matchingPeriod.length > 0
            ? matchingPeriod
            : enabledRelax.filter((rt) => rt.duration <= remainingGap);

        if (candidates.length === 0) {
          break;
        }

        const chosen = candidates[rrIndex % candidates.length];
        rrIndex++;

        nextRelax.push({
          id: `rel_${daySlot.weekKey}_${daySlot.day}_${cursor}_${rrIndex}`,
          relaxTaskId: chosen.id,
          day: daySlot.day,
          startMin: cursor,
          duration: chosen.duration,
          weekKey: daySlot.weekKey,
          slot: formatMinuteRange(cursor, chosen.duration),
          title: chosen.title,
          blockType: 'relax',
        });

        usedPeriods.add(period);
        placedToday++;
        // Advance past this relax block + breathing room before another period
        cursor += chosen.duration + 90;
      }
    }
  }

  return nextRelax;
}

function placeBuffersAcrossHorizon(
  fixedBusySlots: FixedBusySlot[],
  tasks: TaskItem[],
  existingBuffers: BufferBlock[],
  bufferCount: number,
  horizonDays: HorizonDaySlot[],
  horizonWeekKeys: string[],
  currentWeekKey: string
): BufferBlock[] {
  const otherWeekBuffers = existingBuffers.filter(
    (b) => !horizonWeekKeys.includes(getBufferWeekKey(b, currentWeekKey))
  );
  const nextBuffers: BufferBlock[] = [...otherWeekBuffers];

  if (horizonDays.length === 0 || bufferCount <= 0) return nextBuffers;

  // Prefer placing buffers in the primary week first (T4 21:00, CN 15:30, T6 21:00), then any valid future slot
  const primaryWeekKey = horizonDays[0].weekKey;
  const preferredOrder: Array<{ day: DayKey; prefStart: number; prefEnd: number }> = [
    { day: 'T4', prefStart: 21 * 60, prefEnd: 23 * 60 },
    { day: 'CN', prefStart: 15 * 60 + 30, prefEnd: 18 * 60 },
    { day: 'T6', prefStart: 21 * 60, prefEnd: 23 * 60 },
  ];

  let placedCount = 0;

  for (const pref of preferredOrder) {
    if (placedCount >= bufferCount) break;
    const matchSlot =
      horizonDays.find((h) => h.weekKey === primaryWeekKey && h.day === pref.day) ??
      horizonDays.find((h) => h.day === pref.day);
    if (!matchSlot) continue;

    const winStart = Math.max(matchSlot.minAllowedStartMin, pref.prefStart);
    const winEnd = Math.min(matchSlot.maxAllowedEndMin, pref.prefEnd);
    const occ = getOccupiedIntervalsForDay(
      fixedBusySlots,
      tasks,
      nextBuffers,
      matchSlot.day,
      matchSlot.weekKey,
      currentWeekKey
    );
    const start = findFirstFreeStartInRange(occ, winStart, winEnd, 45);
    if (start !== null) {
      nextBuffers.push({
        day: matchSlot.day,
        startMin: start,
        duration: 45,
        weekKey: matchSlot.weekKey,
        slot: formatMinuteRange(start, 45),
        label: 'Buffer Time (45p Dự phòng)',
        blockType: 'buffer',
      });
      placedCount++;
    }
  }

  // Fallback if preferred days were already in the past for this week
  if (placedCount < bufferCount) {
    for (const daySlot of horizonDays) {
      if (placedCount >= bufferCount) break;
      const occ = getOccupiedIntervalsForDay(
        fixedBusySlots,
        tasks,
        nextBuffers,
        daySlot.day,
        daySlot.weekKey,
        currentWeekKey
      );
      const winStart = Math.max(daySlot.minAllowedStartMin, 15 * 60);
      const start = findFirstFreeStartInRange(occ, winStart, daySlot.maxAllowedEndMin, 45);
      if (start !== null) {
        nextBuffers.push({
          day: daySlot.day,
          startMin: start,
          duration: 45,
          weekKey: daySlot.weekKey,
          slot: formatMinuteRange(start, 45),
          label: 'Buffer Time (45p Dự phòng)',
          blockType: 'buffer',
        });
        placedCount++;
      }
    }
  }

  return nextBuffers;
}

export interface AutoScheduleSummary {
  scheduledCount: number;
  unscheduledCount: number;
  missedDeadlineCount: number;
  relaxCount: number;
  horizonRangeLabel: string;
}

export function runAutoSchedulerEngine(
  state: SchedulerDataState,
  selectedWeekKey: string,
  now: Date = new Date()
): { nextState: SchedulerDataState; summary: AutoScheduleSummary } {
  const currentWeekKey = getCurrentWeekKey(now);
  const { horizonDays, horizonWeekKeys } = buildSchedulingHorizon(
    selectedWeekKey,
    now,
    state.allowedSlot || '07:00-23:00'
  );

  // Clear/re-pack tasks that are unscheduled OR fall inside the active horizon weeks
  const nextTasks: TaskItem[] = state.tasks.map((t) => {
    const taskWeek = getTaskWeekKey(t, currentWeekKey);
    if (!t.scheduledDay || (taskWeek && horizonWeekKeys.includes(taskWeek))) {
      return {
        ...t,
        scheduledDay: null,
        scheduledSlot: null,
        scheduledStartMin: null,
        scheduledWeek: null,
      };
    }
    return { ...t };
  });

  const nextBuffers = placeBuffersAcrossHorizon(
    state.fixedBusySlots,
    nextTasks,
    state.bufferBlocks,
    state.bufferCount,
    horizonDays,
    horizonWeekKeys,
    currentWeekKey
  );

  const targetIndices = nextTasks
    .map((t, idx) => ({ t, idx }))
    .filter(({ t }) => !t.scheduledDay)
    .sort((a, b) => compareTasksForPriority(a.t, b.t))
    .map((x) => x.idx);

  const goldenRange = parseSlotRange(state.goldenSlot || '19:00-21:00');
  
  // Track high-load minutes per day (key: dateKey)
  const highLoadMinutesPerDay = new Map<string, number>();
  // Track number of high-load periods per day
  const highLoadPeriodsPerDay = new Map<string, number>();
  
  const MAX_HIGH_LOAD_PER_DAY = 90; // 2 periods of 45min = 90min max
  const MAX_HIGH_PERIODS_PER_DAY = 2; // max 2 periods (45min each)
  const BREAK_MINUTES = 5; // 5 min break between periods
  const MAX_PERIODS_PER_DAY_SINGLE_TASK = 3; // max 3 periods for a single task

  let scheduledCount = 0;
  let unscheduledCount = 0;
  let missedDeadlineCount = 0;

  // Helper to calculate periods for a task duration
  const getPeriods = (duration: number) => Math.ceil(duration / 45);
  // Helper to calculate effective duration including breaks
  const getEffectiveDuration = (duration: number) => {
    const periods = getPeriods(duration);
    if (periods <= 1) return duration;
    return duration + (periods - 1) * BREAK_MINUTES;
  };
  // Helper to check if task would exceed daily high-load limit
  const wouldExceedHighLoadLimit = (dateKey: string, taskDuration: number) => {
    const currentHighLoad = highLoadMinutesPerDay.get(dateKey) ?? 0;
    const currentPeriods = highLoadPeriodsPerDay.get(dateKey) ?? 0;
    const taskPeriods = getPeriods(taskDuration);
    // Only apply high-load limits to high-load tasks
    return currentHighLoad + taskDuration > MAX_HIGH_LOAD_PER_DAY || 
           currentPeriods + taskPeriods > MAX_HIGH_PERIODS_PER_DAY;
  };

  // Helper to get occupied intervals including scheduled tasks for a day
  const getOccupiedIntervalsForDayWithTasks = (
    day: DayKey,
    weekKey: string,
    tasks: TaskItem[]
  ): OccupiedInterval[] => {
    const baseIntervals = getOccupiedIntervalsForDay(
      state.fixedBusySlots,
      tasks,
      nextBuffers,
      day,
      weekKey,
      currentWeekKey
    );
      // Add already scheduled tasks for this day
      const scheduledOnDay = tasks.filter(
        t => t.scheduledDay === day && getTaskWeekKey(t, currentWeekKey) === weekKey
      );
      const taskIntervals: OccupiedInterval[] = scheduledOnDay.map(t => ({
        startMin: t.scheduledStartMin ?? 0,
        endMin: (t.scheduledStartMin ?? 0) + getEffectiveDuration(t.duration),
        kind: 'task' as const,
      }));
      return [...baseIntervals, ...taskIntervals].sort((a, b) => a.startMin - b.startMin);
  };

  for (const idx of targetIndices) {
    const task = nextTasks[idx];
    const hasDeadline = Boolean(task.deadline && /^\d{4}-\d{2}-\d{2}$/.test(task.deadline));
    const onTimeDays = hasDeadline
      ? horizonDays.filter((h) => h.dateKey <= (task.deadline as string))
      : horizonDays;

    const tryPlaceInCandidates = (candidateDays: HorizonDaySlot[]): { weekKey: string; day: DayKey; startMin: number; dateKey: string } | null => {
      const isHighLoad = task.load === 'high';
      const effectiveDuration = isHighLoad ? getEffectiveDuration(task.duration) : task.duration;
      const taskPeriods = getPeriods(task.duration);
      
      // For high-load tasks, limit to 2 periods per day, spread across days
      if (isHighLoad && taskPeriods > MAX_HIGH_PERIODS_PER_DAY) {
        // Split task across multiple days if needed
        // For now, skip if it would exceed - let it be placed on another day
      }

      const prioritizeGolden =
        task.load === 'high' || task.importance === 'critical' || task.importance === 'high';

      if (prioritizeGolden) {
        for (const h of candidateDays) {
          // Check high-load limit for this day
          if (isHighLoad && wouldExceedHighLoadLimit(h.dateKey, task.duration)) {
            continue;
          }
          
          const gStart = Math.max(h.minAllowedStartMin, goldenRange.startMin);
          const gEnd = Math.min(h.maxAllowedEndMin, goldenRange.endMin);
          if (gEnd - gStart < effectiveDuration) continue;

          const occ = getOccupiedIntervalsForDayWithTasks(h.day, h.weekKey, nextTasks);
          const start = findFirstFreeStartInRange(occ, gStart, gEnd, effectiveDuration);
          if (start !== null) {
            return { weekKey: h.weekKey, day: h.day, startMin: start, dateKey: h.dateKey };
          }
        }
      }

      for (const h of candidateDays) {
        // Check high-load limit for this day
        if (isHighLoad && wouldExceedHighLoadLimit(h.dateKey, task.duration)) {
          continue;
        }

        const occ = getOccupiedIntervalsForDayWithTasks(h.day, h.weekKey, nextTasks);
        const dayLimit =
          state.aiBrain.avoidLateNight && task.load === 'high'
            ? Math.min(h.maxAllowedEndMin, 21 * 60)
            : h.maxAllowedEndMin;

        const start = findFirstFreeStartInRange(occ, h.minAllowedStartMin, dayLimit, effectiveDuration);
        if (start !== null) {
          return { weekKey: h.weekKey, day: h.day, startMin: start, dateKey: h.dateKey };
        }
      }

      return null;
    };

    // Pass 1: try fitting on or before deadline
    let placed = tryPlaceInCandidates(onTimeDays);

    // Pass 2: if deadline window was already full/passed, place in remaining allowed horizon days
    if (!placed && onTimeDays.length < horizonDays.length) {
      placed = tryPlaceInCandidates(horizonDays);
    }

    if (placed) {
      task.scheduledDay = placed.day;
      task.scheduledStartMin = placed.startMin;
      task.scheduledWeek = placed.weekKey;
      task.scheduledSlot = formatMinuteRange(placed.startMin, task.duration);
      if (state.aiBrain.subjectTechniques[task.subject]) {
        task.technique = state.aiBrain.subjectTechniques[task.subject];
      }
      scheduledCount++;
      if (hasDeadline && placed.dateKey > (task.deadline as string)) {
        missedDeadlineCount++;
      }
      // Track high-load minutes for this day
      if (task.load === 'high') {
        const currentHighLoad = highLoadMinutesPerDay.get(placed.dateKey) ?? 0;
        const currentPeriods = highLoadPeriodsPerDay.get(placed.dateKey) ?? 0;
        highLoadMinutesPerDay.set(placed.dateKey, currentHighLoad + task.duration);
        highLoadPeriodsPerDay.set(placed.dateKey, currentPeriods + getPeriods(task.duration));
      }
    } else {
      unscheduledCount++;
    }
  }

  // Fill remaining open slots with fixed Relax Tasks
  const nextRelaxBlocks = populateRelaxBlocksForHorizon(
    state.fixedBusySlots,
    nextTasks,
    nextBuffers,
    state.relaxBlocks || [],
    state.relaxTasks || DEFAULT_RELAX_TASKS,
    horizonDays,
    horizonWeekKeys,
    currentWeekKey
  );

  const horizonRelaxCount = nextRelaxBlocks.filter((r) =>
    horizonWeekKeys.includes(getRelaxWeekKey(r, currentWeekKey))
  ).length;

  const firstDay = horizonDays[0];
  const lastDay = horizonDays[horizonDays.length - 1];
  const horizonRangeLabel =
    firstDay && lastDay
      ? `${formatShortDate(parseDateKeyLocal(firstDay.dateKey))} → ${formatShortDate(parseDateKeyLocal(lastDay.dateKey))}`
      : formatWeekRangeLabel(selectedWeekKey);

  return {
    nextState: {
      ...state,
      tasks: nextTasks,
      bufferBlocks: nextBuffers,
      relaxBlocks: nextRelaxBlocks,
    },
    summary: {
      scheduledCount,
      unscheduledCount,
      missedDeadlineCount,
      relaxCount: horizonRelaxCount,
      horizonRangeLabel,
    },
  };
}

function parseDateKeyLocal(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map((n) => parseInt(n, 10));
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

export interface AiScheduleAssignment {
  taskId: string;
  weekKey: string;
  day: DayKey;
  startMin: number;
}

export function applyAiScheduleAssignments(
  state: SchedulerDataState,
  selectedWeekKey: string,
  assignments: AiScheduleAssignment[],
  now: Date = new Date()
): { nextState: SchedulerDataState; summary: AutoScheduleSummary } {
  const currentWeekKey = getCurrentWeekKey(now);
  const { horizonDays, horizonWeekKeys } = buildSchedulingHorizon(
    selectedWeekKey,
    now,
    state.allowedSlot || '07:00-23:00'
  );

  const nextTasks: TaskItem[] = state.tasks.map((t) => {
    const taskWeek = getTaskWeekKey(t, currentWeekKey);
    if (!t.scheduledDay || (taskWeek && horizonWeekKeys.includes(taskWeek))) {
      return {
        ...t,
        scheduledDay: null,
        scheduledSlot: null,
        scheduledStartMin: null,
        scheduledWeek: null,
      };
    }
    return { ...t };
  });

  const nextBuffers = placeBuffersAcrossHorizon(
    state.fixedBusySlots,
    nextTasks,
    state.bufferBlocks,
    state.bufferCount,
    horizonDays,
    horizonWeekKeys,
    currentWeekKey
  );

  const horizonMap = new Map<string, HorizonDaySlot>();
  for (const h of horizonDays) {
    horizonMap.set(`${h.weekKey}_${h.day}`, h);
  }

  let scheduledCount = 0;
  let missedDeadlineCount = 0;
  const assignedTaskIds = new Set<string>();

  // First apply valid, non-overlapping AI suggestions
  for (const item of assignments) {
    const task = nextTasks.find((t) => t.id === item.taskId);
    if (!task || assignedTaskIds.has(task.id)) continue;

    const daySlot = horizonMap.get(`${item.weekKey}_${item.day}`);
    if (!daySlot) continue;

    const proposedStart = Math.round(item.startMin);
    if (
      proposedStart < daySlot.minAllowedStartMin ||
      proposedStart + task.duration > daySlot.maxAllowedEndMin
    ) {
      continue;
    }

    const occ = getOccupiedIntervalsForDay(
      state.fixedBusySlots,
      nextTasks,
      nextBuffers,
      daySlot.day,
      daySlot.weekKey,
      currentWeekKey
    );

    const hasConflict = occ.some((o) =>
      intervalsOverlap(proposedStart, proposedStart + task.duration, o.startMin, o.endMin)
    );
    if (hasConflict) continue;

    task.scheduledDay = daySlot.day;
    task.scheduledStartMin = proposedStart;
    task.scheduledWeek = daySlot.weekKey;
    task.scheduledSlot = formatMinuteRange(proposedStart, task.duration);
    if (state.aiBrain.subjectTechniques[task.subject]) {
      task.technique = state.aiBrain.subjectTechniques[task.subject];
    }
    assignedTaskIds.add(task.id);
    scheduledCount++;
    if (task.deadline && daySlot.dateKey > task.deadline) {
      missedDeadlineCount++;
    }
  }

  // Fallback deterministic placement for any tasks AI skipped or placed with conflicts
  const remainingIndices = nextTasks
    .map((t, idx) => ({ t, idx }))
    .filter(({ t }) => !t.scheduledDay)
    .sort((a, b) => compareTasksForPriority(a.t, b.t))
    .map((x) => x.idx);

  let unscheduledCount = 0;
  for (const idx of remainingIndices) {
    const task = nextTasks[idx];
    let placed: HorizonDaySlot & { startMin: number } | null = null;
    for (const h of horizonDays) {
      const occ = getOccupiedIntervalsForDay(
        state.fixedBusySlots,
        nextTasks,
        nextBuffers,
        h.day,
        h.weekKey,
        currentWeekKey
      );
      const start = findFirstFreeStartInRange(occ, h.minAllowedStartMin, h.maxAllowedEndMin, task.duration);
      if (start !== null) {
        placed = { ...h, startMin: start };
        break;
      }
    }
    if (placed) {
      task.scheduledDay = placed.day;
      task.scheduledStartMin = placed.startMin;
      task.scheduledWeek = placed.weekKey;
      task.scheduledSlot = formatMinuteRange(placed.startMin, task.duration);
      scheduledCount++;
      if (task.deadline && placed.dateKey > task.deadline) {
        missedDeadlineCount++;
      }
    } else {
      unscheduledCount++;
    }
  }

  const nextRelaxBlocks = populateRelaxBlocksForHorizon(
    state.fixedBusySlots,
    nextTasks,
    nextBuffers,
    state.relaxBlocks || [],
    state.relaxTasks || DEFAULT_RELAX_TASKS,
    horizonDays,
    horizonWeekKeys,
    currentWeekKey
  );

  const horizonRelaxCount = nextRelaxBlocks.filter((r) =>
    horizonWeekKeys.includes(getRelaxWeekKey(r, currentWeekKey))
  ).length;

  const firstDay = horizonDays[0];
  const lastDay = horizonDays[horizonDays.length - 1];
  const horizonRangeLabel =
    firstDay && lastDay
      ? `${formatShortDate(parseDateKeyLocal(firstDay.dateKey))} → ${formatShortDate(parseDateKeyLocal(lastDay.dateKey))}`
      : formatWeekRangeLabel(selectedWeekKey);

  return {
    nextState: {
      ...state,
      tasks: nextTasks,
      bufferBlocks: nextBuffers,
      relaxBlocks: nextRelaxBlocks,
    },
    summary: {
      scheduledCount,
      unscheduledCount,
      missedDeadlineCount,
      relaxCount: horizonRelaxCount,
      horizonRangeLabel,
    },
  };
}

export function getRolePresetConfig(roleKey: RolePresetKey): {
  roleName: string;
  goldenSlot: TimeSlot;
  allowedSlot: TimeSlot;
  fixedBusySlots: FixedBusySlot[];
} {
  if (roleKey === 'student_hs') {
    return {
      roleName: 'Học sinh THPT (10A7)',
      goldenSlot: '19:00-21:00',
      allowedSlot: '07:00-23:00',
      fixedBusySlots: [
        { id: 'b1', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '07:00-09:00', label: 'Học chính khóa Sáng' },
        { id: 'b2', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '09:00-11:00', label: 'Học chính khóa Sáng' },
        { id: 'b3', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '13:30-15:30', label: 'Học chính khóa Chiều' },
      ],
    };
  }
  if (roleKey === 'student_uni') {
    return {
      roleName: 'Sinh viên Đại học',
      goldenSlot: '09:00-11:00',
      allowedSlot: '07:00-23:00',
      fixedBusySlots: [
        { id: 'u1', days: ['T2', 'T4', 'T6'], slot: '07:00-09:00', label: 'Giảng đường Tín chỉ' },
        { id: 'u2', days: ['T3', 'T5'], slot: '13:30-15:30', label: 'Thực hành Lab' },
      ],
    };
  }
  if (roleKey === 'worker') {
    return {
      roleName: 'Nhân viên / Developer',
      goldenSlot: '21:00-23:00',
      allowedSlot: '07:00-23:00',
      fixedBusySlots: [
        { id: 'w1', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '08:30-12:00', label: 'Giờ làm việc Sáng' },
        { id: 'w2', days: ['T2', 'T3', 'T4', 'T5', 'T6'], slot: '13:30-17:30', label: 'Giờ làm việc Chiều / Họp Sprint' },
      ],
    };
  }
  return {
    roleName: 'Tùy chỉnh (Custom Role)',
    goldenSlot: '19:00-21:00',
    allowedSlot: '07:00-23:00',
    fixedBusySlots: [],
  };
}

export interface FeedbackSubmission {
  subject: string;
  slot: TimeSlot;
  planned: number;
  wasted: number;
  completion: number;
  focus: number;
  rating: number;
  cause: string;
  note: string;
}

export function applyFeedbackTraining(
  state: SchedulerDataState,
  input: FeedbackSubmission
): SchedulerDataState {
  const nextSessions = state.aiBrain.sessionsAnalyzed + 1;
  let nextMultiplier = state.aiBrain.timeMultiplier;
  let nextAvoidLateNight = state.aiBrain.avoidLateNight;
  let nextGoldenSlot = state.goldenSlot;
  let nextBufferCount = state.bufferCount;
  const nextSubjectTechs = { ...state.aiBrain.subjectTechniques };
  const adjustments: string[] = [];

  if (input.completion < 80 || input.wasted >= 15 || input.cause === 'underestimated') {
    nextMultiplier = Math.min(1.5, Number((nextMultiplier + 0.05).toFixed(2)));
    adjustments.push(`Tăng hệ số thời lượng lên ${nextMultiplier}x`);
  }

  if (input.focus <= 5 && input.slot === '21:00-23:00') {
    nextAvoidLateNight = true;
    adjustments.push('Hạn chế xếp môn nặng sau 21:00');
  } else if (input.focus >= 8 && input.rating >= 4) {
    nextGoldenSlot = input.slot;
    adjustments.push(`Cập nhật Giờ Vàng mới: ${input.slot}`);
  }

  if (input.cause === 'distraction' || input.focus <= 5) {
    nextSubjectTechs[input.subject] = 'Pomodoro (25/5)';
    adjustments.push(`Áp dụng Pomodoro 25/5 cho ${input.subject}`);
  }

  if (input.cause === 'unexpected' && nextBufferCount < 3) {
    nextBufferCount += 1;
    adjustments.push(`Tăng Buffer Time lên ${nextBufferCount} khung/tuần`);
  }

  const ruleText =
    adjustments.length > 0
      ? adjustments.join('; ')
      : `Duy trì chiến lược hiện tại cho ${input.subject} (Hiệu suất tốt)`;

  const causeLabels: Record<string, string> = {
    none: 'Tập trung tốt',
    fatigue: 'Mệt mỏi cuối ngày',
    distraction: 'MXH / Điện thoại',
    unexpected: 'Bài tập đột xuất',
    underestimated: 'Thiếu thời gian',
  };

  const nextLearnedRules = [
    `[Phiên #${nextSessions} – ${input.subject}]: ${ruleText}${input.note ? ` ("${input.note}")` : ''}`,
    ...state.aiBrain.learnedRules,
  ].slice(0, 5);

  const nextFeedbackLogs = [
    {
      subject: input.subject,
      slot: input.slot,
      focus: input.focus,
      completion: input.completion,
      cause: causeLabels[input.cause] || input.cause,
      adjustment: ruleText,
    },
    ...state.feedbackLogs,
  ];

  const prevMultiplier = state.aiBrain.timeMultiplier || 1;
  const ratio = nextMultiplier / prevMultiplier;
  const nextTasks =
    ratio !== 1
      ? state.tasks.map((t) =>
          !t.scheduledDay
            ? {
                ...t,
                duration: Math.min(180, Math.max(15, Math.round(t.duration * ratio))),
              }
            : t
        )
      : state.tasks;

  return {
    ...state,
    goldenSlot: nextGoldenSlot,
    bufferCount: nextBufferCount,
    aiBrain: {
      sessionsAnalyzed: nextSessions,
      timeMultiplier: nextMultiplier,
      avoidLateNight: nextAvoidLateNight,
      subjectTechniques: nextSubjectTechs,
      learnedRules: nextLearnedRules,
    },
    feedbackLogs: nextFeedbackLogs,
    tasks: nextTasks,
  };
}
