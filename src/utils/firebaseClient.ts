import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth, type User } from 'firebase/auth';
import { getFirestore, type Firestore, doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, deleteDoc, writeBatch, Timestamp } from 'firebase/firestore';

import type {
  BufferBlock,
  FeedbackLog,
  RelaxBlock,
  RelaxTaskItem,
  SchedulerDataState,
} from '../types/scheduler';

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseConfig(): { apiKey: string; authDomain: string; projectId: string } | null {
  const apiKey = (import.meta.env.VITE_FIREBASE_API_KEY || '').trim();
  const authDomain = (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim();
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim();

  if (!apiKey || !authDomain || !projectId) return null;

  return { apiKey, authDomain, projectId };
}

export function getFirebaseApp(): FirebaseApp | null {
  if (cachedApp) return cachedApp;

  const config = getFirebaseConfig();
  if (!config) return null;

  try {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(config);
    return cachedApp;
  } catch {
    return null;
  }
}

export function getFirebaseAuth(): Auth | null {
  if (cachedAuth) return cachedAuth;

  const app = getFirebaseApp();
  if (!app) return null;

  try {
    cachedAuth = getAuth(app);
    return cachedAuth;
  } catch {
    return null;
  }
}

export function getFirestoreDb(): Firestore | null {
  if (cachedDb) return cachedDb;

  const app = getFirebaseApp();
  if (!app) return null;

  try {
    cachedDb = getFirestore(app);
    return cachedDb;
  } catch {
    return null;
  }
}

interface StoredBrainPayload {
  sessionsAnalyzed?: number;
  timeMultiplier?: number;
  avoidLateNight?: boolean;
  subjectTechniques?: Record<string, string>;
  learnedRules?: string[];
  _accountMeta?: {
    roleName?: string;
    allowedSlot?: string;
    bufferCount?: number;
    relaxTasks?: RelaxTaskItem[];
    feedbackLogs?: FeedbackLog[];
  };
}

function timestampToISO(timestamp: Timestamp | undefined): string | undefined {
  return timestamp ? timestamp.toDate().toISOString() : undefined;
}

export async function loadUserDataFromCloud(
  db: Firestore,
  user: User
): Promise<Partial<SchedulerDataState> | null> {
  const profileRef = doc(db, 'user_profiles', user.uid);
  const profileSnap = await getDoc(profileRef);

  const scheduleQuery = query(
    collection(db, 'user_schedules'),
    where('owner_id', '==', user.uid)
  );
  const scheduleSnap = await getDocs(scheduleQuery);
  const scheduleDoc = scheduleSnap.docs.sort((a, b) => {
    const aTime = a.data().updated_at?.toMillis?.() ?? 0;
    const bTime = b.data().updated_at?.toMillis?.() ?? 0;
    return bTime - aTime;
  })[0];

  const permissionsQuery = query(
    collection(db, 'account_permissions'),
    where('owner_id', '==', user.uid)
  );
  const permissionsSnap = await getDocs(permissionsQuery);

  if (!profileSnap.exists() && !scheduleDoc) return null;

  const loaded: Partial<SchedulerDataState> = {};

  if (profileSnap.exists()) {
    const profile = profileSnap.data();
    if (profile.role_type) loaded.role = profile.role_type;
    if (profile.golden_hours) loaded.goldenSlot = profile.golden_hours;
    if (Array.isArray(profile.fixed_busy_slots)) loaded.fixedBusySlots = profile.fixed_busy_slots;

    const brain = profile.ai_brain_weights as StoredBrainPayload | null;
    if (brain && typeof brain === 'object') {
      loaded.aiBrain = {
        sessionsAnalyzed: typeof brain.sessionsAnalyzed === 'number' ? brain.sessionsAnalyzed : 39,
        timeMultiplier: typeof brain.timeMultiplier === 'number' ? brain.timeMultiplier : 1.1,
        avoidLateNight: typeof brain.avoidLateNight === 'boolean' ? brain.avoidLateNight : true,
        subjectTechniques: brain.subjectTechniques ?? {},
        learnedRules: Array.isArray(brain.learnedRules) ? brain.learnedRules : [],
      };
      if (brain._accountMeta) {
        if (brain._accountMeta.roleName) loaded.roleName = brain._accountMeta.roleName;
        if (brain._accountMeta.allowedSlot) loaded.allowedSlot = brain._accountMeta.allowedSlot;
        if (typeof brain._accountMeta.bufferCount === 'number') {
          loaded.bufferCount = brain._accountMeta.bufferCount;
        }
        if (Array.isArray(brain._accountMeta.relaxTasks)) {
          loaded.relaxTasks = brain._accountMeta.relaxTasks;
        }
        if (Array.isArray(brain._accountMeta.feedbackLogs)) {
          loaded.feedbackLogs = brain._accountMeta.feedbackLogs;
        }
      }
    }
  }

  if (scheduleDoc) {
    const schedule = scheduleDoc.data();
    if (Array.isArray(schedule.tasks_data)) loaded.tasks = schedule.tasks_data;
    if (Array.isArray(schedule.schedule_blocks)) {
      const allBlocks = schedule.schedule_blocks as Array<Record<string, unknown>>;
      loaded.relaxBlocks = allBlocks.filter((b) => b?.blockType === 'relax') as unknown as RelaxBlock[];
      loaded.bufferBlocks = allBlocks.filter((b) => b?.blockType !== 'relax') as unknown as BufferBlock[];
    }
    if (typeof schedule.raw_txt_logs === 'string') loaded.lastRawTxt = schedule.raw_txt_logs;
  }

  if (!permissionsSnap.empty) {
    loaded.sharedUsers = permissionsSnap.docs.map((p) => ({
      email: p.data().grantee_email,
      permission: p.data().permission_level === 'edit' ? 'edit' : 'read',
    }));
  }

  return loaded;
}

export async function syncStateToCloud(
  db: Firestore,
  user: User,
  state: SchedulerDataState
): Promise<void> {
  const brainPayload: StoredBrainPayload = {
    ...state.aiBrain,
    _accountMeta: {
      roleName: state.roleName,
      allowedSlot: state.allowedSlot,
      bufferCount: state.bufferCount,
      relaxTasks: state.relaxTasks,
      feedbackLogs: state.feedbackLogs,
    },
  };

  const profileRef = doc(db, 'user_profiles', user.uid);
  await setDoc(profileRef, {
    id: user.uid,
    email: user.email || '',
    role_type: state.role,
    golden_hours: state.goldenSlot,
    fixed_busy_slots: state.fixedBusySlots,
    ai_brain_weights: brainPayload,
    updated_at: Timestamp.now(),
  }, { merge: true });

  const combinedScheduleBlocks = [
    ...state.bufferBlocks.map((b) => ({ ...b, blockType: 'buffer' as const })),
    ...state.relaxBlocks.map((r) => ({ ...r, blockType: 'relax' as const })),
  ];

  const scheduleQuery = query(
    collection(db, 'user_schedules'),
    where('owner_id', '==', user.uid)
  );
  const scheduleSnap = await getDocs(scheduleQuery);
  const existingSched = scheduleSnap.docs.sort((a, b) => {
    const aTime = a.data().updated_at?.toMillis?.() ?? 0;
    const bTime = b.data().updated_at?.toMillis?.() ?? 0;
    return bTime - aTime;
  })[0];

  if (existingSched) {
    await updateDoc(existingSched.ref, {
      tasks_data: state.tasks,
      schedule_blocks: combinedScheduleBlocks,
      raw_txt_logs: state.lastRawTxt,
      updated_at: Timestamp.now(),
    });
  } else {
    const newScheduleRef = doc(collection(db, 'user_schedules'));
    await setDoc(newScheduleRef, {
      owner_id: user.uid,
      tasks_data: state.tasks,
      schedule_blocks: combinedScheduleBlocks,
      raw_txt_logs: state.lastRawTxt,
      updated_at: Timestamp.now(),
    });
  }
}

export interface SharedScheduleSummary {
  ownerId: string;
  permission: 'read' | 'edit';
  tasksCount: number;
  updatedAt: string;
}

export async function fetchSharedSchedulesWithMe(
  db: Firestore,
  user: User
): Promise<SharedScheduleSummary[]> {
  if (!user.email) return [];

  const permissionsQuery = query(
    collection(db, 'account_permissions'),
    where('grantee_email', '==', user.email.trim().toLowerCase())
  );
  const permissionsSnap = await getDocs(permissionsQuery);

  if (permissionsSnap.empty) return [];

  const ownerIds = permissionsSnap.docs.map((p) => p.data().owner_id);
  if (ownerIds.length === 0) return [];

  const schedulesQuery = query(
    collection(db, 'user_schedules'),
    where('owner_id', 'in', ownerIds)
  );
  const schedulesSnap = await getDocs(schedulesQuery);

  return schedulesSnap.docs.map((s) => {
    const data = s.data();
    const perm = permissionsSnap.docs.find((p) => p.data().owner_id === data.owner_id);
    return {
      ownerId: data.owner_id,
      permission: perm?.data().permission_level === 'edit' ? 'edit' : 'read',
      tasksCount: Array.isArray(data.tasks_data) ? data.tasks_data.length : 0,
      updatedAt: timestampToISO(data.updated_at) ?? new Date().toISOString(),
    };
  });
}

export interface AiDailyQuota {
  used: number;
  limit: number;
  remaining: number;
}

export async function fetchAiDailyQuota(
  db: Firestore,
  user: User,
  dailyLimit = 5
): Promise<AiDailyQuota> {
  const todayUtc = new Date().toISOString().slice(0, 10);
  const usageRef = doc(db, 'ai_parse_usage', `${user.uid}_${todayUtc}`);
  const usageSnap = await getDoc(usageRef);

  if (!usageSnap.exists()) {
    return { used: 0, limit: dailyLimit, remaining: dailyLimit };
  }

  const used = typeof usageSnap.data().request_count === 'number' ? usageSnap.data().request_count : 0;
  return {
    used,
    limit: dailyLimit,
    remaining: Math.max(0, dailyLimit - used),
  };
}

export interface AiMonthlyScheduleQuota {
  used: number;
  limit: number;
  remaining: number;
  month: string;
}

export async function fetchAiMonthlyScheduleQuota(
  db: Firestore,
  user: User,
  monthlyLimit = 1
): Promise<AiMonthlyScheduleQuota> {
  const monthUtc = new Date().toISOString().slice(0, 7);
  const usageRef = doc(db, 'ai_schedule_usage', `${user.uid}_${monthUtc}`);
  const usageSnap = await getDoc(usageRef);

  if (!usageSnap.exists()) {
    return { used: 0, limit: monthlyLimit, remaining: monthlyLimit, month: monthUtc };
  }

  const used = typeof usageSnap.data().request_count === 'number' ? usageSnap.data().request_count : 0;
  return {
    used,
    limit: monthlyLimit,
    remaining: Math.max(0, monthlyLimit - used),
    month: monthUtc,
  };
}

export async function grantAccess(
  db: Firestore,
  ownerId: string,
  email: string,
  permission: 'read' | 'edit'
): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  const permRef = doc(db, 'account_permissions', `${ownerId}_${normalizedEmail}`);
  await setDoc(permRef, {
    owner_id: ownerId,
    grantee_email: normalizedEmail,
    permission_level: permission,
    created_at: Timestamp.now(),
  });
}

export async function revokeAccess(
  db: Firestore,
  ownerId: string,
  email: string
): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  const permRef = doc(db, 'account_permissions', `${ownerId}_${normalizedEmail}`);
  await deleteDoc(permRef);
}