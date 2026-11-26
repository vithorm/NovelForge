import React, { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { Check, X } from 'lucide-react';
import type { ParagraphLineRule } from '../../types/novelforge';

interface SpacingPopoverProps {
  editor: Editor;
  defaultLineHeight: number;
  onClose: () => void;
}

function parseNumeric(val: unknown, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const n = parseFloat(val);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function parsePtValue(val: unknown, fallback: number): number {
  if (!val) return fallback;
  const s = String(val).trim();
  const n = parseFloat(s);
  if (!Number.isFinite(n)) return fallback;
  if (s.endsWith('px')) return Math.round((n * 0.75) * 10) / 10;
  if (s.endsWith('em')) return Math.round((n * 12) * 10) / 10;
  return n;
}

function parseCmValue(val: unknown, fallback: number): number {
  if (!val) return fallback;
  const s = String(val).trim();
  const n = parseFloat(s);
  if (!Number.isFinite(n)) return fallback;
  if (s.endsWith('mm')) return Math.round((n / 10) * 100) / 100;
  if (s.endsWith('pt')) return Math.round((n / 28.3465) * 100) / 100;
  if (s.endsWith('px')) return Math.round((n / 37.795) * 100) / 100;
  if (s.endsWith('em')) return Math.round((n * 0.42) * 100) / 100;
  return n;
}

export const SpacingPopover: React.FC<SpacingPopoverProps> = ({
  editor,
  defaultLineHeight,
  onClose,
}) => {
  const nodeType = editor.isActive('heading') ? 'heading' : 'paragraph';
  const attrs = editor.getAttributes(nodeType) || {};

  const initialRule = (attrs.lineRule as ParagraphLineRule) || 'auto';
  const initialLineVal = (() => {
    const raw = attrs.lineHeight;
    if (!raw) return defaultLineHeight;
    const s = String(raw).trim();
    if (s.endsWith('pt')) return parseFloat(s) || 14;
    return parseNumeric(s, defaultLineHeight);
  })();

  const [lineRule, setLineRule] = useState<ParagraphLineRule>(initialRule);
  const [lineValue, setLineValue] = useState<number>(initialLineVal);
  const [spaceBeforePt, setSpaceBeforePt] = useState<number>(() => parsePtValue(attrs.marginTop, 0));
  const [spaceAfterPt, setSpaceAfterPt] = useState<number>(() => parsePtValue(attrs.marginBottom, 8));
  const [firstLineCm, setFirstLineCm] = useState<number>(() => parseCmValue(attrs.textIndent, 0));
  const [leftIndentCm, setLeftIndentCm] = useState<number>(() => parseCmValue(attrs.marginLeft, 0));
  const [rightIndentCm, setRightIndentCm] = useState<number>(() => parseCmValue(attrs.marginRight, 0));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const applyPresetLineHeight = (val: number) => {
    setLineRule('auto');
    setLineValue(val);
    editor
      .chain()
      .focus()
      .updateAttributes(nodeType, {
        lineHeight: String(val),
        lineRule: 'auto',
      })
      .run();
  };

  const handleApplyAll = () => {
    const formattedLineHeight =
      lineRule === 'auto' ? String(Math.max(0.5, lineValue)) : `${Math.max(6, lineValue)}pt`;

    editor
      .chain()
      .focus()
      .updateAttributes(nodeType, {
        lineHeight: formattedLineHeight,
        lineRule,
        marginTop: `${Math.max(0, spaceBeforePt)}pt`,
        marginBottom: `${Math.max(0, spaceAfterPt)}pt`,
        textIndent: `${firstLineCm}cm`,
        marginLeft: `${Math.max(0, leftIndentCm)}cm`,
        marginRight: `${Math.max(0, rightIndentCm)}cm`,
      })
      .run();
    onClose();
  };

  const presets = [
    { label: 'Simples (1,0)', value: 1.0 },
    { label: '1,15', value: 1.15 },
    { label: '1,5', value: 1.5 },
    { label: 'Duplo (2,0)', value: 2.0 },
  ];

  return (
    <div className="nf-modal-glass absolute left-4 top-10 z-50 w-80 rounded-xl p-3.5 text-xs">
      <div className="nf-border mb-3 flex items-center justify-between border-b pb-2">
        <span className="font-semibold">Espaçamento e Parágrafo</span>
        <button
          type="button"
          onClick={onClose}
          className="nf-muted-text rounded p-0.5 hover:bg-[var(--nf-elevated)] hover:text-[var(--nf-text)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Quick Line Spacing Presets */}
      <div className="mb-3">
        <div className="nf-muted-text mb-1.5 text-[10px] font-semibold uppercase tracking-wide">
          Atalhos de Entrelinha
        </div>
        <div className="grid grid-cols-4 gap-1">
          {presets.map((p) => {
            const active = lineRule === 'auto' && Math.abs(lineValue - p.value) < 0.02;
            return (
              <button
                key={p.value}
                type="button"
                onClick={() => applyPresetLineHeight(p.value)}
                className={`rounded border px-1.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-[#5D91BC] bg-[#477DAA] text-[#E8EDF3]'
                    : 'nf-border nf-surface hover:bg-[var(--nf-elevated)]'
                }`}
              >
                {p.label.replace('Simples ', '').replace('Duplo ', '')}
              </button>
            );
          })}
        </div>
      </div>

      {/* Rule + Custom Line Value */}
      <div className="mb-3 grid grid-cols-2 gap-2">
        <div>
          <label className="nf-muted-text mb-1 block text-[10px]">Modo de entrelinha</label>
          <select
            value={lineRule}
            onChange={(e) => {
              const next = e.target.value as ParagraphLineRule;
              setLineRule(next);
              if (next === 'auto' && lineValue > 5) setLineValue(1.15);
              if (next !== 'auto' && lineValue <= 5) setLineValue(16);
            }}
            className="nf-input w-full rounded px-2 py-1 text-xs"
          >
            <option value="auto">Múltiplo (x)</option>
            <option value="exact">Exatamente (pt)</option>
            <option value="atLeast">Pelo menos (pt)</option>
          </select>
        </div>
        <div>
          <label className="nf-muted-text mb-1 block text-[10px]">
            Valor ({lineRule === 'auto' ? 'múltiplo' : 'pt'})
          </label>
          <input
            type="number"
            step={lineRule === 'auto' ? 0.05 : 0.5}
            min={lineRule === 'auto' ? 0.5 : 6}
            max={lineRule === 'auto' ? 5 : 120}
            value={lineValue}
            onChange={(e) => setLineValue(Number(e.target.value) || (lineRule === 'auto' ? 1.15 : 14))}
            className="nf-input w-full rounded px-2 py-1 font-mono-tabular text-xs"
          />
        </div>
      </div>

      {/* Paragraph Spacing Before / After */}
      <div className="mb-3 grid grid-cols-2 gap-2">
        <div>
          <label className="nf-muted-text mb-1 block text-[10px]">Espaço antes (pt)</label>
          <input
            type="number"
            min={0}
            max={120}
            step={1}
            value={spaceBeforePt}
            onChange={(e) => setSpaceBeforePt(Math.max(0, Number(e.target.value) || 0))}
            className="nf-input w-full rounded px-2 py-1 font-mono-tabular text-xs"
          />
        </div>
        <div>
          <label className="nf-muted-text mb-1 block text-[10px]">Espaço depois (pt)</label>
          <input
            type="number"
            min={0}
            max={120}
            step={1}
            value={spaceAfterPt}
            onChange={(e) => setSpaceAfterPt(Math.max(0, Number(e.target.value) || 0))}
            className="nf-input w-full rounded px-2 py-1 font-mono-tabular text-xs"
          />
        </div>
      </div>

      {/* Indents */}
      <div className="mb-3 grid grid-cols-3 gap-2">
        <div>
          <label className="nf-muted-text mb-1 block text-[10px]">1ª linha (cm)</label>
          <input
            type="number"
            min={-5}
            max={10}
            step={0.1}
            value={firstLineCm}
            onChange={(e) => setFirstLineCm(Number(e.target.value) || 0)}
            className="nf-input w-full rounded px-2 py-1 font-mono-tabular text-xs"
          />
        </div>
        <div>
          <label className="nf-muted-text mb-1 block text-[10px]">Esq. (cm)</label>
          <input
            type="number"
            min={0}
            max={10}
            step={0.1}
            value={leftIndentCm}
            onChange={(e) => setLeftIndentCm(Math.max(0, Number(e.target.value) || 0))}
            className="nf-input w-full rounded px-2 py-1 font-mono-tabular text-xs"
          />
        </div>
        <div>
          <label className="nf-muted-text mb-1 block text-[10px]">Dir. (cm)</label>
          <input
            type="number"
            min={0}
            max={10}
            step={0.1}
            value={rightIndentCm}
            onChange={(e) => setRightIndentCm(Math.max(0, Number(e.target.value) || 0))}
            className="nf-input w-full rounded px-2 py-1 font-mono-tabular text-xs"
          />
        </div>
      </div>

      <div className="nf-border flex items-center justify-end gap-2 border-t pt-2.5">
        <button
          type="button"
          onClick={onClose}
          className="nf-muted-text rounded px-2.5 py-1 text-[11px] hover:text-[var(--nf-text)]"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={handleApplyAll}
          className="nf-btn-primary inline-flex items-center gap-1 rounded px-3 py-1 text-[11px] font-medium"
        >
          <Check className="h-3.5 w-3.5" />
          Aplicar ao parágrafo
        </button>
      </div>
    </div>
  );
};
