import React, { useEffect, useMemo, useState } from 'react';
import { Award, Calendar, Pause, Play, RotateCcw, Save, Target, Timer, X } from 'lucide-react';
import type { Chapter, NovelForgeSettings, ProductivitySession, Project } from '../../types/novelforge';

interface ProductivityModalProps {
  project: Project;
  chapters: Chapter[];
  sessions: ProductivitySession[];
  settings: NovelForgeSettings;
  sessionNetWords: number;
  sessionAddedWords: number;
  sessionDeletedWords: number;
  elapsedSec: number;
  running: boolean;
  onToggleRunning: () => void;
  onResetTimer: () => void;
  onSaveSession: (durationSeconds: number) => Promise<void>;
  onUpdateGoals: (goals: { dailyWordGoal: number; weeklyWordGoal: number; monthlyWordGoal: number }) => Promise<void>;
  onClose: () => void;
}

function formatDuration(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const ProductivityModal: React.FC<ProductivityModalProps> = ({
  project,
  chapters,
  sessions,
  settings,
  sessionNetWords,
  sessionAddedWords,
  sessionDeletedWords,
  elapsedSec,
  running,
  onToggleRunning,
  onResetTimer,
  onSaveSession,
  onUpdateGoals,
  onClose,
}) => {
  const [saving, setSaving] = useState(false);
  const [dailyGoal, setDailyGoal] = useState(settings.dailyWordGoal);
  const [weeklyGoal, setWeeklyGoal] = useState(settings.weeklyWordGoal);
  const [monthlyGoal, setMonthlyGoal] = useState(settings.monthlyWordGoal);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const totalBookWords = useMemo(
    () => chapters.reduce((sum, ch) => sum + ch.wordCount, 0),
    [chapters]
  );

  const stats = useMemo(() => {
    const today = new Date();
    const todayIso = today.toISOString().slice(0, 10);

    const last14Days: Array<{ iso: string; label: string; words: number }> = [];
    const byDate = new Map<string, number>();

    for (const sess of sessions) {
      byDate.set(sess.dateIso, (byDate.get(sess.dateIso) ?? 0) + Math.max(0, sess.wordsAdded || sess.netWords));
    }

    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const persisted = byDate.get(iso) ?? 0;
      const liveExtra = iso === todayIso ? Math.max(0, sessionAddedWords) : 0;
      last14Days.push({
        iso,
        label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
        words: persisted + liveExtra,
      });
    }

    const todayWords = last14Days[last14Days.length - 1]?.words ?? 0;
    const weekWords = last14Days.slice(-7).reduce((s, d) => s + d.words, 0);

    const monthPrefix = todayIso.slice(0, 7);
    const monthWords =
      sessions
        .filter((s) => s.dateIso.startsWith(monthPrefix))
        .reduce((acc, s) => acc + Math.max(0, s.wordsAdded || s.netWords), 0) + Math.max(0, sessionAddedWords);

    const activeDays = last14Days.filter((d) => d.words > 0);
    const avgDailyPace =
      activeDays.length > 0
        ? Math.round(activeDays.reduce((s, d) => s + d.words, 0) / activeDays.length)
        : Math.max(1, dailyGoal);

    const remainingWords = Math.max(0, project.wordGoal - totalBookWords);
    const daysToFinish = remainingWords === 0 ? 0 : Math.ceil(remainingWords / Math.max(1, avgDailyPace));
    const estDate = new Date(today);
    estDate.setDate(today.getDate() + daysToFinish);

    const maxDayWords = Math.max(dailyGoal, ...last14Days.map((d) => d.words), 100);

    return {
      todayWords,
      weekWords,
      monthWords,
      last14Days,
      maxDayWords,
      avgDailyPace,
      remainingWords,
      daysToFinish,
      estDateStr: estDate.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }),
    };
  }, [sessions, sessionAddedWords, dailyGoal, project.wordGoal, totalBookWords]);

  const bookPct = project.wordGoal > 0 ? Math.min(100, Math.round((totalBookWords / project.wordGoal) * 100)) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="nf-modal-glass max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl p-6">
        <div className="flex items-center justify-between border-b nf-border pb-4">
          <div className="flex items-center gap-2">
            <Target className="nf-accent-text h-5 w-5" />
            <div>
              <h2 className="font-display text-lg font-semibold">
                Produtividade & Metas — {project.name}
              </h2>
              <p className="nf-muted-text text-xs">
                Acompanhamento real de ritmo, sessões gravadas e previsão de conclusão
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="nf-muted-text rounded p-1 hover:bg-sky-500/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {/* Stopwatch + Session Card */}
          <div className="nf-border rounded-xl border p-4">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="flex items-center gap-1.5">
                <Timer className="nf-accent-text h-4 w-4" />
                Cronômetro de Sessão
              </span>
              <span className="nf-muted-text font-mono-tabular">
                {elapsedSec > 0
                  ? `${Math.round((Math.max(0, sessionAddedWords) / Math.max(1, elapsedSec)) * 3600)} pal/h`
                  : '0 pal/h'}
              </span>
            </div>

            <div className="my-4 text-center font-mono-tabular text-3xl font-semibold tracking-tight">
              {formatDuration(elapsedSec)}
            </div>

            <div className="mb-4 grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="nf-surface-alt rounded p-2">
                <div className="nf-muted-text">Escritas</div>
                <div className="font-mono-tabular font-semibold text-emerald-400">
                  +{sessionAddedWords}
                </div>
              </div>
              <div className="nf-surface-alt rounded p-2">
                <div className="nf-muted-text">Cortadas</div>
                <div className="font-mono-tabular font-semibold text-rose-400">
                  -{sessionDeletedWords}
                </div>
              </div>
              <div className="nf-surface-alt rounded p-2">
                <div className="nf-muted-text">Saldo líquido</div>
                <div className="font-mono-tabular font-semibold">
                  {sessionNetWords >= 0 ? `+${sessionNetWords}` : sessionNetWords}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleRunning}
                className="nf-surface-alt nf-border inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-sky-500/15"
              >
                {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {running ? 'Pausar' : elapsedSec > 0 ? 'Retomar' : 'Iniciar'}
              </button>
              <button
                type="button"
                title="Zerar cronômetro"
                onClick={onResetTimer}
                className="nf-border nf-muted-text rounded-lg border p-1.5 hover:bg-sky-500/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  try {
                    await onSaveSession(elapsedSec);
                    onResetTimer();
                    setSavedNotice('Sessão registrada no histórico.');
                  } finally {
                    setSaving(false);
                  }
                }}
                className="nf-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                Registrar
              </button>
            </div>
            {savedNotice && <p className="mt-2 text-center text-[11px] text-emerald-400">{savedNotice}</p>}
          </div>

          {/* Goal Progress & Forecast */}
          <div className="rounded-xl border nf-border p-4">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="flex items-center gap-1.5">
                <Award className="nf-accent-text h-4 w-4" />
                Progresso & Previsão
              </span>
              <span className="font-mono-tabular">{bookPct}% do livro</span>
            </div>

            <div className="mt-3 space-y-3 text-xs">
              {(
                [
                  { label: 'Meta de hoje', val: stats.todayWords, goal: dailyGoal },
                  { label: 'Meta semanal', val: stats.weekWords, goal: weeklyGoal },
                  { label: 'Meta mensal', val: stats.monthWords, goal: monthlyGoal },
                ] as const
              ).map((item) => {
                const pct = item.goal > 0 ? Math.min(100, Math.round((item.val / item.goal) * 100)) : 0;
                return (
                  <div key={item.label}>
                    <div className="mb-1 flex justify-between text-[11px]">
                      <span className="nf-muted-text">{item.label}</span>
                      <span className="font-mono-tabular font-medium">
                        {item.val.toLocaleString('pt-BR')} / {item.goal.toLocaleString('pt-BR')} ({pct}%)
                      </span>
                    </div>
                    <div className="nf-surface-alt h-1.5 w-full overflow-hidden rounded-sm">
                      <div className="h-full bg-sky-500 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="nf-surface-alt mt-4 rounded-lg p-3 text-xs">
              <div className="flex items-center gap-1.5 font-medium">
                <Calendar className="nf-accent-text h-3.5 w-3.5" />
                Estimativa de conclusão do manuscrito
              </div>
              <p className="nf-muted-text mt-1 text-[11px]">
                {stats.remainingWords === 0 ? (
                  'Meta do livro atingida!'
                ) : (
                  <>
                    Faltam <strong className="font-mono-tabular">{stats.remainingWords.toLocaleString('pt-BR')}</strong>{' '}
                    palavras. Mantendo a média de{' '}
                    <strong className="font-mono-tabular">{stats.avgDailyPace.toLocaleString('pt-BR')}</strong> pal/dia,
                    conclusão prevista em <strong>{stats.estDateStr}</strong> ({stats.daysToFinish} dias).
                  </>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* 14-day bar chart */}
        <div className="nf-border mt-5 rounded-xl border p-4">
          <div className="mb-3 flex items-center justify-between text-xs font-semibold">
            <span>Histórico dos Últimos 14 Dias</span>
            <span className="nf-muted-text font-mono-tabular text-[11px] font-normal">
              Total da obra: {totalBookWords.toLocaleString('pt-BR')} palavras
            </span>
          </div>
          <div className="grid h-36 grid-cols-14 items-end gap-1.5 pt-4">
            {stats.last14Days.map((day) => {
              const heightPct = Math.max(4, Math.round((day.words / stats.maxDayWords) * 100));
              const metDaily = day.words >= dailyGoal;
              return (
                <div key={day.iso} className="flex h-full flex-col items-center justify-end gap-1">
                  <span className="nf-muted-text font-mono-tabular text-[9px]">
                    {day.words > 0 ? day.words : ''}
                  </span>
                  <div
                    title={`${day.label}: ${day.words} palavras`}
                    style={{ height: `${day.words === 0 ? 3 : heightPct}%` }}
                    className={`w-full rounded-t transition-all ${
                      day.words === 0
                        ? 'nf-surface-alt'
                        : metDaily
                        ? 'bg-emerald-500'
                        : 'bg-sky-500/80'
                    }`}
                  />
                  <span className="nf-muted-text font-mono-tabular text-[9px]">{day.label.slice(0, 2)}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Editable goals */}
        <div className="nf-border mt-5 flex flex-wrap items-end justify-between gap-3 rounded-xl border p-4 text-xs">
          <div className="grid flex-1 grid-cols-3 gap-3">
            <div>
              <label className="nf-muted-text mb-1 block text-[11px]">Meta diária</label>
              <input
                type="number"
                min={100}
                step={100}
                value={dailyGoal}
                onChange={(e) => setDailyGoal(Number(e.target.value) || 500)}
                className="nf-input w-full rounded px-2.5 py-1.5 font-mono-tabular"
              />
            </div>
            <div>
              <label className="nf-muted-text mb-1 block text-[11px]">Meta semanal</label>
              <input
                type="number"
                min={500}
                step={500}
                value={weeklyGoal}
                onChange={(e) => setWeeklyGoal(Number(e.target.value) || 3500)}
                className="nf-input w-full rounded px-2.5 py-1.5 font-mono-tabular"
              />
            </div>
            <div>
              <label className="nf-muted-text mb-1 block text-[11px]">Meta mensal</label>
              <input
                type="number"
                min={1000}
                step={1000}
                value={monthlyGoal}
                onChange={(e) => setMonthlyGoal(Number(e.target.value) || 15000)}
                className="nf-input w-full rounded px-2.5 py-1.5 font-mono-tabular"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await onUpdateGoals({
                dailyWordGoal: dailyGoal,
                weeklyWordGoal: weeklyGoal,
                monthlyWordGoal: monthlyGoal,
              });
              setSavedNotice('Metas atualizadas.');
            }}
            className="nf-btn-primary rounded-lg px-4 py-2 font-medium"
          >
            Salvar Metas
          </button>
        </div>
      </div>
    </div>
  );
};
