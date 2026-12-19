import { Image as ImageIcon, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type AppData,
  KELAS,
  type Participant,
  type ParticipantClass,
  type PaymentMeta,
  type PaymentMethod,
  SIZES,
} from '../types';
import {
  formatDate,
  formatRupiah,
  getSisa,
  getStatus,
  getStatusColorClass,
  getTotal,
  getWeekDate,
  uid,
} from '../utils/savings';

interface ParticipantSheetProps {
  open: boolean;
  participant: Participant | null;
  data: AppData;
  onClose: () => void;
  onSave: (
    participant: Participant,
    isNew: boolean,
    stagedProofs: Record<string, File>,
    deletedProofWeeks: string[]
  ) => Promise<void>;
  onDelete: (participant: Participant) => void;
  onViewProof: (participant: Participant, week: number) => void;
  onValidationError: (message: string) => void;
}

export function ParticipantSheet({
  open,
  participant,
  data,
  onClose,
  onSave,
  onDelete,
  onViewProof,
  onValidationError,
}: ParticipantSheetProps) {
  const isNew = !participant;

  const [name, setName] = useState('');
  const [cls, setCls] = useState<ParticipantClass>('Anak');
  const [size, setSize] = useState('');
  const [biaya, setBiaya] = useState(data.biaya);
  const [pay, setPay] = useState<Record<string, number>>({});
  const [payMeta, setPayMeta] = useState<Record<string, PaymentMeta>>({});
  const [stagedProofs, setStagedProofs] = useState<Record<string, File>>({});
  const [deletedProofWeeks, setDeletedProofWeeks] = useState<string[]>([]);
  const [showOnlyFilled, setShowOnlyFilled] = useState(false);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingWeekRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (participant) {
      setName(participant.name);
      setCls(participant.cls);
      setSize(participant.size);
      setBiaya(participant.biaya);
      setPay({ ...participant.pay });
      setPayMeta(
        participant.payMeta
          ? Object.fromEntries(
              Object.entries(participant.payMeta).map(([k, v]) => [k, { ...v }])
            )
          : {}
      );
      setStagedProofs({});
      setDeletedProofWeeks([]);
      setShowOnlyFilled(false);
    } else {
      setName('');
      setCls('Anak');
      setSize('');
      setBiaya(data.biaya);
      setPay({});
      setPayMeta({});
      setStagedProofs({});
      setDeletedProofWeeks([]);
      setShowOnlyFilled(false);
    }
  }, [open, participant, data.biaya]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const draftParticipant = useMemo<Participant>(
    () => ({
      id: participant?.id || 'draft',
      name,
      cls,
      size,
      biaya: Math.max(0, Math.round(biaya || 0)),
      pay,
      payMeta,
    }),
    [participant?.id, name, cls, size, biaya, pay, payMeta]
  );

  const total = getTotal(draftParticipant);
  const sisa = getSisa(draftParticipant);
  const status = getStatus(draftParticipant);

  const weekIndices = useMemo(() => {
    const all = Array.from({ length: data.weeks }, (_, i) => i);
    if (!showOnlyFilled) return all;
    return all.filter((i) => (pay[String(i)] || 0) > 0);
  }, [data.weeks, showOnlyFilled, pay]);

  const filledCount = useMemo(
    () => Object.values(pay).filter((v) => v > 0).length,
    [pay]
  );

  if (!open) return null;

  const handleWeekChange = (weekIdx: number, raw: string) => {
    const key = String(weekIdx);
    const val = Math.max(0, Math.round(Number(raw) || 0));
    setPay((prev) => {
      const next = { ...prev };
      if (val > 0) next[key] = val;
      else delete next[key];
      return next;
    });
  };

  const handleMethodChange = (weekKey: string, method: PaymentMethod) => {
    setPayMeta((prev) => ({
      ...prev,
      [weekKey]: { ...prev[weekKey], method },
    }));
  };

  const handleNoteChange = (weekKey: string, note: string) => {
    setPayMeta((prev) => ({
      ...prev,
      [weekKey]: { ...prev[weekKey], note },
    }));
  };

  const triggerProofUpload = (weekKey: string) => {
    pendingWeekRef.current = weekKey;
    fileInputRef.current?.click();
  };

  const handleProofPicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const wk = pendingWeekRef.current;
    pendingWeekRef.current = null;
    if (!file || !wk) return;

    if (file.type !== 'application/pdf' && !file.type.startsWith('image/')) {
      onValidationError('Pilih file gambar (JPG, PNG, WebP) atau PDF.');
      return;
    }

    setStagedProofs((prev) => ({ ...prev, [wk]: file }));
    setDeletedProofWeeks((prev) => prev.filter((k) => k !== wk));
    setPayMeta((prev) => ({
      ...prev,
      [wk]: {
        ...prev[wk],
        method: 'transfer',
        proofName: file.name,
        proofMime: file.type,
      },
    }));
  };

  const handleRemoveProof = (weekKey: string) => {
    setStagedProofs((prev) => {
      const next = { ...prev };
      delete next[weekKey];
      return next;
    });
    setDeletedProofWeeks((prev) => (prev.includes(weekKey) ? prev : [...prev, weekKey]));
    setPayMeta((prev) => {
      const current = prev[weekKey];
      if (!current) return prev;
      const { proofName: _pn, proofMime: _pm, proofAt: _pa, ...rest } = current;
      return { ...prev, [weekKey]: rest };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      onValidationError('Nama peserta wajib diisi.');
      return;
    }
    const cleanPay: Record<string, number> = {};
    const cleanMeta: Record<string, PaymentMeta> = {};
    for (const [k, v] of Object.entries(pay)) {
      const amount = Math.round(Number(v) || 0);
      if (amount > 0) {
        cleanPay[k] = amount;
        if (payMeta[k] && Object.keys(payMeta[k]).length > 0) {
          cleanMeta[k] = payMeta[k];
        }
      }
    }

    setSaving(true);
    try {
      await onSave(
        {
          id: participant?.id || uid(),
          name: trimmed,
          cls,
          size,
          biaya: Math.max(0, Math.round(biaya || 0)),
          pay: cleanPay,
          ...(Object.keys(cleanMeta).length > 0 ? { payMeta: cleanMeta } : {}),
        },
        isNew,
        stagedProofs,
        deletedProofWeeks
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/45 backdrop-blur-[2px] lg:items-stretch lg:justify-end animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="participant-sheet-title"
      onClick={onClose}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,application/pdf"
        onChange={handleProofPicked}
        className="hidden"
      />

      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full flex-col rounded-t-3xl bg-white shadow-2xl lg:h-full lg:max-h-none lg:max-w-lg lg:rounded-none lg:rounded-l-2xl animate-sheet-up"
      >
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 lg:hidden">
          <div className="h-1 w-10 rounded-full bg-slate-200" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2
              id="participant-sheet-title"
              className="truncate text-lg font-semibold text-slate-900"
            >
              {isNew ? 'Peserta Baru' : participant.name}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {isNew
                ? 'Tambahkan data peserta dan setoran awal.'
                : `${filledCount} minggu tercatat · ${status}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {/* Summary readout */}
          <div className="mb-5 grid grid-cols-3 gap-3 border-b border-slate-100 pb-4">
            <div>
              <div className="text-xs text-slate-500">Terkumpul</div>
              <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-slate-900">
                {formatRupiah(total)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">
                {sisa < 0 ? 'Kelebihan' : 'Sisa'}
              </div>
              <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-slate-900">
                {formatRupiah(Math.abs(sisa))}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Status</div>
              <div className={`mt-1 text-sm font-semibold ${getStatusColorClass(status)}`}>
                {status}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="p-name" className="mb-1.5 block text-xs font-medium text-slate-600">
                Nama lengkap
              </label>
              <input
                id="p-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Mikhael"
                className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 transition-colors focus:border-[#0F6E56] focus:outline-none focus:ring-2 focus:ring-[#0F6E56]/15"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="p-cls" className="mb-1.5 block text-xs font-medium text-slate-600">
                  Kelas
                </label>
                <select
                  id="p-cls"
                  value={cls}
                  onChange={(e) => setCls(e.target.value as ParticipantClass)}
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 transition-colors focus:border-[#0F6E56] focus:outline-none focus:ring-2 focus:ring-[#0F6E56]/15"
                >
                  {KELAS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="p-size" className="mb-1.5 block text-xs font-medium text-slate-600">
                  Size baju
                </label>
                <select
                  id="p-size"
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 transition-colors focus:border-[#0F6E56] focus:outline-none focus:ring-2 focus:ring-[#0F6E56]/15"
                >
                  <option value="">Belum diisi</option>
                  {SIZES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="p-biaya" className="mb-1.5 block text-xs font-medium text-slate-600">
                Total biaya per orang (Rp)
              </label>
              <input
                id="p-biaya"
                type="number"
                inputMode="numeric"
                min={0}
                step={5000}
                value={biaya}
                onChange={(e) => setBiaya(Number(e.target.value) || 0)}
                className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 transition-colors focus:border-[#0F6E56] focus:outline-none focus:ring-2 focus:ring-[#0F6E56]/15"
              />
            </div>

            {/* Weekly History with Cash / Transfer & Proof */}
            <div className="pt-2">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">
                  Riwayat setoran per minggu ({filledCount}/{data.weeks})
                </span>
                <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setShowOnlyFilled(false)}
                    className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      !showOnlyFilled
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowOnlyFilled(true)}
                    className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      showOnlyFilled
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Terisi ({filledCount})
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {weekIndices.length === 0 ? (
                  <div className="px-4 py-6 text-center text-sm text-slate-500">
                    Belum ada setoran yang tercatat.
                  </div>
                ) : (
                  weekIndices.map((w) => {
                    const wk = String(w);
                    const currentVal = pay[wk] || '';
                    const hasAmount = Number(currentVal) > 0;
                    const meta = payMeta[wk];
                    const method = meta?.method;
                    const isStaged = Boolean(stagedProofs[wk]);
                    const hasSavedProof =
                      !isStaged &&
                      Boolean(meta?.proofName) &&
                      !deletedProofWeeks.includes(wk);

                    return (
                      <div key={w} className="px-3 py-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 text-sm text-slate-700">
                            <span className="font-medium text-slate-900">Mgg {w + 1}</span>
                            <span className="mx-1.5 text-slate-300" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-slate-500">
                              {formatDate(getWeekDate(data.start, w), true)}
                            </span>
                          </div>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={0}
                            step={5000}
                            placeholder="0"
                            aria-label={`Setoran minggu ${w + 1}`}
                            value={currentVal}
                            onChange={(e) => handleWeekChange(w, e.target.value)}
                            className={`min-h-[38px] w-32 shrink-0 rounded-lg border px-2.5 text-right font-mono text-sm tabular-nums transition-colors focus:border-[#0F6E56] focus:outline-none focus:ring-2 focus:ring-[#0F6E56]/15 ${
                              hasAmount
                                ? 'border-[#0F6E56]/30 bg-[#EBF5F2]/40 font-medium text-slate-900'
                                : 'border-slate-200 bg-white text-slate-700'
                            }`}
                          />
                        </div>

                        {hasAmount && (
                          <div className="mt-2 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleMethodChange(wk, 'cash')}
                                  className={`min-h-[28px] whitespace-nowrap rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                                    method === 'cash'
                                      ? 'bg-white text-slate-900 shadow-xs'
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  Cash
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMethodChange(wk, 'transfer')}
                                  className={`min-h-[28px] whitespace-nowrap rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                                    method === 'transfer'
                                      ? 'bg-white text-[#0F6E56] shadow-xs'
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  Transfer
                                </button>
                              </div>

                              {method === 'transfer' && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {hasSavedProof && participant && (
                                    <button
                                      type="button"
                                      onClick={() => onViewProof(participant, w)}
                                      className="inline-flex min-h-[28px] items-center gap-1 whitespace-nowrap rounded-md bg-[#EBF5F2] px-2 text-[11px] font-medium text-[#0F6E56] hover:bg-[#d8ede6]"
                                    >
                                      <ImageIcon className="h-3 w-3" />
                                      Lihat
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => triggerProofUpload(wk)}
                                    className="inline-flex min-h-[28px] items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                  >
                                    <Upload className="h-3 w-3" />
                                    {hasSavedProof || isStaged ? 'Ganti' : 'Upload bukti'}
                                  </button>
                                  {(hasSavedProof || isStaged) && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveProof(wk)}
                                      aria-label={`Hapus bukti minggu ${w + 1}`}
                                      className="inline-flex min-h-[28px] items-center justify-center rounded-md border border-red-200 bg-white px-1.5 text-red-700 hover:bg-red-50"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            {method === 'transfer' && (
                              <div className="space-y-1.5">
                                {isStaged && (
                                  <div className="text-[11px] text-[#0F6E56]">
                                    File dipilih: {stagedProofs[wk].name} (disimpan saat klik Simpan)
                                  </div>
                                )}
                                <input
                                  type="text"
                                  value={meta?.note || ''}
                                  onChange={(e) => handleNoteChange(wk, e.target.value)}
                                  placeholder="Catatan transfer (opsional)"
                                  aria-label={`Catatan transfer minggu ${w + 1}`}
                                  className="min-h-[32px] w-full rounded-md border border-slate-200 bg-slate-50/50 px-2.5 text-xs text-slate-800 focus:border-[#0F6E56] focus:bg-white focus:outline-none"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center gap-2 border-t border-slate-200 bg-white px-5 py-3.5 pb-safe">
          {!isNew && participant && (
            <button
              type="button"
              onClick={() => onDelete(participant)}
              aria-label={`Hapus ${participant.name}`}
              className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
            >
              <Trash2 className="h-4 w-4" />
              <span className="hidden sm:inline">Hapus</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56]"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] flex-1 whitespace-nowrap rounded-lg bg-[#0F6E56] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0B5643] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56]"
          >
            {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>
      </form>
    </div>
  );
}
