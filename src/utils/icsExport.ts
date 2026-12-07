import type { BufferBlock, DayKey, RelaxBlock, TaskItem } from '../types/scheduler';
import {
  getBufferDuration,
  getBufferStartMin,
  getBufferWeekKey,
  getRelaxWeekKey,
  getTaskStartMin,
  getTaskWeekKey,
  parseWeekKey,
} from './schedulerEngine';

const DAY_INDEX_OFFSET: Record<DayKey, number> = {
  T2: 0,
  T3: 1,
  T4: 2,
  T5: 3,
  T6: 4,
  T7: 5,
  CN: 6,
};

function formatIcsLocalDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T` +
    `${pad(date.getHours())}${pad(date.getMinutes())}00`
  );
}

function escapeIcsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function buildEventDates(monday: Date, day: DayKey, startMin: number, durationMins: number) {
  const startHour = Math.floor(startMin / 60);
  const startM = startMin % 60;
  const start = new Date(monday);
  start.setDate(monday.getDate() + DAY_INDEX_OFFSET[day]);
  start.setHours(startHour, startM, 0, 0);

  const end = new Date(start.getTime() + durationMins * 60 * 1000);
  return { start, end };
}

export function generateWeeklyICS(
  tasks: TaskItem[],
  bufferBlocks: BufferBlock[],
  relaxBlocks: RelaxBlock[],
  targetWeekKey: string,
  currentWeekKey: string
): {
  icsContent: string;
  eventCount: number;
} {
  const monday = parseWeekKey(targetWeekKey);
  const nowStamp = formatIcsLocalDate(new Date());
  const events: string[] = [];

  for (const task of tasks) {
    if (!task.scheduledDay) continue;
    if (getTaskWeekKey(task, currentWeekKey) !== targetWeekKey) continue;
    const startMin = getTaskStartMin(task);
    if (startMin === null) continue;
    const { start, end } = buildEventDates(monday, task.scheduledDay, startMin, task.duration);
    events.push(
      [
        'BEGIN:VEVENT',
        `UID:${task.id}_${targetWeekKey}@aischeduler.pro`,
        `DTSTAMP:${nowStamp}`,
        `DTSTART:${formatIcsLocalDate(start)}`,
        `DTEND:${formatIcsLocalDate(end)}`,
        `SUMMARY:${escapeIcsText(`[${task.subject}] ${task.title}`)}`,
        `DESCRIPTION:${escapeIcsText(`Kỹ thuật học: ${task.technique} · Thời lượng: ${task.duration} phút${task.deadline ? ` · Deadline: ${task.deadline}` : ''}`)}`,
        'BEGIN:VALARM',
        'TRIGGER:-PT10M',
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(`Sắp đến giờ học: ${task.subject}`)}`,
        'END:VALARM',
        'END:VEVENT',
      ].join('\r\n')
    );
  }

  bufferBlocks.forEach((buf, index) => {
    if (getBufferWeekKey(buf, currentWeekKey) !== targetWeekKey) return;
    const startMin = getBufferStartMin(buf);
    const dur = getBufferDuration(buf);
    const { start, end } = buildEventDates(monday, buf.day, startMin, dur);
    events.push(
      [
        'BEGIN:VEVENT',
        `UID:buffer_${targetWeekKey}_${buf.day}_${index}@aischeduler.pro`,
        `DTSTAMP:${nowStamp}`,
        `DTSTART:${formatIcsLocalDate(start)}`,
        `DTEND:${formatIcsLocalDate(end)}`,
        `SUMMARY:${escapeIcsText(buf.label)}`,
        'DESCRIPTION:Khung thời gian dự phòng hấp thụ bài tập đột xuất.',
        'END:VEVENT',
      ].join('\r\n')
    );
  });

  relaxBlocks.forEach((rel, index) => {
    if (getRelaxWeekKey(rel, currentWeekKey) !== targetWeekKey) return;
    const { start, end } = buildEventDates(monday, rel.day, rel.startMin, rel.duration);
    events.push(
      [
        'BEGIN:VEVENT',
        `UID:relax_${targetWeekKey}_${rel.day}_${index}@aischeduler.pro`,
        `DTSTAMP:${nowStamp}`,
        `DTSTART:${formatIcsLocalDate(start)}`,
        `DTEND:${formatIcsLocalDate(end)}`,
        `SUMMARY:${escapeIcsText(`[Relax] ${rel.title}`)}`,
        'DESCRIPTION:Nhiệm vụ thư giãn cố định lấp khung trống.',
        'END:VEVENT',
      ].join('\r\n')
    );
  });

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AI Scheduler Pro//Weekly Timetable//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');

  return { icsContent, eventCount: events.length };
}

export function downloadICSFile(icsContent: string, filename = 'AI_Scheduler_Weekly.ics'): void {
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
