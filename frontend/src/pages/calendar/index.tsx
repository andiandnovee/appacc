import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Bell,
  BellOff,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Grid3X3,
  List,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  User as UserIcon,
  Users,
} from "lucide-react";
import api from "../../api/axios";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";
import Modal from "../../components/ui/Modal";
import { useToast } from "../../components/ui/Toast";
import { disableWebPush, enableWebPush, isWebPushRegistered } from "../../lib/webPush";
import {
  INVOICE_EVENT_SOURCE,
  INVOICE_WEEKDAY_OPTIONS,
  generateInvoiceSchedule,
  matchInvoiceEvent,
  parseInvoicePeriodAnchor,
  toRoman,
  type InvoicePeriodDraft,
  type InvoiceStageConfig,
} from "./invoiceSchedule";
import styles from "./Calendar.module.css";

type EventCategory = "holiday" | "closing" | "operational" | "reminder";
type EventScope = "role" | "personal";
type ViewMode = "month" | "year" | "list";
type CalendarStyle = "operational" | "original";

interface OperationalEvent {
  id: number;
  title: string;
  description: string | null;
  event_date: string;
  end_date: string | null;
  category: EventCategory;
  scope: EventScope;
  target_role: string | null;
  owner_user_id: number | null;
  owner_name: string | null;
  reminder_enabled: boolean;
  reminder_days_before: number;
  reminder_time: string;
  is_system_default: boolean;
  source: string | null;
  can_edit: boolean;
  can_delete: boolean;
}

interface EventFormState {
  title: string;
  description: string;
  event_date: string;
  end_date: string;
  category: EventCategory;
  scope: EventScope;
  reminder_enabled: boolean;
  reminder_days_before: number;
  reminder_time: string;
}

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const WEEKDAY_SHORT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const WEEKDAY_MINI = ["S", "S", "R", "K", "J", "S", "M"];

const CATEGORY_META: Record<EventCategory, { label: string; shortLabel: string }> = {
  holiday: { label: "Hari Libur Nasional", shortLabel: "Libur" },
  closing: { label: "Tutup Buku / Closing", shortLabel: "Tutup Buku" },
  operational: { label: "Agenda Operasional", shortLabel: "Operasional" },
  reminder: { label: "Pengingat Pribadi / Lainnya", shortLabel: "Pengingat" },
};

