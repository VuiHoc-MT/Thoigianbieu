import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Edit,
  FileText,
  Leaf,
  Minus,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DayKey,
  GridDensity,
  SchedulerDataState,
  TaskItem,
} from '../types/scheduler';
import {
  addWeeksToKey,
  buildContinuousWeekColumns,
  DAY_END_MIN,
  DAY_LABELS,
  DAY_START_MIN,
  formatDeadlineDisplay,
  formatMinuteRange,
  formatMinutes,
  formatShortDate,
  formatVietnameseToday,
  formatWeekRangeLabel,
  getBufferDuration,
  getBufferStartMin,
  getBufferWeekKey,
  getRelativeWeekLabel,
  getRelaxWeekKey,
  getTaskStartMin,
  getTaskWeekKey,
  GRID_STEP_MIN,
  HALF_HOUR_SLOTS,
  parseSlotRange,
  parseWeekKey,
  type WeekColumnMeta,
} from '../utils/schedulerEngine';
import { AccountBanner } from './AccountBanner';

const TIME_AXIS_WIDTH = 68;
const DAY_COL_WIDTH = 122;
const WEEKS_BEFORE = 2;
const WEEKS_AFTER = 3;

interface VisibleSpanState {
  firstWeekKey: string;
  lastWeekKey: string;
  primaryWeekKey: string;
  startDateStr: string;
  endDateStr: string;
  endYear: number;
  isTodayVisible: boolean;
}

interface WorkspaceViewProps {
  state: SchedulerDataState;
  currentUser: User | null;
  isSyncingCloud: boolean;
  syncError: string | null;
  onOpenAuth: () => void;
  gridDensity: GridDensity;
  now: Date;
  currentWeekKey: string;
  selectedWeekKey: string;
  onSelectWeekKey: (weekKey: string) => void;
  onShiftWeek: (deltaWeeks: number) => void;
  onJumpToCurrentWeek: () => void;
  timerSeconds: number;
  timerRunning: boolean;
  notificationCount: number;
  selectedTaskId: string | null;
  onSelectTaskForAssign: (taskId: string | null) => void;
  onToggleTimer: () => void;
  onResetTimer: () => void;
  onToggleNotifDrawer: () => void;
  onOpenUiModal: () => void;
  onOpenTxtModal: () => void;
  onOpenAddTaskModal: () => void;
  onOpenEditTask: (task: TaskItem) => void;
  onOpenTaskDetail: (task: TaskItem) => void;
  onRunAutoScheduler: () => void;
  onClearSchedule: () => void;
  onExportICS: () => void;
  onAssignTaskToSlot: (
    taskId: string,
    day: DayKey,
    targetStartMin: number,
    targetWeekKey?: string
  ) => void;
  onUnscheduleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onResizeTaskDuration: (taskId: string, deltaMin: number) => void;
  onRemoveBufferBlock: (day: DayKey, startMin: number, targetWeekKey?: string) => void;
  onRemoveRelaxBlock: (id: string) => void;
}

