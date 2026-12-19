import {
  BarChart3,
  Database,
  Download,
  PenSquare,
  Plus,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DataView } from './components/DataView';
import { InputView } from './components/InputView';
import { ParticipantSheet } from './components/ParticipantSheet';
import { ParticipantsView } from './components/ParticipantsView';
import { ReceiptViewer, type ReceiptViewerTarget } from './components/ReceiptViewer';
import { SummaryView } from './components/SummaryView';
import { DATA0 } from './data/initialData';
import type {
  AppData,
  ConfirmState,
  Participant,
  PaymentMethod,
  ReceiptRecord,
  TabId,
} from './types';
import {
  clearAllReceipts,
  deleteParticipantReceipts,
  deleteReceipt,
  makeProofKey,
  processReceiptFile,
  replaceAllReceipts,
  saveReceipt,
} from './utils/receipts';
import {
  cloneData,
  exportToExcel,
  formatDate,
  formatRupiah,
  formatRupiahShort,
  getDefaultWeek,
  getTotal,
  getWeekDate,
  loadData,
  saveData,
} from './utils/savings';

const NAV_ITEMS: { id: TabId; label: string; shortLabel: string; icon: typeof PenSquare }[] = [
  { id: 'input', label: 'Input Setoran', shortLabel: 'Input', icon: PenSquare },
  { id: 'peserta', label: 'Peserta', shortLabel: 'Peserta', icon: Users },
  { id: 'ringkasan', label: 'Ringkasan', shortLabel: 'Ringkasan', icon: BarChart3 },
  { id: 'data', label: 'Data & Backup', shortLabel: 'Data', icon: Database },
];

