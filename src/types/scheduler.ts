export type DayKey = 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'CN';

export type TimeSlot = string; // e.g. '19:00-21:00' or '19:00-19:45'

export type CognitiveLoad = 'high' | 'medium' | 'low';

export type ImportanceLevel = 'critical' | 'high' | 'medium' | 'low';

export type RolePresetKey = 'student_hs' | 'student_uni' | 'worker' | 'custom';

export type ThemeMode = 'light' | 'dark' | 'midnight';

export type GridDensity = 'cozy' | 'compact';

export type ActiveTab = 'intro' | 'workspace' | 'training' | 'roles';

export interface TaskItem {
  id: string;
  title: string;
  subject: string;
  duration: number;
  load: CognitiveLoad;
  importance?: ImportanceLevel;
  deadline?: string | null; // YYYY-MM-DD local date
  technique: string;
  scheduledDay: DayKey | null;
  scheduledSlot: TimeSlot | null;
  scheduledStartMin?: number | null;
  scheduledWeek?: string | null;
}

export interface FixedBusySlot {
  id: string;
  days: DayKey[];
  slot: TimeSlot;
  label: string;
}

export interface RelaxTaskItem {
  id: string;
  title: string;
  duration: number; // minutes (15..120)
  preferredPeriod: 'any' | 'morning' | 'afternoon' | 'evening';
  enabled: boolean;
}

export interface RelaxBlock {
  id: string;
  relaxTaskId: string;
  day: DayKey;
  slot: TimeSlot;
  startMin: number;
  duration: number;
  weekKey: string;
  title: string;
  blockType?: 'relax';
}

export interface BufferBlock {
  day: DayKey;
  slot: TimeSlot;
  startMin?: number;
  duration?: number;
  weekKey?: string;
  label: string;
  blockType?: 'buffer';
}

export interface AIBrainState {
  sessionsAnalyzed: number;
  timeMultiplier: number;
  avoidLateNight: boolean;
  subjectTechniques: Record<string, string>;
  learnedRules: string[];
}

export interface FeedbackLog {
  subject: string;
  slot: TimeSlot;
  focus: number;
  completion: number;
  cause: string;
  adjustment: string;
}

export interface SharedUser {
  email: string;
  permission: 'read' | 'edit';
}

export interface NotificationItem {
  id: string;
  time: string;
  text: string;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'info' | 'success' | 'error';
}

export interface ParsedTaskDraft {
  title: string;
  subject: string;
  duration: number;
  load: CognitiveLoad;
  importance?: ImportanceLevel;
  deadline?: string | null;
  technique: string;
}

export interface SchedulerDataState {
  role: RolePresetKey;
  roleName: string;
  goldenSlot: TimeSlot;
  allowedSlot: TimeSlot;
  bufferCount: number;
  lastRawTxt: string;
  fixedBusySlots: FixedBusySlot[];
  relaxTasks: RelaxTaskItem[];
  aiBrain: AIBrainState;
  tasks: TaskItem[];
  bufferBlocks: BufferBlock[];
  relaxBlocks: RelaxBlock[];
  feedbackLogs: FeedbackLog[];
  sharedUsers: SharedUser[];
}
