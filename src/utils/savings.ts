import * as XLSX from 'xlsx';
import { DATA0 } from '../data/initialData';
import {
  type AppData,
  type BackupPayload,
  KELAS,
  type Participant,
  type ParticipantClass,
  type PaymentMeta,
  type PaymentMethod,
  type PaymentStatus,
  type ReceiptRecord,
  STORAGE_KEY,
} from '../types';

export function cloneData<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

export function normalizePayMeta(raw: unknown): Record<string, PaymentMeta> {
  const result: Record<string, PaymentMeta> = {};
  if (!raw || typeof raw !== 'object') return result;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const item = v as Partial<PaymentMeta>;
    const method: PaymentMethod | undefined =
      item.method === 'cash' || item.method === 'transfer' ? item.method : undefined;
    const entry: PaymentMeta = {};
    if (method) entry.method = method;
    if (typeof item.proofName === 'string' && item.proofName) entry.proofName = item.proofName;
    if (typeof item.proofMime === 'string' && item.proofMime) entry.proofMime = item.proofMime;
    if (typeof item.proofAt === 'string' && item.proofAt) entry.proofAt = item.proofAt;
    if (typeof item.note === 'string' && item.note.trim()) entry.note = item.note.trim();
    if (Object.keys(entry).length > 0) result[k] = entry;
  }
  return result;
}

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppData>;
      if (parsed && Array.isArray(parsed.people) && parsed.start && parsed.weeks) {
        return {
          start: String(parsed.start),
          weeks: Number(parsed.weeks) || 45,
          biaya: Number(parsed.biaya) || 950000,
          people: parsed.people.map((p) => ({
            id: String(p.id || uid()),
            name: String(p.name || ''),
            cls: isParticipantClass(p.cls) ? p.cls : 'Anak',
            size: String(p.size || ''),
            biaya: Number(p.biaya) || 0,
            pay: normalizePay(p.pay),
            payMeta: normalizePayMeta(p.payMeta),
          })),
        };
      }
    }
  } catch {
    // Fallback to initial snapshot if storage is unavailable or corrupted
  }
  return cloneData(DATA0);
}

export function saveData(data: AppData): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function isParticipantClass(value: unknown): value is ParticipantClass {
  return typeof value === 'string' && (KELAS as readonly string[]).includes(value);
}

export function normalizePay(pay: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  if (!pay || typeof pay !== 'object') return result;
  for (const [k, v] of Object.entries(pay as Record<string, unknown>)) {
    const amount = Math.round(Number(v) || 0);
    if (amount > 0) result[k] = amount;
  }
  return result;
}

export function formatRupiah(amount: number): string {
  return 'Rp' + Math.round(amount || 0).toLocaleString('id-ID');
}

export function formatRupiahShort(amount: number): string {
  const n = Math.round(amount || 0);
  if (n >= 1_000_000) {
    const jt = n / 1_000_000;
    return `Rp${jt % 1 === 0 ? jt.toFixed(0) : jt.toFixed(1).replace('.', ',')}jt`;
  }
  if (n >= 1_000) {
    return `Rp${Math.round(n / 1_000)}rb`;
  }
  return `Rp${n}`;
}

export function getWeekDate(startDate: string, weekIndex: number): Date {
  const d = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date('2026-05-03T00:00:00');
    fallback.setDate(fallback.getDate() + 7 * weekIndex);
    return fallback;
  }
  d.setDate(d.getDate() + 7 * weekIndex);
  return d;
}

export function formatDate(date: Date, long = false): string {
  return date.toLocaleDateString(
    'id-ID',
    long
      ? { day: 'numeric', month: 'long', year: 'numeric' }
      : { day: 'numeric', month: 'short' }
  );
}

export function formatMonthShort(date: Date): string {
  return date.toLocaleDateString('id-ID', { month: 'short', year: '2-digit' });
}

