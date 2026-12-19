import { Download, FileText, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReceiptRecord } from '../types';
import { formatUploadedTime, getReceipt } from '../utils/receipts';
import { formatRupiah } from '../utils/savings';

export interface ReceiptViewerTarget {
  participantId: string;
  participantName: string;
  weekIndex: number;
  weekDateLabel: string;
  amount: number;
  proofKey: string;
  proofName?: string;
}

interface ReceiptViewerProps {
  target: ReceiptViewerTarget | null;
  onClose: () => void;
  onReplaceFile: (target: ReceiptViewerTarget, file: File) => Promise<void>;
  onDeleteProof: (target: ReceiptViewerTarget) => void;
  refreshTick: number;
}

export function ReceiptViewer({
  target,
  onClose,
  onReplaceFile,
  onDeleteProof,
  refreshTick,
}: ReceiptViewerProps) {
  const [record, setRecord] = useState<ReceiptRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!target) {
      setRecord(null);
      return;
    }
    let active = true;
    setLoading(true);
    getReceipt(target.proofKey)
      .then((found) => {
        if (active) setRecord(found);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [target, refreshTick]);

  useEffect(() => {
    if (!target) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [target, onClose]);

  if (!target) return null;

  const isPdf = record?.mime === 'application/pdf';

  const handleDownload = () => {
    if (!record) return;
    const link = document.createElement('a');
    link.href = record.dataUrl;
    link.download = record.name || `bukti_${target.participantName}_mgg${target.weekIndex + 1}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      await onReplaceFile(target, file);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[2px] animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-viewer-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h3
              id="receipt-viewer-title"
              className="truncate text-base font-semibold text-slate-900"
            >
              Bukti Transfer · {target.participantName}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              Minggu ke-{target.weekIndex + 1} · {target.weekDateLabel} ·{' '}
              <span className="font-mono font-medium text-slate-800">
                {formatRupiah(target.amount)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto bg-slate-50 p-4">
          {loading ? (
            <div className="flex h-60 items-center justify-center text-sm text-slate-500">
              Memuat bukti transfer...
            </div>
          ) : !record ? (
            <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 text-center">
              <FileText className="h-8 w-8 text-slate-300" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-slate-800">
                File bukti tidak ditemukan di browser ini.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Unggah ulang foto atau PDF bukti transfer untuk menyimpannya kembali.
              </p>
            </div>
          ) : isPdf ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-10 text-center">
              <FileText className="h-12 w-12 text-[#0F6E56]" aria-hidden="true" />
              <p className="mt-3 max-w-full truncate text-sm font-semibold text-slate-900">
                {record.name}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Dokumen PDF
                {record.uploadedAt ? ` · Diunggah ${formatUploadedTime(record.uploadedAt)}` : ''}
              </p>
              <button
                type="button"
                onClick={handleDownload}
                className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#0F6E56] px-4 text-sm font-medium text-white transition-colors hover:bg-[#0B5643]"
              >
                <Download className="h-4 w-4" />
                Unduh / Buka PDF
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-2">
                <img
                  src={record.dataUrl}
                  alt={`Bukti transfer ${target.participantName} minggu ke-${target.weekIndex + 1}`}
                  className="max-h-[54vh] w-auto rounded-lg object-contain"
                />
              </div>
              <p className="text-center text-xs text-slate-500">
                {record.name}
                {record.uploadedAt ? ` · Diunggah ${formatUploadedTime(record.uploadedAt)}` : ''}
              </p>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-3.5">
          <div className="flex items-center gap-2">
            {record && (
              <button
                type="button"
                onClick={() => onDeleteProof(target)}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus Bukti
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*,application/pdf"
              onChange={handleFilePick}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Memproses...' : record ? 'Ganti' : 'Upload Bukti'}
            </button>
            {record && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F6E56] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#0B5643]"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
