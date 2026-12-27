import { PageHeader, PageShell, PinGate } from "@/components/game/PageShell";
import { trpc } from "@/lib/trpc";
import { cn } from "@/lib/utils";
import { DIFFICULTY_LABELS, DIFFICULTY_POINTS, DIFFICULTIES, QUESTION_TYPE_LABELS, type Difficulty, type QuestionType } from "@shared/quiz/types";
import { Copy, FileUp, Pencil, Plus, Search, Shield, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

const PIN_KEY = "cdlp.adminPin";

type Tab = "resumen" | "preguntas" | "categorias" | "revision" | "importar" | "duplicados" | "seguridad";

type Draft = {
  id?: number;
  categoryId: number;
  difficulty: Difficulty;
  type: QuestionType;
  prompt: string;
  correctAnswer: string;
  options: string;
  explanation: string;
  source: string;
  imageUrl: string;
  multiplier: number;
  isDemo: boolean;
};

function emptyDraft(categoryId: number): Draft {
  return { categoryId, difficulty: "media", type: "multiple", prompt: "", correctAnswer: "", options: "", explanation: "", source: "", imageUrl: "", multiplier: 1, isDemo: false };
}

export default function Admin() {
  const [pin, setPin] = useState<string | null>(() => sessionStorage.getItem(PIN_KEY));
  const verify = trpc.admin.verify.useMutation({ onError: e => toast.error(e.message) });

  // Valida el PIN guardado al cargar.
  const [checked, setChecked] = useState(!sessionStorage.getItem(PIN_KEY));
  useEffect(() => {
    const saved = sessionStorage.getItem(PIN_KEY);
    if (saved && !checked) {
      verify.mutateAsync({ pin: saved }).then(() => setChecked(true)).catch(() => {
        sessionStorage.removeItem(PIN_KEY);
        setPin(null);
        setChecked(true);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!pin)
    return (
      <PageShell>
        <PageHeader title="Administración" />
        <PinGate
          loading={verify.isPending}
          error={verify.error?.message}
          onSubmit={p => {
            verify.mutate(
              { pin: p },
              {
                onSuccess: () => {
                  sessionStorage.setItem(PIN_KEY, p);
                  setPin(p);
                  setChecked(true);
                },
              },
            );
          }}
        />
      </PageShell>
    );
  if (!checked) return <PageShell><PageHeader title="Administración" /></PageShell>;

  return <AdminPanel pin={pin} onLogout={() => { sessionStorage.removeItem(PIN_KEY); setPin(null); }} />;
}

function AdminPanel({ pin, onLogout }: { pin: string; onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>("resumen");
  const totals = trpc.catalog.totals.useQuery();
  const tabs: { id: Tab; label: string }[] = [
    { id: "resumen", label: "Resumen" },
    { id: "preguntas", label: "Preguntas" },
    { id: "revision", label: "Revisión" },
    { id: "categorias", label: "Categorías" },
    { id: "importar", label: "Importar CSV/JSON" },
    { id: "duplicados", label: "Duplicados" },
    { id: "seguridad", label: "Seguridad" },
  ];
  return (
    <PageShell>
      <PageHeader
        title="Administración"
        right={
          <button onClick={onLogout} className="btn-ghost-stage rounded px-3 py-2 text-xs uppercase">Cerrar sesión</button>
        }
      />
      <div className="mx-auto max-w-6xl px-4 py-4">
        <div className="flex items-center gap-4 text-sm">
          <span className="rounded bg-[#E8B923]/15 px-3 py-1 font-display text-lg text-[#F6D77A]">
            {totals.data ? `${totals.data.real.toLocaleString("es-BO")} verificadas` : "…"}
          </span>
          {totals.data && <span className="text-white/40">{totals.data.demo} DEMO · {totals.data.total} en total</span>}
        </div>
        <div className="mt-4 flex gap-1 overflow-x-auto scrollbar-thin">
          {tabs.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn("whitespace-nowrap rounded-t px-4 py-2 font-condensed uppercase", tab === t.id ? "bg-[#C8102E] text-white" : "bg-white/5 text-white/60 hover:bg-white/10")}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="card-stage rounded-b-lg rounded-tr-lg p-4">
          {tab === "resumen" && <SummaryTab pin={pin} />}
          {tab === "preguntas" && <QuestionsTab pin={pin} />}
          {tab === "revision" && <ReviewTab pin={pin} />}
          {tab === "categorias" && <CategoriesTab pin={pin} />}
          {tab === "importar" && <ImportTab pin={pin} />}
          {tab === "duplicados" && <DuplicatesTab pin={pin} />}
          {tab === "seguridad" && <SecurityTab pin={pin} />}
        </div>
      </div>
    </PageShell>
  );
}

function SummaryTab({ pin }: { pin: string }) {
  const cats = trpc.catalog.categories.useQuery();
  const sum = trpc.catalog.summary.useQuery();
  const dup = trpc.admin.duplicates.useQuery({ pin });
  const cell = "px-2 py-1.5 text-right tabular-nums";
  const rows = cats.data ?? [];
  const t = rows.reduce(
    (a, c) => ({ total: a.total + c.real, facil: a.facil + c.facil, media: a.media + c.media, dificil: a.dificil + c.dificil, muy_dificil: a.muy_dificil + c.muy_dificil, experto: a.experto + c.experto, bolivia: a.bolivia + c.bolivia, internacional: a.internacional + c.internacional }),
    { total: 0, facil: 0, media: 0, dificil: 0, muy_dificil: 0, experto: 0, bolivia: 0, internacional: 0 },
  );
  const s = sum.data;
  const Card = ({ label, value, sub, tone }: { label: string; value: string | number; sub?: string; tone?: string }) => (
    <div className="rounded-lg border border-white/10 bg-black/40 p-3">
      <div className="font-condensed text-xs uppercase tracking-widest text-white/50">{label}</div>
      <div className={cn("font-display text-3xl", tone ?? "text-[#F6D77A]")}>{value}</div>
      {sub && <div className="text-xs text-white/40">{sub}</div>}
    </div>
  );
  const pct = (n?: number) => (s && s.total ? `${Math.round((n ?? 0) / s.total * 100)} %` : undefined);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card label="Total real (no DEMO)" value={s ? s.total.toLocaleString("es-BO") : "…"} sub="activas en la base de datos" />
        <Card label="Bolivianas" value={s ? s.bolivia.toLocaleString("es-BO") : "…"} sub={pct(s?.bolivia)} />
        <Card label="Internacionales" value={s ? s.internacional.toLocaleString("es-BO") : "…"} sub={pct(s?.internacional)} />
        <Card label="Duplicados detectados" value={dup.data ? dup.data.length : "…"} sub="mismo enunciado normalizado" tone={dup.data?.length ? "text-[#FF8C00]" : undefined} />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {DIFFICULTIES.map(d => (
          <Card key={d} label={DIFFICULTY_LABELS[d]} value={s?.porDificultad[d]?.toLocaleString("es-BO") ?? "…"} sub={`${DIFFICULTY_POINTS[d]} pts`} />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Card label="Pendientes de revisión" value={s?.pendientes ?? "…"} sub="preguntas sin verificar" tone={s?.pendientes ? "text-[#FF8C00]" : undefined} />
        <Card label="Observadas" value={s?.observadas ?? "…"} sub="marcadas para revisión editorial" tone={s?.observadas ? "text-[#FF8C00]" : undefined} />
      </div>
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full min-w-[52rem] text-sm">
          <thead className="text-left font-condensed uppercase tracking-wide text-white/50">
            <tr className="border-b border-white/10">
              <th className="px-2 py-1.5">Categoría</th>
              {DIFFICULTIES.map(d => <th key={d} className="px-2 py-1.5 text-right">{DIFFICULTY_LABELS[d]}</th>)}
              <th className="px-2 py-1.5 text-right">Bolivia</th>
              <th className="px-2 py-1.5 text-right">Intern.</th>
              <th className="px-2 py-1.5 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(c => (
              <tr key={c.id} className="border-b border-white/5">
                <td className="px-2 py-1.5">
                  <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />
                  {c.name}
                  {!c.active && <span className="ml-1 text-xs text-white/40">(inactiva)</span>}
                </td>
                {DIFFICULTIES.map(d => <td key={d} className={cn(cell, c[d] < 12 && "text-[#FF8C00]")}>{c[d]}</td>)}
                <td className={cell}>{c.bolivia}</td>
                <td className={cell}>{c.internacional}</td>
                <td className={cn(cell, "font-semibold text-[#F6D77A]")}>{c.real}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className="px-2 py-1.5">Total</td>
              {DIFFICULTIES.map(d => <td key={d} className={cell}>{t[d]}</td>)}
              <td className={cell}>{t.bolivia}</td>
              <td className={cell}>{t.internacional}</td>
              <td className={cn(cell, "text-[#F6D77A]")}>{t.total}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs text-white/40">En naranja: menos de 12 preguntas en ese nivel. Se cuentan solo preguntas activas.</p>
    </div>
  );
}

function ReviewTab({ pin }: { pin: string }) {
  const q = trpc.catalog.reviewQueue.useQuery({ pin });
  if (q.isLoading) return <div className="p-4 text-white/50">Cargando…</div>;
  if (q.error) return <div className="p-4 text-[#FF8C00]">{q.error.message}</div>;
  if (!q.data?.length) return <p className="p-2 text-sm text-white/50">No hay preguntas pendientes de revisión ni observadas.</p>;
  return (
    <div className="flex flex-col gap-2">
      {q.data.map(r => (
        <div key={r.id} className="rounded border border-white/10 bg-black/40 p-3 text-sm">
          <div className="flex flex-wrap items-center gap-2 text-xs text-white/50">
            <span className={cn("rounded px-1.5 py-0.5 uppercase", r.reviewStatus === "observada" ? "bg-[#FF8C00]/20 text-[#FF8C00]" : "bg-white/10")}>{r.reviewStatus}</span>
            <span>{r.category}</span>·<span>{DIFFICULTY_LABELS[r.difficulty]}</span>·<span>{r.context ?? "sin contexto"}</span>
            {r.isDemo && <span>· DEMO</span>}
          </div>
          <div className="mt-1 font-semibold">{r.prompt}</div>
          <div className="text-white/70">Respuesta: {r.correctAnswer}</div>
          {r.reviewNotes && <div className="mt-1 text-xs text-white/50">Nota: {r.reviewNotes}</div>}
        </div>
      ))}
    </div>
  );
}

function QuestionsTab({ pin }: { pin: string }) {
  const cats = trpc.catalog.categories.useQuery();
  const [filters, setFilters] = useState<{ categoryId?: number; difficulty?: Difficulty; type?: QuestionType; demo: "all" | "only" | "real"; search: string; page: number }>({ demo: "all", search: "", page: 1 });
  const [searchInput, setSearchInput] = useState("");
  const list = trpc.catalog.list.useQuery({ ...filters, pageSize: 25 });
  const utils = trpc.useUtils();
  const refresh = () => {
    utils.catalog.list.invalidate();
    utils.catalog.categories.invalidate();
    utils.catalog.totals.invalidate();
  };
  const del = trpc.admin.deleteQuestion.useMutation({ onSuccess: () => { toast.success("Pregunta eliminada"); refresh(); }, onError: e => toast.error(e.message) });
  const [draft, setDraft] = useState<Draft | null>(null);
  const pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / 25));

  const selectCls = "rounded border border-white/15 bg-black/60 px-2 py-2 text-sm";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <div className="flex min-w-48 flex-1 items-center gap-2 rounded border border-white/15 bg-black/60 px-2">
          <Search className="h-4 w-4 text-white/40" />
          <input
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            onKeyDown={e => e.key === "Enter" && setFilters(f => ({ ...f, search: searchInput, page: 1 }))}
            placeholder="Buscar enunciado, respuesta o fuente…"
            className="w-full bg-transparent py-2 text-sm outline-none"
          />
        </div>
        <select className={selectCls} value={filters.categoryId ?? ""} onChange={e => setFilters(f => ({ ...f, categoryId: e.target.value ? Number(e.target.value) : undefined, page: 1 }))}>
          <option value="">Todas las categorías</option>
          {cats.data?.map(c => <option key={c.id} value={c.id}>{c.name} ({c.real})</option>)}
        </select>
        <select className={selectCls} value={filters.difficulty ?? ""} onChange={e => setFilters(f => ({ ...f, difficulty: (e.target.value || undefined) as Difficulty | undefined, page: 1 }))}>
          <option value="">Toda dificultad</option>
          {DIFFICULTIES.map(d => <option key={d} value={d}>{DIFFICULTY_LABELS[d]}</option>)}
        </select>
        <select className={selectCls} value={filters.type ?? ""} onChange={e => setFilters(f => ({ ...f, type: (e.target.value || undefined) as QuestionType | undefined, page: 1 }))}>
          <option value="">Todo tipo</option>
          {Object.entries(QUESTION_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className={selectCls} value={filters.demo} onChange={e => setFilters(f => ({ ...f, demo: e.target.value as typeof f.demo, page: 1 }))}>
          <option value="all">Todas</option>
          <option value="real">Solo verificadas</option>
          <option value="only">Solo DEMO</option>
        </select>
        <button onClick={() => setDraft(emptyDraft(cats.data?.[0]?.id ?? 0))} className="btn-pelea flex items-center gap-1 rounded px-3 py-2 text-sm">
          <Plus className="h-4 w-4" /> Nueva
        </button>
      </div>

      {draft && <QuestionForm pin={pin} draft={draft} onClose={() => setDraft(null)} onSaved={() => { setDraft(null); refresh(); }} />}

      <div className="flex flex-col divide-y divide-white/5">
        {list.isLoading && <div className="p-3 text-white/40">Cargando…</div>}
        {list.data?.rows.length === 0 && <div className="p-3 text-white/40">No hay preguntas con esos filtros.</div>}
        {list.data?.rows.map(q => (
          <div key={q.id} className="flex items-start gap-3 py-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-wide">
                <span className="text-[#E8B923]">{q.categoryName}</span>
                <span className="text-white/50">{DIFFICULTY_LABELS[q.difficulty]} · {QUESTION_TYPE_LABELS[q.type]}</span>
                {q.multiplier > 1 && <span className="text-[#FF1F3D]">×{q.multiplier}</span>}
                {q.isDemo && <span className="rounded bg-white/10 px-1 text-white/60">DEMO</span>}
              </div>
              <div className="mt-0.5 text-sm">{q.prompt}</div>
              <div className="text-xs text-[#F6D77A]">✓ {q.correctAnswer}</div>
              {q.source && <div className="truncate text-[11px] text-white/30">Fuente: {q.source}</div>}
            </div>
            <button
              onClick={() =>
                setDraft({
                  id: q.id,
                  categoryId: q.categoryId,
                  difficulty: q.difficulty,
                  type: q.type,
                  prompt: q.prompt,
                  correctAnswer: q.correctAnswer,
                  options: (q.options ?? []).join(" | "),
                  explanation: q.explanation ?? "",
                  source: q.source ?? "",
                  imageUrl: q.imageUrl ?? "",
                  multiplier: q.multiplier,
                  isDemo: q.isDemo,
                })
              }
              className="rounded p-2 text-white/50 hover:bg-white/10"
              title="Editar"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button onClick={() => confirm("¿Eliminar esta pregunta?") && del.mutate({ pin, id: q.id })} className="rounded p-2 text-white/40 hover:bg-white/10 hover:text-red-400" title="Eliminar">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button disabled={filters.page <= 1} onClick={() => setFilters(f => ({ ...f, page: f.page - 1 }))} className="btn-ghost-stage rounded px-3 py-1 disabled:opacity-30">←</button>
          <span>{filters.page} / {pages}</span>
          <button disabled={filters.page >= pages} onClick={() => setFilters(f => ({ ...f, page: f.page + 1 }))} className="btn-ghost-stage rounded px-3 py-1 disabled:opacity-30">→</button>
        </div>
      )}
    </div>
  );
}

function QuestionForm({ pin, draft, onClose, onSaved }: { pin: string; draft: Draft; onClose: () => void; onSaved: () => void }) {
  const cats = trpc.catalog.categories.useQuery();
  const [d, setD] = useState(draft);
  const create = trpc.admin.createQuestion.useMutation({ onSuccess: () => { toast.success("Pregunta creada"); onSaved(); }, onError: e => toast.error(e.message) });
  const update = trpc.admin.updateQuestion.useMutation({ onSuccess: () => { toast.success("Pregunta actualizada"); onSaved(); }, onError: e => toast.error(e.message) });
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD(x => ({ ...x, [k]: v }));
  const input = "w-full rounded border border-white/15 bg-black/60 px-3 py-2 text-sm outline-none focus:border-[#C8102E]";

  const save = () => {
    const options = d.type === "multiple" ? d.options.split("|").map(s => s.trim()).filter(Boolean) : d.type === "verdadero_falso" ? ["Verdadero", "Falso"] : [];
    const question = {
      categoryId: d.categoryId,
      difficulty: d.difficulty,
      type: d.type,
      prompt: d.prompt,
      correctAnswer: d.correctAnswer,
      options,
      explanation: d.explanation || null,
      source: d.source || null,
      imageUrl: d.imageUrl || null,
      multiplier: d.multiplier,
      isDemo: d.isDemo,
    };
    if (!question.categoryId) return toast.error("Selecciona una categoría");
    if (d.id) update.mutate({ pin, id: d.id, question });
    else create.mutate({ pin, question });
  };

  return (
    <div className="rounded-lg border border-[#C8102E]/40 bg-black/50 p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xl uppercase">{d.id ? "Editar pregunta" : "Nueva pregunta"}</h3>
        <button onClick={onClose} className="text-sm text-white/50 hover:text-white">Cancelar</button>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <label className="text-xs text-white/50">Categoría
          <select className={cn(input, "mt-1")} value={d.categoryId} onChange={e => set("categoryId", Number(e.target.value))}>
            {cats.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label className="text-xs text-white/50">Dificultad
          <select className={cn(input, "mt-1")} value={d.difficulty} onChange={e => set("difficulty", e.target.value as Difficulty)}>
            {DIFFICULTIES.map(x => <option key={x} value={x}>{DIFFICULTY_LABELS[x]}</option>)}
          </select>
        </label>
        <label className="text-xs text-white/50">Tipo
          <select className={cn(input, "mt-1")} value={d.type} onChange={e => set("type", e.target.value as QuestionType)}>
            {Object.entries(QUESTION_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="text-xs text-white/50 md:col-span-3">Enunciado
          <textarea className={cn(input, "mt-1")} rows={2} value={d.prompt} onChange={e => set("prompt", e.target.value)} />
        </label>
        <label className="text-xs text-white/50">Respuesta correcta
          {d.type === "verdadero_falso" ? (
            <select className={cn(input, "mt-1")} value={d.correctAnswer || "Verdadero"} onChange={e => set("correctAnswer", e.target.value)}>
              <option>Verdadero</option>
              <option>Falso</option>
            </select>
          ) : (
            <input className={cn(input, "mt-1")} value={d.correctAnswer} onChange={e => set("correctAnswer", e.target.value)} />
          )}
        </label>
        {d.type === "multiple" && (
          <label className="text-xs text-white/50 md:col-span-2">Alternativas (separadas con |)
            <input className={cn(input, "mt-1")} value={d.options} onChange={e => set("options", e.target.value)} placeholder="París | Lyon | Marsella | Niza" />
          </label>
        )}
        {d.type === "visual" && (
          <label className="text-xs text-white/50 md:col-span-2">URL de la imagen
            <input className={cn(input, "mt-1")} value={d.imageUrl} onChange={e => set("imageUrl", e.target.value)} placeholder="https://…" />
          </label>
        )}
        <label className="text-xs text-white/50 md:col-span-2">Explicación (opcional)
          <input className={cn(input, "mt-1")} value={d.explanation} onChange={e => set("explanation", e.target.value)} />
        </label>
        <label className="text-xs text-white/50">Fuente de verificación
          <input className={cn(input, "mt-1")} value={d.source} onChange={e => set("source", e.target.value)} placeholder="Wikipedia, FIFA…" />
        </label>
        <label className="text-xs text-white/50">Multiplicador (pregunta especial)
          <input type="number" min={1} max={10} className={cn(input, "mt-1")} value={d.multiplier} onChange={e => set("multiplier", Math.max(1, Math.min(10, Number(e.target.value) || 1)))} />
        </label>
        <label className="flex items-center gap-2 self-end text-sm text-white/70">
          <input type="checkbox" checked={d.isDemo} onChange={e => set("isDemo", e.target.checked)} /> Marcar como DEMO
        </label>
      </div>
      <button onClick={save} disabled={create.isPending || update.isPending} className="btn-pelea mt-4 rounded px-5 py-2">
        Guardar pregunta
      </button>
    </div>
  );
}

function CategoriesTab({ pin }: { pin: string }) {
  const cats = trpc.catalog.categories.useQuery();
  const utils = trpc.useUtils();
  const refresh = () => { utils.catalog.categories.invalidate(); utils.catalog.totals.invalidate(); };
  const update = trpc.admin.updateCategory.useMutation({ onSuccess: refresh, onError: e => toast.error(e.message) });
  const create = trpc.admin.createCategory.useMutation({
    onSuccess: () => { toast.success("Categoría creada"); setNewName(""); refresh(); },
    onError: e => toast.error(e.message),
  });
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState("#C8102E");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Nombre de la nueva categoría" className="min-w-52 flex-1 rounded border border-white/15 bg-black/60 px-3 py-2 text-sm" />
        <input type="color" value={newColor} onChange={e => setNewColor(e.target.value)} className="h-10 w-12 rounded bg-black" title="Color" />
        <button onClick={() => create.mutate({ pin, name: newName, color: newColor })} disabled={newName.trim().length < 2} className="btn-pelea rounded px-4 py-2 text-sm">Crear categoría</button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {cats.data?.map(c => (
          <div key={c.id} className={cn("flex items-center gap-2 rounded border border-white/10 bg-black/40 p-2", !c.active && "opacity-50")}>
            <input type="color" value={c.color} onChange={e => update.mutate({ pin, id: c.id, color: e.target.value })} className="h-8 w-8 rounded bg-black" title="Color" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-condensed font-semibold uppercase">{c.name}</div>
              <div className="text-[11px] text-white/40">{c.real} verificadas · {c.total - c.real} DEMO</div>
            </div>
            <button onClick={() => update.mutate({ pin, id: c.id, active: !c.active })} className={cn("rounded px-2 py-1 text-[11px] uppercase", c.active ? "bg-white/10 text-white/70" : "bg-[#C8102E] text-white")}>
              {c.active ? "Activa" : "Inactiva"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function ImportTab({ pin }: { pin: string }) {
  const [text, setText] = useState("");
  const [format, setFormat] = useState<"auto" | "csv" | "json">("auto");
  const fileRef = useRef<HTMLInputElement>(null);
  const utils = trpc.useUtils();
  const imp = trpc.admin.import.useMutation({
    onSuccess: r => {
      utils.catalog.invalidate();
      if (r.dryRun) toast.info(`Revisión: ${r.toImport} preguntas listas, ${r.errors.length} con errores`);
      else toast.success(`Importadas ${r.imported} preguntas`);
    },
    onError: e => toast.error(e.message),
  });
  const result = imp.data;

  const example = `categoria,dificultad,enunciado,respuesta,opciones,explicacion,fuente,tipo,multiplicador
Fútbol,facil,¿Cuántos jugadores tiene cada equipo en cancha?,11,9|10|11|12,,Reglas IFAB,multiple,1
Ciencia,media,El agua hierve a 100 °C al nivel del mar,Verdadero,,,Enciclopedia,verdadero_falso,1`;

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded border border-white/10 bg-black/40 p-3 text-sm text-white/60">
        <p>CSV con encabezados o JSON (lista u objeto <code>{"{ questions: [...] }"}</code>). Columnas: <b>categoria, dificultad</b> (facil/media/dificil/experto), <b>enunciado, respuesta, opciones</b> (separadas con |), explicacion, fuente, tipo (multiple, verdadero_falso, abierta, visual), multiplicador, imagen. Las categorías nuevas se crean automáticamente. Las importadas se guardan como <b>verificadas</b> (no DEMO): revísalas antes de usarlas en público.</p>
        <pre className="mt-2 overflow-x-auto rounded bg-black/60 p-2 text-[11px] text-white/50">{example}</pre>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input ref={fileRef} type="file" accept=".csv,.json,.txt,text/csv,application/json" className="hidden" onChange={async e => { const f = e.target.files?.[0]; if (f) setText(await f.text()); e.target.value = ""; }} />
        <button onClick={() => fileRef.current?.click()} className="btn-ghost-stage flex items-center gap-2 rounded px-4 py-2 text-sm"><FileUp className="h-4 w-4" /> Cargar archivo</button>
        <select value={format} onChange={e => setFormat(e.target.value as typeof format)} className="rounded border border-white/15 bg-black/60 px-2 py-2 text-sm">
          <option value="auto">Detectar formato</option>
          <option value="csv">CSV</option>
          <option value="json">JSON</option>
        </select>
      </div>
      <textarea value={text} onChange={e => setText(e.target.value)} rows={10} placeholder="Pega aquí el CSV o JSON…" className="w-full rounded border border-white/15 bg-black/60 px-3 py-2 font-mono text-xs outline-none" />
      <div className="flex flex-wrap gap-2">
        <button onClick={() => imp.mutate({ pin, text, format, dryRun: true })} disabled={!text.trim() || imp.isPending} className="btn-ghost-stage rounded px-4 py-2 text-sm">Revisar sin importar</button>
        <button onClick={() => confirm("¿Importar estas preguntas al banco?") && imp.mutate({ pin, text, format, dryRun: false })} disabled={!text.trim() || imp.isPending} className="btn-pelea rounded px-4 py-2">Importar</button>
      </div>
      {result && (
        <div className="rounded border border-white/10 bg-black/40 p-3 text-sm">
          <div className="font-display text-lg">{result.dryRun ? "Revisión" : "Resultado"}</div>
          <div>{result.dryRun ? result.toImport : result.imported} preguntas {result.dryRun ? "válidas" : "importadas"} · {result.errors.length} errores</div>
          {result.unknownCategories.length > 0 && <div className="text-white/60">Categorías nuevas: {result.unknownCategories.join(", ")}</div>}
          {result.errors.length > 0 && (
            <ul className="mt-2 max-h-60 overflow-y-auto text-xs text-[#FF8C8C]">
              {result.errors.slice(0, 50).map((e, i) => <li key={i}>Fila {e.row}: {e.message}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function DuplicatesTab({ pin }: { pin: string }) {
  const dup = trpc.admin.duplicates.useQuery({ pin });
  const utils = trpc.useUtils();
  const del = trpc.admin.deleteQuestion.useMutation({ onSuccess: () => { utils.admin.duplicates.invalidate(); utils.catalog.invalidate(); }, onError: e => toast.error(e.message) });
  const groups = dup.data ?? [];
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-white/50">Preguntas con el mismo enunciado (ignorando acentos y mayúsculas). Revisa y elimina las que sobren.</p>
      {dup.isLoading && <div className="text-white/40">Analizando…</div>}
      {!dup.isLoading && groups.length === 0 && <div className="text-white/40">No se detectaron posibles duplicados.</div>}
      {groups.map((g, i) => (
        <div key={i} className="rounded border border-[#E8B923]/30 bg-[#E8B923]/5 p-3">
          <div className="flex items-center gap-2 font-condensed font-semibold uppercase"><Copy className="h-4 w-4 text-[#E8B923]" /> {g.items.length} coincidencias</div>
          <div className="mt-2 flex flex-col gap-1.5">
            {g.items.map(it => (
              <div key={it.id} className="flex items-center gap-3 rounded bg-black/40 px-3 py-2 text-sm">
                <span className="text-[#E8B923] text-xs uppercase">{it.categoryName}</span>
                <span className="flex-1">{it.prompt}</span>
                {it.isDemo && <span className="text-[10px] text-white/50">DEMO</span>}
                <button onClick={() => confirm("¿Eliminar esta pregunta?") && del.mutate({ pin, id: it.id })} className="rounded p-1.5 text-white/40 hover:text-red-400" title="Eliminar">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SecurityTab({ pin }: { pin: string }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const change = trpc.admin.changePin.useMutation({
    onSuccess: () => {
      toast.success("PIN actualizado");
      sessionStorage.setItem(PIN_KEY, a);
      setA("");
      setB("");
    },
    onError: e => toast.error(e.message),
  });
  const ok = a.length >= 4 && a === b;
  return (
    <div className="flex max-w-sm flex-col gap-3">
      <div className="flex items-center gap-2 font-display text-lg uppercase"><Shield className="h-5 w-5 text-[#E8B923]" /> Cambiar PIN de administración</div>
      <input type="password" value={a} onChange={e => setA(e.target.value)} placeholder="Nuevo PIN (mínimo 4)" className="rounded border border-white/15 bg-black/60 px-3 py-2" />
      <input type="password" value={b} onChange={e => setB(e.target.value)} placeholder="Repetir PIN" className="rounded border border-white/15 bg-black/60 px-3 py-2" />
      {b && a !== b && <div className="text-xs text-[#FF8C8C]">Los PIN no coinciden.</div>}
      <button onClick={() => change.mutate({ pin, newPin: a })} disabled={!ok || change.isPending} className="btn-pelea rounded px-4 py-2">Actualizar PIN</button>
      <p className="text-xs text-white/40">El PIN protege la administración del banco de preguntas. No compartas la pantalla de administración durante una partida.</p>
    </div>
  );
}
