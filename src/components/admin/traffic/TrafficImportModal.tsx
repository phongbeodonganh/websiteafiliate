'use client';

import { useId, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  Play,
  RefreshCw,
  Square,
  UploadCloud,
  X,
} from 'lucide-react';
import { formatNumber, formatVisitsCompact } from '@/lib/traffic/format';
import {
  generateDomainTemplateCsv,
  generateDomainTemplateXlsx,
  parseDomainImportText,
  parseExcelArrayBuffer,
  partitionDomainsByExisting,
  type ParsedDomainResult,
} from '@/lib/traffic/import-domains';
import { trafficFetch, type TrafficRow } from './traffic-helpers';

interface TrafficImportModalProps {
  existingDomains: Set<string>;
  onClose: () => void;
  onSuccessRow: (row: TrafficRow) => void;
  onToast: (type: 'success' | 'error', text: string) => void;
}

interface AddRunResponse {
  status: string;
  data: {
    id: string;
    domain: string;
    report: TrafficRow['report'];
    lastFetchedAt: string | null;
    workStatus?: TrafficRow['workStatus'];
    workNote?: TrafficRow['workNote'];
  };
}

interface ProgressItem {
  domain: string;
  status: 'pending' | 'running' | 'success' | 'error';
  error?: string;
  visits?: number | null;
}

type TabType = 'file' | 'text';
type PhaseType = 'input' | 'running' | 'completed' | 'stopped';

const CONCURRENCY_OPTIONS = [
  { value: 1, label: '1 luồng (tuần tự)' },
  { value: 2, label: '2 luồng song song' },
  { value: 3, label: '3 luồng (khuyến nghị)' },
  { value: 5, label: '5 luồng (tốc độ cao)' },
];

const EMPTY_RESULT: ParsedDomainResult = {
  valid: [],
  invalid: [],
  duplicates: 0,
  totalDetected: 0,
};

