import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { type AppData, KELAS, type Participant } from '../types';
import {
  formatDate,
  formatMonthShort,
  formatRupiah,
  formatRupiahShort,
  getSisa,
  getTotal,
  getWeekDate,
} from '../utils/savings';

interface SummaryViewProps {
  data: AppData;
  onOpenParticipant: (participant: Participant) => void;
  onViewProof: (participant: Participant, week: number) => void;
}

type PendingTab = 'belum_lunas' | 'belum_mulai';
type TransferTab = 'semua' | 'ada_bukti' | 'belum_bukti';

export function SummaryView({ data, onOpenParticipant, onViewProof }: SummaryViewProps) {
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [pendingTab, setPendingTab] = useState<PendingTab>('belum_lunas');
  const [transferTab, setTransferTab] = useState<TransferTab>('semua');

  const scoped = useMemo(
    () => data.people.filter((p) => classFilter === 'Semua' || p.cls === classFilter),
    [data.people, classFilter]
  );

  const stats = useMemo(() => {
    const started = scoped.filter((p) => getTotal(p) > 0);
    const notStarted = scoped.filter((p) => getTotal(p) === 0);
    const paidOff = started.filter((p) => getSisa(p) <= 0);
    const incomplete = started.filter((p) => getSisa(p) > 0);
    const collected = scoped.reduce((sum, p) => sum + getTotal(p), 0);
    const target = scoped.reduce((sum, p) => sum + p.biaya, 0);
    const remaining = Math.max(0, target - collected);
    const pct = target > 0 ? Math.min(100, (collected / target) * 100) : 0;

    return {
      totalPeople: scoped.length,
      started,
      notStarted,
      paidOff,
      incomplete,
      collected,
      target,
      remaining,
      pct,
    };
  }, [scoped]);

  const methodStats = useMemo(() => {
    let cashTotal = 0;
    let cashCount = 0;
    let transferTotal = 0;
    let transferCount = 0;
    let transferWithProof = 0;
    let unsetTotal = 0;
    let unsetCount = 0;
    const transfers: {
      participant: Participant;
      week: number;
      amount: number;
      proofName?: string;
      note?: string;
    }[] = [];

    for (const p of scoped) {
      for (const [wk, rawAmount] of Object.entries(p.pay)) {
        const amount = Number(rawAmount) || 0;
        if (amount <= 0) continue;
        const meta = p.payMeta?.[wk];
        if (meta?.method === 'transfer') {
          transferTotal += amount;
          transferCount += 1;
          if (meta.proofName) transferWithProof += 1;
          transfers.push({
            participant: p,
            week: Number(wk),
            amount,
            proofName: meta.proofName,
            note: meta.note,
          });
        } else if (meta?.method === 'cash') {
          cashTotal += amount;
          cashCount += 1;
        } else {
          unsetTotal += amount;
          unsetCount += 1;
        }
      }
    }

    transfers.sort((a, b) => b.week - a.week || a.participant.name.localeCompare(b.participant.name, 'id-ID'));

    return {
      cashTotal,
      cashCount,
      transferTotal,
      transferCount,
      transferWithProof,
      unsetTotal,
      unsetCount,
      transfers,
    };
  }, [scoped]);

  const filteredTransfers = useMemo(() => {
    if (transferTab === 'ada_bukti') return methodStats.transfers.filter((t) => Boolean(t.proofName));
    if (transferTab === 'belum_bukti') return methodStats.transfers.filter((t) => !t.proofName);
    return methodStats.transfers;
  }, [methodStats.transfers, transferTab]);

  const monthlyData = useMemo(() => {
    const map = new Map<string, { label: string; shortLabel: string; amount: number }>();
    for (let i = 0; i < data.weeks; i++) {
      const date = getWeekDate(data.start, i);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const label = date.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
      const shortLabel = formatMonthShort(date);
      const weekSum = scoped.reduce((sum, p) => sum + (Number(p.pay[String(i)]) || 0), 0);
      const existing = map.get(key);
      if (existing) existing.amount += weekSum;
      else map.set(key, { label, shortLabel, amount: weekSum });
    }
    return Array.from(map.values());
  }, [data.weeks, data.start, scoped]);

  const classBreakdown = useMemo(() => {
    return KELAS.map((k) => {
      const members = data.people.filter((p) => p.cls === k);
      const collected = members.reduce((sum, p) => sum + getTotal(p), 0);
      const target = members.reduce((sum, p) => sum + p.biaya, 0);
      const remaining = members.reduce((sum, p) => sum + Math.max(0, getSisa(p)), 0);
      const paidOff = members.filter((p) => getTotal(p) > 0 && getSisa(p) <= 0).length;
      const pct = target > 0 ? Math.min(100, (collected / target) * 100) : 0;
      return { cls: k, count: members.length, paidOff, collected, remaining, pct };
    });
  }, [data.people]);

  const shirtSizes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of data.people) {
      const key = p.size?.trim() || 'Belum diisi';
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => {
      if (a[0] === 'Belum diisi') return 1;
      if (b[0] === 'Belum diisi') return -1;
      return b[1] - a[1];
    });
  }, [data.people]);

  const activePendingList = useMemo(() => {
    if (pendingTab === 'belum_lunas') {
      return [...stats.incomplete].sort((a, b) => getSisa(b) - getSisa(a));
    }
    return [...stats.notStarted].sort((a, b) => a.name.localeCompare(b.name, 'id-ID'));
  }, [pendingTab, stats.incomplete, stats.notStarted]);

  return (
    <div className="space-y-4">
      {/* Class Filter Bar */}
      <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-xs font-medium text-slate-600">Tampilkan ringkasan untuk kelas</span>
        <div
          className="flex items-center gap-0.5 overflow-x-auto rounded-lg bg-slate-100 p-0.5"
          role="group"
          aria-label="Filter kelas ringkasan"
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
      </section>

      {/* 4-column KPI Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Total terkumpul</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {formatRupiah(stats.collected)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {stats.pct.toFixed(1)}% dari {formatRupiahShort(stats.target)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Sisa target</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {formatRupiah(stats.remaining)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Target total {formatRupiahShort(stats.target)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Peserta terdaftar</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {stats.totalPeople}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {stats.started.length} mulai menabung · {stats.notStarted.length} belum
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Status pelunasan</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-emerald-700">
            {stats.paidOff.length}{' '}
            <span className="font-sans text-xs font-medium text-slate-500">lunas</span>
          </div>
          <div className="mt-1 text-xs text-amber-700 tabular-nums">
            {stats.incomplete.length} belum lunas
          </div>
        </div>
      </section>

      {/* Overall Progress Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Progres target tabungan</h3>
          <span className="font-mono text-sm font-semibold tabular-nums text-[#0F6E56]">
            {stats.pct.toFixed(1)}%
          </span>
        </div>
        <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-[#0F6E56]"
            style={{ width: `${stats.pct}%` }}
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
          <span>Terkumpul {formatRupiah(stats.collected)}</span>
          <span>Target {formatRupiah(stats.target)}</span>
        </div>
      </section>

      {/* Payment Methods Breakdown */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Rekap metode pembayaran</h3>
          <span className="text-xs text-slate-500 tabular-nums">
            {methodStats.transferWithProof} dari {methodStats.transferCount} transfer ada bukti
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="border-b border-slate-100 pb-3 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-4">
            <div className="text-xs text-slate-500">Transfer</div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0F6E56]">
              {formatRupiah(methodStats.transferTotal)}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {methodStats.transferCount} transaksi · {methodStats.transferWithProof} bukti
            </div>
          </div>

          <div className="border-b border-slate-100 pb-3 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-4">
            <div className="text-xs text-slate-500">Cash</div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900">
              {formatRupiah(methodStats.cashTotal)}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {methodStats.cashCount} transaksi
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Belum diatur</div>
            <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-500">
              {formatRupiah(methodStats.unsetTotal)}
            </div>
            <div className="mt-0.5 text-xs text-slate-400 tabular-nums">
              {methodStats.unsetCount} transaksi lama
            </div>
          </div>
        </div>

        {stats.collected > 0 && (
          <div className="mt-4 flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full bg-[#0F6E56]"
              style={{ width: `${(methodStats.transferTotal / stats.collected) * 100}%` }}
              title="Transfer"
            />
            <div
              className="h-full bg-slate-700"
              style={{ width: `${(methodStats.cashTotal / stats.collected) * 100}%` }}
              title="Cash"
            />
          </div>
        )}

        {methodStats.transfers.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs font-medium text-slate-700">Daftar transaksi transfer</span>
              <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 self-start sm:self-auto">
                {(
                  [
                    ['semua', `Semua (${methodStats.transfers.length})`],
                    ['ada_bukti', `Ada bukti (${methodStats.transferWithProof})`],
                    [
                      'belum_bukti',
                      `Belum ada (${methodStats.transferCount - methodStats.transferWithProof})`,
                    ],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setTransferTab(val)}
                    className={`min-h-[30px] whitespace-nowrap rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                      transferTab === val
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTransfers.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                Tidak ada transaksi transfer pada filter ini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="pb-2 text-left font-medium">Peserta</th>
                      <th className="pb-2 text-left font-medium">Tanggal</th>
                      <th className="pb-2 text-right font-medium">Nominal</th>
                      <th className="pb-2 text-right font-medium">Bukti</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTransfers.map((item) => (
                      <tr key={`${item.participant.id}-${item.week}`}>
                        <td className="py-2.5 pr-3">
                          <button
                            type="button"
                            onClick={() => onOpenParticipant(item.participant)}
                            className="text-left font-medium text-slate-900 hover:text-[#0F6E56]"
                          >
                            {item.participant.name}
                          </button>
                          {item.note && (
                            <div className="mt-0.5 text-[11px] text-slate-500">{item.note}</div>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-500 whitespace-nowrap">
                          Mgg {item.week + 1} · {formatDate(getWeekDate(data.start, item.week))}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono font-medium tabular-nums text-slate-900">
                          {formatRupiah(item.amount)}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          {item.proofName ? (
                            <button
                              type="button"
                              onClick={() => onViewProof(item.participant, item.week)}
                              className="font-medium text-[#0F6E56] hover:underline"
                            >
                              Lihat bukti
                            </button>
                          ) : (
                            <span className="text-amber-700">Belum ada</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Monthly Collection Chart + Per-Class Table */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-7">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Setoran per bulan</h3>
            <span className="text-xs text-slate-500">
              {classFilter === 'Semua' ? 'Semua kelas' : `Kelas ${classFilter}`}
            </span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => (v === 0 ? '0' : `${Math.round(v / 1000000)}jt`)}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  width={36}
                />
                <Tooltip
                  formatter={(value) => [formatRupiah(Number(value) || 0), 'Setoran']}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.label || ''}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="amount" fill="#0F6E56" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 overflow-x-auto border-t border-slate-100 pt-2">
            <table className="w-full text-xs">
              <tbody>
                {monthlyData.map((m) => (
                  <tr key={m.label} className="border-b border-slate-100 last:border-b-0">
                    <td className="py-2 text-slate-700">{m.label}</td>
                    <td className="py-2 text-right font-mono tabular-nums text-slate-900">
                      {formatRupiah(m.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-5">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">Rekap per kelas</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="pb-2 text-left font-medium">Kelas</th>
                  <th className="pb-2 text-right font-medium">Org</th>
                  <th className="pb-2 text-right font-medium">Lunas</th>
                  <th className="pb-2 text-right font-medium">Terkumpul</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classBreakdown.map((row) => (
                  <tr key={row.cls}>
                    <td className="py-3">
                      <div className="font-medium text-slate-900">{row.cls}</div>
                      <div className="mt-1.5 h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#0F6E56]"
                          style={{ width: `${row.pct}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-slate-700">
                      {row.count}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums text-emerald-700">
                      {row.paidOff}
                    </td>
                    <td className="py-3 text-right">
                      <div className="font-mono font-medium tabular-nums text-slate-900">
                        {formatRupiah(row.collected)}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                        sisa {formatRupiahShort(row.remaining)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Shirt Sizes */}
          <div className="mt-6 border-t border-slate-100 pt-4">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">Data ukuran kaos</h3>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="pb-2 text-left font-medium">Ukuran</th>
                  <th className="pb-2 text-right font-medium">Jumlah</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shirtSizes.map(([label, count]) => (
                  <tr key={label}>
                    <td
                      className={`py-2 ${
                        label === 'Belum diisi' ? 'text-slate-400' : 'text-slate-800'
                      }`}
                    >
                      {label}
                    </td>
                    <td className="py-2 text-right font-mono font-medium tabular-nums text-slate-900">
                      {count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Outstanding & Not Started List */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Tindak lanjut peserta</h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Pilih nama peserta untuk melihat riwayat atau memperbarui setoran.
            </p>
          </div>
          <div
            className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 self-start sm:self-auto"
            role="group"
            aria-label="Filter tindak lanjut"
          >
            <button
              type="button"
              onClick={() => setPendingTab('belum_lunas')}
              className={`min-h-[34px] whitespace-nowrap shrink-0 rounded-md px-3 text-xs font-medium transition-colors ${
                pendingTab === 'belum_lunas'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Belum lunas ({stats.incomplete.length})
            </button>
            <button
              type="button"
              onClick={() => setPendingTab('belum_mulai')}
              className={`min-h-[34px] whitespace-nowrap shrink-0 rounded-md px-3 text-xs font-medium transition-colors ${
                pendingTab === 'belum_mulai'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Belum mulai ({stats.notStarted.length})
            </button>
          </div>
        </div>

        {activePendingList.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            Tidak ada peserta pada daftar ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="pb-2 text-left font-medium">Nama</th>
                  <th className="pb-2 text-left font-medium">Kelas</th>
                  <th className="pb-2 text-right font-medium">Terkumpul</th>
                  <th className="pb-2 text-right font-medium">Sisa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activePendingList.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => onOpenParticipant(p)}
                        className="text-left font-medium text-slate-900 transition-colors hover:text-[#0F6E56]"
                      >
                        {p.name}
                      </button>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-500">{p.cls}</td>
                    <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums text-slate-600">
                      {formatRupiah(getTotal(p))}
                    </td>
                    <td className="py-2.5 text-right font-mono text-xs font-medium tabular-nums text-amber-700">
                      {formatRupiah(getSisa(p))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
