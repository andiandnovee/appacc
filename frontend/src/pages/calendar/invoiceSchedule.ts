export interface InvoiceStageConfig {
  id: string;
  targetDay: number; // 1..31
}

export interface InvoicePeriodDraft {
  id: string;
  periodName: string;
  monthIndex: number; // 0..11
  year: number;
  stageIndex: number; // 1-based
  receiptDates: string[]; // YYYY-MM-DD
  paymentDate: string; // YYYY-MM-DD
}

export interface InvoiceScheduleConfig {
  startDate: string; // YYYY-MM-DD
  startMonthIndex: number; // 0..11
  startYear: number;
  startStageIndex: number; // 1-based
  periodCount: number;
  receiptDaysOfWeek: number[]; // JS getDay(): 0=Sun..6=Sat (default [2, 4] = Tue, Thu)
  receiptsPerPeriod: number;
  skipHolidays: boolean;
  stages: InvoiceStageConfig[];
}

export const INVOICE_EVENT_SOURCE = "Jadwal Penerimaan Invoice";

export const INVOICE_MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export const INVOICE_WEEKDAY_OPTIONS = [
  { day: 1, label: "Sen" },
  { day: 2, label: "Sel" },
  { day: 3, label: "Rab" },
  { day: 4, label: "Kam" },
  { day: 5, label: "Jum" },
  { day: 6, label: "Sab" },
  { day: 0, label: "Min" },
];

export function toRoman(num: number): string {
  const map: [number, string][] = [
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let n = Math.max(1, Math.floor(num));
  let result = "";
  for (const [val, sym] of map) {
    while (n >= val) {
      result += sym;
      n -= val;
    }
  }
  return result;
}

export function formatDateYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDateYmd(str: string): Date {
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/**
 * Find a tentative working-day payment date anchored on targetDay of (year, monthIndex).
 * If targetDay lands on weekend or holiday, shift forward to the next weekday non-holiday.
 */
export function resolveTentativePaymentDate(
  year: number,
  monthIndex: number,
  targetDay: number,
  holidaySet: Set<string>,
  skipHolidays: boolean,
): string {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  const clampedDay = Math.min(Math.max(1, Math.floor(targetDay || 1)), lastDay);
  const cursor = new Date(year, monthIndex, clampedDay);

  for (let guard = 0; guard < 20; guard++) {
    const dow = cursor.getDay();
    const ymd = formatDateYmd(cursor);
    const isWeekend = dow === 0 || dow === 6;
    const isHoliday = skipHolidays && holidaySet.has(ymd);
    if (!isWeekend && !isHoliday) {
      return ymd;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return formatDateYmd(cursor);
}

/**
 * Advance cursor date to collect `count` valid receipt dates.
 */
function takeNextReceiptDates(
  cursor: Date,
  count: number,
  allowedDays: Set<number>,
  holidaySet: Set<string>,
  skipHolidays: boolean,
): string[] {
  const dates: string[] = [];
  let guard = 0;
  while (dates.length < count && guard < 400) {
    const ymd = formatDateYmd(cursor);
    const isAllowed = allowedDays.has(cursor.getDay());
    const isHoliday = skipHolidays && holidaySet.has(ymd);
    if (isAllowed && !isHoliday) {
      dates.push(ymd);
    }
    cursor.setDate(cursor.getDate() + 1);
    guard++;
  }
  return dates;
}

export function generateInvoiceSchedule(
  config: InvoiceScheduleConfig,
  holidaySet: Set<string>,
): InvoicePeriodDraft[] {
  const stages = config.stages.length > 0 ? config.stages : [{ id: "stage-1", targetDay: 1 }];
  const allowedDays = new Set(
    config.receiptDaysOfWeek.length > 0 ? config.receiptDaysOfWeek : [2, 4],
  );
  const receiptsPerPeriod = Math.max(1, Math.min(20, Math.floor(config.receiptsPerPeriod || 4)));
  const periodCount = Math.max(1, Math.min(60, Math.floor(config.periodCount || stages.length * 12)));

  const cursor = parseDateYmd(config.startDate);
  let monthIdx = Math.min(11, Math.max(0, config.startMonthIndex));
  let curYear = config.startYear;
  let stageIdx = Math.min(stages.length, Math.max(1, config.startStageIndex));

  const results: InvoicePeriodDraft[] = [];

  for (let i = 0; i < periodCount; i++) {
    const stage = stages[stageIdx - 1];
    const periodName = `${toRoman(stageIdx)} ${INVOICE_MONTH_NAMES[monthIdx]} ${curYear}`;
    const receiptDates = takeNextReceiptDates(
      cursor,
      receiptsPerPeriod,
      allowedDays,
      holidaySet,
      config.skipHolidays,
    );
    const paymentDate = resolveTentativePaymentDate(
      curYear,
      monthIdx,
      stage.targetDay,
      holidaySet,
      config.skipHolidays,
    );

    results.push({
      id: `${curYear}-${monthIdx + 1}-${stageIdx}-${i}`,
      periodName,
      monthIndex: monthIdx,
      year: curYear,
      stageIndex: stageIdx,
      receiptDates,
      paymentDate,
    });

    if (stageIdx < stages.length) {
      stageIdx++;
    } else {
      stageIdx = 1;
      if (monthIdx < 11) {
        monthIdx++;
      } else {
        monthIdx = 0;
        curYear++;
      }
    }
  }

  return results;
}

export interface ParsedInvoicePeriod {
  name: string;
  receiptDates: string[];
  paymentDate: string | null;
  start: string;
  end: string;
  events: number[];
}

export function matchInvoiceEvent(title: string): { kind: "receipt" | "payment"; periodName: string } | null {
  const receiptMatch = title.match(/^Penerimaan Invoice\s+(.+)$/i);
  if (receiptMatch) {
    return { kind: "receipt", periodName: receiptMatch[1].trim() };
  }
  const paymentMatch = title.match(/^Pembayaran Invoice\s+(.+)$/i);
  if (paymentMatch) {
    return { kind: "payment", periodName: paymentMatch[1].trim() };
  }
  return null;
}
