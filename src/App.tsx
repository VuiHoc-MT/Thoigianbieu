import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, signOut } from 'firebase/auth';
import { X } from 'lucide-react';
import { Header } from './components/Header';
import { IntroView } from './components/IntroView';
import { WorkspaceView } from './components/WorkspaceView';
import { TrainingView } from './components/TrainingView';
import { RolesView } from './components/RolesView';
import { ButterflyGuide } from './components/ButterflyGuide';
import {
  AddTaskModal,
  AuthModal,
  AutoScheduleModal,
  EditTaskModal,
  NotificationDrawer,
  TaskDetailModal,
  TxtParserModal,
  UiSettingsModal,
} from './components/Modals';
import type {
  ActiveTab,
  CognitiveLoad,
  DayKey,
  GridDensity,
  ImportanceLevel,
  NotificationItem,
  ParsedTaskDraft,
  RelaxTaskItem,
  RolePresetKey,
  SchedulerDataState,
  TaskItem,
  ThemeMode,
  TimeSlot,
  ToastMessage,
} from './types/scheduler';
import {
  addWeeksToKey,
  applyAiScheduleAssignments,
  applyFeedbackTraining,
  buildSchedulingHorizon,
  createInitialSchedulerState,
  DAY_LABELS,
  findAvailableStartInWindow,
  formatMinuteRange,
  formatWeekRangeLabel,
  getBufferStartMin,
  getBufferWeekKey,
  getCurrentWeekKey,
  getRelaxWeekKey,
  getRolePresetConfig,
  getTaskStartMin,
  getTaskWeekKey,
  intervalsOverlap,
  runAutoSchedulerEngine,
  type FeedbackSubmission,
} from './utils/schedulerEngine';
import { requestAiAutoSchedule, resolveAutoScheduleEdgeUrl } from './utils/parser';
import { downloadICSFile, generateWeeklyICS } from './utils/icsExport';
import {
  fetchAiDailyQuota,
  fetchAiMonthlyScheduleQuota,
  fetchSharedSchedulesWithMe,
  getFirestoreDb,
  getFirebaseAuth,
  loadUserDataFromCloud,
  syncStateToCloud,
  type AiDailyQuota,
  type AiMonthlyScheduleQuota,
  type SharedScheduleSummary,
  grantAccess,
  revokeAccess,
} from './utils/firebaseClient';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('intro');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [gridDensity, setGridDensity] = useState<GridDensity>('cozy');

  // Real-time Date & Multi-Week Navigation
  const [now, setNow] = useState<Date>(() => new Date());
  const currentWeekKey = getCurrentWeekKey(now);
  const [selectedWeekKey, setSelectedWeekKey] = useState<string>(() => getCurrentWeekKey(new Date()));

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const db = useMemo(() => getFirestoreDb(), []);
  const auth = useMemo(() => getFirebaseAuth(), []);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const [sharedWithMe, setSharedWithMe] = useState<SharedScheduleSummary[]>([]);
  const [aiQuota, setAiQuota] = useState<AiDailyQuota>({ used: 0, limit: 5, remaining: 5 });
  const [aiScheduleQuota, setAiScheduleQuota] = useState<AiMonthlyScheduleQuota>(() => ({
    used: 0,
    limit: 1,
    remaining: 1,
    month: new Date().toISOString().slice(0, 7),
  }));

  const hasParseEdgeUrl = Boolean((import.meta.env.VITE_PARSE_TASKS_EDGE_URL || '').trim());
  const hasScheduleEdgeUrl = Boolean(resolveAutoScheduleEdgeUrl());
  const isGitHubPagesHost =
    typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io');

  const [localAiConfigured, setLocalAiConfigured] = useState<boolean>(
    () => !isGitHubPagesHost
  );

  useEffect(() => {
    if (hasParseEdgeUrl || isGitHubPagesHost) return;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 4000);
    fetch('./api/health', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { aiConfigured?: boolean } | null) => {
        if (data && typeof data.aiConfigured === 'boolean') {
          setLocalAiConfigured(data.aiConfigured);
        }
      })
      .catch(() => {
        setLocalAiConfigured(false);
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
      });

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [hasParseEdgeUrl, isGitHubPagesHost]);

  const aiParseAvailable = hasParseEdgeUrl || localAiConfigured;
  const aiScheduleAvailable = hasScheduleEdgeUrl || (!hasParseEdgeUrl && localAiConfigured);

  const [accountStates, setAccountStates] = useState<Record<string, SchedulerDataState>>(() => ({
    guest: createInitialSchedulerState(),
  }));

  // Prevent auto-sync from overwriting existing cloud data before hydration finishes
  const hydratedAccountsRef = useRef<Set<string>>(new Set());
  const [dirtyCounter, setDirtyCounter] = useState<Record<string, number>>({});
  const syncedCounterRef = useRef<Record<string, number>>({});

  const currentAccountKey = currentUser?.uid ?? 'guest';
  const state = accountStates[currentAccountKey] ?? createInitialSchedulerState();

  const updateActiveState = useCallback(
    (updater: (prev: SchedulerDataState) => SchedulerDataState) => {
      setAccountStates((prevMap) => {
        const current = prevMap[currentAccountKey] ?? createInitialSchedulerState();
        return {
          ...prevMap,
          [currentAccountKey]: updater(current),
        };
      });
      setDirtyCounter((prev) => ({
        ...prev,
        [currentAccountKey]: (prev[currentAccountKey] ?? 0) + 1,
      }));
    },
    [currentAccountKey]
  );

  // Focus Timer
  const [timerDefaultMins, setTimerDefaultMins] = useState(25);
  const [timerSeconds, setTimerSeconds] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  // Mobile Tap-to-Assign selection
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  // Modals & Drawers
  const [txtModalOpen, setTxtModalOpen] = useState(false);
  const [addTaskModalOpen, setAddTaskModalOpen] = useState(false);
  const [editTaskModalOpen, setEditTaskModalOpen] = useState(false);
  const [editTask, setEditTask] = useState<TaskItem | null>(null);
  const [taskDetailModalOpen, setTaskDetailModalOpen] = useState(false);
  const [detailTask, setDetailTask] = useState<TaskItem | null>(null);
  const [autoScheduleModalOpen, setAutoScheduleModalOpen] = useState(false);
  const [isAiScheduling, setIsAiScheduling] = useState(false);
  const [uiModalOpen, setUiModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);

  // Notifications & Toasts
  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'n1',
      time: 'Hôm nay',
      text: 'Hệ thống đã sẵn sàng: 6 nhiệm vụ đang chờ tự động xếp lịch theo Giờ Vàng.',
    },
    {
      id: 'n2',
      time: 'Nhắc nhở',
      text: 'Đừng quên điền Báo cáo năng suất cuối ngày ở Tab AI Tự học.',
    },
  ]);
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info') => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const playGentleChime = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.8);
    } catch {
      // Ignore Web Audio restriction before user gesture
    }
  }, []);

  const fireBrowserNotification = useCallback((title: string, body: string) => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(title, { body });
      } catch {
        // Ignore if blocked in iframe
      }
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'midnight');
    if (theme === 'dark') {
      root.classList.add('dark');
    } else if (theme === 'midnight') {
      root.classList.add('dark', 'midnight');
    }
  }, [theme]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playGentleChime();
          fireBrowserNotification('AI Scheduler Pro', 'Hoàn thành phiên tập trung! Hãy nghỉ ngơi 5 phút.');
          addToast('Hoàn thành phiên tập trung! Hãy nghỉ ngơi 5 phút.', 'success');
          return timerDefaultMins * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, timerDefaultMins, playGentleChime, fireBrowserNotification, addToast]);

  const hydrateAccountFromCloud = useCallback(
    async (user: User) => {
      if (!db) return;
      setCloudSyncError(null);
      setAccountStates((prev) => ({
        ...prev,
        [user.uid]: prev[user.uid] ?? createInitialSchedulerState(),
      }));
      try {
        const [loaded, incomingShares, quota, schedQuota] = await Promise.all([
          loadUserDataFromCloud(db, user),
          fetchSharedSchedulesWithMe(db, user).catch(() => []),
          fetchAiDailyQuota(db, user).catch(() => ({ used: 0, limit: 5, remaining: 5 })),
          fetchAiMonthlyScheduleQuota(db, user).catch(() => ({
            used: 0,
            limit: 1,
            remaining: 1,
            month: new Date().toISOString().slice(0, 7),
          })),
        ]);
        setSharedWithMe(incomingShares);
        setAiQuota(quota);
        setAiScheduleQuota(schedQuota);

        if (loaded) {
          setAccountStates((prev) => ({
            ...prev,
            [user.uid]: {
              ...(prev[user.uid] ?? createInitialSchedulerState()),
              ...loaded,
            },
          }));
          hydratedAccountsRef.current.add(user.uid);
          addToast(`Đã tải không gian riêng của ${user.email}!`, 'success');
        } else {
          // Brand-new account: mark hydrated and seed initial profile + schedule once
          hydratedAccountsRef.current.add(user.uid);
          setDirtyCounter((prev) => ({
            ...prev,
            [user.uid]: (prev[user.uid] ?? 0) + 1,
          }));
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không tải được dữ liệu tài khoản.';
        setCloudSyncError(msg);
        addToast(`Chưa thể tải dữ liệu lưu trữ: ${msg}`, 'error');
      }
    },
    [db, addToast]
  );

  useEffect(() => {
    if (!auth) return;

    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      setCurrentUser(user);
      setSelectedTaskId(null);
      if (user) {
        await hydrateAccountFromCloud(user);
      } else {
        setSharedWithMe([]);
        setCloudSyncError(null);
        setAiQuota({ used: 0, limit: 5, remaining: 5 });
        setAiScheduleQuota({
          used: 0,
          limit: 1,
          remaining: 1,
          month: new Date().toISOString().slice(0, 7),
        });
      }
    });

    return () => unsubscribe();
  }, [auth, hydrateAccountFromCloud]);

  const syncTimeoutRef = useRef<number | null>(null);
  useEffect(() => {
    if (!db || !currentUser) return;
    const activeUser = currentUser;
    const uid = activeUser.uid;
    if (!hydratedAccountsRef.current.has(uid)) return;

    const currentDirty = dirtyCounter[uid] ?? 0;
    const lastSynced = syncedCounterRef.current[uid] ?? 0;
    if (currentDirty <= lastSynced) return;

    const activeState = accountStates[uid];
    if (!activeState) return;

    if (syncTimeoutRef.current) {
      window.clearTimeout(syncTimeoutRef.current);
    }
    syncTimeoutRef.current = window.setTimeout(() => {
      setIsSyncingCloud(true);
      syncStateToCloud(db, activeUser, activeState)
        .then(() => {
          syncedCounterRef.current[uid] = currentDirty;
          setCloudSyncError(null);
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : 'Lỗi đồng bộ dữ liệu.';
          setCloudSyncError(msg);
        })
        .finally(() => setIsSyncingCloud(false));
    }, 800);

    return () => {
      if (syncTimeoutRef.current) window.clearTimeout(syncTimeoutRef.current);
    };
  }, [accountStates, dirtyCounter, db, currentUser]);

  // Workspace, Training & Role Handlers (Date-aware & Multi-Week)
  const handleOpenAutoSchedulerChoice = () => {
    setAutoScheduleModalOpen(true);
  };

  const handleRunSystemAutoScheduler = () => {
    const freshNow = new Date();
    setNow(freshNow);
    const { nextState, summary } = runAutoSchedulerEngine(state, selectedWeekKey, freshNow);
    updateActiveState(() => nextState);
    setSelectedTaskId(null);
    setAutoScheduleModalOpen(false);
    addToast(
      `Bộ máy hệ thống đã xếp ${summary.scheduledCount} việc & ${summary.relaxCount} khung Relax (${summary.horizonRangeLabel})${
        summary.missedDeadlineCount > 0 ? ` · ${summary.missedDeadlineCount} việc dời sang sau deadline do kín lịch` : ''
      }.`,
      'success'
    );
  };

  const handleRunAiAutoScheduler = async () => {
    const freshNow = new Date();
    setNow(freshNow);
    const currentWk = getCurrentWeekKey(freshNow);
    const { horizonDays, horizonWeekKeys, todayDateKey, todayDayKey } = buildSchedulingHorizon(
      selectedWeekKey,
      freshNow,
      state.allowedSlot || '07:00-23:00'
    );

    const candidateTasks = state.tasks.filter((t) => {
      const tw = getTaskWeekKey(t, currentWk);
      return !t.scheduledDay || (tw && horizonWeekKeys.includes(tw));
    });

    if (candidateTasks.length === 0 || horizonDays.length === 0) {
      addToast('Không có nhiệm vụ hoặc khung giờ trống từ hôm nay tới tuần sau để AI xếp lịch.', 'info');
      return;
    }

    setIsAiScheduling(true);
    try {
      const aiRes = await requestAiAutoSchedule({
        todayDateKey,
        todayDayKey,
        allowedSlot: state.allowedSlot || '07:00-23:00',
        goldenSlot: state.goldenSlot,
        avoidLateNight: state.aiBrain.avoidLateNight,
        fixedBusySlots: state.fixedBusySlots,
        horizonDays,
        tasks: candidateTasks.map((t) => ({
          id: t.id,
          title: t.title,
          subject: t.subject,
          duration: t.duration,
          load: t.load,
          importance: t.importance ?? 'medium',
          deadline: t.deadline ?? null,
        })),
      });

      if (aiRes.quota) {
        setAiScheduleQuota(aiRes.quota);
      } else {
        setAiScheduleQuota((prev) => ({
          ...prev,
          used: prev.used + 1,
          remaining: Math.max(0, prev.remaining - 1),
        }));
      }

      const { nextState, summary } = applyAiScheduleAssignments(
        state,
        selectedWeekKey,
        aiRes.assignments,
        freshNow
      );
      updateActiveState(() => nextState);
      setSelectedTaskId(null);
      setAutoScheduleModalOpen(false);
      addToast(
        `AI đã tối ưu ${summary.scheduledCount} việc & ${summary.relaxCount} khung Relax (${summary.horizonRangeLabel}).`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể phân công bằng AI.';
      addToast(msg, 'error');
    } finally {
      setIsAiScheduling(false);
    }
  };

  const handleClearSchedule = () => {
    updateActiveState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        getTaskWeekKey(t, currentWeekKey) === selectedWeekKey
          ? {
              ...t,
              scheduledDay: null,
              scheduledSlot: null,
              scheduledStartMin: null,
              scheduledWeek: null,
            }
          : t
      ),
      bufferBlocks: prev.bufferBlocks.filter(
        (b) => getBufferWeekKey(b, currentWeekKey) !== selectedWeekKey
      ),
      relaxBlocks: (prev.relaxBlocks || []).filter(
        (r) => getRelaxWeekKey(r, currentWeekKey) !== selectedWeekKey
      ),
    }));
    addToast(`Đã xóa lịch tuần ${formatWeekRangeLabel(selectedWeekKey)}, đưa nhiệm vụ về Kho.`, 'info');
  };

  const handleAssignTaskToSlot = (
    taskId: string,
    day: DayKey,
    targetStartMin: number,
    targetWeekKey?: string
  ) => {
    const targetTask = state.tasks.find((t) => t.id === taskId);
    if (!targetTask) return;

    const effectiveWeekKey = targetWeekKey ?? selectedWeekKey;
    const placement = findAvailableStartInWindow(
      state,
      day,
      targetStartMin,
      targetTask.duration,
      effectiveWeekKey,
      currentWeekKey,
      taskId
    );
    if (!placement.ok) {
      addToast(placement.reason, 'error');
      return;
    }

    const assignedRange = formatMinuteRange(placement.startMin, targetTask.duration);
    updateActiveState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              scheduledDay: day,
              scheduledStartMin: placement.startMin,
              scheduledWeek: effectiveWeekKey,
              scheduledSlot: assignedRange,
            }
          : t
      ),
      relaxBlocks: (prev.relaxBlocks || []).filter((r) => {
        if (r.day !== day || getRelaxWeekKey(r, currentWeekKey) !== effectiveWeekKey) return true;
        return !intervalsOverlap(
          placement.startMin,
          placement.startMin + targetTask.duration,
          r.startMin,
          r.startMin + r.duration
        );
      }),
    }));
    addToast(
      `Đã xếp "${targetTask.subject}" (${targetTask.duration}p) vào ${DAY_LABELS[day]} (${assignedRange})`,
      'success'
    );
  };

  const handleResizeTaskDuration = (taskId: string, deltaMin: number) => {
    const targetTask = state.tasks.find((t) => t.id === taskId);
    if (!targetTask) return;
    const nextDur = Math.max(15, Math.min(180, targetTask.duration + deltaMin));
    if (nextDur === targetTask.duration) return;

    if (targetTask.scheduledDay) {
      const startMin = getTaskStartMin(targetTask);
      const taskWeek = getTaskWeekKey(targetTask, currentWeekKey) ?? selectedWeekKey;
      if (startMin !== null) {
        const check = findAvailableStartInWindow(
          state,
          targetTask.scheduledDay,
          startMin,
          nextDur,
          taskWeek,
          currentWeekKey,
          taskId
        );
        if (!check.ok || check.startMin !== startMin) {
          addToast(
            check.ok ? 'Không thể mở rộng thêm vì chạm vào khung kế tiếp.' : check.reason,
            'error'
          );
          return;
        }
        updateActiveState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === taskId
              ? { ...t, duration: nextDur, scheduledSlot: formatMinuteRange(startMin, nextDur) }
              : t
          ),
        }));
        return;
      }
    }

    updateActiveState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, duration: nextDur } : t)),
    }));
  };

  const handleUnscheduleTask = (taskId: string) => {
    updateActiveState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              scheduledDay: null,
              scheduledSlot: null,
              scheduledStartMin: null,
              scheduledWeek: null,
            }
          : t
      ),
    }));
  };

  const handleDeleteTask = (taskId: string) => {
    const target = state.tasks.find((t) => t.id === taskId);
    updateActiveState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
    if (selectedTaskId === taskId) {
      setSelectedTaskId(null);
    }
    if (target) {
      addToast(`Đã xóa nhiệm vụ "${target.title}".`, 'info');
    }
  };

  const handleRemoveBufferBlock = (
    day: DayKey,
    startMin: number,
    targetWeekKey?: string
  ) => {
    const effectiveWeekKey = targetWeekKey ?? selectedWeekKey;
    updateActiveState((prev) => ({
      ...prev,
      bufferBlocks: prev.bufferBlocks.filter(
        (b) =>
          !(
            b.day === day &&
            getBufferStartMin(b) === startMin &&
            getBufferWeekKey(b, currentWeekKey) === effectiveWeekKey
          )
      ),
    }));
  };

  const handleRemoveRelaxBlock = (id: string) => {
    updateActiveState((prev) => ({
      ...prev,
      relaxBlocks: (prev.relaxBlocks || []).filter((r) => r.id !== id),
    }));
  };

  const handleAddParsedTasks = (drafts: ParsedTaskDraft[], rawText: string) => {
    const newTasks = drafts.map((d, idx) => ({
      id: `txt_${Date.now()}_${idx}`,
      title: d.title,
      subject: d.subject,
      duration: d.duration,
      load: d.load,
      importance: d.importance ?? 'medium',
      deadline: d.deadline ?? null,
      technique: d.technique,
      scheduledDay: null,
      scheduledSlot: null,
      scheduledStartMin: null,
      scheduledWeek: null,
    }));
    updateActiveState((prev) => ({
      ...prev,
      lastRawTxt: rawText,
      tasks: [...prev.tasks, ...newTasks],
    }));
    addToast(`Đã thêm ${newTasks.length} nhiệm vụ vào Kho Nhiệm Vụ!`, 'success');
  };

  const handleManualAddTask = (
    title: string,
    subject: string,
    rawDuration: number,
    load: CognitiveLoad,
    technique: string,
    importance: ImportanceLevel,
    deadline: string | null
  ) => {
    updateActiveState((prev) => ({
      ...prev,
      tasks: [
        ...prev.tasks,
        {
          id: `task_${Date.now()}`,
          title,
          subject,
          duration: Math.min(180, Math.max(15, Math.round(rawDuration * prev.aiBrain.timeMultiplier))),
          load,
          importance,
          deadline,
          technique,
          scheduledDay: null,
          scheduledSlot: null,
          scheduledStartMin: null,
          scheduledWeek: null,
        },
      ],
    }));
    addToast(`Đã thêm "${title}" vào Kho Nhiệm Vụ!`, 'success');
  };

  const handleEditTask = (
    id: string,
    updates: Partial<Pick<TaskItem, 'title' | 'subject' | 'duration' | 'load' | 'importance' | 'deadline' | 'technique'>>
  ) => {
    updateActiveState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id ? { ...t, ...updates } : t
      ),
    }));
    addToast('Đã cập nhật nhiệm vụ!', 'success');
    setEditTaskModalOpen(false);
    setEditTask(null);
  };

  const handleOpenEditTask = (task: TaskItem) => {
    setEditTask(task);
    setEditTaskModalOpen(true);
  };

  const handleOpenTaskDetail = (task: TaskItem) => {
    setDetailTask(task);
    setTaskDetailModalOpen(true);
  };

  const handleSubmitFeedback = (submission: FeedbackSubmission) => {
    updateActiveState((prev) => applyFeedbackTraining(prev, submission));
    addToast('AI đã đọc báo cáo và cập nhật trọng số riêng cho tài khoản!', 'success');
  };

  const handleExportBrain = () => {
    downloadJsonFile('ai_brain_weights.json', state.aiBrain);
    addToast('Đã tải xuống ai_brain_weights.json!', 'success');
  };

  const handleExportICS = () => {
    const { icsContent, eventCount } = generateWeeklyICS(
      state.tasks,
      state.bufferBlocks,
      state.relaxBlocks || [],
      selectedWeekKey,
      currentWeekKey
    );
    if (eventCount === 0) {
      addToast('Tuần đang xem chưa có nhiệm vụ nào trên lịch. Hãy xếp lịch trước khi xuất!', 'info');
      return;
    }
    downloadICSFile(icsContent, `AI_Scheduler_${selectedWeekKey}.ics`);
    addToast(`Đã xuất ${eventCount} sự kiện của tuần ${formatWeekRangeLabel(selectedWeekKey)}!`, 'success');
  };

  const handleApplyRolePreset = (role: RolePresetKey) => {
    const preset = getRolePresetConfig(role);
    updateActiveState((prev) => ({
      ...prev,
      role,
      roleName: preset.roleName,
      goldenSlot: preset.goldenSlot,
      allowedSlot: preset.allowedSlot,
      fixedBusySlots: preset.fixedBusySlots,
    }));
    addToast(`Đã áp dụng Role: ${preset.roleName}`, 'info');
  };

  const handleUpdateGoldenSlot = (slot: TimeSlot) => {
    updateActiveState((prev) => ({ ...prev, goldenSlot: slot }));
    addToast(`Đã cập nhật Khung Giờ Vàng: ${slot}`, 'success');
  };

  const handleUpdateAllowedSlot = (slot: TimeSlot) => {
    updateActiveState((prev) => ({ ...prev, allowedSlot: slot }));
    addToast(`Đã cập nhật Giờ Cho Phép: ${slot}`, 'success');
  };

  const handleUpdateBufferCount = (count: number) => {
    updateActiveState((prev) => ({ ...prev, bufferCount: count }));
    addToast(`Đã đặt ${count} khung Buffer Time mỗi tuần.`, 'info');
  };

  const handleAddBusySlot = (days: DayKey[], slot: TimeSlot, label: string) => {
    updateActiveState((prev) => ({
      ...prev,
      fixedBusySlots: [
        ...prev.fixedBusySlots,
        { id: `busy_${Date.now()}`, days, slot, label },
      ],
    }));
    addToast(`Đã khóa khung giờ bận: ${label}`, 'success');
  };

  const handleRemoveBusySlot = (id: string) => {
    updateActiveState((prev) => ({
      ...prev,
      fixedBusySlots: prev.fixedBusySlots.filter((b) => b.id !== id),
    }));
  };

  const handleAddRelaxTask = (
    title: string,
    duration: number,
    preferredPeriod: RelaxTaskItem['preferredPeriod']
  ) => {
    updateActiveState((prev) => ({
      ...prev,
      relaxTasks: [
        ...(prev.relaxTasks || []),
        { id: `relax_${Date.now()}`, title, duration, preferredPeriod, enabled: true },
      ],
    }));
    addToast(`Đã thêm nhiệm vụ Relax cố định: "${title}"`, 'success');
  };

  const handleToggleRelaxTask = (id: string) => {
    updateActiveState((prev) => ({
      ...prev,
      relaxTasks: (prev.relaxTasks || []).map((r) =>
        r.id === id ? { ...r, enabled: !r.enabled } : r
      ),
    }));
  };

  const handleRemoveRelaxTask = (id: string) => {
    updateActiveState((prev) => ({
      ...prev,
      relaxTasks: (prev.relaxTasks || []).filter((r) => r.id !== id),
    }));
  };

  const handleSignIn = async (email: string, password: string) => {
    if (!auth) return;
    try {
      await signInWithEmailAndPassword(auth, email, password);
      setAuthModalOpen(false);
      addToast('Đăng nhập thành công!', 'success');
    } catch (error) {
      addToast(`Đăng nhập thất bại: ${error instanceof Error ? error.message : 'Lỗi không xác định'}`, 'error');
    }
  };

  const handleSignUp = async (email: string, password: string) => {
    if (!auth) return;
    try {
      const result = await createUserWithEmailAndPassword(auth, email, password);
      if (result.user) {
        setAuthModalOpen(false);
        addToast('Đã tạo tài khoản và đăng nhập thành công!', 'success');
      }
    } catch (error) {
      addToast(`Đăng ký thất bại: ${error instanceof Error ? error.message : 'Lỗi không xác định'}`, 'error');
    }
  };

  const handleGoogleOAuth = async () => {
    if (!auth) return;
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (error) {
      addToast(`Lỗi đăng nhập Google: ${error instanceof Error ? error.message : 'Lỗi không xác định'}`, 'error');
    }
  };

  const handleSignOut = async () => {
    if (!auth) return;
    if (currentUser) {
      hydratedAccountsRef.current.delete(currentUser.uid);
    }
    await signOut(auth);
    setCurrentUser(null);
    setSelectedTaskId(null);
    setCloudSyncError(null);
    setSharedWithMe([]);
    setAuthModalOpen(false);
    addToast('Đã đăng xuất khỏi tài khoản.', 'info');
  };

  const handleGrantAccess = async (email: string, permission: 'read' | 'edit') => {
    const normalizedEmail = email.trim().toLowerCase();
    updateActiveState((prev) => ({
      ...prev,
      sharedUsers: [
        ...prev.sharedUsers.filter((u) => u.email.toLowerCase() !== normalizedEmail),
        { email: normalizedEmail, permission },
      ],
    }));
    if (db && currentUser) {
      try {
        await grantAccess(db, currentUser.uid, normalizedEmail, permission);
      } catch (error) {
        addToast(`Không thể lưu quyền chia sẻ: ${error instanceof Error ? error.message : 'Lỗi không xác định'}`, 'error');
      }
    }
    addToast(
      `Đã chia sẻ quyền "${permission === 'edit' ? 'Chỉnh sửa' : 'Chỉ xem'}" cho ${normalizedEmail}`,
      'success'
    );
  };

  const handleRevokeAccess = async (email: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    updateActiveState((prev) => ({
      ...prev,
      sharedUsers: prev.sharedUsers.filter((u) => u.email.toLowerCase() !== normalizedEmail),
    }));
    if (db && currentUser) {
      try {
        await revokeAccess(db, currentUser.uid, normalizedEmail);
      } catch (error) {
        addToast(`Không thể thu hồi quyền: ${error instanceof Error ? error.message : 'Lỗi không xác định'}`, 'error');
      }
    }
  };

  const handleRequestWebNotification = async () => {
    if (typeof Notification === 'undefined') {
      addToast('Trình duyệt không hỗ trợ Web Notifications API.', 'error');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    addToast(
      perm === 'granted' ? 'Đã bật thông báo trình duyệt!' : `Trạng thái quyền thông báo: ${perm}`,
      perm === 'granted' ? 'success' : 'info'
    );
  };

  const handleTriggerTestNotification = () => {
    playGentleChime();
    const msg = `Nhắc lịch học: Đã đến khung Giờ Vàng (${state.goldenSlot}). Hãy bật Focus Mode!`;
    fireBrowserNotification('AI Scheduler Pro', msg);
    setNotifications((prev) => [{ id: `n_${Date.now()}`, time: 'Vừa xong', text: msg }, ...prev]);
    addToast(msg, 'info');
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        currentUser={currentUser}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 lg:p-6">
        {activeTab === 'intro' && (
          <IntroView
            currentUser={currentUser}
            onNavigate={setActiveTab}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        )}

        {activeTab === 'workspace' && (
          <WorkspaceView
            state={state}
            currentUser={currentUser}
            isSyncingCloud={isSyncingCloud}
            syncError={cloudSyncError}
            onOpenAuth={() => setAuthModalOpen(true)}
            gridDensity={gridDensity}
            now={now}
            currentWeekKey={currentWeekKey}
            selectedWeekKey={selectedWeekKey}
            onSelectWeekKey={setSelectedWeekKey}
            onShiftWeek={(delta) => setSelectedWeekKey((prev) => addWeeksToKey(prev, delta))}
            onJumpToCurrentWeek={() => setSelectedWeekKey(currentWeekKey)}
            timerSeconds={timerSeconds}
            timerRunning={timerRunning}
            notificationCount={notifications.length}
            selectedTaskId={selectedTaskId}
            onSelectTaskForAssign={setSelectedTaskId}
            onToggleTimer={() => setTimerRunning((r) => !r)}
            onResetTimer={() => {
              setTimerRunning(false);
              setTimerSeconds(timerDefaultMins * 60);
            }}
            onToggleNotifDrawer={() => setNotifDrawerOpen((o) => !o)}
            onOpenUiModal={() => setUiModalOpen(true)}
            onOpenTxtModal={() => setTxtModalOpen(true)}
            onOpenAddTaskModal={() => setAddTaskModalOpen(true)}
            onOpenEditTask={handleOpenEditTask}
            onOpenTaskDetail={handleOpenTaskDetail}
            onRunAutoScheduler={handleOpenAutoSchedulerChoice}
            onClearSchedule={handleClearSchedule}
            onExportICS={handleExportICS}
            onAssignTaskToSlot={handleAssignTaskToSlot}
            onUnscheduleTask={handleUnscheduleTask}
            onDeleteTask={handleDeleteTask}
            onResizeTaskDuration={handleResizeTaskDuration}
            onRemoveBufferBlock={handleRemoveBufferBlock}
            onRemoveRelaxBlock={handleRemoveRelaxBlock}
          />
        )}

        {activeTab === 'training' && (
          <TrainingView
            state={state}
            currentUser={currentUser}
            isSyncingCloud={isSyncingCloud}
            syncError={cloudSyncError}
            onOpenAuth={() => setAuthModalOpen(true)}
            onSubmitFeedback={handleSubmitFeedback}
            onExportBrain={handleExportBrain}
          />
        )}

        {activeTab === 'roles' && (
          <RolesView
            state={state}
            currentUser={currentUser}
            isSyncingCloud={isSyncingCloud}
            syncError={cloudSyncError}
            onOpenAuth={() => setAuthModalOpen(true)}
            onApplyRolePreset={handleApplyRolePreset}
            onUpdateGoldenSlot={handleUpdateGoldenSlot}
            onUpdateAllowedSlot={handleUpdateAllowedSlot}
            onUpdateBufferCount={handleUpdateBufferCount}
            onAddBusySlot={handleAddBusySlot}
            onRemoveBusySlot={handleRemoveBusySlot}
            onAddRelaxTask={handleAddRelaxTask}
            onToggleRelaxTask={handleToggleRelaxTask}
            onRemoveRelaxTask={handleRemoveRelaxTask}
          />
        )}
      </main>

      {/* Modals & Drawers */}
      <TxtParserModal
        open={txtModalOpen}
        timeMultiplier={state.aiBrain.timeMultiplier}
        subjectTechniques={state.aiBrain.subjectTechniques}
        currentUser={currentUser}
        isCloudConfigured={Boolean(db)}
        aiServiceAvailable={aiParseAvailable}
        aiQuota={aiQuota}
        onAiQuotaChange={setAiQuota}
        onRequestAuth={() => setAuthModalOpen(true)}
        onClose={() => setTxtModalOpen(false)}
        onAddParsedTasks={handleAddParsedTasks}
        onNotify={addToast}
      />

      <AddTaskModal
        open={addTaskModalOpen}
        onClose={() => setAddTaskModalOpen(false)}
        onAdd={handleManualAddTask}
      />

      <EditTaskModal
        open={editTaskModalOpen}
        onClose={() => { setEditTaskModalOpen(false); setEditTask(null); }}
        task={editTask}
        onUpdate={handleEditTask}
      />

      <TaskDetailModal
        open={taskDetailModalOpen}
        onClose={() => { setTaskDetailModalOpen(false); setDetailTask(null); }}
        task={detailTask}
        state={state}
        onEdit={handleOpenEditTask}
        onDelete={handleDeleteTask}
        onUnschedule={handleUnscheduleTask}
      />

      <AutoScheduleModal
        open={autoScheduleModalOpen}
        now={now}
        allowedSlot={state.allowedSlot || '07:00-23:00'}
        goldenSlot={state.goldenSlot}
        relaxCountEnabled={(state.relaxTasks || []).filter((r) => r.enabled).length}
        currentUser={currentUser}
        isCloudConfigured={Boolean(db)}
        aiServiceAvailable={aiScheduleAvailable}
        aiScheduleQuota={aiScheduleQuota}
        isAiRunning={isAiScheduling}
        onRequestAuth={() => setAuthModalOpen(true)}
        onRunSystem={handleRunSystemAutoScheduler}
        onRunAi={handleRunAiAutoScheduler}
        onClose={() => setAutoScheduleModalOpen(false)}
      />

      <UiSettingsModal
        open={uiModalOpen}
        theme={theme}
        gridDensity={gridDensity}
        timerMinutes={timerDefaultMins}
        notifPermission={notifPermission}
        onClose={() => setUiModalOpen(false)}
        onSetTheme={(t) => {
          setTheme(t);
          addToast(`Đã đổi giao diện sang ${t.toUpperCase()}`, 'info');
        }}
        onSetDensity={setGridDensity}
        onSetTimerMinutes={(mins) => {
          setTimerDefaultMins(mins);
          setTimerRunning(false);
          setTimerSeconds(mins * 60);
        }}
        onRequestWebNotification={handleRequestWebNotification}
      />

      <AuthModal
        open={authModalOpen}
        isCloudConfigured={Boolean(db)}
        currentUser={currentUser}
        sharedUsers={state.sharedUsers}
        sharedWithMe={sharedWithMe}
        syncError={cloudSyncError}
        onSignIn={handleSignIn}
        onSignUp={handleSignUp}
        onGoogleOAuth={handleGoogleOAuth}
        onSignOut={handleSignOut}
        onGrantAccess={handleGrantAccess}
        onRevokeAccess={handleRevokeAccess}
        onClose={() => setAuthModalOpen(false)}
      />

      <NotificationDrawer
        open={notifDrawerOpen}
        notifications={notifications}
        onClose={() => setNotifDrawerOpen(false)}
        onTriggerTest={handleTriggerTestNotification}
      />

      {/* Toast Stack */}
      <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm">
        {toasts.map((t) => {
          const tone =
            t.type === 'success'
              ? 'bg-forest-accent/90 border border-forest-accent/60 text-white shadow-lg'
              : t.type === 'error'
                ? 'bg-forest-flower/90 border border-forest-flower/60 text-white shadow-lg'
                : 'bg-forest-bg-card/90 border border-forest-border/40 text-forest-text shadow-lg';
          return (
            <div
              key={t.id}
              className={`${tone} px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-3`}
            >
              <span>{t.message}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                className="opacity-75 hover:opacity-100 cursor-pointer"
                aria-label="Đóng thông báo"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <ButterflyGuide
        currentUser={currentUser}
        onOpenAuth={() => setAuthModalOpen(true)}
        onNavigateTab={setActiveTab}
      />
    </div>
  );
}

function downloadJsonFile(filename: string, dataObj: unknown) {
  const blob = new Blob([JSON.stringify(dataObj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
