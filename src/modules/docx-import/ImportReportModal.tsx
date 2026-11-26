import React from 'react';
import { AlertTriangle, CheckCircle2, FileWarning, Info, X } from 'lucide-react';
import type { DocxImportReport } from '../../types/novelforge';

interface ImportReportModalProps {
  report: DocxImportReport;
  onClose: () => void;
}

export const ImportReportModal: React.FC<ImportReportModalProps> = ({
  report,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="nf-modal-glass flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl">
        <div className="nf-border flex items-center justify-between border-b px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold">
              Relatório de Importação DOCX
            </h2>
            <p className="text-xs nf-muted-text">{report.fileName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 nf-muted-text hover:bg-sky-500/15"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6 text-xs">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            <div className="nf-surface-alt nf-border rounded-lg border p-2 text-center">
              <div className="font-mono-tabular text-base font-bold">{report.sectionsCount}</div>
              <div className="text-[10px] nf-muted-text">Seções</div>
            </div>
            <div className="nf-surface-alt nf-border rounded-lg border p-2 text-center">
              <div className="font-mono-tabular text-base font-bold">{report.stylesCount}</div>
              <div className="text-[10px] nf-muted-text">Estilos</div>
            </div>
            <div className="nf-surface-alt nf-border rounded-lg border p-2 text-center">
              <div className="font-mono-tabular text-base font-bold">{report.footnotesCount}</div>
              <div className="text-[10px] nf-muted-text">Notas</div>
            </div>
            <div className="nf-surface-alt nf-border rounded-lg border p-2 text-center">
              <div className="font-mono-tabular text-base font-bold">{report.tablesCount}</div>
              <div className="text-[10px] nf-muted-text">Tabelas</div>
            </div>
            <div className="nf-surface-alt nf-border rounded-lg border p-2 text-center">
              <div className="font-mono-tabular text-base font-bold">{report.imagesCount}</div>
              <div className="text-[10px] nf-muted-text">Imagens</div>
            </div>
          </div>

          <section className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
            <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              Elementos preservados ({report.preserved.length})
            </div>
            <ul className="list-disc space-y-1 pl-5 opacity-90">
              {report.preserved.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </section>

          {report.converted.length > 0 && (
            <section className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3">
              <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-sky-300">
                <Info className="h-4 w-4" />
                Elementos convertidos ({report.converted.length})
              </div>
              <ul className="list-disc space-y-1 pl-5 opacity-90">
                {report.converted.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </section>
          )}

          {report.altered.length > 0 && (
            <section className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-3">
              <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-cyan-300">
                <AlertTriangle className="h-4 w-4" />
                Ajustes estruturais aplicados ({report.altered.length})
              </div>
              <ul className="list-disc space-y-1 pl-5 opacity-90">
                {report.altered.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </section>
          )}

          {report.unsupported.length > 0 && (
            <section className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3">
              <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-rose-300">
                <FileWarning className="h-4 w-4" />
                Elementos não suportados ({report.unsupported.length})
              </div>
              <ul className="list-disc space-y-1 pl-5 opacity-90">
                {report.unsupported.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </section>
          )}

          <section className="nf-surface-alt nf-border rounded-lg border p-3">
            <div className="mb-1 font-semibold">Notas de paginação</div>
            <ul className="list-disc space-y-1 pl-5 nf-muted-text">
              {report.paginationNotes.map((note, i) => (
                <li key={i}>{note}</li>
              ))}
            </ul>
          </section>
        </div>

        <div className="nf-border flex items-center justify-end gap-2 border-t px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="nf-btn-primary rounded-lg px-4 py-1.5 text-xs font-semibold"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
