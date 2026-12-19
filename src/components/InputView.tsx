import {
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  type AppData,
  KELAS,
  type Participant,
  type PaymentMethod,
  QUICK_AMOUNTS,
} from '../types';
import {
  formatDate,
  formatRupiah,
  formatRupiahShort,
  getSisa,
  getStatus,
  getStatusColorClass,
  getTotal,
  getWeekDate,
} from '../utils/savings';

type WeekFilter = 'semua' | 'sudah' | 'belum' | 'cash' | 'transfer';

interface InputViewProps {
  data: AppData;
  selectedWeek: number;
  onSelectWeek: (week: number) => void;
  onSetPayment: (participantId: string, week: number, amount: number) => void;
  onSetPaymentMethod: (participantId: string, week: number, method: PaymentMethod) => void;
  onSetPaymentNote: (participantId: string, week: number, note: string) => void;
  onUploadProof: (participantId: string, week: number, file: File) => Promise<void>;
  onViewProof: (participant: Participant, week: number) => void;
  onDeleteProof: (participantId: string, week: number) => void;
  onOpenParticipant: (participant: Participant) => void;
}

export function InputView({
  data,
  selectedWeek,
  onSelectWeek,
  onSetPayment,
  onSetPaymentMethod,
  onSetPaymentNote,
  onUploadProof,
  onViewProof,
  onDeleteProof,
  onOpenParticipant,
}: InputViewProps) {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [weekFilter, setWeekFilter] = useState<WeekFilter>('semua');
  const [activeRowId, setActiveRowId] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadRef = useRef<{ participantId: string; week: number } | null>(null);

  const weekKey = String(selectedWeek);

  const weekStats = useMemo(() => {
    let totalAmount = 0;
    let paidCount = 0;
    let cashAmount = 0;
    let transferAmount = 0;
    for (const p of data.people) {
      const amt = Number(p.pay[weekKey]) || 0;
      if (amt > 0) {
        totalAmount += amt;
        paidCount += 1;
        const method = p.payMeta?.[weekKey]?.method;
        if (method === 'cash') cashAmount += amt;
        else if (method === 'transfer') transferAmount += amt;
      }
    }
    return { totalAmount, paidCount, cashAmount, transferAmount };
  }, [data.people, weekKey]);

  const filteredPeople = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.people.filter((p) => {
      if (classFilter !== 'Semua' && p.cls !== classFilter) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      const paidThisWeek = (Number(p.pay[weekKey]) || 0) > 0;
      const method = p.payMeta?.[weekKey]?.method;
      if (weekFilter === 'sudah' && !paidThisWeek) return false;
      if (weekFilter === 'belum' && paidThisWeek) return false;
      if (weekFilter === 'cash' && (!paidThisWeek || method !== 'cash')) return false;
      if (weekFilter === 'transfer' && (!paidThisWeek || method !== 'transfer')) return false;
      return true;
    });
  }, [data.people, classFilter, search, weekFilter, weekKey]);

  const triggerUpload = (participantId: string, week: number) => {
    pendingUploadRef.current = { participantId, week };
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const target = pendingUploadRef.current;
    pendingUploadRef.current = null;
    if (!file || !target) return;
    const key = `${target.participantId}__${target.week}`;
    setUploadingKey(key);
    try {
      await onUploadProof(target.participantId, target.week, file);
    } finally {
      setUploadingKey(null);
    }
  };

  const canPrev = selectedWeek > 0;
  const canNext = selectedWeek < data.weeks - 1;

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Control Toolbar Surface */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-end">
          {/* Week Switcher */}
          <div>
            <label htmlFor="week-select" className="mb-1.5 block text-xs font-medium text-slate-600">
              Tanggal setoran (Minggu)
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!canPrev}
                onClick={() => onSelectWeek(selectedWeek - 1)}
                aria-label="Minggu sebelumnya"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <select
                id="week-select"
                value={selectedWeek}
                onChange={(e) => onSelectWeek(Number(e.target.value))}
                className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 transition-colors focus:border-[#0F6E56] focus:outline-none focus:ring-2 focus:ring-[#0F6E56]/15"
              >
                {Array.from({ length: data.weeks }, (_, i) => (
                  <option key={i} value={i}>
                    Minggu ke-{i + 1} · {formatDate(getWeekDate(data.start, i), true)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!canNext}
                onClick={() => onSelectWeek(selectedWeek + 1)}
                aria-label="Minggu berikutnya"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Search */}
          <div>
            <label htmlFor="input-search" className="mb-1.5 block text-xs font-medium text-slate-600">
              Cari peserta
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="input-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Ketik nama peserta..."
                className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-900 transition-colors focus:border-[#0F6E56] focus:outline-none focus:ring-2 focus:ring-[#0F6E56]/15"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Filters + Week Summary */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex items-center gap-0.5 overflow-x-auto rounded-lg bg-slate-100 p-0.5"
              role="group"
              aria-label="Filter kelas"
            >
              {['Semua', ...KELAS].map((k) => {
                const active = classFilter === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setClassFilter(k)}
                    className={`min-h-[34px] whitespace-nowrap shrink-0 rounded-md px-3 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {k}
                  </button>
                );
              })}
            </div>

            <select
              aria-label="Filter status dan metode minggu ini"
              value={weekFilter}
              onChange={(e) => setWeekFilter(e.target.value as WeekFilter)}
              className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-[#0F6E56] focus:outline-none focus:ring-2 focus:ring-[#0F6E56]/15"
            >
              <option value="semua">Semua status</option>
              <option value="sudah">Sudah setor</option>
              <option value="belum">Belum setor</option>
              <option value="cash">Metode: Cash</option>
              <option value="transfer">Metode: Transfer</option>
            </select>
          </div>

          <div className="text-xs text-slate-600 tabular-nums lg:text-right">
            <span>Setoran minggu ini: </span>
            <strong className="font-mono font-semibold text-slate-900">
              {formatRupiah(weekStats.totalAmount)}
            </strong>
            <span className="mx-1.5 text-slate-300" aria-hidden="true">
              ·
            </span>
            <span>{weekStats.paidCount} orang</span>
            {(weekStats.cashAmount > 0 || weekStats.transferAmount > 0) && (
              <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                Cash {formatRupiahShort(weekStats.cashAmount)} · Transfer{' '}
                {formatRupiahShort(weekStats.transferAmount)}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Participant Entry List */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filteredPeople.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-800">Tidak ada peserta yang cocok.</p>
            <p className="mt-1 text-xs text-slate-500">
              Coba ubah kata kunci pencarian atau reset filter yang aktif.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setClassFilter('Semua');
                setWeekFilter('semua');
              }}
              className="mt-4 min-h-[38px] whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {/* Desktop column guide */}
            <div className="hidden grid-cols-[minmax(0,1fr)_180px_180px] items-center gap-4 bg-slate-50/70 px-4 py-2.5 text-xs font-medium text-slate-500 md:grid">
              <span>Nama peserta</span>
              <span className="text-right">Ringkasan tabungan</span>
              <span className="text-right">Setoran mgg {selectedWeek + 1} (Rp)</span>
            </div>

            {filteredPeople.map((p) => {
              const value = p.pay[weekKey] || '';
              const hasValue = Number(value) > 0;
              const meta = p.payMeta?.[weekKey];
              const method = meta?.method;
              const hasProof = Boolean(meta?.proofName);
              const isUploading = uploadingKey === `${p.id}__${selectedWeek}`;
              const isOpen = activeRowId === p.id;
              const total = getTotal(p);
              const sisa = getSisa(p);
              const status = getStatus(p);

              return (
                <div
                  key={p.id}
                  className={`px-4 py-3 transition-colors ${
                    isOpen ? 'bg-[#EBF5F2]/35' : 'hover:bg-slate-50/60'
                  }`}
                >
                  <div className="grid grid-cols-[minmax(0,1fr)_122px] items-center gap-3 md:grid-cols-[minmax(0,1fr)_180px_180px] md:gap-4">
                    {/* Name + clean unboxed metadata */}
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenParticipant(p)}
                          className="truncate text-left text-sm font-semibold text-slate-900 transition-colors hover:text-[#0F6E56] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56]"
                        >
                          {p.name}
                        </button>
                        <span className="shrink-0 text-xs text-slate-400">{p.cls}</span>
                      </div>

                      {/* Quiet inline method & proof status when paid */}
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-mono tabular-nums md:hidden">
                          {formatRupiah(total)}
                        </span>
                        <span className="text-slate-300 md:hidden" aria-hidden="true">
                          ·
                        </span>
                        <span className={`font-medium md:hidden ${getStatusColorClass(status)}`}>
                          {status}
                        </span>
                        {hasValue && method && (
                          <>
                            <span className="text-slate-300 md:hidden" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-medium text-slate-700">
                              {method === 'transfer' ? 'Transfer' : 'Cash'}
                            </span>
                            {method === 'transfer' && (
                              <>
                                <span className="text-slate-300" aria-hidden="true">
                                  ·
                                </span>
                                {hasProof ? (
                                  <button
                                    type="button"
                                    onClick={() => onViewProof(p, selectedWeek)}
                                    className="font-medium text-[#0F6E56] underline-offset-2 hover:underline"
                                  >
                                    Lihat bukti
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => triggerUpload(p.id, selectedWeek)}
                                    className="text-amber-700 underline-offset-2 hover:underline"
                                  >
                                    Upload bukti
                                  </button>
                                )}
                              </>
                            )}
                          </>
                        )}
                        {hasValue && !method && (
                          <button
                            type="button"
                            onClick={() => setActiveRowId(p.id)}
                            className="hidden text-slate-400 underline-offset-2 hover:text-[#0F6E56] hover:underline md:inline"
                          >
                            Pilih metode (Cash / Transfer)
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Desktop summary column */}
                    <div className="hidden text-right md:block">
                      <div className="font-mono text-xs font-medium tabular-nums text-slate-900">
                        {formatRupiah(total)}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        <span className={getStatusColorClass(status)}>{status}</span>
                        {sisa > 0 && (
                          <>
                            <span className="mx-1 text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span>sisa {formatRupiah(sisa)}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Numeric input */}
                    <div className="flex justify-end">
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={5000}
                        placeholder="0"
                        aria-label={`Setoran ${p.name} minggu ${selectedWeek + 1}`}
                        value={value}
                        onFocus={() => setActiveRowId(p.id)}
                        onChange={(e) =>
                          onSetPayment(p.id, selectedWeek, Number(e.target.value) || 0)
                        }
                        className={`min-h-[44px] w-full rounded-lg border px-3 text-right font-mono text-sm tabular-nums transition-colors focus:border-[#0F6E56] focus:outline-none focus:ring-2 focus:ring-[#0F6E56]/15 md:min-h-[40px] md:max-w-[160px] ${
                          hasValue
                            ? 'border-[#0F6E56]/40 bg-[#EBF5F2]/50 font-semibold text-slate-900'
                            : 'border-slate-200 bg-white text-slate-800'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Quick-amount + Payment Method + Proof Bar */}
                  {isOpen && (
                    <div className="mt-2.5 space-y-2.5 border-t border-slate-200/70 pt-2.5">
                      {/* Quick Amounts */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {QUICK_AMOUNTS.map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => onSetPayment(p.id, selectedWeek, amt)}
                            className={`min-h-[36px] whitespace-nowrap shrink-0 rounded-lg px-2.5 text-xs font-medium tabular-nums transition-colors ${
                              Number(value) === amt
                                ? 'bg-[#0F6E56] text-white'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {amt / 1000}rb
                          </button>
                        ))}
                        {hasValue && (
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => onSetPayment(p.id, selectedWeek, 0)}
                            className="min-h-[36px] whitespace-nowrap shrink-0 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
                          >
                            Hapus
                          </button>
                        )}
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => setActiveRowId(null)}
                          className="ml-auto min-h-[36px] whitespace-nowrap shrink-0 rounded-lg px-2.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-800"
                        >
                          Tutup
                        </button>
                      </div>

                      {/* Payment method & Transfer proof attachment */}
                      <div className="flex flex-col gap-2.5 rounded-lg border border-slate-200/80 bg-white p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                        <div className="flex items-center gap-2.5">
                          <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                            Metode
                          </span>
                          <div
                            className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5"
                            role="group"
                            aria-label={`Metode pembayaran ${p.name}`}
                          >
                            <button
                              type="button"
                              onClick={() => onSetPaymentMethod(p.id, selectedWeek, 'cash')}
                              className={`min-h-[34px] whitespace-nowrap shrink-0 rounded-md px-3 text-xs font-medium transition-colors ${
                                method === 'cash'
                                  ? 'bg-white text-slate-900 shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Cash
                            </button>
                            <button
                              type="button"
                              onClick={() => onSetPaymentMethod(p.id, selectedWeek, 'transfer')}
                              className={`min-h-[34px] whitespace-nowrap shrink-0 rounded-md px-3 text-xs font-medium transition-colors ${
                                method === 'transfer'
                                  ? 'bg-white text-[#0F6E56] shadow-xs'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              Transfer
                            </button>
                          </div>
                        </div>

                        {method === 'transfer' && (
                          <div className="flex flex-wrap items-center gap-2">
                            {hasProof ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onViewProof(p, selectedWeek)}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#EBF5F2] px-3 text-xs font-medium text-[#0F6E56] transition-colors hover:bg-[#d8ede6]"
                                >
                                  <ImageIcon className="h-3.5 w-3.5" />
                                  Lihat Bukti
                                </button>
                                <button
                                  type="button"
                                  disabled={isUploading}
                                  onClick={() => triggerUpload(p.id, selectedWeek)}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
                                >
                                  <Upload className="h-3.5 w-3.5" />
                                  {isUploading ? 'Mengunggah...' : 'Ganti'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteProof(p.id, selectedWeek)}
                                  aria-label="Hapus bukti transfer"
                                  className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-red-200 bg-white px-2.5 text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={isUploading}
                                onClick={() => triggerUpload(p.id, selectedWeek)}
                                className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F6E56] px-3 text-xs font-medium text-white transition-colors hover:bg-[#0B5643] disabled:opacity-50"
                              >
                                <Upload className="h-3.5 w-3.5" />
                                {isUploading ? 'Memproses...' : 'Upload Bukti Transfer'}
                              </button>
                            )}
                          </div>
                        )}

                        {method === 'transfer' && (
                          <input
                            type="text"
                            value={meta?.note || ''}
                            onChange={(e) =>
                              onSetPaymentNote(p.id, selectedWeek, e.target.value)
                            }
                            placeholder="Catatan transfer (opsional, mis. BCA a.n. Mama Mikhael)"
                            aria-label="Catatan transfer"
                            className="min-h-[36px] w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 text-xs text-slate-800 transition-colors focus:border-[#0F6E56] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F6E56]/15"
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