export default function TrafficImportModal({
  existingDomains,
  onClose,
  onSuccessRow,
  onToast,
}: TrafficImportModalProps) {
  const fileInputId = useId();
  const [activeTab, setActiveTab] = useState<TabType>('file');
  const [textInput, setTextInput] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileParsedResult, setFileParsedResult] = useState<ParsedDomainResult | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Settings
  const [skipExisting, setSkipExisting] = useState(true);
  const [concurrency, setConcurrency] = useState(3);
  const [showInvalidList, setShowInvalidList] = useState(false);

  // Execution state
  const [phase, setPhase] = useState<PhaseType>('input');
  const [items, setItems] = useState<ProgressItem[]>([]);
  const stopRequestedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Parsed domain statistics
  const parsed = useMemo(() => {
    if (activeTab === 'file') {
      return fileParsedResult ?? EMPTY_RESULT;
    }
    return parseDomainImportText(textInput);
  }, [activeTab, fileParsedResult, textInput]);

  // Partition by existing
  const { newDomains, alreadyTracked } = useMemo(() => {
    return partitionDomainsByExisting(parsed.valid, existingDomains);
  }, [parsed.valid, existingDomains]);

  // Target domains to process based on skipExisting setting
  const targetDomains = useMemo(() => {
    return skipExisting ? newDomains : parsed.valid;
  }, [skipExisting, newDomains, parsed.valid]);

  // Read file handler (supports .xlsx, .xls, .csv, .txt)
  function handleFileSelected(file: File | null) {
    if (!file) return;
    setFileName(file.name);
    const lowerName = file.name.toLowerCase();

    if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const buffer = e.target?.result as ArrayBuffer;
        if (buffer) {
          const result = parseExcelArrayBuffer(buffer);
          setFileParsedResult(result);
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      const reader = new FileReader();
      reader.onload = (e) => {
        const content = (e.target?.result as string) || '';
        const result = parseDomainImportText(content);
        setFileParsedResult(result);
      };
      reader.readAsText(file);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    handleFileSelected(file);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0] || null;
    if (file) {
      const lower = file.name.toLowerCase();
      if (
        lower.endsWith('.txt') ||
        lower.endsWith('.csv') ||
        lower.endsWith('.xlsx') ||
        lower.endsWith('.xls')
      ) {
        handleFileSelected(file);
        return;
      }
    }
    onToast('error', 'Vui lòng chọn file định dạng .xlsx, .xls, .csv hoặc .txt');
  }

  function handleDownloadXlsxTemplate() {
    try {
      const bytes = generateDomainTemplateXlsx();
      const blob = new Blob([bytes as BlobPart], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'mau_import_domain.xlsx';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      onToast('success', 'Đã tải xuống file mẫu Excel (.xlsx)');
    } catch {
      onToast('error', 'Không thể tạo file mẫu Excel');
    }
  }

  function handleDownloadCsvTemplate() {
    try {
      const csvContent = generateDomainTemplateCsv();
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'mau_import_domain.csv';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      onToast('success', 'Đã tải xuống file mẫu CSV (tương thích Excel & Google Sheets)');
    } catch {
      onToast('error', 'Không thể tạo file mẫu CSV');
    }
  }

  // Execution: run worker pool
  async function runBatch(domainsToRun: string[]) {
    if (domainsToRun.length === 0) return;

    stopRequestedRef.current = false;
    setPhase('running');

    // Initialize progress items
    const initialItems: ProgressItem[] = domainsToRun.map((domain) => ({
      domain,
      status: 'pending',
    }));
    setItems(initialItems);

    let currentIndex = 0;
    let okCount = 0;
    let failCount = 0;

    async function worker() {
      while (currentIndex < domainsToRun.length) {
        if (stopRequestedRef.current) break;

        const taskIndex = currentIndex++;
        const domain = domainsToRun[taskIndex];

        // Mark running
        setItems((prev) =>
          prev.map((item, idx) => (idx === taskIndex ? { ...item, status: 'running' } : item))
        );

        const result = await trafficFetch<AddRunResponse>('/api/v1/cms/traffic/domains', {
          method: 'POST',
          body: { domain },
        });

        if (stopRequestedRef.current) {
          // If stopped while in flight, record result anyway if completed
          if (result.ok && result.data?.status === 'success') {
            const rowData = result.data.data;
            onSuccessRow({ ...rowData, lastError: null, updatedAt: null });
            okCount += 1;
            setItems((prev) =>
              prev.map((item, idx) =>
                idx === taskIndex
                  ? {
                      ...item,
                      status: 'success',
                      visits: rowData.report?.overview?.visits ?? null,
                    }
                  : item
              )
            );
          } else {
            failCount += 1;
            setItems((prev) =>
              prev.map((item, idx) =>
                idx === taskIndex
                  ? {
                      ...item,
                      status: 'error',
                      error: result.ok ? 'Lỗi' : result.message,
                    }
                  : item
              )
            );
          }
          break;
        }

        if (result.ok && result.data?.status === 'success') {
          const rowData = result.data.data;
          onSuccessRow({ ...rowData, lastError: null, updatedAt: null });
          okCount += 1;
          setItems((prev) =>
            prev.map((item, idx) =>
              idx === taskIndex
                ? {
                    ...item,
                    status: 'success',
                    visits: rowData.report?.overview?.visits ?? null,
                  }
                : item
            )
          );
        } else {
          failCount += 1;
          setItems((prev) =>
            prev.map((item, idx) =>
              idx === taskIndex
                ? {
                    ...item,
                    status: 'error',
                    error: result.ok ? 'Không có dữ liệu' : result.message,
                  }
                : item
            )
          );
        }
      }
    }

    // Launch concurrent workers
    const workerCount = Math.min(concurrency, domainsToRun.length);
    const workers = Array.from({ length: workerCount }, () => worker());
    await Promise.all(workers);

    if (stopRequestedRef.current) {
      setPhase('stopped');
      onToast('error', `Đã tạm dừng tiến trình (${okCount} thành công, ${failCount} thất bại)`);
    } else {
      setPhase('completed');
      onToast(
        okCount > 0 ? 'success' : 'error',
        `Hoàn tất quét ${domainsToRun.length} domain: ${okCount} thành công, ${failCount} thất bại`
      );
    }
  }

  function handleStart() {
    if (targetDomains.length === 0) return;
    void runBatch(targetDomains);
  }

  function handleStop() {
    stopRequestedRef.current = true;
  }

  function handleRetryFailed() {
    const failedDomains = items.filter((item) => item.status === 'error').map((item) => item.domain);
    if (failedDomains.length === 0) return;
    void runBatch(failedDomains);
  }

  function handleReset() {
    setPhase('input');
    setItems([]);
  }

  // Stats calculation
  const totalItems = items.length;
  const successItems = items.filter((i) => i.status === 'success').length;
  const errorItems = items.filter((i) => i.status === 'error').length;
  const runningItems = items.filter((i) => i.status === 'running').length;
  const pendingItems = items.filter((i) => i.status === 'pending').length;
  const completedCount = successItems + errorItems;
  const progressPercent = totalItems > 0 ? Math.round((completedCount / totalItems) * 100) : 0;

  const hasDataInput = activeTab === 'file' ? fileName !== null : textInput.trim().length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
        onClick={() => {
          if (phase !== 'running') onClose();
        }}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="traffic-import-title"
        className="relative w-full max-w-2xl max-h-[90vh] overflow-hidden rounded-2xl bg-[#0a0a0c] border border-slate-800 shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-800/80 bg-slate-950/50 shrink-0">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-amber-400 mb-1 font-semibold">
              Traffic Intelligence / Nhập hàng loạt
            </p>
            <h2 id="traffic-import-title" className="text-xl font-bold text-white">
              Import danh sách domain
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Quét và lấy dữ liệu traffic cho nhiều domain cùng lúc với luồng chạy đồng thời.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={phase === 'running'}
            aria-label="Đóng"
            className="p-2 rounded-xl text-slate-500 hover:text-white hover:bg-white/5 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto px-6 py-5 space-y-5 flex-1">
          {phase === 'input' ? (
            <>
              {/* Tab Switcher */}
              <div className="flex items-center gap-1.5 rounded-xl bg-slate-900/60 border border-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('file')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'file'
                      ? 'bg-amber-400/10 text-amber-400 border border-amber-400/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <UploadCloud size={14} /> Tải tệp lên (.xlsx, .csv, .txt)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('text')}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    activeTab === 'text'
                      ? 'bg-amber-400/10 text-amber-400 border border-amber-400/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <FileText size={14} /> Dán danh sách domain
                </button>
              </div>

              {/* Template download banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-900/40 border border-slate-800 text-xs">
                <div className="flex items-center gap-2.5 text-slate-300">
                  <FileSpreadsheet size={18} className="text-amber-400 shrink-0" />
                  <div>
                    <p className="font-semibold text-white">Chưa có danh sách file sẵn?</p>
                    <p className="text-[11px] text-slate-400">Tải file mẫu về máy, chỉ cần điền domain rồi tải lên:</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleDownloadXlsxTemplate}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20 transition-colors cursor-pointer text-xs"
                    title="Tải file mẫu Excel (.xlsx)"
                  >
                    <Download size={13} /> Mẫu Excel (.xlsx)
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30 hover:bg-amber-500/20 transition-colors cursor-pointer text-xs"
                    title="Tải file mẫu CSV (mở trực tiếp bằng Excel hoặc Google Sheets)"
                  >
                    <Download size={13} /> Mẫu CSV
                  </button>
                </div>
              </div>

              {/* Input section */}
              {activeTab === 'file' ? (
                <div>
                  <input
                    ref={fileInputRef}
                    id={fileInputId}
                    type="file"
                    accept=".xlsx,.xls,.csv,.txt"
                    onChange={handleFileChange}
                    className="sr-only"
                    aria-label="Chọn tệp Excel hoặc CSV"
                  />
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                      isDragging
                        ? 'border-amber-400 bg-amber-400/5'
                        : fileName
                        ? 'border-emerald-500/50 bg-emerald-500/5'
                        : 'border-slate-700/70 hover:border-slate-600 bg-slate-900/30'
                    }`}
                  >
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="h-10 w-10 rounded-xl bg-slate-800/80 flex items-center justify-center text-amber-400">
                        {fileName ? <FileUp size={20} className="text-emerald-400" /> : <UploadCloud size={20} />}
                      </div>
                      {fileName ? (
                        <div>
                          <p className="text-sm font-semibold text-emerald-300">{fileName}</p>
                          <p className="text-xs text-slate-400 mt-0.5">Click hoặc kéo thả để thay đổi file khác</p>
                        </div>
                      ) : (
                        <div>
                          <p className="text-sm font-semibold text-slate-200">
                            Kéo thả file <span className="text-emerald-400 font-bold">.xlsx</span>,{' '}
                            <span className="text-amber-400 font-bold">.csv</span> hoặc{' '}
                            <span className="text-slate-300 font-bold">.txt</span> vào đây
                          </p>
                          <p className="text-xs text-slate-500 mt-1">Hoặc bấm để duyệt chọn từ máy tính</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div>
                  <textarea
                    rows={6}
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder={'Nhập hoặc dán danh sách domain...\nVD:\nshopee.vn\nlazada.vn\nhttps://tiki.vn/'}
                    className="w-full bg-slate-900/50 border border-slate-700/60 rounded-xl p-3.5 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-amber-500/50 font-mono resize-y"
                  />
                </div>
              )}

              {/* Parsing stats summary */}
              {hasDataInput && (
                <div className="rounded-xl bg-slate-900/40 border border-slate-800 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-md bg-slate-800 px-2.5 py-1 text-slate-300 font-medium">
                      Tổng phát hiện: <strong className="text-white">{parsed.totalDetected}</strong>
                    </span>
                    <span className="rounded-md bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 text-emerald-400 font-medium">
                      Hợp lệ: <strong>{parsed.valid.length}</strong>
                    </span>
                    {parsed.duplicates > 0 && (
                      <span className="rounded-md bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 text-amber-400 font-medium">
                        Trùng lặp: <strong>{parsed.duplicates}</strong> (tự gộp)
                      </span>
                    )}
                    {alreadyTracked.length > 0 && (
                      <span className="rounded-md bg-sky-500/10 border border-sky-500/30 px-2.5 py-1 text-sky-400 font-medium">
                        Đã theo dõi: <strong>{alreadyTracked.length}</strong>
                      </span>
                    )}
                    {parsed.invalid.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowInvalidList(!showInvalidList)}
                        className="rounded-md bg-rose-500/10 border border-rose-500/30 px-2.5 py-1 text-rose-400 font-medium cursor-pointer hover:bg-rose-500/20"
                      >
                        Không hợp lệ: <strong>{parsed.invalid.length}</strong> {showInvalidList ? '▲' : '▼'}
                      </button>
                    )}
                  </div>

                  {/* Invalid items dropdown */}
                  {showInvalidList && parsed.invalid.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-rose-950/20 border border-rose-500/20 text-xs text-rose-300 max-h-32 overflow-y-auto font-mono">
                      <p className="font-bold text-rose-400 mb-1">Các mục bỏ qua do sai định dạng:</p>
                      <ul className="list-disc list-inside space-y-0.5">
                        {parsed.invalid.slice(0, 15).map((item, idx) => (
                          <li key={idx} className="truncate">
                            {item}
                          </li>
                        ))}
                        {parsed.invalid.length > 15 && (
                          <li className="italic text-rose-400">...và {parsed.invalid.length - 15} mục khác</li>
                        )}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Options */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 border-t border-slate-800/80">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipExisting}
                    onChange={(e) => setSkipExisting(e.target.checked)}
                    className="mt-1 accent-amber-400 rounded cursor-pointer"
                  />
                  <span className="text-xs text-slate-300">
                    <strong className="block text-white font-semibold">Bỏ qua domain đã theo dõi</strong>
                    Chỉ chạy những domain chưa có trong danh sách theo dõi hiện tại.
                  </span>
                </label>

                <div>
                  <label className="block text-xs font-semibold text-white mb-1.5">
                    Số luồng chạy đồng thời (Concurrency)
                  </label>
                  <select
                    value={concurrency}
                    onChange={(e) => setConcurrency(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400 cursor-pointer"
                  >
                    {CONCURRENCY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
          ) : (
            /* Running / Progress dashboard */
            <div className="space-y-4">
              {/* Progress bar card */}
              <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-white flex items-center gap-2">
                    {phase === 'running' && <Loader2 size={13} className="animate-spin text-amber-400" />}
                    {phase === 'running' && 'Đang quét dữ liệu traffic...'}
                    {phase === 'completed' && 'Quét hoàn tất!'}
                    {phase === 'stopped' && 'Đã tạm dừng'}
                  </span>
                  <span className="text-amber-400 font-mono">
                    {completedCount} / {totalItems} ({progressPercent}%)
                  </span>
                </div>

                {/* Progress track */}
                <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      phase === 'completed'
                        ? 'bg-gradient-to-r from-emerald-500 to-emerald-400'
                        : 'bg-gradient-to-r from-amber-400 to-yellow-500'
                    }`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>

                {/* Live counters */}
                <div className="flex items-center gap-3 text-xs pt-1">
                  <span className="flex items-center gap-1.5 text-emerald-400">
                    <CheckCircle2 size={13} /> Thành công: <strong>{successItems}</strong>
                  </span>
                  <span className="flex items-center gap-1.5 text-rose-400">
                    <AlertCircle size={13} /> Thất bại: <strong>{errorItems}</strong>
                  </span>
                  {phase === 'running' && (
                    <>
                      <span className="flex items-center gap-1.5 text-sky-400">
                        <Loader2 size={13} className="animate-spin" /> Đang chạy: <strong>{runningItems}</strong>
                      </span>
                      <span className="flex items-center gap-1.5 text-slate-400">
                        <Clock size={13} /> Chờ: <strong>{pendingItems}</strong>
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Items detail list */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/40 divide-y divide-slate-800/60 max-h-64 overflow-y-auto">
                {items.map((item) => (
                  <div key={item.domain} className="flex items-center justify-between px-3.5 py-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      {item.status === 'pending' && <Clock size={14} className="text-slate-500 shrink-0" />}
                      {item.status === 'running' && <Loader2 size={14} className="animate-spin text-amber-400 shrink-0" />}
                      {item.status === 'success' && <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />}
                      {item.status === 'error' && <AlertCircle size={14} className="text-rose-400 shrink-0" />}
                      <span className="font-mono text-slate-200 truncate">{item.domain}</span>
                    </div>

                    <div className="shrink-0 text-right">
                      {item.status === 'pending' && <span className="text-slate-500">Chờ xử lý</span>}
                      {item.status === 'running' && <span className="text-amber-400 font-medium">Đang quét...</span>}
                      {item.status === 'success' && (
                        <span className="text-emerald-400 font-semibold">
                          {item.visits != null ? `${formatVisitsCompact(item.visits)} lượt` : 'Đã lưu'}
                        </span>
                      )}
                      {item.status === 'error' && (
                        <span className="text-rose-400 max-w-[200px] truncate block" title={item.error}>
                          {item.error || 'Lỗi'}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-slate-800/80 bg-slate-950/60 shrink-0">
          {phase === 'input' ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleStart}
                disabled={targetDomains.length === 0}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs bg-gradient-to-r from-amber-200 to-yellow-500 text-slate-950 hover:shadow-[0_0_15px_rgba(251,191,36,0.4)] hover:scale-[1.02] transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <Play size={13} fill="currentColor" /> Bắt đầu quét ({targetDomains.length} domain)
              </button>
            </>
          ) : (
            <>
              <div>
                {phase === 'completed' && errorItems > 0 && (
                  <button
                    type="button"
                    onClick={handleRetryFailed}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-rose-500/40 text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                  >
                    <RefreshCw size={12} /> Chạy lại {errorItems} domain lỗi
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {phase === 'running' ? (
                  <button
                    type="button"
                    onClick={handleStop}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border border-rose-500/40 text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 transition-colors cursor-pointer"
                  >
                    <Square size={12} fill="currentColor" /> Dừng quét
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="px-4 py-2 rounded-xl text-xs font-bold border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Import thêm
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-5 py-2 rounded-xl text-xs font-bold bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer"
                    >
                      Đóng
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