export function getDefaultWeek(startDate: string, totalWeeks: number): number {
  const start = new Date(`${startDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) return 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.floor((today.getTime() - start.getTime()) / (7 * 864e5));
  return Math.max(0, Math.min(totalWeeks - 1, diff));
}

export function getTotal(p: Participant): number {
  return Object.values(p.pay).reduce((sum, val) => sum + (Number(val) || 0), 0);
}

export function getSisa(p: Participant): number {
  return (Number(p.biaya) || 0) - getTotal(p);
}

export function getStatus(p: Participant): PaymentStatus {
  const sisa = getSisa(p);
  if (sisa === 0) return 'Lunas';
  if (sisa < 0) return 'Lebih Bayar';
  return 'Belum Lunas';
}

export function getStatusColorClass(status: PaymentStatus): string {
  if (status === 'Lunas') return 'text-emerald-700';
  if (status === 'Lebih Bayar') return 'text-[#0F6E56]';
  return 'text-amber-700';
}

export function getMethodLabel(method?: PaymentMethod): string {
  if (method === 'transfer') return 'Transfer';
  if (method === 'cash') return 'Cash';
  return 'Belum diatur';
}

export function getProgressPercent(p: Participant): number {
  const target = p.biaya || 0;
  if (target <= 0) return 0;
  return Math.min(100, (getTotal(p) / target) * 100);
}

export function getFilledWeekCount(p: Participant): number {
  return Object.values(p.pay).filter((v) => (Number(v) || 0) > 0).length;
}

export function uid(): string {
  return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
}

export function getTodayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function exportToJson(
  data: AppData,
  receipts?: Record<string, ReceiptRecord>
): void {
  const payload: BackupPayload =
    receipts && Object.keys(receipts).length > 0 ? { ...data, receipts } : data;
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  downloadBlob(blob, `backup_family_day_${getTodayISO()}.json`);
}

export function exportToExcel(data: AppData): void {
  const W = data.weeks;
  const c0 = 4;
  const cT = c0 + W;
  const col = XLSX.utils.encode_col;

  const header: (string | number)[] = ['No', 'Nama Peserta', 'Kelas', 'Size Baju'];
  for (let i = 0; i < W; i++) {
    header.push(formatDate(getWeekDate(data.start, i), true));
  }
  header.push('Total Tabungan', 'Total Biaya per Orang', 'Sisa Pembayaran', 'Keterangan');

  const rows: (string | number)[][] = [header];
  data.people.forEach((p, idx) => {
    const row: (string | number)[] = [idx + 1, p.name, p.cls, p.size || ''];
    for (let i = 0; i < W; i++) {
      row.push(p.pay[String(i)] || '');
    }
    row.push(getTotal(p), p.biaya, getSisa(p), getStatus(p));
    rows.push(row);
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  data.people.forEach((p, idx) => {
    const R = idx + 2;
    const totalVal = getTotal(p);
    const sisaVal = getSisa(p);
    const statusVal = getStatus(p);

    ws[col(cT) + R] = {
      t: 'n',
      v: totalVal,
      f: `SUM(${col(c0)}${R}:${col(cT - 1)}${R})`,
    };
    ws[col(cT + 2) + R] = {
      t: 'n',
      v: sisaVal,
      f: `${col(cT + 1)}${R}-${col(cT)}${R}`,
    };
    ws[col(cT + 3) + R] = {
      t: 's',
      v: statusVal,
      f: `IF(${col(cT + 2)}${R}=0,"Lunas",IF(${col(cT + 2)}${R}<0,"Lebih Bayar","Belum Lunas"))`,
    };
  });

  ws['!cols'] = [
    { wch: 5 },
    { wch: 24 },
    { wch: 10 },
    { wch: 12 },
    ...Array.from({ length: W }, () => ({ wch: 14 })),
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 14 },
  ];
  (ws as XLSX.WorkSheet & { '!freeze'?: { xSplit: number; ySplit: number } })['!freeze'] = {
    xSplit: 2,
    ySplit: 1,
  };

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Detail');

  // Secondary sheet documenting payment method & transfer proof status
  const methodRows: (string | number)[][] = [
    [
      'No',
      'Nama Peserta',
      'Kelas',
      'Minggu Ke',
      'Tanggal',
      'Nominal',
      'Metode Pembayaran',
      'Bukti Transfer',
      'Nama File Bukti',
      'Catatan',
    ],
  ];
  let seq = 1;
  data.people.forEach((p) => {
    for (let i = 0; i < W; i++) {
      const key = String(i);
      const amount = Number(p.pay[key]) || 0;
      if (amount <= 0) continue;
      const meta = p.payMeta?.[key];
      methodRows.push([
        seq++,
        p.name,
        p.cls,
        i + 1,
        formatDate(getWeekDate(data.start, i), true),
        amount,
        getMethodLabel(meta?.method),
        meta?.method === 'transfer' ? (meta.proofName ? 'Ada' : 'Belum ada') : '-',
        meta?.proofName || '',
        meta?.note || '',
      ]);
    }
  });
  const wsMethod = XLSX.utils.aoa_to_sheet(methodRows);
  wsMethod['!cols'] = [
    { wch: 5 },
    { wch: 24 },
    { wch: 10 },
    { wch: 10 },
    { wch: 18 },
    { wch: 14 },
    { wch: 18 },
    { wch: 14 },
    { wch: 26 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMethod, 'Metode & Bukti');

  XLSX.writeFile(wb, `Tabungan_Family_Day_2027_${getTodayISO()}.xlsx`);
}

export function parseExcelParticipants(buffer: ArrayBuffer, current: AppData): Participant[] {
  const wb = XLSX.read(buffer, { type: 'array' });
  const ws = wb.Sheets['Detail'] || wb.Sheets[wb.SheetNames[0]];
  if (!ws) return [];

  const rows = XLSX.utils.sheet_to_json<(string | number | null)[]>(ws, {
    header: 1,
    defval: null,
  });

  const people: Participant[] = [];
  let biayaCol = -1;
  (rows[0] || []).forEach((heading, colIndex) => {
    if (typeof heading === 'string' && heading.indexOf('Total Biaya') === 0) {
      biayaCol = colIndex;
    }
  });

  const weeksToRead =
    biayaCol >= 5 ? Math.max(1, biayaCol - 5) : current.weeks;

  // Optional payment method lookup from "Metode & Bukti" sheet if present
  const methodLookup = new Map<string, PaymentMeta>();
  const wsMethod = wb.Sheets['Metode & Bukti'];
  if (wsMethod) {
    const mRows = XLSX.utils.sheet_to_json<(string | number | null)[]>(wsMethod, {
      header: 1,
      defval: null,
    });
    for (let i = 1; i < mRows.length; i++) {
      const mr = mRows[i];
      if (!mr || !mr[1]) continue;
      const pName = String(mr[1]).trim().toLowerCase();
      const weekNum = Number(mr[3]);
      if (!pName || !Number.isFinite(weekNum) || weekNum < 1) continue;
      const rawMethod = String(mr[6] || '').trim().toLowerCase();
      const method: PaymentMethod | undefined =
        rawMethod === 'transfer' ? 'transfer' : rawMethod === 'cash' ? 'cash' : undefined;
      const note = String(mr[9] || '').trim();
      if (method || note) {
        methodLookup.set(`${pName}__${weekNum - 1}`, {
          ...(method ? { method } : {}),
          ...(note ? { note } : {}),
        });
      }
    }
  }

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !r[1] || typeof r[1] !== 'string') continue;
    const rawName = r[1].trim();
    if (!rawName || rawName === 'Nama Peserta') continue;

    const pay: Record<string, number> = {};
    const payMeta: Record<string, PaymentMeta> = {};
    for (let w = 0; w < weeksToRead; w++) {
      const val = Math.round(Number(r[4 + w]) || 0);
      if (val > 0) {
        pay[String(w)] = val;
        const foundMeta = methodLookup.get(`${rawName.toLowerCase()}__${w}`);
        if (foundMeta) payMeta[String(w)] = foundMeta;
      }
    }

    const rawCls = String(r[2] || '').trim();
    const cls: ParticipantClass = isParticipantClass(rawCls) ? rawCls : 'Anak';
    const rawBiaya = biayaCol >= 0 ? Number(r[biayaCol]) : 0;

    people.push({
      id: uid(),
      name: rawName,
      cls,
      size: String(r[3] || '').trim(),
      biaya: rawBiaya > 0 ? Math.round(rawBiaya) : current.biaya,
      pay,
      ...(Object.keys(payMeta).length > 0 ? { payMeta } : {}),
    });
  }

  return people;
}

export function parseJsonBackup(
  text: string
): { data: AppData; receipts?: Record<string, ReceiptRecord> } | null {
  try {
    const parsed = JSON.parse(text) as Partial<BackupPayload>;
    if (!parsed || !Array.isArray(parsed.people)) return null;
    const data: AppData = {
      start: typeof parsed.start === 'string' && parsed.start ? parsed.start : DATA0.start,
      weeks: Number(parsed.weeks) > 0 ? Math.round(Number(parsed.weeks)) : DATA0.weeks,
      biaya: Number(parsed.biaya) >= 0 ? Math.round(Number(parsed.biaya)) : DATA0.biaya,
      people: parsed.people.map((p) => ({
        id: String(p.id || uid()),
        name: String(p.name || '').trim(),
        cls: isParticipantClass(p.cls) ? p.cls : 'Anak',
        size: String(p.size || ''),
        biaya: Math.max(0, Math.round(Number(p.biaya) || 0)),
        pay: normalizePay(p.pay),
        payMeta: normalizePayMeta(p.payMeta),
      })),
    };
    const receipts =
      parsed.receipts && typeof parsed.receipts === 'object' ? parsed.receipts : undefined;
    return { data, receipts };
  } catch {
    return null;
  }
}
