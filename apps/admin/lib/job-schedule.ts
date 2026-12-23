export interface JobScheduleDisplay {
  isScheduled: boolean;
  badgeText: string;
  badgeClass: string;
  detailText: string;
}

function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatTime12h(time24?: string | null): string {
  if (!time24 || !String(time24).includes(':')) return '';
  const [hStr, mStr] = String(time24).split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return String(time24);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function getJobScheduleDisplay(job: {
  scheduleType?: string;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  scheduleLabel?: string | null;
}): JobScheduleDisplay {
  if (!job || job.scheduleType !== 'SCHEDULED') {
    return {
      isScheduled: false,
      badgeText: '⚡ तुरंत (Instant)',
      badgeClass: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
      detailText: '⚡ तुरंत अभी चाहिए (Instant Booking)',
    };
  }

  const dateStr = String(job.scheduledDate || '').trim();
  const timePretty = formatTime12h(job.scheduledTime);
  const today = getLocalIsoDate(0);
  const tomorrow = getLocalIsoDate(1);
  const dayAfter = getLocalIsoDate(2);

  let shortDate = dateStr;
  if (dateStr) {
    const dt = new Date(`${dateStr}T00:00:00`);
    if (!Number.isNaN(dt.getTime())) {
      shortDate = dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    }
  }

  let dayPrefix = '';
  if (dateStr === today) dayPrefix = 'आज';
  else if (dateStr === tomorrow) dayPrefix = 'कल';
  else if (dateStr === dayAfter) dayPrefix = 'परसों';

  const dateDisplay = dayPrefix && shortDate ? `${dayPrefix} (${shortDate})` : dayPrefix || shortDate;
  const parts = [dateDisplay, timePretty].filter(Boolean).join(' · ');

  return {
    isScheduled: true,
    badgeText: parts ? `📅 ${parts}` : job.scheduleLabel || '📅 Scheduled',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/30',
    detailText: parts ? `📅 तय समय (Scheduled): ${parts}` : '📅 तय समय पर (Scheduled)',
  };
}