export function WorkspaceView({
  state,
  currentUser,
  isSyncingCloud,
  syncError,
  onOpenAuth,
  gridDensity,
  now,
  currentWeekKey,
  selectedWeekKey,
  onSelectWeekKey,
  onShiftWeek,
  onJumpToCurrentWeek,
  timerSeconds,
  timerRunning,
  notificationCount,
  selectedTaskId,
  onSelectTaskForAssign,
  onToggleTimer,
  onResetTimer,
  onToggleNotifDrawer,
  onOpenUiModal,
  onOpenTxtModal,
  onOpenAddTaskModal,
  onOpenEditTask,
  onOpenTaskDetail,
  onRunAutoScheduler,
  onClearSchedule,
  onExportICS,
  onAssignTaskToSlot,
  onUnscheduleTask,
  onDeleteTask,
  onResizeTaskDuration,
  onRemoveBufferBlock,
  onRemoveRelaxBlock,
}: WorkspaceViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'scheduled'>('all');
  const [loadFilter, setLoadFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [windowAnchorWeekKey, setWindowAnchorWeekKey] = useState<string>(currentWeekKey);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const headerStripRef = useRef<HTMLDivElement | null>(null);
  const hasInitialScrolledRef = useRef(false);
  const programmaticLockUntilRef = useRef(0);
  const scrollRafRef = useRef<number | null>(null);
  const pendingScrollRef = useRef<
    | { type: 'today'; behavior: ScrollBehavior }
    | { type: 'week'; weekKey: string; behavior: ScrollBehavior }
    | null
  >(null);
  const headerDragRef = useRef<{ active: boolean; startX: number; startScrollLeft: number }>({
    active: false,
    startX: 0,
    startScrollLeft: 0,
  });

  const allColumns = useMemo(
    () =>
      buildContinuousWeekColumns(
        windowAnchorWeekKey,
        WEEKS_BEFORE,
        WEEKS_AFTER,
        now,
        currentWeekKey
      ),
    [windowAnchorWeekKey, now, currentWeekKey]
  );

  const todayColIdx = useMemo(() => allColumns.findIndex((c) => c.isToday), [allColumns]);

  const [visibleSpan, setVisibleSpan] = useState<VisibleSpanState>(() => ({
    firstWeekKey: selectedWeekKey,
    lastWeekKey: selectedWeekKey,
    primaryWeekKey: selectedWeekKey,
    startDateStr: formatWeekRangeLabel(selectedWeekKey).split(' – ')[0] ?? '',
    endDateStr: '',
    endYear: parseWeekKey(selectedWeekKey).getFullYear(),
    isTodayVisible: selectedWeekKey === currentWeekKey,
  }));

  const computeSpanAtScroll = useCallback(
    (scrollLeft: number, clientWidth: number): VisibleSpanState => {
      const visibleGridWidth = Math.max(DAY_COL_WIDTH, clientWidth - TIME_AXIS_WIDTH);
      const firstIdx = Math.max(
        0,
        Math.min(allColumns.length - 1, Math.floor((scrollLeft + 24) / DAY_COL_WIDTH))
      );
      const lastIdx = Math.max(
        firstIdx,
        Math.min(
          allColumns.length - 1,
          Math.floor((scrollLeft + visibleGridWidth - 24) / DAY_COL_WIDTH)
        )
      );
      const centerIdx = Math.max(
        0,
        Math.min(
          allColumns.length - 1,
          Math.floor((scrollLeft + visibleGridWidth * 0.42) / DAY_COL_WIDTH)
        )
      );

      const firstCol = allColumns[firstIdx];
      const lastCol = allColumns[lastIdx];
      const centerCol = allColumns[centerIdx];
      const isTodayVisible = todayColIdx >= firstIdx && todayColIdx <= lastIdx;

      return {
        firstWeekKey: firstCol.weekKey,
        lastWeekKey: lastCol.weekKey,
        primaryWeekKey: isTodayVisible ? currentWeekKey : centerCol.weekKey,
        startDateStr: firstCol.dateStr,
        endDateStr: lastCol.dateStr,
        endYear: lastCol.dateObj.getFullYear(),
        isTodayVisible,
      };
    },
    [allColumns, currentWeekKey, todayColIdx]
  );

  const updateSpanFromContainer = useCallback(
    (notifyParentWeek: boolean) => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const next = computeSpanAtScroll(el.scrollLeft, el.clientWidth);
      setVisibleSpan((prev) => {
        if (
          prev.firstWeekKey === next.firstWeekKey &&
          prev.lastWeekKey === next.lastWeekKey &&
          prev.primaryWeekKey === next.primaryWeekKey &&
          prev.startDateStr === next.startDateStr &&
          prev.endDateStr === next.endDateStr &&
          prev.isTodayVisible === next.isTodayVisible
        ) {
          return prev;
        }
        return next;
      });

      if (
        notifyParentWeek &&
        Date.now() > programmaticLockUntilRef.current &&
        next.primaryWeekKey !== selectedWeekKey
      ) {
        onSelectWeekKey(next.primaryWeekKey);
      }
    },
    [computeSpanAtScroll, onSelectWeekKey, selectedWeekKey]
  );

  const scrollToColumnIdx = useCallback(
    (colIdx: number, behavior: ScrollBehavior) => {
      const el = scrollContainerRef.current;
      if (!el || colIdx < 0) return;
      const clampedIdx = Math.max(0, Math.min(allColumns.length - 1, colIdx));
      const targetLeft = clampedIdx * DAY_COL_WIDTH;
      programmaticLockUntilRef.current =
        Date.now() + (behavior === 'smooth' ? 520 : 120);
      el.scrollTo({ left: targetLeft, behavior });
      const next = computeSpanAtScroll(targetLeft, el.clientWidth || 840);
      setVisibleSpan(next);
    },
    [allColumns.length, computeSpanAtScroll]
  );

  // Initial scroll on mount: anchor straight to Today if viewing current week, so Today + next week sit side-by-side
  useEffect(() => {
    if (hasInitialScrolledRef.current) return;
    hasInitialScrolledRef.current = true;
    const targetIdx =
      selectedWeekKey === currentWeekKey && todayColIdx >= 0
        ? todayColIdx
        : allColumns.findIndex((c) => c.weekKey === selectedWeekKey && c.isWeekStart);
    if (targetIdx >= 0) {
      scrollToColumnIdx(targetIdx, 'auto');
    } else {
      updateSpanFromContainer(false);
    }
  }, [
    allColumns,
    currentWeekKey,
    scrollToColumnIdx,
    selectedWeekKey,
    todayColIdx,
    updateSpanFromContainer,
  ]);

  // Execute pending jump scroll after re-anchoring windowAnchorWeekKey
  useEffect(() => {
    const pending = pendingScrollRef.current;
    if (!pending) return;
    if (pending.type === 'today') {
      if (todayColIdx >= 0) {
        pendingScrollRef.current = null;
        scrollToColumnIdx(todayColIdx, pending.behavior);
      }
      return;
    }
    const idx = allColumns.findIndex(
      (c) => c.weekKey === pending.weekKey && c.isWeekStart
    );
    if (idx >= 0) {
      pendingScrollRef.current = null;
      scrollToColumnIdx(idx, pending.behavior);
    }
  }, [allColumns, scrollToColumnIdx, todayColIdx]);

  // Keep visible readout accurate on viewport resize and clean up RAF on unmount
  useEffect(() => {
    const handleResize = () => updateSpanFromContainer(false);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, [updateSpanFromContainer]);

  // Allow mouse-wheel horizontal panning when pointer is over the sticky weekday header bar
  useEffect(() => {
    const strip = headerStripRef.current;
    if (!strip) return;
    const handleHeaderWheel = (e: WheelEvent) => {
      const container = scrollContainerRef.current;
      if (!container) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaY !== 0) {
        e.preventDefault();
        container.scrollLeft += e.deltaY;
      }
    };
    strip.addEventListener('wheel', handleHeaderWheel, { passive: false });
    return () => {
      strip.removeEventListener('wheel', handleHeaderWheel);
    };
  }, []);

  const handleTimelineScroll = () => {
    if (scrollRafRef.current !== null) {
      window.cancelAnimationFrame(scrollRafRef.current);
    }
    scrollRafRef.current = window.requestAnimationFrame(() => {
      updateSpanFromContainer(true);
    });
  };

  const handleHeaderPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const container = scrollContainerRef.current;
    if (!container || e.button !== 0) return;
    headerDragRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: container.scrollLeft,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleHeaderPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = headerDragRef.current;
    const container = scrollContainerRef.current;
    if (!drag.active || !container) return;
    const dx = e.clientX - drag.startX;
    container.scrollLeft = drag.startScrollLeft - dx;
  };

  const handleHeaderPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!headerDragRef.current.active) return;
    headerDragRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleShiftWeekButton = (delta: number) => {
    const baseWeek = visibleSpan.primaryWeekKey || selectedWeekKey;
    const targetWeek = addWeeksToKey(baseWeek, delta);
    onShiftWeek(delta);
    onSelectWeekKey(targetWeek);

    const targetIdx = allColumns.findIndex(
      (c) => c.weekKey === targetWeek && c.isWeekStart
    );
    // Keep at least 1 week of padding on each side when jumping via buttons
    if (targetIdx >= 7 && targetIdx <= allColumns.length - 14) {
      scrollToColumnIdx(targetIdx, 'smooth');
    } else {
      pendingScrollRef.current = {
        type: 'week',
        weekKey: targetWeek,
        behavior: 'auto',
      };
      setWindowAnchorWeekKey(targetWeek);
    }
  };

  const handleJumpTodayButton = () => {
    onJumpToCurrentWeek();
    if (todayColIdx >= 0) {
      scrollToColumnIdx(todayColIdx, 'smooth');
    } else {
      pendingScrollRef.current = { type: 'today', behavior: 'auto' };
      setWindowAnchorWeekKey(currentWeekKey);
    }
  };

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const showNowLine = nowMinutes >= DAY_START_MIN && nowMinutes <= DAY_END_MIN;

  const filteredTasks = state.tasks.filter((t) => {
    if (statusFilter === 'pending' && t.scheduledDay) return false;
    if (statusFilter === 'scheduled' && !t.scheduledDay) return false;
    if (loadFilter !== 'all' && t.load !== loadFilter) return false;
    return true;
  });

  const selectedTask = selectedTaskId ? state.tasks.find((t) => t.id === selectedTaskId) : null;

  const formatTimer = (secs: number) => {
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const pxPerMin = gridDensity === 'compact' ? 1.05 : 1.45;
  const slotHeightPx = GRID_STEP_MIN * pxPerMin;
  const totalGridHeightPx = (DAY_END_MIN - DAY_START_MIN) * pxPerMin;
  const goldenRange = parseSlotRange(state.goldenSlot);

  const handleDragStart = (e: DragEvent<HTMLElement>, taskId: string) => {
    e.dataTransfer.setData('text/plain', taskId);
  };

  const handleDropOnHalfHour = (
    e: DragEvent<HTMLDivElement>,
    day: DayKey,
    slotStartMin: number,
    weekKey: string
  ) => {
    e.preventDefault();
    setDragOverKey(null);
    const taskId = e.dataTransfer.getData('text/plain');
    if (taskId) {
      onAssignTaskToSlot(taskId, day, slotStartMin, weekKey);
    }
  };

  const handleTapOnHalfHour = (day: DayKey, slotStartMin: number, weekKey: string) => {
    if (!selectedTaskId) return;
    onAssignTaskToSlot(selectedTaskId, day, slotStartMin, weekKey);
    onSelectTaskForAssign(null);
  };

  const isStraddlingWeeks = visibleSpan.firstWeekKey !== visibleSpan.lastWeekKey;
  const primaryWeekLabel = getRelativeWeekLabel(visibleSpan.primaryWeekKey, currentWeekKey);
  const firstWeekLabel = getRelativeWeekLabel(visibleSpan.firstWeekKey, currentWeekKey);
  const lastWeekLabel = getRelativeWeekLabel(visibleSpan.lastWeekKey, currentWeekKey);
  const rangeDisplayText = isStraddlingWeeks && visibleSpan.endDateStr
    ? `${visibleSpan.startDateStr} – ${visibleSpan.endDateStr}/${visibleSpan.endYear}`
    : formatWeekRangeLabel(visibleSpan.primaryWeekKey);
  const weekContextLabel = isStraddlingWeeks
    ? `${firstWeekLabel} → ${lastWeekLabel}`
    : primaryWeekLabel;
  const totalTimelineWidthPx = TIME_AXIS_WIDTH + allColumns.length * DAY_COL_WIDTH;
  const gridTemplateColumns = `${TIME_AXIS_WIDTH}px repeat(${allColumns.length}, ${DAY_COL_WIDTH}px)`;

  return (
    <section className="space-y-5">
      <AccountBanner
        sectionTitle="Lịch biểu cá nhân"
        currentUser={currentUser}
        isSyncingCloud={isSyncingCloud}
        syncError={syncError}
        onOpenAuth={onOpenAuth}
      />

      {/* Contextual Workspace Control Strip */}
      <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="font-bold text-forest-accent flex items-center gap-1">
            <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            Hôm nay: {formatVietnameseToday(now)}
          </span>
          <span aria-hidden="true" className="opacity-40">·</span>
          <span className="font-semibold flex items-center gap-1">
            <Leaf className="w-3.5 h-3.5" aria-hidden="true" />
            Role: {state.roleName}
          </span>
          <span aria-hidden="true" className="opacity-40">·</span>
          <span className="font-semibold text-warn flex items-center gap-1">
            <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            Giờ vàng: <span className="font-mono-code">{state.goldenSlot}</span>
          </span>
          <span aria-hidden="true" className="opacity-40">·</span>
          <span className="font-semibold text-forest-accent flex items-center gap-1">
            <Leaf className="w-3.5 h-3.5" aria-hidden="true" />
            Cho phép: <span className="font-mono-code">{state.allowedSlot || '07:00-23:00'}</span>
          </span>
          <span aria-hidden="true" className="opacity-40">·</span>
          <span className="opacity-80 tabular-nums">
            Đã học {state.aiBrain.sessionsAnalyzed} phiên · Hệ số {state.aiBrain.timeMultiplier}x
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="surface-subtle px-3 py-1.5 rounded-lg flex items-center gap-2 text-xs">
            <span className="font-mono-code font-bold tabular-nums">{formatTimer(timerSeconds)}</span>
            <button
              type="button"
              onClick={onToggleTimer}
              className="btn-forest primary px-2.5 py-1 rounded font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="btn-content">{timerRunning ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />} {timerRunning ? 'Tạm dừng' : 'Tập trung'}</span>
            </button>
            <button
              type="button"
              onClick={onResetTimer}
              title="Đặt lại đồng hồ"
              aria-label="Đặt lại đồng hồ"
              className="p-1 opacity-75 hover:opacity-100 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleNotifDrawer}
            className="surface-subtle px-3 py-2 rounded-lg text-xs font-semibold hover:border-forest-accent transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer text-forest-accent"
          >
            <Bell className="w-3.5 h-3.5" />
            <span className="tabular-nums">Nhắc lịch ({notificationCount})</span>
          </button>

          <button
            type="button"
            onClick={onOpenUiModal}
            className="surface-subtle px-3 py-2 rounded-lg text-xs font-semibold hover:border-forest-accent transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer text-forest-accent"
          >
            <Leaf className="w-3.5 h-3.5" />
            <span>Giao diện</span>
          </button>
        </div>
      </div>

      {/* Primary Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenTxtModal}
            className="btn-forest px-4 py-2 text-xs sm:text-sm font-bold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="btn-content"><FileText className="w-4 h-4" /> <span>Nhập &amp; Phân tích .TXT</span></span>
          </button>
          <button
            type="button"
            onClick={onRunAutoScheduler}
            className="btn-forest primary px-4 py-2 text-xs sm:text-sm flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="btn-content"><Sparkles className="w-4 h-4" /> <span>Tự động phân công</span></span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportICS}
            className="btn-forest earth px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="btn-content"><CalendarPlus className="w-4 h-4" /> <span>Xuất file .ics</span></span>
          </button>
          <button
            type="button"
            onClick={onClearSchedule}
            title={`Xóa lịch tuần ${formatWeekRangeLabel(selectedWeekKey)}`}
            className="btn-forest flower px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="btn-content"><Trash2 className="w-3.5 h-3.5" /> <span>Xóa lịch tuần</span></span>
          </button>
        </div>
      </div>

      {/* Mobile & Touch Tap-to-Assign Active Banner */}
      {selectedTask && (
        <div className="surface-card p-3 border-forest-accent flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <span className="font-bold text-forest-accent flex items-center gap-1">
              <Leaf className="w-3.5 h-3.5" aria-hidden="true" />
              Đang chọn nhiệm vụ:
            </span>
            <span className="font-semibold">
              {selectedTask.subject} ({selectedTask.duration}p) — {selectedTask.title}
            </span>
            <span className="opacity-75 ml-2">
              Chạm vào một khung 30 phút bất kỳ trên lịch (hôm nay hoặc tuần sau) để đặt lịch.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectTaskForAssign(null)}
            className="btn-forest flower px-3 py-1 text-xs font-bold"
          >
            <span className="btn-content">Hủy chọn</span>
          </button>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Task Backlog */}
        <div className="xl:col-span-4 surface-card p-4 flex flex-col gap-3 xl:max-h-[780px]">
          <div className="flex items-center justify-between border-b pb-3 border-cp-dim">
            <div>
              <h2 className="font-bold text-base">Kho Nhiệm Vụ</h2>
              <p className="text-xs opacity-75">Kéo thả (PC) hoặc chạm chọn (Mobile) vào từng mốc 30p</p>
            </div>
            <button
              type="button"
              onClick={onOpenAddTaskModal}
              className="btn-forest primary px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="btn-content">+ Thêm việc</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'pending' | 'scheduled')}
              className="app-input text-xs flex-1"
              aria-label="Lọc theo trạng thái"
            >
              <option value="all">Tất cả nhiệm vụ</option>
              <option value="pending">Chưa xếp lịch</option>
              <option value="scheduled">Đã lên lịch</option>
            </select>
            <select
              value={loadFilter}
              onChange={(e) => setLoadFilter(e.target.value as 'all' | 'high' | 'medium' | 'low')}
              className="app-input text-xs flex-1"
              aria-label="Lọc theo mức độ"
            >
              <option value="all">Mọi mức độ khó</option>
              <option value="high">Tư duy nặng (Giờ vàng)</option>
              <option value="medium">Trung bình</option>
              <option value="low">Nhẹ nhàng</option>
            </select>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {filteredTasks.length === 0 ? (
              <div className="text-center py-10 space-y-2">
                <p className="text-xs opacity-70">Không có nhiệm vụ nào phù hợp bộ lọc.</p>
                <button
                  type="button"
                  onClick={onOpenAddTaskModal}
                  className="btn-forest primary px-3 py-1.5 text-xs font-semibold cursor-pointer"
                >
                  <span className="btn-content">Thêm nhiệm vụ đầu tiên</span>
                </button>
              </div>
            ) : (
              filteredTasks.map((t) => {
                const isSelected = selectedTaskId === t.id;
                const startMin = getTaskStartMin(t);
                const taskWeek = getTaskWeekKey(t, currentWeekKey);
                let timeText = 'Chưa xếp';
                if (t.scheduledDay && startMin !== null && taskWeek) {
                  const weekPrefix =
                    taskWeek === selectedWeekKey
                      ? ''
                      : `Tuần ${formatShortDate(parseWeekKey(taskWeek))} · `;
                  timeText = `${weekPrefix}${DAY_LABELS[t.scheduledDay]} · ${formatMinuteRange(startMin, t.duration)}`;
                }

                const loadText =
                  t.load === 'high' ? 'Tư duy nặng' : t.load === 'low' ? 'Nhẹ nhàng' : 'Trung bình';
                const loadColor =
                  t.load === 'high'
                    ? 'text-forest-flower'
                    : t.load === 'low'
                      ? 'text-forest-accent'
                      : 'text-forest-sky';

                const impText =
                  t.importance === 'critical'
                    ? 'Rất quan trọng'
                    : t.importance === 'high'
                      ? 'Quan trọng'
                      : t.importance === 'low'
                        ? 'Ưu tiên thấp'
                        : 'Bình thường';
                const deadlineText = formatDeadlineDisplay(t.deadline);

                return (
                  <div
                    key={t.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, t.id)}
                    onClick={() => onSelectTaskForAssign(isSelected ? null : t.id)}
                    onDoubleClick={(e) => { e.stopPropagation(); onOpenTaskDetail(t); }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectTaskForAssign(isSelected ? null : t.id);
                      }
                    }}
                    className={`surface-subtle p-3 rounded-xl space-y-1.5 cursor-pointer transition-colors ${
                      isSelected ? 'ring-2 ring-cp-neon' : 'hover:border-cp-dim'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 min-w-0">
                      <span className="font-semibold text-xs leading-snug truncate">{t.title}</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] font-mono-code opacity-80">{timeText}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenEditTask(t);
                          }}
                          title="Chỉnh sửa nhiệm vụ"
                          aria-label={`Chỉnh sửa ${t.title}`}
                          className="p-0.5 rounded opacity-55 hover:opacity-100 hover:text-forest-accent cursor-pointer"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteTask(t.id);
                          }}
                          title="Xóa nhiệm vụ"
                          aria-label={`Xóa ${t.title}`}
                          className="p-0.5 rounded opacity-55 hover:opacity-100 hover:text-forest-flower cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                      <span className="font-semibold">{t.subject}</span>
                      <span aria-hidden="true" className="opacity-40">·</span>
                      <span className="font-mono-code tabular-nums">{t.duration}p</span>
                      <span aria-hidden="true" className="opacity-40">·</span>
                      <span className={`font-semibold ${loadColor}`}>{loadText}</span>
                      <span aria-hidden="true" className="opacity-40">·</span>
                      <span className="font-semibold text-forest-sky">{impText}</span>
                      {deadlineText && (
                        <>
                          <span aria-hidden="true" className="opacity-40">·</span>
                          <span className="font-mono-code font-bold text-forest-flower">
                            Hạn {deadlineText}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true" className="opacity-40">·</span>
                      <span className="opacity-80 truncate max-w-[200px]">{t.technique}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Continuous Multi-Week Proportional 30-Minute Timeline Grid */}
        <div className="xl:col-span-8 surface-card p-4 flex flex-col gap-3 min-w-0">
          {/* Week Switcher & Live Scroll-Spy Readout Header */}
          <div
            className="flex flex-wrap items-center justify-between gap-3 border-b pb-3 border-cp-dim"
          >
            <div>
              <h2 className="font-bold text-base">Thời Gian Biểu Liên Tuần</h2>
              <p className="text-xs opacity-75">
                Lướt ngang hoặc kéo hàng Thứ để xem liền mạch nhiều tuần · Khóa giờ bận Role · Ưu tiên Giờ Vàng
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => handleShiftWeekButton(-1)}
                className="surface-subtle px-2.5 py-1.5 rounded-lg font-semibold hover:border-forest-accent flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer text-forest-accent"
                aria-label="Tuần trước"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Tuần trước</span>
              </button>

              <div className="px-3 py-1.5 rounded-lg surface-subtle font-mono-code font-bold tabular-nums flex items-center gap-2 whitespace-nowrap">
                <span>{rangeDisplayText}</span>
                <span aria-hidden="true" className="opacity-40 font-sans">·</span>
                <span
                  className={`font-sans text-[11px] font-bold ${
                    visibleSpan.primaryWeekKey === currentWeekKey || isStraddlingWeeks
                      ? 'text-forest-accent'
                      : 'opacity-80'
                  }`}
                >
                  {weekContextLabel}
                </span>
                {visibleSpan.isTodayVisible && (
                  <>
                    <span aria-hidden="true" className="opacity-40 font-sans">·</span>
                    <span className="font-sans text-[11px] font-bold text-forest-accent">
                      Có Hôm nay
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleShiftWeekButton(1)}
                className="surface-subtle px-2.5 py-1.5 rounded-lg font-semibold hover:border-forest-accent flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer text-forest-accent"
                aria-label="Tuần sau"
              >
                <span>Tuần sau</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={handleJumpTodayButton}
              className={`px-3 py-1.5 rounded-lg font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                visibleSpan.isTodayVisible
                  ? 'surface-subtle border-forest-accent-30 text-forest-accent hover:border-forest-accent'
                  : 'btn-forest primary'
              }`}
              >
                Hôm nay
              </button>
            </div>
          </div>

          <div
            ref={scrollContainerRef}
            onScroll={handleTimelineScroll}
            className="overflow-auto max-h-[680px] border rounded-xl border-cp-dim"
          >
            <div style={{ width: `${totalTimelineWidthPx}px` }}>
              {/* Sticky Header Row with Week Divider + Weekday + Exact Date + Today Highlight */}
              <div
                ref={headerStripRef}
                onPointerDown={handleHeaderPointerDown}
                onPointerMove={handleHeaderPointerMove}
                onPointerUp={handleHeaderPointerUp}
                onPointerCancel={handleHeaderPointerUp}
                title="Kéo trái/phải hoặc lăn chuột trên thanh này để lướt qua các tuần"
                className="grid sticky top-0 z-30 border-b text-xs cursor-grab active:cursor-grabbing select-none bg-[#143d24] border-cp-dim"
                style={{
                  gridTemplateColumns,
                }}
              >
                <div
                  className="sticky left-0 z-40 p-2.5 border-r text-left font-bold flex items-center bg-[#164a2b] border-cp-dim"
                >
                  Giờ
                </div>

                {allColumns.map((col: WeekColumnMeta, colIdx: number) => {
                  const isBoundary = col.isWeekStart && colIdx > 0;
                  const isCurrentWeekCol = col.weekKey === currentWeekKey;
                  let topKicker = '\u00A0';
                  if (col.isToday && col.isWeekStart) {
                    topKicker = `Hôm nay · ${col.weekLabel}`;
                  } else if (col.isToday) {
                    topKicker = 'Hôm nay';
                  } else if (col.isWeekStart) {
                    topKicker = col.weekLabel;
                  }

                  return (
                    <div
                      key={`${col.weekKey}_${col.day}`}
                      className={`relative p-2 text-center border-r last:border-r-0 ${
                        isBoundary ? 'border-l border-l-forest-border-dim dark:border-l-forest-border-dim' : ''
                      } ${
                        col.isToday
                          ? 'bg-forest-accent-dim text-forest-accent font-extrabold today-col-highlight'
                          : col.isPast
                            ? 'font-medium opacity-75'
                            : 'font-semibold'
                      } border-cp-dim`}
                    >
                      {col.isToday && (
                        <div className="today-floating-chars" aria-hidden="true">
                          <span className="today-float-char today-float-1">A</span>
                          <span className="today-float-char today-float-2">I</span>
                          <span className="today-float-char today-float-3">✦</span>
                          <span className="today-float-char today-float-4">S</span>
                        </div>
                      )}
                      <div
                        className={`text-[10px] leading-tight truncate ${
                          col.isToday
                            ? 'font-bold text-cp-neon'
                            : isCurrentWeekCol && col.isWeekStart
                              ? 'font-bold text-cp-neon'
                              : col.isWeekStart
                                ? 'font-bold text-cp-muted'
                                : 'text-cp-dim'
                        }`}
                      >
                        {topKicker}
                      </div>
                      <div className="mt-0.5">{col.label}</div>
                      <div className="text-[11px] font-mono-code opacity-80 tabular-nums mt-0.5">
                        {col.dateStr}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Timeline Body */}
              <div
                className="grid relative"
                style={{
                  gridTemplateColumns,
                  height: `${totalGridHeightPx}px`,
                }}
              >
                {/* Left Sticky Time Axis */}
                <div
                  className="sticky left-0 z-20 border-r bg-[#123821] border-cp-dim"
                  style={{
                    height: `${totalGridHeightPx}px`,
                  }}
                >
                  {HALF_HOUR_SLOTS.map((min) => {
                    const isHour = min % 60 === 0;
                    const inGolden = min >= goldenRange.startMin && min < goldenRange.endMin;
                    return (
                      <div
                        key={min}
                        style={{
                          height: `${slotHeightPx}px`,
                        }}
                        className={`px-2 flex items-start justify-between border-b text-[11px] font-mono-code tabular-nums ${
                          isHour ? 'font-bold text-cp' : 'text-cp-muted'
                        } ${inGolden ? 'bg-cp-neon-dim text-cp-neon' : ''}`}
                      >
                        <span className="pt-0.5">{formatMinutes(min)}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Continuous Multi-Week Day Columns */}
                {allColumns.map((col, colIdx) => {
                  const day = col.day;
                  const colWeekKey = col.weekKey;
                  const isBoundary = col.isWeekStart && colIdx > 0;
                  const dayBusy = state.fixedBusySlots.filter((b) => b.days.includes(day));
                  const dayTasks: Array<{ task: TaskItem; startMin: number }> = [];
                  for (const t of state.tasks) {
                    if (t.scheduledDay === day && getTaskWeekKey(t, currentWeekKey) === colWeekKey) {
                      const sm = getTaskStartMin(t);
                      if (sm !== null) dayTasks.push({ task: t, startMin: sm });
                    }
                  }
                  const dayBuffers = state.bufferBlocks.filter(
                    (b) => b.day === day && getBufferWeekKey(b, currentWeekKey) === colWeekKey
                  );
                  const dayRelax = (state.relaxBlocks || []).filter(
                    (r) => r.day === day && getRelaxWeekKey(r, currentWeekKey) === colWeekKey
                  );

                    return (
                      <div
                        key={`${colWeekKey}_${day}`}
                        className={`relative border-r last:border-r-0 ${
                          isBoundary ? 'border-l border-l-forest-border-dim dark:border-l-forest-border-dim' : ''
                        } ${
                          col.isToday
                            ? 'bg-forest-accent-dim'
                            : col.isPast
                              ? 'bg-cp-subtle/30 text-cp-muted'
                              : ''
                        } border-cp-dim`}
                        style={{
                          height: `${totalGridHeightPx}px`,
                        }}
                      >
                      {/* Golden Hours Subtle Band */}
                      <div
                        className="absolute left-0 right-0 bg-cp-amber-dim pointer-events-none"
                        style={{
                          top: `${(goldenRange.startMin - DAY_START_MIN) * pxPerMin}px`,
                          height: `${(goldenRange.endMin - goldenRange.startMin) * pxPerMin}px`,
                        }}
                      />

                        {/* Matrix Rain effect for today column - dense cyberpunk style */}
                        {col.isToday && (
                          <div className="cp-matrix-rain">
                            {/* Main columns - more density */}
                            {[...Array(18)].map((_, i) => (
                              <div
                                key={i}
                                className="cp-matrix-column"
                                style={{
                                  left: `${5.5 * i}%`,
                                  animationDelay: `${i * 0.6}s`,
                                  animationDuration: `${10 + i * 1.5}s`,
                                }}
                              >
                                {[...Array(28)].map((_, j) => (
                                  <span
                                    key={j}
                                    className="cp-matrix-char"
                                    style={{
                                      animationDelay: `${j * 0.08}s`,
                                    }}
                                  >
                                    {String.fromCharCode(0x30A0 + Math.floor(Math.random() * 96))}
                                  </span>
                                ))}
                              </div>
                            ))}
                            {/* Secondary thinner columns */}
                            {[...Array(12)].map((_, i) => (
                              <div
                                key={`thin-${i}`}
                                className="cp-matrix-column cp-matrix-thin"
                                style={{
                                  left: `${8 + 7.5 * i}%`,
                                  animationDelay: `${0.3 + i * 0.9}s`,
                                  animationDuration: `${14 + i * 2}s`,
                                }}
                              >
                                {[...Array(22)].map((_, j) => (
                                  <span
                                    key={j}
                                    className="cp-matrix-char cp-matrix-dim"
                                    style={{
                                      animationDelay: `${j * 0.1}s`,
                                    }}
                                  >
                                    {String.fromCharCode(0x30A0 + Math.floor(Math.random() * 96))}
                                  </span>
                                ))}
                              </div>
                            ))}
                            {/* Bright head characters - more of them */}
                            {[...Array(8)].map((_, i) => (
                              <div
                                key={`head-${i}`}
                                className="cp-matrix-head"
                                style={{
                                  left: `${10 + i * 12}%`,
                                  animationDelay: `${i * 1.5}s`,
                                  animationDuration: `${12 + i * 2}s`,
                                }}
                              >
                                {String.fromCharCode(0x30A0 + Math.floor(Math.random() * 96))}
                              </div>
                            ))}
                          </div>
                        )}

                      {/* Live Current Time Marker Line on Today's Column */}
                      {col.isToday && showNowLine && (
                        <div
                          className="absolute left-0 right-0 z-30 pointer-events-none flex items-center"
                          style={{
                            top: `${(nowMinutes - DAY_START_MIN) * pxPerMin}px`,
                          }}
                        >
                          <span className="w-2 h-2 -ml-1 rounded-full bg-forest-accent shrink-0" />
                          <span className="w-full border-t-2 border-forest-accent" />
                        </div>
                      )}

                      {/* 32 Half-Hour Interactive Drop / Tap Targets */}
                      {HALF_HOUR_SLOTS.map((slotStartMin) => {
                        const cellKey = `${colWeekKey}_${day}_${slotStartMin}`;
                        const isOver = dragOverKey === cellKey;
                        const isHourBorder = slotStartMin % 60 === 0;

                        return (
                          <div
                            key={cellKey}
                            onDragOver={(e) => {
                              e.preventDefault();
                              if (dragOverKey !== cellKey) setDragOverKey(cellKey);
                            }}
                            onDragLeave={() => {
                              if (dragOverKey === cellKey) setDragOverKey(null);
                            }}
                            onDrop={(e) => handleDropOnHalfHour(e, day, slotStartMin, colWeekKey)}
                            onClick={() => handleTapOnHalfHour(day, slotStartMin, colWeekKey)}
                            style={{
                              height: `${slotHeightPx}px`,
                            }}
                            className={`border-b group relative transition-colors border-cp-dim ${
                              isHourBorder ? 'border-solid' : 'border-dashed opacity-75'
                            } ${selectedTaskId ? 'cursor-pointer hover:bg-cp-neon-dim' : 'hover:bg-cp-subtle/60'} ${
                              isOver ? 'bg-cp-neon-dim ring-1 ring-inset ring-cp-neon' : ''
                            }`}
                          >
                            <span className="hidden group-hover:flex items-center justify-center h-full text-[10px] font-mono-code text-cp font-semibold pointer-events-none">
                              {selectedTaskId ? `Đặt ${formatMinutes(slotStartMin)}` : `+ ${formatMinutes(slotStartMin)}`}
                            </span>
                          </div>
                        );
                      })}

                      {/* Fixed Busy Blocks */}
                      {dayBusy.map((b) => {
                        const { startMin, endMin } = parseSlotRange(b.slot);
                        const clampedStart = Math.max(DAY_START_MIN, startMin);
                        const clampedEnd = Math.min(DAY_END_MIN, endMin);
                        if (clampedEnd <= clampedStart) return null;
                        const top = (clampedStart - DAY_START_MIN) * pxPerMin + 1;
                        const height = (clampedEnd - clampedStart) * pxPerMin - 2;

                        return (
                          <div
                            key={`${colWeekKey}_${day}_${b.id}`}
                            style={{ top: `${top}px`, height: `${height}px` }}
                            className="absolute left-1 right-1 z-10 rounded-lg border border-[#f87171] bg-[#5c1d24] text-white px-2 py-1 flex flex-col justify-center overflow-hidden pointer-events-none"
                          >
                            <div className="text-[10px] font-semibold truncate text-white">Khóa: {b.label}</div>
                            <div className="text-[9.5px] font-mono-code text-white/90">{b.slot}</div>
                          </div>
                        );
                      })}

                      {/* Buffer Time Blocks */}
                      {dayBuffers.map((buf, idx) => {
                        const startMin = getBufferStartMin(buf);
                        const dur = getBufferDuration(buf);
                        const top = (startMin - DAY_START_MIN) * pxPerMin + 1;
                        const height = Math.max(26, dur * pxPerMin - 2);

                        return (
                          <div
                            key={`buf_${colWeekKey}_${day}_${idx}`}
                            style={{ top: `${top}px`, height: `${height}px` }}
                            className="absolute left-1 right-1 z-10 rounded-lg border border-[#facc15] bg-[#4a3c12] text-white px-2 py-1 flex flex-col justify-between overflow-hidden"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-bold truncate text-white">{buf.label}</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRemoveBufferBlock(day, startMin, colWeekKey);
                                }}
                                title="Xóa Buffer Time"
                                aria-label="Xóa Buffer Time"
                                className="opacity-70 hover:opacity-100 cursor-pointer text-white"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                            <div className="text-[9.5px] font-mono-code text-white/90">
                              {formatMinuteRange(startMin, dur)} · {dur}p
                            </div>
                          </div>
                        );
                      })}

                      {/* Fixed Relax Filler Blocks */}
                      {dayRelax.map((rel) => {
                        const top = (rel.startMin - DAY_START_MIN) * pxPerMin + 1;
                        const height = Math.max(24, rel.duration * pxPerMin - 2);

                        return (
                          <div
                            key={rel.id}
                            style={{ top: `${top}px`, height: `${height}px` }}
                            className="absolute left-1 right-1 z-10 rounded-lg border border-[#34d399] bg-[#134e3a] text-white px-2 py-1 flex flex-col justify-between overflow-hidden"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-bold truncate text-white">Relax: {rel.title}</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onRemoveRelaxBlock(rel.id);
                                }}
                                title="Xóa khung Relax này"
                                aria-label="Xóa khung Relax"
                                className="opacity-70 hover:opacity-100 cursor-pointer shrink-0 text-white"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                            <div className="text-[9px] font-mono-code text-white/90">
                              {formatMinuteRange(rel.startMin, rel.duration)} · {rel.duration}p
                            </div>
                          </div>
                        );
                      })}

                      {/* Scheduled Task Cards */}
                      {dayTasks.map(({ task, startMin }) => {
                        const top = (startMin - DAY_START_MIN) * pxPerMin + 1;
                        const height = Math.max(28, task.duration * pxPerMin - 2);
                        const tone =
                          task.load === 'high'
                            ? 'bg-[#4c1d24] border-[#f87171]'
                            : task.load === 'low'
                              ? 'bg-[#144729] border-[#4ade80]'
                              : 'bg-[#12423a] border-[#2dd4bf]';

                        return (
                          <div
                            key={task.id}
                            draggable
                            onDragStart={(e) => handleDragStart(e, task.id)}
                            onClick={(e) => e.stopPropagation()}
                            onDoubleClick={(e) => { e.stopPropagation(); onOpenTaskDetail(task); }}
                            style={{ top: `${top}px`, height: `${height}px` }}
                            className={`absolute left-1 right-1 z-20 ${tone} border rounded-lg px-2 py-1 flex flex-col justify-between overflow-hidden cursor-grab active:cursor-grabbing group`}
                          >
                            <div className="flex items-start justify-between gap-1">
                              <div className="min-w-0">
                                 <div className="text-[10.5px] font-bold leading-tight truncate text-cp">
                                  {task.subject} · {task.duration}p
                                </div>
                                 <div className="text-[9.5px] font-mono-code text-cp-muted tabular-nums">
                                  {formatMinuteRange(startMin, task.duration)}
                                </div>
                              </div>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onResizeTaskDuration(task.id, -15)}
                                  title="Giảm 15 phút"
                                  aria-label="Giảm 15 phút"
                                  className="opacity-75 sm:opacity-0 sm:group-hover:opacity-85 hover:!opacity-100 p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <Minus className="w-2.5 h-2.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onResizeTaskDuration(task.id, 15)}
                                  title="Tăng 15 phút"
                                  aria-label="Tăng 15 phút"
                                  className="opacity-75 sm:opacity-0 sm:group-hover:opacity-85 hover:!opacity-100 p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                                >
                                  <Plus className="w-2.5 h-2.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onUnscheduleTask(task.id)}
                                  title="Gỡ khỏi lịch"
                                  aria-label="Gỡ khỏi lịch"
                                  className="opacity-70 hover:opacity-100 p-0.5 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            {task.duration >= 40 && (
                              <div className="text-[10px] leading-tight truncate text-cp">{task.title}</div>
                            )}
                            {task.duration >= 55 && (
                              <div className="text-[9.5px] font-mono-code font-semibold text-cp-neon truncate">
                                {task.technique}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