const H_DAY_OPTIONS = [
  { value: 0, label: "Pada hari H (H-0)" },
  { value: 1, label: "1 hari sebelumnya (H-1)" },
  { value: 2, label: "2 hari sebelumnya (H-2)" },
  { value: 3, label: "3 hari sebelumnya (H-3)" },
  { value: 7, label: "7 hari sebelumnya (H-7)" },
];

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseDateStr(str: string): Date {
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function getIsoWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

function buildMonthWeeks(year: number, monthIndex: number) {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startDayMon = (firstOfMonth.getDay() + 6) % 7; // Mon=0..Sun=6
  const startDate = new Date(year, monthIndex, 1 - startDayMon);

  const weeks: { weekNumber: number; days: { date: Date; dateStr: string; inMonth: boolean; isSunday: boolean }[] }[] = [];
  const cursor = new Date(startDate);

  for (let w = 0; w < 6; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const cellDate = new Date(cursor);
      days.push({
        date: cellDate,
        dateStr: toDateStr(cellDate),
        inMonth: cellDate.getMonth() === monthIndex,
        isSunday: d === 6,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    const lastDay = days[6].date;
    const firstDay = days[0].date;
    if (w >= 4 && firstDay.getMonth() !== monthIndex && lastDay.getMonth() !== monthIndex) {
      break;
    }
    weeks.push({
      weekNumber: getIsoWeek(days[3].date),
      days,
    });
  }

  return weeks;
}

function buildRangeWeeks(startStr: string, endStr: string) {
  const start = parseDateStr(startStr);
  const end = parseDateStr(endStr);
  const startDayMon = (start.getDay() + 6) % 7;
  const cursor = new Date(start);
  cursor.setDate(cursor.getDate() - startDayMon);

  const weeks: { weekNumber: number; days: { date: Date; dateStr: string; inMonth: boolean; isSunday: boolean }[] }[] = [];
  let guard = 0;

  while (cursor <= end && guard < 8) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const cellDate = new Date(cursor);
      const cellStr = toDateStr(cellDate);
      days.push({
        date: cellDate,
        dateStr: cellStr,
        inMonth: cellStr >= startStr && cellStr <= endStr,
        isSunday: d === 6,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push({
      weekNumber: getIsoWeek(days[3].date),
      days,
    });
    guard++;
  }

  return weeks;
}

function formatDayMonthShort(dateStr: string): string {
  return parseDateStr(dateStr).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
  });
}

function getIsoWeeksInYear(year: number): { week: number; start: string; end: string }[] {
  const jan4 = new Date(year, 0, 4);
  const jan4DayMon = (jan4.getDay() + 6) % 7;
  const week1Mon = new Date(year, 0, 4 - jan4DayMon);

  const weeks: { week: number; start: string; end: string }[] = [];
  const cursor = new Date(week1Mon);
  for (let w = 1; w <= 53; w++) {
    const start = new Date(cursor);
    const end = new Date(cursor);
    end.setDate(end.getDate() + 6);
    const thursday = new Date(cursor);
    thursday.setDate(thursday.getDate() + 3);
    if (w === 53 && thursday.getFullYear() !== year) break;
    weeks.push({ week: w, start: toDateStr(start), end: toDateStr(end) });
    cursor.setDate(cursor.getDate() + 7);
  }
  return weeks;
}

interface PeriodDraftRow {
  monthIndex: number;
  startWeek: number;
  endWeek: number;
  startDate: string;
  endDate: string;
}

function buildDefaultWeekPeriods(year: number): PeriodDraftRow[] {
  const isoWeeks = getIsoWeeksInYear(year);
  const maxWeek = isoWeeks.length;
  const pattern445 = [4, 4, 5, 4, 4, 5, 4, 4, 5, 4, 4, maxWeek - 47];
  let cursor = 1;

  return MONTH_NAMES.map((_, idx) => {
    const startWeek = Math.min(cursor, maxWeek);
    const span = Math.max(1, pattern445[idx]);
    const endWeek = Math.min(startWeek + span - 1, maxWeek);
    cursor = endWeek + 1;

    const sw = isoWeeks.find((w) => w.week === startWeek) ?? isoWeeks[0];
    const ew = isoWeeks.find((w) => w.week === endWeek) ?? isoWeeks[isoWeeks.length - 1];

    let startDate = sw.start;
    let endDate = ew.end;
    if (idx === 0) startDate = `${year}-01-01`;
    if (idx === 5) endDate = `${year}-06-30`;
    if (idx === 6) startDate = `${year}-07-01`;
    if (idx === 11) endDate = `${year}-12-31`;

    return { monthIndex: idx, startWeek, endWeek, startDate, endDate };
  });
}

function formatReadableDate(dateStr: string): string {
  return parseDateStr(dateStr).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatShortDate(event: OperationalEvent): string {
  const s = parseDateStr(event.event_date);
  const startLabel = s.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
  if (event.end_date && event.end_date !== event.event_date) {
    const e = parseDateStr(event.end_date);
    const endLabel = e.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
    return `${startLabel} – ${endLabel}`;
  }
  return startLabel;
}

function defaultForm(dateStr: string): EventFormState {
  return {
    title: "",
    description: "",
    event_date: dateStr,
    end_date: "",
    category: "reminder",
    scope: "personal",
    reminder_enabled: true,
    reminder_days_before: 0,
    reminder_time: "08:00",
  };
}

export default function OperationalCalendarPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { addToast } = useToast();
  const todayStr = useMemo(() => toDateStr(new Date()), []);

  const initialDateParam = searchParams.get("date");
  const initialDate = initialDateParam && /^\d{4}-\d{2}-\d{2}$/.test(initialDateParam)
    ? parseDateStr(initialDateParam)
    : new Date();

  const [viewMode, setViewMode] = useState<ViewMode>("year");
  const [calendarStyle, setCalendarStyle] = useState<CalendarStyle>("operational");
  const [year, setYear] = useState<number>(initialDate.getFullYear());
  const [monthIndex, setMonthIndex] = useState<number>(initialDate.getMonth());
  const [selectedDateStr, setSelectedDateStr] = useState<string>(toDateStr(initialDate));
  const [categoryFilter, setCategoryFilter] = useState<EventCategory | "all">("all");
  const [searchText, setSearchText] = useState<string>("");

  const [events, setEvents] = useState<OperationalEvent[]>([]);
  const [canManageAccounting, setCanManageAccounting] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingEvent, setEditingEvent] = useState<OperationalEvent | null>(null);
  const [form, setForm] = useState<EventFormState>(() => defaultForm(toDateStr(initialDate)));
  const [saving, setSaving] = useState<boolean>(false);
  const [busyRemindId, setBusyRemindId] = useState<number | null>(null);

  const [bulkModalOpen, setBulkModalOpen] = useState<boolean>(false);
  const [bulkTab, setBulkTab] = useState<"weeks" | "text">("weeks");
  const [bulkYear, setBulkYear] = useState<number>(Math.max(year + 1, 2028));
  const [bulkSource, setBulkSource] = useState<string>("");
  const [bulkReminderDays, setBulkReminderDays] = useState<number>(2);
  const [bulkReminderTime, setBulkReminderTime] = useState<string>("08:00");
  const [bulkText, setBulkText] = useState<string>("");
  const [bulkPeriods, setBulkPeriods] = useState<PeriodDraftRow[]>(() =>
    buildDefaultWeekPeriods(Math.max(year + 1, 2028)),
  );
  const [bulkSaving, setBulkSaving] = useState<boolean>(false);

  // Invoice Schedule Generator Modal state
  const [invoiceModalOpen, setInvoiceModalOpen] = useState<boolean>(false);
  const [invoiceStages, setInvoiceStages] = useState<InvoiceStageConfig[]>([
    { id: "stage-1", targetDay: 1 },
    { id: "stage-2", targetDay: 15 },
  ]);
  const [invoiceWorkingDays, setInvoiceWorkingDays] = useState<number[]>([1, 2, 3, 4, 5]); // Mon..Fri
  const [invoiceDays, setInvoiceDays] = useState<number[]>([2, 4]); // Tue, Thu
  const [invoicePerPeriod, setInvoicePerPeriod] = useState<number>(4);
  const [invoiceStartDate, setInvoiceStartDate] = useState<string>(`${initialDate.getFullYear()}-01-01`);
  const [invoiceEndDate, setInvoiceEndDate] = useState<string>(`${initialDate.getFullYear()}-12-31`);
  const [invoiceStartMonth, setInvoiceStartMonth] = useState<number>((initialDate.getMonth() + 1) % 12);
  const [invoiceStartYear, setInvoiceStartYear] = useState<number>(
    initialDate.getMonth() === 11 ? initialDate.getFullYear() + 1 : initialDate.getFullYear(),
  );
  const [invoiceStartStage, setInvoiceStartStage] = useState<number>(1);
  const [invoicePeriodCount, setInvoicePeriodCount] = useState<number>(24);
  const [invoiceSkipHolidays, setInvoiceSkipHolidays] = useState<boolean>(true);
  const [invoiceReplaceExisting, setInvoiceReplaceExisting] = useState<boolean>(true);
  const [invoiceReplaceFromDate, setInvoiceReplaceFromDate] = useState<string>("");
  const [invoiceReminderEnabled, setInvoiceReminderEnabled] = useState<boolean>(true);
  const [invoiceReminderDays, setInvoiceReminderDays] = useState<number>(0);
  const [invoiceReminderTime, setInvoiceReminderTime] = useState<string>("08:00");
  const [invoiceHolidaySet, setInvoiceHolidaySet] = useState<Set<string>>(() => new Set());
  const [invoiceDrafts, setInvoiceDrafts] = useState<InvoicePeriodDraft[]>([]);
  const [invoiceSaving, setInvoiceSaving] = useState<boolean>(false);
  const [invoiceResetting, setInvoiceResetting] = useState<boolean>(false);

  const [pushPermission, setPushPermission] = useState(
    typeof Notification === "undefined"
      ? "unsupported"
      : isWebPushRegistered()
        ? "granted"
        : Notification.permission === "denied"
          ? "denied"
          : "default",
  );
  const [pushBusy, setPushBusy] = useState(false);

  const loadEvents = useCallback(async (targetYear: number) => {
    setLoading(true);
    try {
      const response = await api.get<{
        data: OperationalEvent[];
        meta?: { can_manage_accounting?: boolean };
      }>("/calendar/events", {
        params: { year: targetYear },
      });
      setEvents(response.data.data ?? []);
      setCanManageAccounting(Boolean(response.data.meta?.can_manage_accounting));
    } catch (error) {
      addToast({ variant: "danger", title: "Gagal memuat kalender operasional." });
      console.error("Gagal memuat event kalender.", error);
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    void loadEvents(year);
  }, [year, loadEvents]);

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (categoryFilter !== "all" && ev.category !== categoryFilter) return false;
      if (searchText.trim() !== "") {
        const q = searchText.trim().toLowerCase();
        const hit = ev.title.toLowerCase().includes(q)
          || (ev.description ?? "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [events, categoryFilter, searchText]);

  // Deteksi periode buku aktif dari pasangan event "Buka Buku ..." dan "Tutup Buku ..."
  const accountingPeriodRanges = useMemo(() => {
    const map = new Map<string, { name: string; monthIndex: number; start: string; end: string; desc: string | null }>();
    for (const ev of events) {
      const openMatch = ev.title.match(/^Buka Buku\s+(.+)$/i);
      if (openMatch) {
        const rawName = openMatch[1].trim();
        const key = rawName.toLowerCase();
        const mIdx = MONTH_NAMES.findIndex((m) => rawName.toLowerCase().startsWith(m.toLowerCase()));
        const cur = map.get(key) ?? { name: rawName, monthIndex: mIdx, start: ev.event_date, end: "", desc: ev.description };
        cur.start = ev.event_date;
        if (mIdx >= 0) cur.monthIndex = mIdx;
        if (ev.description) cur.desc = ev.description;
        map.set(key, cur);
      }
      const closeMatch = ev.title.match(/^Tutup Buku\s+(.+)$/i);
      if (closeMatch) {
        const rawName = closeMatch[1].trim();
        const key = rawName.toLowerCase();
        const mIdx = MONTH_NAMES.findIndex((m) => rawName.toLowerCase().startsWith(m.toLowerCase()));
        const cur = map.get(key) ?? { name: rawName, monthIndex: mIdx, start: "", end: ev.event_date, desc: ev.description };
        cur.end = ev.event_date;
        if (mIdx >= 0) cur.monthIndex = mIdx;
        if (!cur.desc && ev.description) cur.desc = ev.description;
        map.set(key, cur);
      }
    }
    return Array.from(map.values()).filter((p) => p.start && p.end);
  }, [events]);

  const getPeriodForMonthIndex = useCallback(
    (mIdx: number) => accountingPeriodRanges.find((p) => p.monthIndex === mIdx) ?? null,
    [accountingPeriodRanges],
  );

  const activeMonthPeriod = useMemo(
    () => getPeriodForMonthIndex(monthIndex),
    [getPeriodForMonthIndex, monthIndex],
  );

  const monthWeeks = useMemo(() => {
    if (calendarStyle === "operational" && activeMonthPeriod) {
      return buildRangeWeeks(activeMonthPeriod.start, activeMonthPeriod.end);
    }
    return buildMonthWeeks(year, monthIndex);
  }, [calendarStyle, activeMonthPeriod, year, monthIndex]);

  const activePeriodForSelectedDate = useMemo(
    () => accountingPeriodRanges.find((p) => selectedDateStr >= p.start && selectedDateStr <= p.end) ?? null,
    [accountingPeriodRanges, selectedDateStr],
  );

  // Grouping seluruh periode penerimaan invoice dari operational_events
  const invoicePeriods = useMemo(() => {
    const map = new Map<
      string,
      { name: string; receiptDates: string[]; paymentDate: string | null; start: string; end: string }
    >();
    for (const ev of events) {
      const matched = matchInvoiceEvent(ev.title);
      if (!matched) continue;
      const key = matched.periodName.toLowerCase();
      const cur = map.get(key) ?? {
        name: matched.periodName,
        receiptDates: [],
        paymentDate: null,
        start: "",
        end: "",
      };
      if (matched.kind === "receipt") {
        if (!cur.receiptDates.includes(ev.event_date)) {
          cur.receiptDates.push(ev.event_date);
        }
      } else {
        cur.paymentDate = ev.event_date;
      }
      map.set(key, cur);
    }
    const list = Array.from(map.values())
      .map((p) => {
        const sorted = [...p.receiptDates].sort();
        const start = sorted[0] ?? p.paymentDate ?? "";
        const end = sorted[sorted.length - 1] ?? p.paymentDate ?? "";
        return { ...p, receiptDates: sorted, start, end };
      })
      .filter((p) => p.start !== "")
      .sort((a, b) => a.start.localeCompare(b.start));
    return list;
  }, [events]);

  // Satu periode invoice aktif HANYA berdasarkan tanggal hari ini (todayStr).
  // Jika hari ini tidak berada dalam periode mana pun (mis. 31 Des 2026), tidak ada yang aktif.
  const activeInvoicePeriod = useMemo(() => {
    if (invoicePeriods.length === 0) return null;
    return invoicePeriods.find(
      (p) => (todayStr >= p.start && todayStr <= p.end) || p.paymentDate === todayStr,
    ) ?? null;
  }, [invoicePeriods, todayStr]);

  const activeInvoiceReceiptSet = useMemo(
    () => new Set(activeInvoicePeriod?.receiptDates ?? []),
    [activeInvoicePeriod],
  );

  const allInvoiceReceiptSet = useMemo(() => {
    const s = new Set<string>();
    for (const p of invoicePeriods) {
      for (const d of p.receiptDates) s.add(d);
    }
    return s;
  }, [invoicePeriods]);

  const currentMonthInvoicePeriods = useMemo(() => {
    const period = calendarStyle === "operational" ? activeMonthPeriod : null;
    return invoicePeriods.filter((p) => {
      const allDates = p.paymentDate ? [...p.receiptDates, p.paymentDate] : p.receiptDates;
      if (period) {
        return allDates.some((d) => d >= period.start && d <= period.end);
      }
      return allDates.some((d) => {
        const dt = parseDateStr(d);
        return dt.getFullYear() === year && dt.getMonth() === monthIndex;
      });
    });
  }, [calendarStyle, activeMonthPeriod, invoicePeriods, year, monthIndex]);

  const invoiceEventStats = useMemo(() => {
    const count = events.filter((ev) => (ev.source ?? "").startsWith(INVOICE_EVENT_SOURCE)).length;
    return { total: count, periods: invoicePeriods.length };
  }, [events, invoicePeriods.length]);

  const bulkYearIsoWeeks = useMemo(() => getIsoWeeksInYear(bulkYear), [bulkYear]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, OperationalEvent[]>();
    for (const ev of filteredEvents) {
      const start = parseDateStr(ev.event_date);
      const end = ev.end_date ? parseDateStr(ev.end_date) : start;
      const cur = new Date(start);
      let guard = 0;
      while (cur <= end && guard < 62) {
        const key = toDateStr(cur);
        const list = map.get(key) ?? [];
        list.push(ev);
        map.set(key, list);
        cur.setDate(cur.getDate() + 1);
        guard++;
      }
    }
    return map;
  }, [filteredEvents]);

  const selectedDayEvents = useMemo(
    () => eventsByDate.get(selectedDateStr) ?? [],
    [eventsByDate, selectedDateStr],
  );

  const groupedByMonth = useMemo(() => {
    const groups = new Map<number, OperationalEvent[]>();
    for (const ev of filteredEvents) {
      const m = parseDateStr(ev.event_date).getMonth();
      const arr = groups.get(m) ?? [];
      arr.push(ev);
      groups.set(m, arr);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0]);
  }, [filteredEvents]);

  const handleSelectDate = (dateStr: string) => {
    setSelectedDateStr(dateStr);
    const parsed = parseDateStr(dateStr);
    if (parsed.getFullYear() !== year) setYear(parsed.getFullYear());
    if (parsed.getMonth() !== monthIndex) setMonthIndex(parsed.getMonth());
    setSearchParams({ date: dateStr }, { replace: true });
  };

  const shiftMonth = (delta: number) => {
    const next = new Date(year, monthIndex + delta, 1);
    setYear(next.getFullYear());
    setMonthIndex(next.getMonth());
  };

  const goToday = () => {
    const now = new Date();
    setYear(now.getFullYear());
    setMonthIndex(now.getMonth());
    setSelectedDateStr(toDateStr(now));
    setSearchParams({}, { replace: true });
  };

  const goTo2027 = () => {
    setYear(2027);
    setMonthIndex(0);
    setSelectedDateStr("2027-01-01");
    setSearchParams({ date: "2027-01-01" }, { replace: true });
  };

  const openCreateModal = (dateStr?: string) => {
    setEditingEvent(null);
    setForm(defaultForm(dateStr ?? selectedDateStr));
    setModalOpen(true);
  };

  const openEditModal = (ev: OperationalEvent) => {
    setEditingEvent(ev);
    setForm({
      title: ev.title,
      description: ev.description ?? "",
      event_date: ev.event_date,
      end_date: ev.end_date ?? "",
      category: ev.category,
      scope: ev.scope,
      reminder_enabled: ev.reminder_enabled,
      reminder_days_before: ev.reminder_days_before,
      reminder_time: ev.reminder_time || "08:00",
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      addToast({ variant: "warning", title: "Judul agenda wajib diisi." });
      return;
    }

    setSaving(true);
    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      event_date: form.event_date,
      end_date: form.end_date || null,
      category: form.category,
      scope: form.scope,
      target_role: form.scope === "role" ? "accounting" : null,
      reminder_enabled: form.reminder_enabled,
      reminder_days_before: Number(form.reminder_days_before),
      reminder_time: form.reminder_time || "08:00",
    };

    try {
      if (editingEvent) {
        await api.put(`/calendar/events/${editingEvent.id}`, payload);
        addToast({ variant: "success", title: "Agenda berhasil diperbarui." });
      } else {
        await api.post("/calendar/events", payload);
        addToast({ variant: "success", title: "Agenda baru berhasil ditambahkan." });
      }
      setModalOpen(false);
      const savedDate = parseDateStr(form.event_date);
      setSelectedDateStr(form.event_date);
      if (savedDate.getFullYear() !== year) {
        setYear(savedDate.getFullYear());
      } else {
        await loadEvents(year);
      }
      setMonthIndex(savedDate.getMonth());
    } catch (error: any) {
      addToast({
        variant: "danger",
        title: error?.response?.data?.message || "Gagal menyimpan agenda.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (ev: OperationalEvent) => {
    if (!window.confirm(`Hapus agenda "${ev.title}"?`)) return;
    try {
      await api.delete(`/calendar/events/${ev.id}`);
      addToast({ variant: "success", title: "Agenda berhasil dihapus." });
      await loadEvents(year);
    } catch (error: any) {
      addToast({
        variant: "danger",
        title: error?.response?.data?.message || "Gagal menghapus agenda.",
      });
    }
  };

  const handleRemindNow = async (ev: OperationalEvent) => {
    setBusyRemindId(ev.id);
    try {
      const response = await api.post(`/calendar/events/${ev.id}/remind-now`, {
        only_me: true,
      });
      addToast({
        variant: "success",
        title: response.data?.message || "Pengingat berhasil dikirim.",
      });
    } catch (error: any) {
      addToast({
        variant: "danger",
        title: error?.response?.data?.message || "Gagal mengirim pengingat.",
      });
    } finally {
      setBusyRemindId(null);
    }
  };

  const fillMonthlyClosingTemplate = () => {
    const lines = MONTH_NAMES.map((mName, idx) => {
      const lastDay = new Date(bulkYear, idx + 1, 0).getDate();
      const mm = String(idx + 1).padStart(2, "0");
      const dd = String(lastDay).padStart(2, "0");
      return `${bulkYear}-${mm}-${dd} | Tutup Buku Bulanan ${mName} ${bulkYear} | closing`;
    });
    setBulkText((prev) => (prev.trim() ? `${prev.trim()}\n${lines.join("\n")}` : lines.join("\n")));
  };

  const handleBulkYearChange = (nextYear: number) => {
    const safeYear = Math.min(2100, Math.max(2024, nextYear || 2028));
    setBulkYear(safeYear);
    setBulkPeriods(buildDefaultWeekPeriods(safeYear));
  };

  const updateBulkPeriodWeek = (idx: number, field: "startWeek" | "endWeek", value: number) => {
    setBulkPeriods((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const nextRow = { ...row, [field]: value };
        if (nextRow.endWeek < nextRow.startWeek) {
          if (field === "startWeek") nextRow.endWeek = value;
          else nextRow.startWeek = value;
        }
        const sw = bulkYearIsoWeeks.find((w) => w.week === nextRow.startWeek);
        const ew = bulkYearIsoWeeks.find((w) => w.week === nextRow.endWeek);
        if (field === "startWeek" && sw) nextRow.startDate = sw.start;
        if (field === "endWeek" && ew) nextRow.endDate = ew.end;
        return nextRow;
      }),
    );
  };

  const updateBulkPeriodDate = (idx: number, field: "startDate" | "endDate", value: string) => {
    setBulkPeriods((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)),
    );
  };

  const handleBulkSave = async (e: React.FormEvent) => {
    e.preventDefault();

    const parsedEvents: {
      event_date: string;
      end_date: string | null;
      title: string;
      description?: string | null;
      category: EventCategory;
      reminder_enabled: boolean;
      reminder_days_before: number;
      reminder_time: string;
    }[] = [];

    if (bulkTab === "weeks") {
      for (const row of bulkPeriods) {
        if (!row.startDate || !row.endDate || row.endDate < row.startDate) {
          addToast({
            variant: "warning",
            title: `Tanggal periode ${MONTH_NAMES[row.monthIndex]} tidak valid.`,
          });
          return;
        }
        const mName = MONTH_NAMES[row.monthIndex];
        const desc = `Periode Buku ${mName} ${bulkYear} (W${row.startWeek}–W${row.endWeek}): ${row.startDate} s/d ${row.endDate}.`;
        parsedEvents.push(
          {
            event_date: row.startDate,
            end_date: null,
            title: `Buka Buku ${mName} ${bulkYear}`,
            description: desc,
            category: "operational",
            reminder_enabled: true,
            reminder_days_before: bulkReminderDays,
            reminder_time: bulkReminderTime || "08:00",
          },
          {
            event_date: row.endDate,
            end_date: null,
            title: `Tutup Buku ${mName} ${bulkYear}`,
            description: desc,
            category: "closing",
            reminder_enabled: true,
            reminder_days_before: bulkReminderDays,
            reminder_time: bulkReminderTime || "08:00",
          },
        );
      }
    } else {
      const lines = bulkText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !l.startsWith("#"));

      if (lines.length === 0) {
        addToast({ variant: "warning", title: "Isi minimal 1 baris jadwal terlebih dahulu." });
        return;
      }

      for (let i = 0; i < lines.length; i++) {
        const parts = lines[i].split("|").map((p) => p.trim());
        if (parts.length < 2) {
          addToast({
            variant: "warning",
            title: `Format baris ${i + 1} belum tepat. Gunakan: YYYY-MM-DD | Judul | kategori`,
          });
          return;
        }
        const datePart = parts[0];
        const [startDate, endDate] = datePart.includes("..")
          ? datePart.split("..").map((s) => s.trim())
          : [datePart, ""];

        if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
          addToast({
            variant: "warning",
            title: `Tanggal pada baris ${i + 1} harus berformat YYYY-MM-DD.`,
          });
          return;
        }
        const rawCat = (parts[2] || "holiday").toLowerCase();
        const category: EventCategory = ["holiday", "closing", "operational", "reminder"].includes(rawCat)
          ? (rawCat as EventCategory)
          : "holiday";

        parsedEvents.push({
          event_date: startDate,
          end_date: endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate) ? endDate : null,
          title: parts[1],
          category,
          reminder_enabled: true,
          reminder_days_before: bulkReminderDays,
          reminder_time: bulkReminderTime || "08:00",
        });
      }
    }

    setBulkSaving(true);
    try {
      const response = await api.post("/calendar/events/bulk", {
        source: bulkSource.trim() || `Kalender Operasional & Tutup Buku ${bulkYear}`,
        scope: "role",
        target_role: "accounting",
        events: parsedEvents,
      });
      addToast({
        variant: "success",
        title: response.data?.message || "Kalender tahunan berhasil ditambahkan.",
      });
      setBulkModalOpen(false);
      setBulkText("");
      setYear(bulkYear);
      await loadEvents(bulkYear);
    } catch (error: any) {
      addToast({
        variant: "danger",
        title: error?.response?.data?.message || "Gagal menambahkan kalender tahunan.",
      });
    } finally {
      setBulkSaving(false);
    }
  };

  const fetchHolidaysForYears = useCallback(async (baseYear: number): Promise<Set<string>> => {
    const set = new Set<string>();
    const yearsToFetch = [baseYear, baseYear + 1];
    await Promise.all(
      yearsToFetch.map(async (y) => {
        try {
          const res = await api.get<{ data: OperationalEvent[] }>("/calendar/events", {
            params: { year: y, category: "holiday" },
          });
          for (const ev of res.data.data ?? []) {
            const s = parseDateStr(ev.event_date);
            const e = ev.end_date ? parseDateStr(ev.end_date) : s;
            const cur = new Date(s);
            let guard = 0;
            while (cur <= e && guard < 31) {
              set.add(toDateStr(cur));
              cur.setDate(cur.getDate() + 1);
              guard++;
            }
          }
        } catch {
          // Ignore secondary year holiday fetch error
        }
      }),
    );
    return set;
  }, []);

  const recomputeInvoiceDrafts = useCallback(
    (
      overrideHolidays?: Set<string>,
      overrides?: Partial<{
        startDate: string;
        endDate: string;
        startMonthIndex: number;
        startYear: number;
        startStageIndex: number;
        periodCount: number;
        workingDaysOfWeek: number[];
        receiptDaysOfWeek: number[];
        receiptsPerPeriod: number;
        skipHolidays: boolean;
        stages: InvoiceStageConfig[];
      }>,
    ) => {
      const drafts = generateInvoiceSchedule(
        {
          startDate: overrides?.startDate ?? invoiceStartDate,
          endDate: overrides?.endDate ?? (invoiceEndDate || undefined),
          startMonthIndex: overrides?.startMonthIndex ?? invoiceStartMonth,
          startYear: overrides?.startYear ?? invoiceStartYear,
          startStageIndex: overrides?.startStageIndex ?? invoiceStartStage,
          periodCount: overrides?.periodCount ?? invoicePeriodCount,
          workingDaysOfWeek: overrides?.workingDaysOfWeek ?? invoiceWorkingDays,
          receiptDaysOfWeek: overrides?.receiptDaysOfWeek ?? invoiceDays,
          receiptsPerPeriod: overrides?.receiptsPerPeriod ?? invoicePerPeriod,
          skipHolidays: overrides?.skipHolidays ?? invoiceSkipHolidays,
          stages: overrides?.stages ?? invoiceStages,
        },
        overrideHolidays ?? invoiceHolidaySet,
      );
      setInvoiceDrafts(drafts);
    },
    [
      invoiceStartDate,
      invoiceEndDate,
      invoiceStartMonth,
      invoiceStartYear,
      invoiceStartStage,
      invoicePeriodCount,
      invoiceWorkingDays,
      invoiceDays,
      invoicePerPeriod,
      invoiceSkipHolidays,
      invoiceStages,
      invoiceHolidaySet,
    ],
  );

  const openInvoiceModal = async (shiftFromEvent?: OperationalEvent) => {
    const fallbackStart = `${year}-${String(monthIndex + 1).padStart(2, "0")}-01`;
    const startStr = shiftFromEvent ? shiftFromEvent.event_date : fallbackStart;
    const baseYear = Number(startStr.slice(0, 4)) || year;

    let savedConfig: {
      stages?: InvoiceStageConfig[];
      workingDaysOfWeek?: number[];
      receiptDaysOfWeek?: number[];
      receiptsPerPeriod?: number;
      skipHolidays?: boolean;
      reminderEnabled?: boolean;
      reminderDaysBefore?: number;
      reminderTime?: string;
      endDate?: string | null;
    } = {};

    try {
      const cfgRes = await api.get<{ data?: typeof savedConfig }>("/calendar/invoice-config");
      if (cfgRes.data?.data) {
        savedConfig = cfgRes.data.data;
      }
    } catch {
      // Pakai default jika gagal memuat pengaturan tersimpan
    }

    const stages: InvoiceStageConfig[] =
      savedConfig.stages && savedConfig.stages.length > 0
        ? savedConfig.stages
        : [
          { id: "stage-1", targetDay: 1 },
          { id: "stage-2", targetDay: 15 },
        ];
    const workingDays = savedConfig.workingDaysOfWeek && savedConfig.workingDaysOfWeek.length > 0
      ? savedConfig.workingDaysOfWeek
      : [1, 2, 3, 4, 5];
    const receiptDays = savedConfig.receiptDaysOfWeek && savedConfig.receiptDaysOfWeek.length > 0
      ? savedConfig.receiptDaysOfWeek
      : [2, 4];
    const perPeriod = savedConfig.receiptsPerPeriod ?? 4;
    const skipHolidays = savedConfig.skipHolidays ?? true;
    const reminderEnabled = savedConfig.reminderEnabled ?? true;
    const reminderDays = savedConfig.reminderDaysBefore ?? 0;
    const reminderTime = savedConfig.reminderTime ?? "08:00";

    const endStr = savedConfig.endDate && savedConfig.endDate >= startStr
      ? savedConfig.endDate
      : `${baseYear}-12-31`;

    const parsedAnchor = shiftFromEvent
      ? (() => {
        const matched = matchInvoiceEvent(shiftFromEvent.title);
        return matched ? parseInvoicePeriodAnchor(matched.periodName) : null;
      })()
      : null;

    const nextMonthIdx = parsedAnchor
      ? parsedAnchor.monthIndex
      : (monthIndex + 1) % 12;
    const nextMonthYear = parsedAnchor
      ? parsedAnchor.year
      : (monthIndex === 11 ? year + 1 : year);
    const startStage = parsedAnchor
      ? Math.min(stages.length, Math.max(1, parsedAnchor.stageIndex))
      : 1;
    const periodCount = stages.length * 12;

    setInvoiceStartDate(startStr);
    setInvoiceReplaceFromDate(shiftFromEvent ? shiftFromEvent.event_date : "");
    setInvoiceEndDate(endStr);
    setInvoiceStartMonth(nextMonthIdx);
    setInvoiceStartYear(nextMonthYear);
    setInvoiceStartStage(startStage);
    setInvoicePeriodCount(periodCount);
    setInvoiceStages(stages);
    setInvoiceWorkingDays(workingDays);
    setInvoiceDays(receiptDays);
    setInvoicePerPeriod(perPeriod);
    setInvoiceSkipHolidays(skipHolidays);
    setInvoiceReplaceExisting(true);
    setInvoiceReminderEnabled(reminderEnabled);
    setInvoiceReminderDays(reminderDays);
    setInvoiceReminderTime(reminderTime);
    setInvoiceModalOpen(true);

    const holidays = await fetchHolidaysForYears(baseYear);
    setInvoiceHolidaySet(holidays);
    setInvoiceDrafts(
      generateInvoiceSchedule(
        {
          startDate: startStr,
          endDate: endStr,
          startMonthIndex: nextMonthIdx,
          startYear: nextMonthYear,
          startStageIndex: startStage,
          periodCount,
          workingDaysOfWeek: workingDays,
          receiptDaysOfWeek: receiptDays,
          receiptsPerPeriod: perPeriod,
          skipHolidays,
          stages,
        },
        holidays,
      ),
    );
  };

  const toggleInvoiceWorkingDay = (day: number) => {
    setInvoiceWorkingDays((prev) => {
      if (prev.includes(day)) {
        if (prev.length === 1) return prev; // Minimal 1 hari kerja
        return prev.filter((d) => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  };

  const toggleInvoiceDay = (day: number) => {
    setInvoiceDays((prev) => {
      if (prev.includes(day)) {
        if (prev.length === 1) return prev; // Minimal 1 hari
        return prev.filter((d) => d !== day);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  };

  const addInvoiceStage = () => {
    setInvoiceStages((prev) => {
      const nextDay = Math.min(28, (prev[prev.length - 1]?.targetDay ?? 1) + 10);
      return [...prev, { id: `stage-${Date.now()}`, targetDay: nextDay }];
    });
  };

  const removeInvoiceStage = (id: string) => {
    setInvoiceStages((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((s) => s.id !== id);
      if (invoiceStartStage > next.length) {
        setInvoiceStartStage(next.length);
      }
      return next;
    });
  };

  const updateInvoiceStageDay = (id: string, day: number) => {
    const safeDay = Math.min(31, Math.max(1, day || 1));
    setInvoiceStages((prev) => prev.map((s) => (s.id === id ? { ...s, targetDay: safeDay } : s)));
  };

  const updateDraftField = (
    draftId: string,
    patch: Partial<Pick<InvoicePeriodDraft, "periodName" | "paymentDate">>,
  ) => {
    setInvoiceDrafts((prev) => prev.map((row) => (row.id === draftId ? { ...row, ...patch } : row)));
  };

  const updateDraftReceiptDate = (draftId: string, index: number, value: string) => {
    setInvoiceDrafts((prev) =>
      prev.map((row) => {
        if (row.id !== draftId) return row;
        const nextDates = [...row.receiptDates];
        nextDates[index] = value;
        return { ...row, receiptDates: nextDates };
      }),
    );
  };

  const removeDraftReceiptDate = (draftId: string, index: number) => {
    setInvoiceDrafts((prev) =>
      prev.map((row) => {
        if (row.id !== draftId) return row;
        if (row.receiptDates.length <= 1) return row;
        return { ...row, receiptDates: row.receiptDates.filter((_, i) => i !== index) };
      }),
    );
  };

  const extendDraftReceiptDate = (draftId: string) => {
    setInvoiceDrafts((prev) =>
      prev.map((row) => {
        if (row.id !== draftId) return row;
        const last = row.receiptDates[row.receiptDates.length - 1] ?? invoiceStartDate;
        const next = parseDateStr(last);
        next.setDate(next.getDate() + 1);
        return { ...row, receiptDates: [...row.receiptDates, toDateStr(next)] };
      }),
    );
  };

  const handleResetInvoiceSchedule = async (mode: "from_date" | "year") => {
    const rangeDesc = invoiceEndDate
      ? `${invoiceStartDate} s/d ${invoiceEndDate}`
      : `mulai ${invoiceStartDate} ke depan`;
    const label = mode === "from_date"
      ? `Hapus semua jadwal invoice yang tersimpan pada rentang ${rangeDesc}?`
      : `Hapus SEMUA jadwal invoice tersimpan pada tahun ${year}?`;
    if (!window.confirm(label)) return;

    setInvoiceResetting(true);
    try {
      const payload = mode === "from_date"
        ? {
          from_date: invoiceStartDate,
          to_date: invoiceEndDate || null,
          target_role: "accounting",
        }
        : { year, target_role: "accounting" };
      const res = await api.post<{ message: string }>("/calendar/events/reset-invoice", payload);
      addToast({ variant: "success", title: res.data?.message || "Jadwal invoice berhasil direset." });
      await loadEvents(year);
    } catch (error: any) {
      addToast({
        variant: "danger",
        title: error?.response?.data?.message || "Gagal mereset jadwal invoice.",
      });
    } finally {
      setInvoiceResetting(false);
    }
  };

  const handleSaveInvoiceSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invoiceDrafts.length === 0) {
      addToast({ variant: "warning", title: "Preview jadwal invoice masih kosong. Klik Hitung Ulang." });
      return;
    }

    const payloadEvents: {
      event_date: string;
      end_date: string | null;
      title: string;
      description: string;
      category: EventCategory;
      reminder_enabled: boolean;
      reminder_days_before: number;
      reminder_time: string;
    }[] = [];

    for (const row of invoiceDrafts) {
      const cleanName = row.periodName.trim();
      if (!cleanName) continue;
      const validDates = row.receiptDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
      validDates.forEach((d, idx) => {
        payloadEvents.push({
          event_date: d,
          end_date: null,
          title: `Penerimaan Invoice ${cleanName}`,
          description: `Periode: ${cleanName} | Ke-${idx + 1}/${validDates.length} | Pembayaran (tentatif): ${row.paymentDate || "-"}`,
          category: "operational",
          reminder_enabled: invoiceReminderEnabled,
          reminder_days_before: invoiceReminderDays,
          reminder_time: invoiceReminderTime || "08:00",
        });
      });
      if (row.paymentDate && /^\d{4}-\d{2}-\d{2}$/.test(row.paymentDate)) {
        payloadEvents.push({
          event_date: row.paymentDate,
          end_date: null,
          title: `Pembayaran Invoice ${cleanName}`,
          description: `Periode: ${cleanName} | Jadwal pembayaran tentatif (${validDates.length} hari penerimaan).`,
          category: "operational",
          reminder_enabled: invoiceReminderEnabled,
          reminder_days_before: invoiceReminderDays,
          reminder_time: invoiceReminderTime || "08:00",
        });
      }
    }

    if (payloadEvents.length === 0) {
      addToast({ variant: "warning", title: "Tidak ada tanggal valid untuk disimpan." });
      return;
    }

    setInvoiceSaving(true);
    try {
      const replaceStart = invoiceReplaceFromDate && invoiceReplaceFromDate < invoiceStartDate
        ? invoiceReplaceFromDate
        : invoiceStartDate;

      if (invoiceReplaceExisting) {
        await api.post("/calendar/events/reset-invoice", {
          from_date: replaceStart,
          to_date: invoiceEndDate || null,
          target_role: "accounting",
        });
      }

      // Simpan pengaturan generate terakhir agar mudah dipakai ulang / digeser
      await api.put("/calendar/invoice-config", {
        stages: invoiceStages,
        workingDaysOfWeek: invoiceWorkingDays,
        receiptDaysOfWeek: invoiceDays,
        receiptsPerPeriod: invoicePerPeriod,
        skipHolidays: invoiceSkipHolidays,
        reminderEnabled: invoiceReminderEnabled,
        reminderDaysBefore: invoiceReminderDays,
        reminderTime: invoiceReminderTime || "08:00",
        endDate: invoiceEndDate || null,
      });

      // Kirim per chunk 150 agar aman di bawah batas validasi bulk (max 200)
      let totalCreated = 0;
      let totalSkipped = 0;
      const chunkSize = 150;
      for (let i = 0; i < payloadEvents.length; i += chunkSize) {
        const chunk = payloadEvents.slice(i, i + chunkSize);
        const res = await api.post<{ data?: { created?: number; skipped?: number } }>(
          "/calendar/events/bulk",
          {
            source: INVOICE_EVENT_SOURCE,
            scope: "role",
            target_role: "accounting",
            events: chunk,
          },
        );
        totalCreated += res.data?.data?.created ?? 0;
        totalSkipped += res.data?.data?.skipped ?? 0;
      }

      addToast({
        variant: "success",
        title: `Jadwal invoice disimpan: ${totalCreated} agenda${totalSkipped > 0 ? ` (${totalSkipped} duplikat dilewati)` : ""}.`,
      });
      setInvoiceModalOpen(false);
      const startParsed = parseDateStr(invoiceStartDate);
      setSelectedDateStr(invoiceStartDate);
      setMonthIndex(startParsed.getMonth());
      if (startParsed.getFullYear() !== year) {
        setYear(startParsed.getFullYear());
      } else {
        await loadEvents(year);
      }
    } catch (error: any) {
      addToast({
        variant: "danger",
        title: error?.response?.data?.message || "Gagal menyimpan jadwal invoice.",
      });
    } finally {
      setInvoiceSaving(false);
    }
  };

  const togglePush = async () => {
    setPushBusy(true);
    try {
      if (pushPermission === "granted") {
        await disableWebPush();
        setPushPermission("default");
        addToast({ variant: "success", title: "Notifikasi push dinonaktifkan di browser ini." });
      } else {
        const permission = await enableWebPush();
        setPushPermission(permission);
        if (permission === "granted") {
          addToast({ variant: "success", title: "Push pengingat berhasil diaktifkan!" });
        } else if (permission === "denied") {
          addToast({ variant: "warning", title: "Izin notifikasi diblokir oleh browser." });
        }
      }
    } catch (error) {
      addToast({
        variant: "danger",
        title: error instanceof Error ? error.message : "Gagal mengatur push notification.",
      });
    } finally {
      setPushBusy(false);
    }
  };

  const renderAgendaCard = (ev: OperationalEvent) => (
    <div key={ev.id} className={`${styles.agendaItem} ${styles[`agendaBorder_${ev.category}`]}`}>
      <div className={styles.agendaItemTop}>
        <span className={styles.agendaTitle}>{ev.title}</span>
      </div>
      {ev.description && <p className={styles.agendaDesc}>{ev.description}</p>}
      <div className={styles.agendaMeta}>
        <span className={`${styles.eventChip} ${styles[`cat_${ev.category}`]}`} style={{ width: "auto" }}>
          {CATEGORY_META[ev.category].shortLabel}
        </span>
        <span className={styles.miniBadge}>
          {ev.scope === "role" ? (
            <><Users size={11} /> Semua Akunting</>
          ) : (
            <><UserIcon size={11} /> Pribadi</>
          )}
        </span>
        <span className={styles.miniBadge}>
          {ev.reminder_enabled ? (
            <><Clock size={11} /> H-{ev.reminder_days_before} · {ev.reminder_time}</>
          ) : (
            <><BellOff size={11} /> Push Nonaktif</>
          )}
        </span>
      </div>
      <div className={styles.agendaActions}>
        {canManageAccounting && matchInvoiceEvent(ev.title)?.kind === "receipt" && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void openInvoiceModal(ev)}
          >
            <RotateCcw size={13} /> Geser dari Sini
          </Button>
        )}
        <Button
          size="sm"
          variant="secondary"
          loading={busyRemindId === ev.id}
          onClick={() => void handleRemindNow(ev)}
        >
          <Send size={13} /> Tes Push
        </Button>
        {ev.can_edit && (
          <Button size="sm" variant="secondary" onClick={() => openEditModal(ev)}>
            <Pencil size={13} /> Edit
          </Button>
        )}
        {ev.can_delete && (
          <Button size="sm" variant="danger" onClick={() => void handleDelete(ev)}>
            <Trash2 size={13} />
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1><CalendarDays size={24} /> Kalender Operasional &amp; Agenda</h1>
          <p>
            Kalender tutup buku bulanan, libur nasional, dan closing laporan keuangan (default untuk role Akunting), serta pengingat pribadi Anda.
          </p>
        </div>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={`${styles.pushPill} ${pushPermission === "granted" ? styles.pushPillActive : ""}`}
            onClick={() => void togglePush()}
            disabled={pushBusy || pushPermission === "unsupported"}
            title="Aktifkan/nonaktifkan notifikasi push di browser ini"
          >
            {pushPermission === "granted" ? <Bell size={14} /> : <BellOff size={14} />}
            {pushPermission === "granted"
              ? "Push Aktif"
              : pushPermission === "unsupported"
                ? "Push Tidak Didukung"
                : "Aktifkan Push"}
          </button>
          {canManageAccounting && (
            <>
              <Button variant="secondary" onClick={() => void openInvoiceModal()}>
                <FileText size={16} /> Jadwal Invoice
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  const nextY = Math.max(year + 1, 2028);
                  setBulkYear(nextY);
                  setBulkPeriods(buildDefaultWeekPeriods(nextY));
                  setBulkReminderDays(2);
                  setBulkReminderTime("08:00");
                  setBulkTab("weeks");
                  setBulkSource("");
                  setBulkModalOpen(true);
                }}
              >
                <CalendarDays size={16} /> Tambah Kalender Tahun Baru
              </Button>
            </>
          )}
          <Button onClick={() => openCreateModal()}>
            <Plus size={16} /> Tambah Agenda
          </Button>
        </div>
      </header>

      <div className={styles.toolbar}>
        <div className={styles.viewSwitcher} role="tablist" aria-label="Mode tampilan kalender">
          <button
            type="button"
            className={`${styles.viewBtn} ${viewMode === "month" ? styles.viewBtnActive : ""}`}
            onClick={() => setViewMode("month")}
          >
            <CalendarDays size={15} /> Bulanan
          </button>
          <button
            type="button"
            className={`${styles.viewBtn} ${viewMode === "year" ? styles.viewBtnActive : ""}`}
            onClick={() => setViewMode("year")}
          >
            <Grid3X3 size={15} /> Tahunan
          </button>
          <button
            type="button"
            className={`${styles.viewBtn} ${viewMode === "list" ? styles.viewBtnActive : ""}`}
            onClick={() => setViewMode("list")}
          >
            <List size={15} /> Daftar Agenda
          </button>
        </div>

        <div className={styles.legendRow}>
          <button
            type="button"
            className={`${styles.filterChip} ${categoryFilter === "all" ? styles.filterChipActive : ""}`}
            onClick={() => setCategoryFilter("all")}
          >
            Semua ({events.length})
          </button>
          {(Object.keys(CATEGORY_META) as EventCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              className={`${styles.filterChip} ${categoryFilter === cat ? styles.filterChipActive : ""}`}
              onClick={() => setCategoryFilter(categoryFilter === cat ? "all" : cat)}
            >
              <span className={`${styles.dot} ${styles[`dot_${cat}`]}`} />
              {CATEGORY_META[cat].shortLabel}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.navBar}>
        <div className={styles.navTitleGroup}>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => (viewMode === "month" ? shiftMonth(-1) : setYear((y) => y - 1))}
            aria-label="Sebelumnya"
          >
            <ChevronLeft size={16} />
          </Button>
          <h2 className={styles.navTitle}>
            {viewMode === "month" ? `${MONTH_NAMES[monthIndex]} ${year}` : `Tahun ${year}`}
          </h2>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => (viewMode === "month" ? shiftMonth(1) : setYear((y) => y + 1))}
            aria-label="Berikutnya"
          >
            <ChevronRight size={16} />
          </Button>
          {viewMode === "month" && calendarStyle === "operational" && activeMonthPeriod && (
            <span className={styles.periodRangePill}>
              Periode Tutup Buku: {formatDayMonthShort(activeMonthPeriod.start)} – {formatDayMonthShort(activeMonthPeriod.end)}
            </span>
          )}
        </div>
        <div className={styles.navQuick}>
          {viewMode !== "list" && (
            <div className={styles.styleToggle} role="group" aria-label="Style kalender">
              <button
                type="button"
                className={`${styles.styleToggleBtn} ${calendarStyle === "operational" ? styles.styleToggleBtnActive : ""}`}
                onClick={() => setCalendarStyle("operational")}
              >
                Kalender Operasional (Tutup Buku)
              </button>
              <button
                type="button"
                className={`${styles.styleToggleBtn} ${calendarStyle === "original" ? styles.styleToggleBtnActive : ""}`}
                onClick={() => setCalendarStyle("original")}
              >
                Kalender Tahunan (Original)
              </button>
            </div>
          )}
          <Button variant="secondary" size="sm" onClick={goToday}>
            Hari Ini
          </Button>
          {year !== 2027 && (
            <Button variant="secondary" size="sm" onClick={goTo2027}>
              Kalender 2027
            </Button>
          )}
        </div>
      </div>

      {viewMode === "month" && (
        <div className={styles.monthLayout}>
          <div className={styles.calendarCard}>
            <div className={styles.weekdays}>
              <div className={styles.weekdayCell}>W</div>
              {WEEKDAY_SHORT.map((day, idx) => (
                <div
                  key={day}
                  className={`${styles.weekdayCell} ${idx === 6 ? styles.weekdaySunday : ""}`}
                >
                  {day}
                </div>
              ))}
            </div>
            <div className={styles.gridRows}>
              {monthWeeks.map((week) => (
                <div key={week.weekNumber + week.days[0].dateStr} className={styles.weekRow}>
                  <div className={styles.weekNum}>{week.weekNumber}</div>
                  {week.days.map((day) => {
                    const dayEvents = eventsByDate.get(day.dateStr) ?? [];
                    const isToday = day.dateStr === todayStr;
                    const isSelected = day.dateStr === selectedDateStr;
                    const hasHoliday = dayEvents.some((e) => e.category === "holiday");
                    const hasClosing = dayEvents.some((e) => e.category === "closing");

                    // Pisahkan event invoice aktif (hari ini) vs non-aktif
                    const isActiveInvReceipt = activeInvoiceReceiptSet.has(day.dateStr);
                    const isActiveInvPayment = activeInvoicePeriod?.paymentDate === day.dateStr;
                    const isInactiveInvReceipt = !isActiveInvReceipt && allInvoiceReceiptSet.has(day.dateStr);
                    const visibleDayEvents = dayEvents.filter((ev) => {
                      const inv = matchInvoiceEvent(ev.title);
                      if (!inv) return true;
                      return activeInvoicePeriod !== null
                        && inv.periodName.toLowerCase() === activeInvoicePeriod.name.toLowerCase();
                    });
                    const hoverTitles = dayEvents
                      .filter((ev) => {
                        const inv = matchInvoiceEvent(ev.title);
                        return inv !== null && (
                          !activeInvoicePeriod
                          || inv.periodName.toLowerCase() !== activeInvoicePeriod.name.toLowerCase()
                        );
                      })
                      .map((ev) => ev.title);
                    const cellTooltip = hoverTitles.length > 0 ? hoverTitles.join(" • ") : undefined;

                    return (
                      <button
                        type="button"
                        key={day.dateStr}
                        title={cellTooltip}
                        onClick={() => handleSelectDate(day.dateStr)}
                        className={[
                          styles.dayCell,
                          !day.inMonth ? styles.dayCellOutside : "",
                          day.isSunday ? styles.dayCellSunday : "",
                          isActiveInvReceipt ? styles.dayCellInvoiceActive : "",
                          isActiveInvPayment ? styles.dayCellInvoicePayment : "",
                          isInactiveInvReceipt ? styles.dayCellInvoiceInactive : "",
                          isSelected ? styles.dayCellSelected : "",
                        ].filter(Boolean).join(" ")}
                      >
                        <div className={styles.dayCellTop}>
                          <span
                            className={[
                              styles.dayNumber,
                              hasClosing
                                ? styles.dayNumberClosing
                                : isToday
                                  ? styles.dayNumberToday
                                  : hasHoliday || day.isSunday
                                    ? styles.dayNumberHoliday
                                    : "",
                            ].filter(Boolean).join(" ")}
                          >
                            {day.date.getDate()}
                          </span>
                        </div>
                        <div className={styles.eventListInCell}>
                          {visibleDayEvents.slice(0, 2).map((ev) => {
                            const inv = matchInvoiceEvent(ev.title);
                            const chipClass = inv
                              ? inv.kind === "payment"
                                ? styles.cat_invoice_payment
                                : styles.cat_invoice_active
                              : styles[`cat_${ev.category}`];
                            return (
                              <span
                                key={ev.id}
                                className={`${styles.eventChip} ${chipClass}`}
                                title={ev.title}
                              >
                                {ev.title}
                              </span>
                            );
                          })}
                          {visibleDayEvents.length > 2 && (
                            <span className={styles.moreChip}>+{visibleDayEvents.length - 2} lagi</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <Card variant="outlined" padding="md" className={styles.sidePanel}>
            <div className={styles.sideDateHeader}>
              <h3>{formatReadableDate(selectedDateStr)}</h3>
              <span>Minggu ke-{getIsoWeek(parseDateStr(selectedDateStr))}</span>
            </div>

            {activePeriodForSelectedDate && (
              <div className={styles.periodBanner}>
                <strong>Periode Buku {activePeriodForSelectedDate.name}</strong>
                <span>
                  {parseDateStr(activePeriodForSelectedDate.start).toLocaleDateString("id-ID", { day: "2-digit", month: "short" })}
                  {" – "}
                  {parseDateStr(activePeriodForSelectedDate.end).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}
                </span>
              </div>
            )}

            {activeInvoicePeriod && (
              <div className={styles.invoicePeriodBanner}>
                <strong>Periode Invoice Aktif: {activeInvoicePeriod.name}</strong>
                <span>
                  {parseDateStr(activeInvoicePeriod.start).toLocaleDateString("id-ID", { day: "2-digit", month: "short" })}
                  {" – "}
                  {parseDateStr(activeInvoicePeriod.end).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}
                </span>
                <small>
                  {activeInvoicePeriod.receiptDates.length}× penerimaan
                  {activeInvoicePeriod.paymentDate
                    ? ` · Est. Bayar: ${parseDateStr(activeInvoicePeriod.paymentDate).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}`
                    : ""}
                </small>
              </div>
            )}

            <Button onClick={() => openCreateModal(selectedDateStr)}>
              <Plus size={16} /> Tambah Pengingat di Tanggal Ini
            </Button>

            {loading ? (
              <p className={styles.sourceNote}>Memuat agenda...</p>
            ) : selectedDayEvents.length === 0 ? (
              <div className={styles.emptyDay}>
                <CalendarDays size={26} />
                <strong>Tidak ada agenda</strong>
                <span>Klik tombol di atas untuk menambah pengingat pribadi atau jadwal baru.</span>
              </div>
            ) : (
              <div className={styles.sideEvents}>
                {selectedDayEvents.map(renderAgendaCard)}
              </div>
            )}

            {currentMonthInvoicePeriods.length > 0 && (
              <div style={{ display: "grid", gap: 6, paddingTop: 6, borderTop: "1px solid var(--border-default, #e2e8f0)" }}>
                <span className={styles.formLabel} style={{ fontSize: "0.78rem" }}>
                  Periode Invoice ({MONTH_NAMES[monthIndex]} {year})
                </span>
                {currentMonthInvoicePeriods.map((invPeriod) => {
                  const isActive = activeInvoicePeriod?.name === invPeriod.name;
                  return (
                    <button
                      key={`side-inv-${invPeriod.name}`}
                      type="button"
                      className={isActive ? styles.miniAgendaInvoice : styles.miniAgendaInvoiceInactive}
                      onClick={() => handleSelectDate(invPeriod.start)}
                    >
                      <span className={styles.miniAgendaTitle}>
                        {isActive ? "● Aktif: " : ""}
                        {invPeriod.name} ({formatDayMonthShort(invPeriod.start)}–{formatDayMonthShort(invPeriod.end)})
                        {invPeriod.paymentDate ? ` · Bayar ${formatDayMonthShort(invPeriod.paymentDate)}` : ""}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <p className={styles.sourceNote}>
              Sumber default 2027: PT. Indofood Sukses Makmur Tbk — Operational Calendar Year 2027. Revisi dapat dilakukan bila ada perubahan.
            </p>
          </Card>
        </div>
      )}

      {viewMode === "year" && (
        <div className={styles.yearGrid}>
          {MONTH_NAMES.map((mName, mIdx) => {
            const period = calendarStyle === "operational" ? getPeriodForMonthIndex(mIdx) : null;
            const weeks = period ? buildRangeWeeks(period.start, period.end) : buildMonthWeeks(year, mIdx);
            const monthEvents = filteredEvents.filter((ev) => {
              if (period) {
                return ev.event_date >= period.start && ev.event_date <= period.end;
              }
              const s = parseDateStr(ev.event_date);
              const e = ev.end_date ? parseDateStr(ev.end_date) : s;
              return (s.getFullYear() === year && s.getMonth() === mIdx)
                || (e.getFullYear() === year && e.getMonth() === mIdx);
            });
            const monthAgendaItems = monthEvents.filter((ev) => matchInvoiceEvent(ev.title) === null);
            // Tampilkan SELURUH periode invoice yang beririsan dengan bulan/periode ini (walau hanya separuh)
            const monthInvoicePeriods = invoicePeriods.filter((p) => {
              const allDates = p.paymentDate ? [...p.receiptDates, p.paymentDate] : p.receiptDates;
              if (period) {
                return allDates.some((d) => d >= period.start && d <= period.end);
              }
              return allDates.some((d) => {
                const dt = parseDateStr(d);
                return dt.getFullYear() === year && dt.getMonth() === mIdx;
              });
            });
            const monthEventCount = monthAgendaItems.length + monthInvoicePeriods.length;

            return (
              <div key={mName} className={styles.miniMonth}>
                <div className={styles.miniMonthHeader}>
                  <button
                    type="button"
                    className={styles.miniMonthBtn}
                    onClick={() => {
                      setMonthIndex(mIdx);
                      setViewMode("month");
                    }}
                  >
                    {mName} {year}
                  </button>
                  <span className={styles.miniMonthCount}>
                    {monthEventCount > 0 ? `${monthEventCount} agenda` : ""}
                  </span>
                </div>
                {period && (
                  <div className={styles.miniMonthMeta}>
                    {formatDayMonthShort(period.start)} – {formatDayMonthShort(period.end)}
                  </div>
                )}
                <div className={styles.miniDaysHeader}>
                  {WEEKDAY_MINI.map((d, i) => (
                    <span key={i} style={i === 6 ? { color: "#dc2626" } : undefined}>{d}</span>
                  ))}
                </div>
                <div className={styles.miniDaysBody}>
                  {weeks.map((week) => (
                    <div key={week.days[0].dateStr} className={styles.miniWeekRow}>
                      {week.days.map((day) => {
                        const dayEvents = eventsByDate.get(day.dateStr) ?? [];
                        const isActiveInvReceipt = activeInvoiceReceiptSet.has(day.dateStr);
                        const isActiveInvPayment = activeInvoicePeriod?.paymentDate === day.dateStr;
                        const isInactiveInvReceipt = !isActiveInvReceipt && allInvoiceReceiptSet.has(day.dateStr);
                        const nonInvoiceEvents = dayEvents.filter((e) => matchInvoiceEvent(e.title) === null);
                        const primaryCat = nonInvoiceEvents.find((e) => e.category === "closing")?.category
                          ?? nonInvoiceEvents.find((e) => e.category === "holiday")?.category
                          ?? nonInvoiceEvents.find((e) => e.category === "operational")?.category
                          ?? nonInvoiceEvents[0]?.category;
                        const tooltip = dayEvents.map((e) => e.title).join(" • ");

                        return (
                          <button
                            key={day.dateStr}
                            type="button"
                            title={tooltip || undefined}
                            onClick={() => {
                              handleSelectDate(day.dateStr);
                              setViewMode("month");
                            }}
                            className={[
                              styles.miniDay,
                              !day.inMonth ? styles.miniDayOutside : "",
                              day.isSunday && day.inMonth ? styles.miniDaySunday : "",
                              day.inMonth && primaryCat
                                ? styles[`miniDay_${primaryCat}`]
                                : day.inMonth && isActiveInvReceipt
                                  ? styles.miniDay_invoice_active
                                  : day.inMonth && isActiveInvPayment
                                    ? styles.miniDay_invoice_payment
                                    : day.inMonth && isInactiveInvReceipt
                                      ? styles.miniDay_invoice_inactive
                                      : "",
                              day.dateStr === todayStr ? styles.miniDayToday : "",
                            ].filter(Boolean).join(" ")}
                          >
                            {day.date.getDate()}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
                <div className={styles.miniAgendaList}>
                  {monthAgendaItems.length === 0 && monthInvoicePeriods.length === 0 ? (
                    <span className={styles.miniAgendaEmpty}>Tidak ada agenda</span>
                  ) : (
                    <>
                      {monthAgendaItems.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          className={styles.miniAgendaItem}
                          title={`${formatShortDate(ev)} — ${ev.title}`}
                          onClick={() => {
                            handleSelectDate(ev.event_date);
                            setViewMode("month");
                          }}
                        >
                          <span className={`${styles.miniAgendaDot} ${styles[`dot_${ev.category}`]}`} />
                          <span className={styles.miniAgendaDate}>{formatDayMonthShort(ev.event_date)}</span>
                          <span className={styles.miniAgendaTitle}>{ev.title}</span>
                        </button>
                      ))}
                      {monthInvoicePeriods.map((invPeriod) => {
                        const isActive = activeInvoicePeriod?.name === invPeriod.name;
                        return (
                          <button
                            key={`inv-${invPeriod.name}`}
                            type="button"
                            className={isActive ? styles.miniAgendaInvoice : styles.miniAgendaInvoiceInactive}
                            title={`${isActive ? "Aktif hari ini" : "Tidak aktif"}: ${invPeriod.name} (${formatDayMonthShort(invPeriod.start)} – ${formatDayMonthShort(invPeriod.end)})`}
                            onClick={() => {
                              handleSelectDate(invPeriod.start);
                              setViewMode("month");
                            }}
                          >
                            <span className={styles.miniAgendaTitle}>
                              {isActive ? "● Invoice Aktif: " : "Invoice: "}
                              {invPeriod.name} ({formatDayMonthShort(invPeriod.start)}–{formatDayMonthShort(invPeriod.end)})
                            </span>
                          </button>
                        );
                      })}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {viewMode === "list" && (
        <Card variant="outlined" padding="lg" className={styles.listCard}>
          <div className={styles.listToolbar}>
            <input
              type="search"
              className={`${styles.inputControl} ${styles.searchInput}`}
              placeholder="Cari judul atau keterangan agenda..."
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            <span className={styles.sourceNote}>
              Menampilkan {filteredEvents.length} agenda tahun {year}
            </span>
          </div>

          {loading ? (
            <p className={styles.sourceNote}>Memuat daftar agenda...</p>
          ) : groupedByMonth.length === 0 ? (
            <div className={styles.emptyDay}>
              <CalendarDays size={28} />
              <strong>Belum ada agenda ditemukan</strong>
              <span>Tambahkan pengingat atau ubah filter pencarian Anda.</span>
            </div>
          ) : (
            groupedByMonth.map(([mIdx, items]) => (
              <div key={mIdx} className={styles.monthGroup}>
                <h3 className={styles.monthGroupTitle}>{MONTH_NAMES[mIdx]} {year}</h3>
                {items.map((ev) => (
                  <div
                    key={ev.id}
                    className={`${styles.listRow} ${styles[`agendaBorder_${ev.category}`]}`}
                  >
                    <div className={styles.listDateBox}>
                      <span className={styles.listDateMain}>{formatShortDate(ev)}</span>
                      <span className={styles.listDateSub}>
                        {parseDateStr(ev.event_date).toLocaleDateString("id-ID", { weekday: "long" })}
                        {" · W"}{getIsoWeek(parseDateStr(ev.event_date))}
                      </span>
                    </div>
                    <div className={styles.listContent}>
                      <span className={styles.agendaTitle}>{ev.title}</span>
                      {ev.description && <p className={styles.agendaDesc}>{ev.description}</p>}
                      <div className={styles.agendaMeta}>
                        <span className={`${styles.eventChip} ${styles[`cat_${ev.category}`]}`} style={{ width: "auto" }}>
                          {CATEGORY_META[ev.category].label}
                        </span>
                        <span className={styles.miniBadge}>
                          {ev.scope === "role" ? (
                            <><Users size={11} /> Semua Akunting</>
                          ) : (
                            <><UserIcon size={11} /> Pribadi</>
                          )}
                        </span>
                        <span className={styles.miniBadge}>
                          {ev.reminder_enabled ? (
                            <><Clock size={11} /> H-{ev.reminder_days_before} · {ev.reminder_time}</>
                          ) : (
                            <><BellOff size={11} /> Nonaktif</>
                          )}
                        </span>
                      </div>
                    </div>
                    <div className={styles.agendaActions}>
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busyRemindId === ev.id}
                        onClick={() => void handleRemindNow(ev)}
                      >
                        <Send size={13} /> Tes Push
                      </Button>
                      {ev.can_edit && (
                        <Button size="sm" variant="secondary" onClick={() => openEditModal(ev)}>
                          <Pencil size={13} /> Edit
                        </Button>
                      )}
                      {ev.can_delete && (
                        <Button size="sm" variant="danger" onClick={() => void handleDelete(ev)}>
                          <Trash2 size={13} />
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ))
          )}
        </Card>
      )}

      {/* Modal Tambah / Edit Agenda */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        size="md"
        closeOnBackdrop
      >
        <form onSubmit={handleSave}>
          <Modal.Header
            title={editingEvent ? "Edit Agenda" : "Tambah Agenda & Pengingat"}
            subtitle="Pilih tanggal, penerima pengingat, dan waktu notifikasi push."
            onClose={() => setModalOpen(false)}
          />
          <Modal.Body>
            <div className={styles.formGrid}>
              <div className={styles.formField}>
                <label className={styles.formLabel} htmlFor="cal-title">Judul Agenda *</label>
                <input
                  id="cal-title"
                  type="text"
                  className={styles.inputControl}
                  placeholder="Contoh: Batas lapor SPT Masa PPh 21"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  required
                />
              </div>

              <div className={styles.formRow2}>
                <div className={styles.formField}>
                  <label className={styles.formLabel} htmlFor="cal-start">Tanggal Mulai *</label>
                  <input
                    id="cal-start"
                    type="date"
                    className={styles.inputControl}
                    value={form.event_date}
                    onChange={(e) => setForm((f) => ({ ...f, event_date: e.target.value }))}
                    required
                  />
                </div>
                <div className={styles.formField}>
                  <label className={styles.formLabel} htmlFor="cal-end">Tanggal Selesai (opsional)</label>
                  <input
                    id="cal-end"
                    type="date"
                    className={styles.inputControl}
                    min={form.event_date}
                    value={form.end_date}
                    onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
                  />
                </div>
              </div>

              <div className={styles.formField}>
                <span className={styles.formLabel}>Kategori</span>
                <div className={styles.categoryPicker}>
                  {(Object.keys(CATEGORY_META) as EventCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`${styles.categoryOption} ${form.category === cat ? styles.categoryOptionSelected : ""}`}
                      onClick={() => setForm((f) => ({ ...f, category: cat }))}
                    >
                      <span className={`${styles.dot} ${styles[`dot_${cat}`]}`} />
                      {CATEGORY_META[cat].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.formField}>
                <span className={styles.formLabel}>Pengingat untuk Siapa?</span>
                <div className={styles.scopePicker}>
                  <button
                    type="button"
                    className={`${styles.scopeOption} ${form.scope === "personal" ? styles.scopeOptionSelected : ""}`}
                    onClick={() => setForm((f) => ({ ...f, scope: "personal" }))}
                  >
                    <strong><UserIcon size={14} /> Diri Sendiri</strong>
                    <span>Hanya tampil &amp; dikirim ke akun Anda (default)</span>
                  </button>
                  {canManageAccounting && (
                    <button
                      type="button"
                      className={`${styles.scopeOption} ${form.scope === "role" ? styles.scopeOptionSelected : ""}`}
                      onClick={() => setForm((f) => ({ ...f, scope: "role" }))}
                    >
                      <strong><Users size={14} /> Semua Role Akunting</strong>
                      <span>Tampil &amp; dikirim ke semua user role accounting</span>
                    </button>
                  )}
                </div>
              </div>

              <div className={styles.reminderBox}>
                <label className={styles.checkboxLabel}>
                  <input
                    type="checkbox"
                    checked={form.reminder_enabled}
                    onChange={(e) => setForm((f) => ({ ...f, reminder_enabled: e.target.checked }))}
                  />
                  Aktifkan Pengingat Notifikasi &amp; Push
                </label>

                {form.reminder_enabled && (
                  <div className={styles.formRow2}>
                    <div className={styles.formField}>
                      <label className={styles.formLabel} htmlFor="cal-hday">Kapan Diingatkan</label>
                      <select
                        id="cal-hday"
                        className={styles.selectControl}
                        value={form.reminder_days_before}
                        onChange={(e) => setForm((f) => ({ ...f, reminder_days_before: Number(e.target.value) }))}
                      >
                        {H_DAY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className={styles.formField}>
                      <label className={styles.formLabel} htmlFor="cal-time">Jam Pengingat</label>
                      <input
                        id="cal-time"
                        type="time"
                        className={styles.inputControl}
                        value={form.reminder_time}
                        onChange={(e) => setForm((f) => ({ ...f, reminder_time: e.target.value }))}
                      />
                    </div>
                  </div>
                )}
              </div>

              <div className={styles.formField}>
                <label className={styles.formLabel} htmlFor="cal-desc">Catatan / Keterangan</label>
                <textarea
                  id="cal-desc"
                  className={styles.textareaControl}
                  placeholder="Tambahkan detail penting bila diperlukan..."
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
              </div>
            </div>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" type="button" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={saving}>
              {editingEvent ? "Simpan Perubahan" : "Simpan Agenda"}
            </Button>
          </Modal.Footer>
        </form>
      </Modal>

      {/* Modal Tambah Kalender Tahun Baru / Tutup Buku Massal */}
      <Modal
        isOpen={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        size="xl"
        closeOnBackdrop
      >
        <form onSubmit={handleBulkSave}>
          <Modal.Header
            title="Tambah Kalender Tahun Baru & Tutup Buku"
            subtitle="Pilih Week awal–akhir tiap bulan (otomatis terhitung tanggalnya) atau tempel daftar libur nasional."
            onClose={() => setBulkModalOpen(false)}
          />
          <Modal.Body>
            <div className={styles.formGrid}>
              <div className={styles.viewSwitcher} style={{ justifySelf: "start" }}>
                <button
                  type="button"
                  className={`${styles.viewBtn} ${bulkTab === "weeks" ? styles.viewBtnActive : ""}`}
                  onClick={() => setBulkTab("weeks")}
                >
                  Atur Buka–Tutup Buku per Week
                </button>
                <button
                  type="button"
                  className={`${styles.viewBtn} ${bulkTab === "text" ? styles.viewBtnActive : ""}`}
                  onClick={() => setBulkTab("text")}
                >
                  Paste Libur / Agenda Massal
                </button>
              </div>

              <div className={styles.formRow2}>
                <div className={styles.formField}>
                  <label className={styles.formLabel} htmlFor="bulk-year">Tahun Kalender</label>
                  <input
                    id="bulk-year"
                    type="number"
                    min={2024}
                    max={2100}
                    className={styles.inputControl}
                    value={bulkYear}
                    onChange={(e) => handleBulkYearChange(Number(e.target.value))}
                  />
                </div>
                <div className={styles.formField}>
                  <label className={styles.formLabel} htmlFor="bulk-source">Sumber / Keterangan</label>
                  <input
                    id="bulk-source"
                    type="text"
                    className={styles.inputControl}
                    placeholder={`Contoh: PT. Indofood Operational Calendar ${bulkYear}`}
                    value={bulkSource}
                    onChange={(e) => setBulkSource(e.target.value)}
                  />
                </div>
              </div>

              <div className={styles.formRow2}>
                <div className={styles.formField}>
                  <label className={styles.formLabel} htmlFor="bulk-hday">Antrian Notif / Push Default</label>
                  <select
                    id="bulk-hday"
                    className={styles.selectControl}
                    value={bulkReminderDays}
                    onChange={(e) => setBulkReminderDays(Number(e.target.value))}
                  >
                    {H_DAY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>
                <div className={styles.formField}>
                  <label className={styles.formLabel} htmlFor="bulk-time">Jam Pengingat</label>
                  <input
                    id="bulk-time"
                    type="time"
                    className={styles.inputControl}
                    value={bulkReminderTime}
                    onChange={(e) => setBulkReminderTime(e.target.value)}
                  />
                </div>
              </div>

              {bulkTab === "weeks" ? (
                <div className={styles.formField}>
                  <div className={styles.weekTableWrap}>
                    <table className={styles.weekTable}>
                      <thead>
                        <tr>
                          <th>Periode</th>
                          <th>Dari Week</th>
                          <th>Sampai Week</th>
                          <th>Tgl Buka Buku</th>
                          <th>Tgl Tutup Buku</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bulkPeriods.map((row, idx) => (
                          <tr key={row.monthIndex}>
                            <td><strong>{MONTH_NAMES[row.monthIndex]}</strong></td>
                            <td>
                              <select
                                className={styles.weekMiniSelect}
                                value={row.startWeek}
                                onChange={(e) => updateBulkPeriodWeek(idx, "startWeek", Number(e.target.value))}
                              >
                                {bulkYearIsoWeeks.map((w) => (
                                  <option key={w.week} value={w.week}>W{w.week}</option>
                                ))}
                              </select>
                            </td>
                            <td>
                              <select
                                className={styles.weekMiniSelect}
                                value={row.endWeek}
                                onChange={(e) => updateBulkPeriodWeek(idx, "endWeek", Number(e.target.value))}
                              >
                                {bulkYearIsoWeeks.map((w) => (
                                  <option key={w.week} value={w.week}>W{w.week}</option>
                                ))}
                              </select>
                            </td>
                            <td>
                              <input
                                type="date"
                                className={styles.weekMiniDate}
                                value={row.startDate}
                                onChange={(e) => updateBulkPeriodDate(idx, "startDate", e.target.value)}
                              />
                            </td>
                            <td>
                              <input
                                type="date"
                                className={styles.weekMiniDate}
                                value={row.endDate}
                                onChange={(e) => updateBulkPeriodDate(idx, "endDate", e.target.value)}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className={styles.sourceNote}>
                    Default otomatis pola 4–4–5 (Juni berakhir 30 Jun, Desember berakhir 31 Des).
                    Ubah Week atau tanggal jika pola tahun {bulkYear} berbeda. Semua 24 agenda (12 Buka + 12 Tutup Buku)
                    otomatis dikirim ke role <strong>accounting</strong> dengan pengingat <strong>H-{bulkReminderDays}</strong>.
                  </p>
                </div>
              ) : (
                <div className={styles.formField}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <label className={styles.formLabel} htmlFor="bulk-text">
                      Daftar Jadwal (1 baris = 1 agenda)
                    </label>
                    <Button type="button" size="sm" variant="secondary" onClick={fillMonthlyClosingTemplate}>
                      + Isi Tutup Buku Akhir Bulan {bulkYear}
                    </Button>
                  </div>
                  <textarea
                    id="bulk-text"
                    className={styles.textareaControl}
                    style={{ minHeight: 190, fontFamily: "monospace", fontSize: "0.8rem" }}
                    placeholder={[
                      `${bulkYear}-01-01 | Tahun Baru ${bulkYear} | holiday`,
                      `${bulkYear}-03-10..${bulkYear}-03-11 | Libur Panjang | holiday`,
                      `${bulkYear}-06-30 | Semester Financial Report Closing | closing`,
                    ].join("\n")}
                    value={bulkText}
                    onChange={(e) => setBulkText(e.target.value)}
                    required={bulkTab === "text"}
                  />
                  <p className={styles.sourceNote}>
                    Format: <code>YYYY-MM-DD | Judul | kategori</code> (untuk rentang hari: <code>YYYY-MM-DD..YYYY-MM-DD</code>).
                    Kategori: <code>holiday</code>, <code>closing</code>, <code>operational</code>, <code>reminder</code>.
                    Duplikat pada tanggal &amp; judul yang sama otomatis dilewati.
                  </p>
                </div>
              )}
            </div>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" type="button" onClick={() => setBulkModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={bulkSaving}>
              {bulkTab === "weeks" ? `Simpan 12 Periode ${bulkYear}` : `Simpan Kalender ${bulkYear}`}
            </Button>
          </Modal.Footer>
        </form>
      </Modal>

      {/* Modal Generate Jadwal Penerimaan Invoice */}
      <Modal
        isOpen={invoiceModalOpen}
        onClose={() => setInvoiceModalOpen(false)}
        size="xl"
        closeOnBackdrop
      >
        <form onSubmit={handleSaveInvoiceSchedule}>
          <Modal.Header
            title="Generate Jadwal Penerimaan Invoice"
            subtitle="Atur tahap pembayaran per bulan, hari penerimaan mingguan, dan titik awal. Bisa digenerate ulang mulai tengah tahun dengan pola berbeda."
            onClose={() => setInvoiceModalOpen(false)}
          />
          <Modal.Body>
            <div className={styles.formGrid}>
              <div className={styles.invoiceConfigGrid}>
                {/* Konfigurasi Tahap Pembayaran per Bulan */}
                <div className={styles.invoiceConfigCard}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                    <span className={styles.formLabel}>Tahap Pembayaran / Bulan</span>
                    <Button type="button" size="sm" variant="secondary" onClick={addInvoiceStage}>
                      <Plus size={13} /> Tambah Tahap
                    </Button>
                  </div>
                  <div className={styles.stageList}>
                    {invoiceStages.map((stage, idx) => (
                      <div key={stage.id} className={styles.stageRow}>
                        <span className={styles.stageBadge}>Tahap {toRoman(idx + 1)}</span>
                        <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>Patokan tgl:</span>
                        <input
                          type="number"
                          min={1}
                          max={31}
                          className={styles.weekMiniDate}
                          style={{ width: 68 }}
                          value={stage.targetDay}
                          onChange={(e) => updateInvoiceStageDay(stage.id, Number(e.target.value))}
                        />
                        {invoiceStages.length > 1 && (
                          <button
                            type="button"
                            className={styles.receiptPillRemove}
                            onClick={() => removeInvoiceStage(stage.id)}
                            title="Hapus tahap"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <p className={styles.sourceNote}>
                    Jumlah periode per bulan otomatis mengikuti jumlah tahap ({invoiceStages.length} tahap).
                  </p>
                </div>

                {/* Konfigurasi Hari Kerja & Hari Penerimaan */}
                <div className={styles.invoiceConfigCard}>
                  <span className={styles.formLabel}>Hari Kerja (acuan tanggal bayar)</span>
                  <div className={styles.dayToggleRow}>
                    {INVOICE_WEEKDAY_OPTIONS.map((opt) => {
                      const active = invoiceWorkingDays.includes(opt.day);
                      return (
                        <button
                          key={`work-${opt.day}`}
                          type="button"
                          className={`${styles.dayToggleChip} ${active ? styles.dayToggleChipActive : ""}`}
                          onClick={() => toggleInvoiceWorkingDay(opt.day)}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <span className={styles.formLabel} style={{ marginTop: 4 }}>Hari Penerimaan per Minggu</span>
                  <div className={styles.dayToggleRow}>
                    {INVOICE_WEEKDAY_OPTIONS.map((opt) => {
                      const active = invoiceDays.includes(opt.day);
                      return (
                        <button
                          key={opt.day}
                          type="button"
                          className={`${styles.dayToggleChip} ${active ? styles.dayToggleChipActive : ""}`}
                          onClick={() => toggleInvoiceDay(opt.day)}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className={styles.formRow2}>
                    <div className={styles.formField}>
                      <label className={styles.formLabel} htmlFor="inv-per-period">
                        Penerimaan / Periode
                      </label>
                      <input
                        id="inv-per-period"
                        type="number"
                        min={1}
                        max={20}
                        className={styles.inputControl}
                        value={invoicePerPeriod}
                        onChange={(e) => setInvoicePerPeriod(Number(e.target.value))}
                      />
                    </div>
                    <div className={styles.formField}>
                      <label className={styles.formLabel} htmlFor="inv-period-count">
                        Jumlah Periode
                      </label>
                      <input
                        id="inv-period-count"
                        type="number"
                        min={1}
                        max={60}
                        className={styles.inputControl}
                        value={invoicePeriodCount}
                        onChange={(e) => setInvoicePeriodCount(Number(e.target.value))}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Titik Awal & Rentang Generate */}
              <div className={styles.invoiceConfigCard}>
                <span className={styles.formLabel}>Rentang &amp; Titik Awal Generate (Bisa Beda Pola per Rentang)</span>
                <div className={styles.formRow2}>
                  <div className={styles.formField}>
                    <label className={styles.formLabel} htmlFor="inv-start-date">Tanggal Mulai Generate</label>
                    <input
                      id="inv-start-date"
                      type="date"
                      className={styles.inputControl}
                      value={invoiceStartDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setInvoiceStartDate(val);
                        if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                          const y = Number(val.slice(0, 4));
                          void fetchHolidaysForYears(y).then(setInvoiceHolidaySet);
                        }
                      }}
                    />
                  </div>
                  <div className={styles.formField}>
                    <label className={styles.formLabel} htmlFor="inv-end-date">Tanggal Akhir Generate</label>
                    <input
                      id="inv-end-date"
                      type="date"
                      min={invoiceStartDate}
                      className={styles.inputControl}
                      value={invoiceEndDate}
                      onChange={(e) => setInvoiceEndDate(e.target.value)}
                    />
                  </div>
                </div>
                <div className={styles.formRow3}>
                  <div className={styles.formField}>
                    <label className={styles.formLabel} htmlFor="inv-start-month">Untuk Pembayaran Bulan</label>
                    <select
                      id="inv-start-month"
                      className={styles.selectControl}
                      value={invoiceStartMonth}
                      onChange={(e) => setInvoiceStartMonth(Number(e.target.value))}
                    >
                      {MONTH_NAMES.map((m, idx) => (
                        <option key={m} value={idx}>{m}</option>
                      ))}
                    </select>
                  </div>
                  <div className={styles.formField}>
                    <label className={styles.formLabel} htmlFor="inv-start-year">Tahun</label>
                    <input
                      id="inv-start-year"
                      type="number"
                      min={2024}
                      max={2100}
                      className={styles.inputControl}
                      value={invoiceStartYear}
                      onChange={(e) => setInvoiceStartYear(Number(e.target.value))}
                    />
                  </div>
                  <div className={styles.formField}>
                    <label className={styles.formLabel} htmlFor="inv-start-stage">Mulai Tahap</label>
                    <select
                      id="inv-start-stage"
                      className={styles.selectControl}
                      value={invoiceStartStage}
                      onChange={(e) => setInvoiceStartStage(Number(e.target.value))}
                    >
                      {invoiceStages.map((s, idx) => (
                        <option key={s.id} value={idx + 1}>
                          {toRoman(idx + 1)} (tgl {s.targetDay})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      checked={invoiceSkipHolidays}
                      onChange={(e) => setInvoiceSkipHolidays(e.target.checked)}
                    />
                    Lewati hari Libur Nasional (otomatis geser)
                  </label>
                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      checked={invoiceReplaceExisting}
                      onChange={(e) => setInvoiceReplaceExisting(e.target.checked)}
                    />
                    Ganti jadwal invoice lama ({invoiceStartDate}{invoiceEndDate ? ` s/d ${invoiceEndDate}` : " ke depan"})
                  </label>
                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      checked={invoiceReminderEnabled}
                      onChange={(e) => setInvoiceReminderEnabled(e.target.checked)}
                    />
                    Aktifkan push reminder
                  </label>
                </div>
                {invoiceReminderEnabled && (
                  <div className={styles.formRow2}>
                    <div className={styles.formField}>
                      <label className={styles.formLabel} htmlFor="inv-hday">Kapan Diingatkan</label>
                      <select
                        id="inv-hday"
                        className={styles.selectControl}
                        value={invoiceReminderDays}
                        onChange={(e) => setInvoiceReminderDays(Number(e.target.value))}
                      >
                        {H_DAY_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className={styles.formField}>
                      <label className={styles.formLabel} htmlFor="inv-time">Jam Pengingat</label>
                      <input
                        id="inv-time"
                        type="time"
                        className={styles.inputControl}
                        value={invoiceReminderTime}
                        onChange={(e) => setInvoiceReminderTime(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Toolbar Preview & Reset */}
              <div className={styles.invoicePreviewToolbar}>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => recomputeInvoiceDrafts()}
                  >
                    <RotateCcw size={14} /> Hitung Ulang Preview
                  </Button>
                  <span className={styles.sourceNote}>
                    Preview: <strong>{invoiceDrafts.length} periode</strong> ·{" "}
                    {invoiceDrafts.reduce((sum, r) => sum + r.receiptDates.length, 0)} hari penerimaan
                  </span>
                </div>
                <div className={styles.invoiceResetBar}>
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    loading={invoiceResetting}
                    onClick={() => void handleResetInvoiceSchedule("from_date")}
                  >
                    <Trash2 size={13} /> Reset {invoiceEndDate ? `${invoiceStartDate} s/d ${invoiceEndDate}` : `Mulai ${invoiceStartDate}`}
                  </Button>
                  {invoiceEventStats.total > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={invoiceResetting}
                      onClick={() => void handleResetInvoiceSchedule("year")}
                    >
                      Reset Tahun {year} ({invoiceEventStats.periods} periode)
                    </Button>
                  )}
                </div>
              </div>

              {/* Tabel Preview Editable */}
              <div className={styles.weekTableWrap} style={{ maxHeight: 320 }}>
                <table className={styles.weekTable}>
                  <thead>
                    <tr>
                      <th>Periode</th>
                      <th>Hari Penerimaan (bisa edit / extend)</th>
                      <th>Pembayaran (Tentatif)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoiceDrafts.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <input
                            type="text"
                            className={styles.invoiceNameInput}
                            value={row.periodName}
                            onChange={(e) => updateDraftField(row.id, { periodName: e.target.value })}
                          />
                        </td>
                        <td>
                          <div className={styles.receiptPillList}>
                            {row.receiptDates.map((d, dIdx) => (
                              <span key={`${row.id}-${dIdx}`} className={styles.receiptPill}>
                                <input
                                  type="date"
                                  className={styles.receiptPillInput}
                                  value={d}
                                  onChange={(e) => updateDraftReceiptDate(row.id, dIdx, e.target.value)}
                                />
                                {row.receiptDates.length > 1 && (
                                  <button
                                    type="button"
                                    className={styles.receiptPillRemove}
                                    onClick={() => removeDraftReceiptDate(row.id, dIdx)}
                                    title="Hapus tanggal ini"
                                  >
                                    ×
                                  </button>
                                )}
                              </span>
                            ))}
                            <button
                              type="button"
                              className={styles.addReceiptBtn}
                              onClick={() => extendDraftReceiptDate(row.id)}
                              title="Tambah (extend) 1 hari penerimaan"
                            >
                              + Hari
                            </button>
                          </div>
                        </td>
                        <td>
                          <input
                            type="date"
                            className={styles.weekMiniDate}
                            value={row.paymentDate}
                            onChange={(e) => updateDraftField(row.id, { paymentDate: e.target.value })}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className={styles.sourceNote}>
                Di kalender, hanya <strong>1 periode aktif</strong> yang diberi warna highlight hijau;
                periode non-aktif tetap bersih dan infonya tampil saat <strong>hover</strong>.
                Setiap tanggal tetap bisa diedit atau digeser manual langsung dari kalender kapan saja.
              </p>
            </div>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" type="button" onClick={() => setInvoiceModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={invoiceSaving}>
              Simpan {invoiceDrafts.length} Periode Invoice
            </Button>
          </Modal.Footer>
        </form>
      </Modal>
    </div>
  );
}