export default function App() {
  const [data, setData] = useState<AppData>(() => loadData());
  const [tab, setTab] = useState<TabId>('input');
  const [selectedWeek, setSelectedWeek] = useState<number>(() => {
    const initial = loadData();
    return getDefaultWeek(initial.start, initial.weeks);
  });

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingParticipant, setEditingParticipant] = useState<Participant | null>(null);
  const [receiptTarget, setReceiptTarget] = useState<ReceiptViewerTarget | null>(null);
  const [receiptRefreshTick, setReceiptRefreshTick] = useState(0);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmState | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const storageWarnedRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2800);
  }, []);

  useEffect(() => {
    const ok = saveData(data);
    if (!ok && !storageWarnedRef.current) {
      storageWarnedRef.current = true;
      showToast('Penyimpanan browser tidak aktif. Rajin export Excel/JSON ya.');
    }
  }, [data, showToast]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const summary = useMemo(() => {
    const collected = data.people.reduce((sum, p) => sum + getTotal(p), 0);
    const target = data.people.reduce((sum, p) => sum + p.biaya, 0);
    const pct = target > 0 ? Math.min(100, (collected / target) * 100) : 0;
    return { count: data.people.length, collected, target, pct };
  }, [data.people]);

  const handleSetPayment = useCallback((participantId: string, week: number, amount: number) => {
    const clean = Math.max(0, Math.round(amount || 0));
    const weekKey = String(week);
    setData((prev) => ({
      ...prev,
      people: prev.people.map((p) => {
        if (p.id !== participantId) return p;
        const nextPay = { ...p.pay };
        const nextMeta = p.payMeta ? { ...p.payMeta } : undefined;
        if (clean > 0) {
          nextPay[weekKey] = clean;
        } else {
          delete nextPay[weekKey];
          if (nextMeta?.[weekKey]) {
            delete nextMeta[weekKey];
          }
        }
        return {
          ...p,
          pay: nextPay,
          ...(nextMeta ? { payMeta: nextMeta } : {}),
        };
      }),
    }));

    if (clean === 0) {
      void deleteReceipt(makeProofKey(participantId, week)).then(() => {
        setReceiptRefreshTick((n) => n + 1);
      });
    }
  }, []);

  const handleSetPaymentMethod = useCallback(
    (participantId: string, week: number, method: PaymentMethod) => {
      const weekKey = String(week);
      setData((prev) => ({
        ...prev,
        people: prev.people.map((p) => {
          if (p.id !== participantId) return p;
          const nextMeta = { ...(p.payMeta || {}) };
          nextMeta[weekKey] = {
            ...nextMeta[weekKey],
            method,
          };
          return { ...p, payMeta: nextMeta };
        }),
      }));
    },
    []
  );

  const handleSetPaymentNote = useCallback(
    (participantId: string, week: number, note: string) => {
      const weekKey = String(week);
      setData((prev) => ({
        ...prev,
        people: prev.people.map((p) => {
          if (p.id !== participantId) return p;
          const nextMeta = { ...(p.payMeta || {}) };
          nextMeta[weekKey] = {
            ...nextMeta[weekKey],
            note,
          };
          return { ...p, payMeta: nextMeta };
        }),
      }));
    },
    []
  );

  const handleUploadProof = useCallback(
    async (participantId: string, week: number, file: File) => {
      try {
        const record = await processReceiptFile(file);
        const key = makeProofKey(participantId, week);
        await saveReceipt(key, record);
        const weekKey = String(week);
        setData((prev) => ({
          ...prev,
          people: prev.people.map((p) => {
            if (p.id !== participantId) return p;
            const nextMeta = { ...(p.payMeta || {}) };
            nextMeta[weekKey] = {
              ...nextMeta[weekKey],
              method: 'transfer',
              proofName: record.name,
              proofMime: record.mime,
              proofAt: record.uploadedAt,
            };
            return { ...p, payMeta: nextMeta };
          }),
        }));
        setReceiptRefreshTick((n) => n + 1);
        showToast('Bukti transfer tersimpan.');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal mengunggah bukti transfer.';
        showToast(msg);
      }
    },
    [showToast]
  );

  const handleDeleteProof = useCallback(
    (participantId: string, week: number) => {
      const weekKey = String(week);
      setConfirmDialog({
        title: 'Hapus bukti transfer?',
        message: 'File bukti transfer ini akan dihapus dari browser. Nominal setoran tetap tersimpan.',
        confirmLabel: 'Hapus Bukti',
        tone: 'danger',
        onConfirm: () => {
          void deleteReceipt(makeProofKey(participantId, week)).then(() => {
            setReceiptRefreshTick((n) => n + 1);
          });
          setData((prev) => ({
            ...prev,
            people: prev.people.map((p) => {
              if (p.id !== participantId) return p;
              const current = p.payMeta?.[weekKey];
              if (!current) return p;
              const { proofName: _pn, proofMime: _pm, proofAt: _pa, ...rest } = current;
              return {
                ...p,
                payMeta: { ...(p.payMeta || {}), [weekKey]: rest },
              };
            }),
          }));
          setReceiptTarget((cur) =>
            cur && cur.participantId === participantId && cur.weekIndex === week ? null : cur
          );
          showToast('Bukti transfer dihapus.');
        },
      });
    },
    [showToast]
  );

  const handleViewProof = useCallback(
    (participant: Participant, week: number) => {
      const weekKey = String(week);
      const latest = data.people.find((p) => p.id === participant.id) || participant;
      setReceiptTarget({
        participantId: latest.id,
        participantName: latest.name,
        weekIndex: week,
        weekDateLabel: formatDate(getWeekDate(data.start, week), true),
        amount: Number(latest.pay[weekKey]) || 0,
        proofKey: makeProofKey(latest.id, week),
        proofName: latest.payMeta?.[weekKey]?.proofName,
      });
    },
    [data.people, data.start]
  );

  const handleReplaceProofFromViewer = useCallback(
    async (target: ReceiptViewerTarget, file: File) => {
      await handleUploadProof(target.participantId, target.weekIndex, file);
    },
    [handleUploadProof]
  );

  const handleDeleteProofFromViewer = useCallback(
    (target: ReceiptViewerTarget) => {
      handleDeleteProof(target.participantId, target.weekIndex);
    },
    [handleDeleteProof]
  );

  const handleOpenNewParticipant = useCallback(() => {
    setEditingParticipant(null);
    setSheetOpen(true);
  }, []);

  const handleOpenParticipant = useCallback((participant: Participant) => {
    setEditingParticipant(participant);
    setSheetOpen(true);
  }, []);

  const handleSaveParticipant = useCallback(
    async (
      saved: Participant,
      isNew: boolean,
      stagedProofs: Record<string, File>,
      deletedProofWeeks: string[]
    ) => {
      const nextMeta = saved.payMeta ? { ...saved.payMeta } : {};

      // Remove deleted proofs from IndexedDB
      for (const wk of deletedProofWeeks) {
        await deleteReceipt(makeProofKey(saved.id, wk));
      }

      // Compress and store any newly staged proofs
      for (const [wk, file] of Object.entries(stagedProofs)) {
        if (!saved.pay[wk]) continue;
        try {
          const record = await processReceiptFile(file);
          await saveReceipt(makeProofKey(saved.id, wk), record);
          nextMeta[wk] = {
            ...nextMeta[wk],
            method: 'transfer',
            proofName: record.name,
            proofMime: record.mime,
            proofAt: record.uploadedAt,
          };
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Sebagian bukti gagal disimpan.';
          showToast(msg);
        }
      }

      const finalParticipant: Participant = {
        ...saved,
        ...(Object.keys(nextMeta).length > 0 ? { payMeta: nextMeta } : { payMeta: undefined }),
      };

      setData((prev) => ({
        ...prev,
        people: isNew
          ? [...prev.people, finalParticipant]
          : prev.people.map((p) => (p.id === finalParticipant.id ? finalParticipant : p)),
      }));
      setReceiptRefreshTick((n) => n + 1);
      setSheetOpen(false);
      showToast(isNew ? `${saved.name} ditambahkan.` : `Data ${saved.name} tersimpan.`);
    },
    [showToast]
  );

  const handleRequestDeleteParticipant = useCallback(
    (participant: Participant) => {
      setConfirmDialog({
        title: `Hapus ${participant.name}?`,
        message: 'Data peserta beserta seluruh riwayat setorannya akan dihapus dari daftar ini.',
        confirmLabel: 'Hapus',
        tone: 'danger',
        onConfirm: () => {
          void deleteParticipantReceipts(participant.id).then(() => {
            setReceiptRefreshTick((n) => n + 1);
          });
          setData((prev) => ({
            ...prev,
            people: prev.people.filter((p) => p.id !== participant.id),
          }));
          setSheetOpen(false);
          showToast(`${participant.name} dihapus.`);
        },
      });
    },
    [showToast]
  );

  const handleUpdateSettings = useCallback(
    (patch: Partial<Pick<AppData, 'biaya' | 'start' | 'weeks'>>) => {
      setData((prev) => {
        const next = { ...prev, ...patch };
        if (patch.weeks !== undefined && selectedWeek >= patch.weeks) {
          setSelectedWeek(Math.max(0, patch.weeks - 1));
        }
        return next;
      });
    },
    [selectedWeek]
  );

  const handleReplaceAllData = useCallback(
    async (next: AppData, receipts?: Record<string, ReceiptRecord>) => {
      if (receipts) {
        await replaceAllReceipts(receipts);
      } else {
        await clearAllReceipts();
      }
      setData(next);
      setSelectedWeek(getDefaultWeek(next.start, next.weeks));
      setReceiptRefreshTick((n) => n + 1);
    },
    []
  );

  const handleReplacePeople = useCallback((people: Participant[]) => {
    setData((prev) => ({ ...prev, people }));
  }, []);

  const handleResetInitial = useCallback(async () => {
    await clearAllReceipts();
    const fresh = cloneData(DATA0);
    setData(fresh);
    setSelectedWeek(getDefaultWeek(fresh.start, fresh.weeks));
    setReceiptRefreshTick((n) => n + 1);
  }, []);

  const handleQuickExport = useCallback(() => {
    try {
      exportToExcel(data);
      showToast('File Excel berhasil diunduh.');
    } catch {
      showToast('Gagal membuat file Excel.');
    }
  }, [data, showToast]);

  const activeNav = NAV_ITEMS.find((n) => n.id === tab) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-slate-900 lg:flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white">
        <div className="border-b border-slate-100 px-5 py-5">
          <div className="text-[15px] font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Family Day 2027
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Tabungan Mingguan</div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Navigasi utama">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex min-h-[42px] w-full items-center gap-3 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56] ${
                  active
                    ? 'bg-[#EBF5F2] text-[#0F6E56]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quiet live totals footer in sidebar */}
        <div className="border-t border-slate-100 px-5 py-4">
          <div className="text-xs text-slate-500">Total terkumpul</div>
          <div className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">
            {formatRupiah(summary.collected)}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-[#0F6E56]"
              style={{ width: `${summary.pct}%` }}
            />
          </div>
          <div className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {summary.count} peserta · {summary.pct.toFixed(1)}% target
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar (48px) */}
        <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm lg:hidden">
          <h1 className="truncate text-[15px] font-bold tracking-tight text-slate-900">
            Tabungan Family Day 2027
          </h1>
          <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#0F6E56]">
            {formatRupiahShort(summary.collected)}
          </span>
        </header>

        {/* Desktop Header */}
        <header className="hidden items-center justify-between gap-8 border-b border-slate-200 bg-white px-8 py-4 lg:flex">
          <h1 className="text-lg font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            {activeNav.label}
          </h1>

          <div className="flex items-center gap-6 text-xs text-slate-500 tabular-nums">
            <span>{summary.count} peserta</span>
            <span aria-hidden="true">·</span>
            <span>Periode {data.weeks} minggu</span>
            <span aria-hidden="true">·</span>
            <span>Target {formatRupiahShort(summary.target)}</span>
          </div>

          <div className="shrink-0">
            {tab === 'peserta' ? (
              <button
                type="button"
                onClick={handleOpenNewParticipant}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#0F6E56] px-4 text-xs font-medium text-white transition-colors hover:bg-[#0B5643] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56]"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Peserta
              </button>
            ) : (
              <button
                type="button"
                onClick={handleQuickExport}
                className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#0F6E56] px-4 text-xs font-medium text-white transition-colors hover:bg-[#0B5643] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56]"
              >
                <Download className="h-3.5 w-3.5" />
                Export Excel
              </button>
            )}
          </div>
        </header>

        {/* Content Viewport */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 pb-20 lg:px-8 lg:py-6 lg:pb-10">
          {tab === 'input' && (
            <InputView
              data={data}
              selectedWeek={selectedWeek}
              onSelectWeek={setSelectedWeek}
              onSetPayment={handleSetPayment}
              onSetPaymentMethod={handleSetPaymentMethod}
              onSetPaymentNote={handleSetPaymentNote}
              onUploadProof={handleUploadProof}
              onViewProof={handleViewProof}
              onDeleteProof={handleDeleteProof}
              onOpenParticipant={handleOpenParticipant}
            />
          )}

          {tab === 'peserta' && (
            <ParticipantsView
              data={data}
              onAddParticipant={handleOpenNewParticipant}
              onSelectParticipant={handleOpenParticipant}
            />
          )}

          {tab === 'ringkasan' && (
            <SummaryView
              data={data}
              onOpenParticipant={handleOpenParticipant}
              onViewProof={handleViewProof}
            />
          )}

          {tab === 'data' && (
            <DataView
              data={data}
              receiptRefreshTick={receiptRefreshTick}
              onUpdateSettings={handleUpdateSettings}
              onReplaceAllData={handleReplaceAllData}
              onReplacePeople={handleReplacePeople}
              onResetInitial={handleResetInitial}
              onRequestConfirm={setConfirmDialog}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (56px) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 grid h-14 grid-cols-4 border-t border-slate-200 bg-white/95 backdrop-blur-sm pb-safe lg:hidden"
        aria-label="Navigasi bawah"
      >
        {NAV_ITEMS.map(({ id, shortLabel, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active ? 'text-[#0F6E56]' : 'text-slate-500'
              }`}
            >
              <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.25 : 1.75} />
              <span className="whitespace-nowrap">{shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Participant Add / Edit Sheet & Drawer */}
      <ParticipantSheet
        open={sheetOpen}
        participant={editingParticipant}
        data={data}
        onClose={() => setSheetOpen(false)}
        onSave={handleSaveParticipant}
        onDelete={handleRequestDeleteParticipant}
        onViewProof={handleViewProof}
        onValidationError={showToast}
      />

      {/* Receipt Lightbox Viewer */}
      <ReceiptViewer
        target={receiptTarget}
        refreshTick={receiptRefreshTick}
        onClose={() => setReceiptTarget(null)}
        onReplaceFile={handleReplaceProofFromViewer}
        onDeleteProof={handleDeleteProofFromViewer}
      />

      {/* In-app Confirm Dialog */}
      <ConfirmDialog dialog={confirmDialog} onClose={() => setConfirmDialog(null)} />

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-lg lg:bottom-6 animate-fade-in"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
