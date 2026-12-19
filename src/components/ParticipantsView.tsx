import { ChevronRight, Plus, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { type AppData, KELAS, type Participant } from '../types';
import {
  formatRupiah,
  getFilledWeekCount,
  getProgressPercent,
  getSisa,
  getStatus,
  getStatusColorClass,
  getTotal,
} from '../utils/savings';

type SortKey = 'name' | 'sisa_desc' | 'total_desc' | 'lunas';

interface ParticipantsViewProps {
  data: AppData;
  onAddParticipant: () => void;
  onSelectParticipant: (participant: Participant) => void;
}

export function ParticipantsView({
  data,
  onAddParticipant,
  onSelectParticipant,
}: ParticipantsViewProps) {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<string>('Semua');
  const [sortBy, setSortBy] = useState<SortKey>('name');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = data.people.filter((p) => {
      if (classFilter !== 'Semua' && p.cls !== classFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !(p.size || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'name') {
      sorted.sort((a, b) => a.name.localeCompare(b.name, 'id-ID'));
    } else if (sortBy === 'sisa_desc') {
      sorted.sort((a, b) => getSisa(b) - getSisa(a));
    } else if (sortBy === 'total_desc') {
      sorted.sort((a, b) => getTotal(b) - getTotal(a));
    } else if (sortBy === 'lunas') {
      sorted.sort((a, b) => getSisa(a) - getSisa(b));
    }
    return sorted;
  }, [data.people, search, classFilter, sortBy]);

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau ukuran kaos..."
              aria-label="Cari peserta"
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

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            aria-label="Urutkan peserta"
            className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 transition-colors focus:border-[#0F6E56] focus:outline-none focus:ring-2 focus:ring-[#0F6E56]/15 sm:w-48"
          >
            <option value="name">Urut: Nama (A-Z)</option>
            <option value="sisa_desc">Urut: Sisa terbesar</option>
            <option value="total_desc">Urut: Tabungan terbesar</option>
            <option value="lunas">Urut: Paling dekat lunas</option>
          </select>

          <button
            type="button"
            onClick={onAddParticipant}
            className="flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#0F6E56] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0B5643] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F6E56]"
          >
            <Plus className="h-4 w-4" />
            Tambah Peserta
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div
            className="flex items-center gap-0.5 overflow-x-auto rounded-lg bg-slate-100 p-0.5"
            role="group"
            aria-label="Filter kelas peserta"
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

          <span className="text-xs text-slate-500 tabular-nums">
            Menampilkan {filtered.length} dari {data.people.length} peserta
          </span>
        </div>
      </section>

      {/* Directory List */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-800">Tidak ada peserta ditemukan.</p>
            <p className="mt-1 text-xs text-slate-500">
              Ubah pencarian atau tambahkan peserta baru ke daftar.
            </p>
            <button
              type="button"
              onClick={onAddParticipant}
              className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F6E56] px-4 text-xs font-medium text-white transition-colors hover:bg-[#0B5643]"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Peserta
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((p) => {
              const total = getTotal(p);
              const sisa = getSisa(p);
              const status = getStatus(p);
              const pct = getProgressPercent(p);
              const weeksPaid = getFilledWeekCount(p);

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectParticipant(p)}
                  className="flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors hover:bg-slate-50/80 focus-visible:bg-slate-50 focus-visible:outline-none"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {p.name}
                      </span>
                      <span className="text-xs text-slate-500">
                        {p.cls}
                        {p.size ? ` · Kaos ${p.size}` : ''}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                      <span className="font-mono text-slate-700">{formatRupiah(total)}</span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span>
                        {sisa < 0
                          ? `Lebih ${formatRupiah(Math.abs(sisa))}`
                          : `Sisa ${formatRupiah(sisa)}`}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className={`font-medium ${getStatusColorClass(status)}`}>
                        {status}
                      </span>
                      <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                        ·
                      </span>
                      <span className="hidden sm:inline">{weeksPaid} minggu setor</span>
                    </div>

                    {/* Progress bar */}
                    <div className="mt-2 flex items-center gap-2.5">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full ${
                            sisa <= 0 ? 'bg-emerald-600' : 'bg-[#0F6E56]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-10 shrink-0 text-right font-mono text-[11px] tabular-nums text-slate-500">
                        {Math.round(pct)}%
                      </span>
                    </div>
                  </div>

                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
