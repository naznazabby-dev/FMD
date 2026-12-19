import { Download, FileSpreadsheet, RotateCcw, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AppData, ConfirmState, Participant, ReceiptRecord } from '../types';
import { getAllReceipts } from '../utils/receipts';
import {
  exportToExcel,
  exportToJson,
  parseExcelParticipants,
  parseJsonBackup,
} from '../utils/savings';

interface DataViewProps {
  data: AppData;
  receiptRefreshTick: number;
  onUpdateSettings: (patch: Partial<Pick<AppData, 'biaya' | 'start' | 'weeks'>>) => void;
  onReplaceAllData: (next: AppData, receipts?: Record<string, ReceiptRecord>) => Promise<void>;
  onReplacePeople: (people: Participant[]) => void;
  onResetInitial: () => Promise<void>;
  onRequestConfirm: (dialog: ConfirmState) => void;
  onToast: (message: string) => void;
}

export function DataView({
  data,
  receiptRefreshTick,
  onUpdateSettings,
  onReplaceAllData,
  onReplacePeople,
  onResetInitial,
  onRequestConfirm,
  onToast,
}: DataViewProps) {
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const [receiptCount, setReceiptCount] = useState(0);
  const [exportingJson, setExportingJson] = useState(false);

  useEffect(() => {
    let active = true;
    getAllReceipts()
      .then((all) => {
        if (active) setReceiptCount(Object.keys(all).length);
      })
      .catch(() => {
        if (active) setReceiptCount(0);
      });
    return () => {
      active = false;
    };
  }, [data, receiptRefreshTick]);

  const handleExcelExport = () => {
    try {
      exportToExcel(data);
      onToast('File Excel berhasil diunduh.');
    } catch {
      onToast('Gagal membuat file Excel.');
    }
  };

  const handleJsonExport = async () => {
    setExportingJson(true);
    try {
      const receipts = await getAllReceipts();
      exportToJson(data, receipts);
      const n = Object.keys(receipts).length;
      onToast(
        n > 0
          ? `Backup JSON berhasil diunduh (termasuk ${n} bukti transfer).`
          : 'Backup JSON berhasil diunduh.'
      );
    } finally {
      setExportingJson(false);
    }
  };

  const handleExcelImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const buffer = reader.result;
        if (!(buffer instanceof ArrayBuffer)) throw new Error('Invalid buffer');
        const people = parseExcelParticipants(buffer, data);
        if (people.length === 0) {
          onToast('Tidak ada peserta ditemukan di file Excel tersebut.');
          return;
        }
        onRequestConfirm({
          title: 'Import data Excel?',
          message: `Ditemukan ${people.length} peserta dari "${file.name}". Data saat ini akan ditimpa dengan isi file ini.`,
          confirmLabel: 'Timpa Data',
          tone: 'primary',
          onConfirm: () => {
            onReplacePeople(people);
            onToast(`${people.length} peserta berhasil diimpor.`);
          },
        });
      } catch {
        onToast('Gagal membaca file Excel.');
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleJsonImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseJsonBackup(String(reader.result || ''));
      if (!parsed) {
        onToast('File backup JSON tidak valid.');
        return;
      }
      const proofCount = parsed.receipts ? Object.keys(parsed.receipts).length : 0;
      onRequestConfirm({
        title: 'Pulihkan backup JSON?',
        message: `Ditemukan ${parsed.data.people.length} peserta${
          proofCount > 0 ? ` dan ${proofCount} bukti transfer` : ''
        } di "${file.name}". Seluruh data saat ini akan diganti dengan backup ini.`,
        confirmLabel: 'Pulihkan Backup',
        tone: 'primary',
        onConfirm: () => {
          void onReplaceAllData(parsed.data, parsed.receipts).then(() => {
            onToast('Backup JSON berhasil dimuat.');
          });
        },
      });
    };
    reader.readAsText(file);
  };

  const handleReset = () => {
    onRequestConfirm({
      title: 'Reset ke data awal?',
      message:
        'Semua perubahan dan bukti transfer yang tersimpan akan dihapus dan dikembalikan ke daftar awal 73 peserta (15 November).',
      confirmLabel: 'Reset Data',
      tone: 'danger',
      onConfirm: () => {
        void onResetInitial().then(() => {
          onToast('Data dikembalikan ke posisi awal.');
        });
      },
    });
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Export */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-semibold text-slate-900">Export & Cadangan</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          Data setoran dan {receiptCount} bukti transfer tersimpan otomatis di browser ini. Unduh
          cadangan secara berkala agar data tetap aman.
        </p>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExcelExport}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#0F6E56] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0B5643] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export Excel (.xlsx)
          </button>

          <button
            type="button"
            disabled={exportingJson}
            onClick={handleJsonExport}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56]"
          >
            <Download className="h-4 w-4" />
            {exportingJson ? 'Menyiapkan...' : 'Backup JSON'}
          </button>
        </div>

        <p className="mt-4 text-xs text-slate-500">
          File Excel berisi sheet <strong className="font-medium text-slate-700">Detail</strong>{' '}
          (rumus otomatis) dan{' '}
          <strong className="font-medium text-slate-700">Metode & Bukti</strong>. File Backup JSON
          menyertakan seluruh gambar/PDF bukti transfer.
        </p>
      </section>

      {/* Import */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-semibold text-slate-900">Import Data</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          Unggah file Excel dengan format sheet Detail yang sama, atau file backup JSON hasil
          export aplikasi ini.
        </p>

        <div className="mt-4 space-y-3">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="text-sm font-medium text-slate-800">File Excel (.xlsx / .xls)</div>
              <div className="text-xs text-slate-500">Sheet &quot;Detail&quot; &amp; &quot;Metode &amp; Bukti&quot;</div>
            </div>
            <input
              ref={excelInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleExcelImport}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => excelInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Pilih File
            </button>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-slate-800">File Backup JSON</div>
              <div className="text-xs text-slate-500">Memulihkan peserta, metode, dan bukti transfer</div>
            </div>
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json"
              onChange={handleJsonImport}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Pilih File
            </button>
          </div>
        </div>
      </section>

      {/* Settings */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
        <h3 className="text-sm font-semibold text-slate-900">Pengaturan Program</h3>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="set-biaya" className="mb-1.5 block text-xs font-medium text-slate-600">
              Biaya default peserta baru (Rp)
            </label>
            <input
              id="set-biaya"
              type="number"
              inputMode="numeric"
              min={0}
              step={5000}
              value={data.biaya}
              onChange={(e) => {
                onUpdateSettings({ biaya: Math.max(0, Math.round(Number(e.target.value) || 0)) });
              }}
              className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 transition-colors focus:border-[#0F6E56] focus:outline-none focus:ring-2 focus:ring-[#0F6E56]/15"
            />
          </div>

          <div>
            <label htmlFor="set-start" className="mb-1.5 block text-xs font-medium text-slate-600">
              Tanggal mulai minggu ke-1
            </label>
            <input
              id="set-start"
              type="date"
              value={data.start}
              onChange={(e) => {
                if (e.target.value) onUpdateSettings({ start: e.target.value });
              }}
              className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 transition-colors focus:border-[#0F6E56] focus:outline-none focus:ring-2 focus:ring-[#0F6E56]/15"
            />
          </div>

          <div>
            <label htmlFor="set-weeks" className="mb-1.5 block text-xs font-medium text-slate-600">
              Jumlah minggu menabung
            </label>
            <input
              id="set-weeks"
              type="number"
              inputMode="numeric"
              min={1}
              max={104}
              value={data.weeks}
              onChange={(e) => {
                const w = Math.max(1, Math.min(104, Math.round(Number(e.target.value) || 45)));
                onUpdateSettings({ weeks: w });
              }}
              className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 transition-colors focus:border-[#0F6E56] focus:outline-none focus:ring-2 focus:ring-[#0F6E56]/15"
            />
          </div>
        </div>

        <div className="mt-6 flex flex-col items-start justify-between gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
          <div>
            <div className="text-sm font-medium text-slate-900">Reset ke data awal</div>
            <div className="text-xs text-slate-500">
              Mengembalikan seluruh daftar ke snapshot awal 15 November ({data.people.length}{' '}
              peserta tercatat saat ini).
            </div>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-red-200 bg-white px-4 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Data Awal
          </button>
        </div>
      </section>
    </div>
  );
}
