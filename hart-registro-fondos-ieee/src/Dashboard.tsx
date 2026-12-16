'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { categoryLabel, CATEGORIES, money, type Expense, type Lang } from './domain';
import ExpenseForm, { DRAFT_KEY, loadHartDraft } from './ExpenseForm';
import styles from './Hart.module.css';

const EXPORT_OPTIONS: { lang: Lang; label: string; file: string }[] = [
  { lang: 'es', label: 'Español', file: 'Rendicion_IEEE_HART_2026.xlsx' },
  { lang: 'en', label: 'English', file: 'Expense_Report_IEEE_HART_2026.xlsx' },
];

export default function HartDashboard({ budget }: { budget: number }) {
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [exportingLang, setExportingLang] = useState<Lang | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const formAnchorRef = useRef<HTMLDivElement>(null);

  // Restore an in-progress edit draft if the browser reloaded mid-edit (matching STLC).
  useEffect(() => {
    const saved = loadHartDraft();
    if (saved?.editId) {
      setEditingId(saved.editId);
      setFormOpen(true);
    }
  }, []);

  // Drop stale edit draft if the target expense was deleted.
  useEffect(() => {
    if (!expenses || !editingId) return;
    if (expenses.some(e => e.id === editingId)) return;
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
    setEditingId(null);
    setFormOpen(false);
  }, [expenses, editingId]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const close = (e: MouseEvent | TouchEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) setExportMenuOpen(false);
    };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setExportMenuOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
      document.removeEventListener('keydown', esc);
    };
  }, [exportMenuOpen]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/hart/gastos', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setExpenses(data); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudieron cargar los gastos.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const openNew = () => {
    setEditingId(null);
    setFormOpen(true);
  };
  const openEdit = (e: Expense) => {
    setEditingId(e.id);
    setFormOpen(true);
    requestAnimationFrame(() => formAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
  };

  const editingExpense = editingId ? expenses?.find(e => e.id === editingId) ?? null : null;
  const total = expenses?.reduce((sum, e) => sum + Number(e.amount_usd), 0) ?? 0;

  const remove = async (e: Expense) => {
    if (!confirm(`¿Eliminar el gasto de ${e.proveedor} (${money(Number(e.amount_usd))}) y su comprobante?`)) return;
    try {
      const response = await fetch('/api/hart/gastos', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: e.id }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error);
      if (editingId === e.id) closeForm();
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo eliminar.'); }
  };

  const exportFile = async (opt: (typeof EXPORT_OPTIONS)[number]) => {
    setExportMenuOpen(false);
    setExportingLang(opt.lang);
    try {
      const response = await fetch(`/api/hart/export?lang=${opt.lang}`);
      if (!response.ok) throw new Error('No se pudo generar el Excel.');
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = opt.file;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo exportar.'); }
    finally { setExportingLang(null); }
  };
  const exporting = exportingLang !== null;
  return <main className={styles.page}>
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>Travel Grant · 2026</p><h1 className={styles.title}>IEEE HART</h1><p className={styles.muted}>Tus gastos de viaje, reunidos en dólares.</p></div>
      <div className={styles.exportWrap} ref={exportMenuRef}>
        <button
          type="button"
          className={styles.secondary}
          disabled={exporting || !expenses}
          aria-haspopup="menu"
          aria-expanded={exportMenuOpen}
          onClick={() => setExportMenuOpen((o) => !o)}
        >
          {exportingLang === 'en' ? 'Traduciendo…' : exporting ? 'Exportando…' : 'Exportar Excel ▾'}
        </button>
        {exportMenuOpen && (
          <div role="menu" className={styles.exportMenu}>
            <p className={styles.exportMenuLabel}>Idioma del reporte</p>
            {EXPORT_OPTIONS.map((opt) => (
              <button
                key={opt.lang}
                type="button"
                role="menuitem"
                className={styles.exportMenuItem}
                onClick={() => void exportFile(opt)}
              >
                <span>{opt.label}</span>
                <span className={styles.exportMenuTag}>{opt.lang}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </header>
    {error && <p className={styles.error} role="alert">{error} {expenses ? 'Los totales mostrados pueden no estar actualizados.' : ''}</p>}
    <section className={styles.card} aria-label="Presupuesto HART">
      <div className={styles.budget}>
        <div><p className={styles.muted}>Presupuesto USD</p><p className={styles.metric}>{money(budget)}</p></div>
        <div><p className={styles.muted}>Gastado USD</p><p className={styles.metric}>{expenses ? money(total) : '—'}</p></div>
        <div><p className={styles.muted}>Disponible USD</p><p className={styles.metric}>{expenses ? money(budget - total) : '—'}</p></div>
      </div>
      {expenses && <><progress className={styles.progress} max={budget} value={Math.min(total, budget)} aria-label="Presupuesto utilizado" /><p className={styles.muted}>{(total / budget * 100).toFixed(1)}% utilizado{total > budget ? ' · Presupuesto excedido' : ''}</p></>}
    </section>
    <div className={styles.header} ref={formAnchorRef}><h2 className={styles.sectionTitle}>Gastos de viaje</h2><div className={styles.actions}>
      <button className={styles.secondary} disabled={loading} onClick={() => void load()}>{loading ? 'Cargando…' : 'Actualizar'}</button>
      <button className={styles.button} onClick={openNew}>Nuevo gasto</button>
    </div></div>
    {formOpen && (!editingId || editingExpense) && (
      <ExpenseForm
        key={editingExpense?.id ?? 'new'}
        expense={editingExpense ?? undefined}
        onClose={closeForm}
        onSaved={() => { closeForm(); void load(); }}
      />
    )}
    {expenses?.length === 0 && <section className={styles.card}><h3 className={styles.sectionTitle}>Tu primer gasto de viaje</h3><p className={styles.muted}>Registra el importe en USD, EUR o BOB. Conservaremos la tasa y el respaldo de cada compra.</p></section>}
    {!!expenses?.length && <>
      <section className={styles.card} aria-label="Resumen por categoría">{CATEGORIES.map(([id, label]) => {
        const sum = expenses.filter(e => e.categoria === id).reduce((s, e) => s + Number(e.amount_usd), 0);
        return sum > 0 ? <div className={styles.category} key={id}><span>{label}</span><strong>{money(sum)}</strong></div> : null;
      })}</section>
      <section className={styles.card} aria-label="Lista de gastos HART">{expenses.map(e => <article className={styles.row} key={e.id}>
        <div className={styles.rowTop}><div><strong>{e.proveedor}</strong><p className={styles.muted}>{e.fecha} · {categoryLabel(e.categoria)}</p></div><strong>{money(Number(e.amount_usd))}</strong></div>
        <p className={styles.muted}>{money(Number(e.original_amount), e.original_currency)} · 1 {e.original_currency} = {e.exchange_rate} USD</p>
        {e.descripcion && <p className={styles.muted}>{e.descripcion}</p>}
        <div className={styles.actions} style={{ marginTop: 12 }}>
          <a className={styles.link} href={e.pdf_url} target="_blank" rel="noreferrer">{e.has_receipt ? 'Ver comprobante' : 'Ver declaración firmada'}</a>
          <a className={styles.link} href={`${e.pdf_url}?descargar=1`}>Descargar PDF</a>
          <button type="button" className={styles.secondary} aria-label={`Editar gasto de ${e.proveedor}`} onClick={() => openEdit(e)}>Editar</button>
          <button type="button" className={styles.secondary} onClick={() => void remove(e)}>Eliminar</button>
        </div>
      </article>)}</section>
    </>}
  </main>;
}
