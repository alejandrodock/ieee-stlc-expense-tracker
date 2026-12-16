'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { CATEGORIES, CURRENCIES, RESPONSABLE_HART, convertedUsd, money, validateExpense, type Currency, type Expense, type ExpenseInput } from './domain';
import ReceiptPicker from './ReceiptPicker';
import styles from './Hart.module.css';

export const DRAFT_KEY = 'ieee:HART:draft:v1';
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
type Fields = {
  id: string;
  editId?: string;
  fecha: string;
  categoria: string;
  proveedor: string;
  descripcion: string;
  amount: string;
  currency: Currency;
  rate: string;
  has_receipt: boolean;
  signer_name: string;
  rate_source: 'api' | 'manual';
  rate_date: string | null;
};
const fresh = (): Fields => ({
  id: crypto.randomUUID(),
  fecha: today(),
  categoria: 'vuelos',
  proveedor: '',
  descripcion: '',
  amount: '',
  currency: 'USD',
  rate: '1',
  has_receipt: true,
  signer_name: RESPONSABLE_HART.nombre,
  rate_source: 'api',
  rate_date: null,
});
const fromExpense = (expense: Expense): Fields => ({
  id: expense.id,
  editId: expense.id,
  fecha: expense.fecha,
  categoria: expense.categoria,
  proveedor: expense.proveedor,
  descripcion: expense.descripcion ?? '',
  amount: String(expense.original_amount),
  currency: expense.original_currency,
  rate: String(expense.exchange_rate),
  has_receipt: expense.has_receipt,
  signer_name: expense.signer_name?.trim() || RESPONSABLE_HART.nombre,
  rate_source: expense.rate_source,
  rate_date: expense.rate_date ?? null,
});

export function loadHartDraft(): Partial<Fields> | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export default function ExpenseForm({ expense, onSaved, onClose }: { expense?: Expense; onSaved: () => void; onClose: () => void }) {
  const editing = Boolean(expense);
  const [fields, setFields] = useState<Fields | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [rateNote, setRateNote] = useState('');
  const [rateLoading, setRateLoading] = useState(false);
  const requestId = useRef(0);
  const manual = useRef(false);
  const preserveSavedRate = useRef(false);

  useEffect(() => {
    try {
      const saved = loadHartDraft();
      const sameScope = saved && (saved.editId ?? null) === (expense?.id ?? null) && CURRENCIES.includes(saved.currency as Currency);
      const initial = sameScope
        ? { ...(expense ? fromExpense(expense) : fresh()), ...saved, editId: expense?.id }
        : expense
          ? fromExpense(expense)
          : fresh();
      if (!initial.signer_name?.trim()) initial.signer_name = RESPONSABLE_HART.nombre;
      manual.current = initial.rate_source === 'manual';
      // When editing an existing non-USD expense, keep its recorded historical rate unless the user changes currency or clicks refresh.
      preserveSavedRate.current = Boolean(expense && initial.currency !== 'USD' && initial.rate);
      setFields(initial);
    } catch {
      const fallback = expense ? fromExpense(expense) : fresh();
      preserveSavedRate.current = Boolean(expense && fallback.currency !== 'USD');
      setFields(fallback);
    }
  }, [expense]);

  useEffect(() => {
    if (fields) {
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify(fields)); } catch { /* storage unavailable */ }
    }
  }, [fields]);

  const fetchRate = useCallback((targetCurrency: Currency, signal?: AbortSignal) => {
    const id = ++requestId.current;
    setRateNote('');
    if (targetCurrency === 'USD') { setRateLoading(false); return; }
    setRateLoading(true);
    fetch(`/api/hart/rates?currency=${targetCurrency}`, { signal }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      if (id !== requestId.current || manual.current) return;
      setFields(prev => prev ? { ...prev, rate: String(data.rate), rate_source: 'api', rate_date: data.date } : prev);
      setRateNote(`Tasa del ${new Date(data.date).toLocaleDateString('es-BO')}. Puedes modificarla si tienes una tasa bancaria.`);
      try { localStorage.setItem(`ieee:HART:rate:${targetCurrency}`, JSON.stringify(data)); } catch { /* unavailable */ }
    }).catch(e => {
      if (signal?.aborted || id !== requestId.current || manual.current) return;
      let cached;
      try { cached = JSON.parse(localStorage.getItem(`ieee:HART:rate:${targetCurrency}`) ?? 'null'); } catch { /* unavailable */ }
      if (cached && Number.isFinite(cached.rate) && cached.rate > 0) {
        manual.current = true;
        setFields(prev => prev ? { ...prev, rate: String(cached.rate), rate_source: 'manual', rate_date: cached.date } : prev);
        setRateNote(`Sin conexión al proveedor. Última tasa guardada: ${cached.date?.slice(0, 10)}. Revísala; se registrará como manual.`);
      } else setRateNote(e instanceof Error ? e.message : 'Introduce una tasa manual.');
    }).finally(() => { if (id === requestId.current) setRateLoading(false); });
  }, []);

  const currency = fields?.currency;
  useEffect(() => {
    if (!currency) return;
    if (currency === 'USD') { setRateLoading(false); setRateNote(''); return; }
    if (preserveSavedRate.current) {
      preserveSavedRate.current = false;
      setRateLoading(false);
      setRateNote('Tasa guardada en este gasto. Puedes conservarla, editarla o actualizarla.');
      return;
    }
    if (manual.current) {
      setRateLoading(false);
      setRateNote('Tasa manual guardada. Puedes actualizarla.');
      return;
    }
    const controller = new AbortController();
    fetchRate(currency, controller.signal);
    return () => controller.abort();
  }, [currency, fetchRate]);

  if (!fields) return <p>Cargando formulario…</p>;
  const f = fields;
  const total = convertedUsd(Number(f.amount), Number(f.rate));
  const validTotal = Number.isFinite(total) && total > 0;
  const needsReceipt = validTotal && total >= 25;
  const hasSavedReceipt = Boolean(editing && expense?.has_receipt);
  const needsNewFile = f.has_receipt && !file && !hasSavedReceipt;
  const update = <K extends keyof Fields>(key: K, value: Fields[K]) => setFields(prev => prev ? { ...prev, [key]: value } : prev);

  const handleClose = () => {
    if (busy) return;
    if (editing) {
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* unavailable */ }
    }
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError('');
    let input: ExpenseInput;
    try {
      input = validateExpense({
        id: f.id,
        fecha: f.fecha,
        categoria: f.categoria,
        proveedor: f.proveedor,
        descripcion: f.descripcion,
        original_amount: Number(f.amount),
        original_currency: f.currency,
        exchange_rate: Number(f.rate),
        has_receipt: f.has_receipt,
        signer_name: f.signer_name.trim() || RESPONSABLE_HART.nombre,
        rate_source: f.rate_source,
        rate_date: f.rate_date,
      });
      if (needsNewFile) throw new Error('Adjunta la factura o recibo.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Revisa los datos.'); return; }
    setBusy(true);
    try {
      const uploadingNewFile = Boolean(f.has_receipt && file);
      if (uploadingNewFile && file) {
        setStatus('Subiendo comprobante…');
        const prep = await fetch('/api/hart/comprobantes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: f.id, mime_type: file.type, size: file.size, replace: editing }),
        });
        const data = await prep.json();
        if (!prep.ok) throw new Error(data.error);
        const upload = await fetch(data.signedUrl, { method: 'PUT', headers: { 'Content-Type': file.type, 'x-upsert': 'true' }, body: file });
        if (!upload.ok) throw new Error('No se pudo subir el archivo. Reintenta.');
      }
      setStatus(
        editing
          ? (f.has_receipt ? 'Actualizando comprobante y guardando…' : 'Actualizando declaración jurada…')
          : (f.has_receipt ? 'Generando comprobante y guardando…' : 'Generando declaración jurada…'),
      );
      const response = await fetch('/api/hart/gastos', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...input,
          ...(editing && uploadingNewFile ? { replace_receipt: true } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* unavailable */ }
      onSaved();
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar.'); }
    finally { setBusy(false); setStatus(''); }
  };

  return <form className={styles.card} onSubmit={submit} aria-label={editing ? 'Editar gasto HART' : 'Nuevo gasto HART'}>
    <div className={styles.header}>
      <h2 className={styles.sectionTitle}>{editing ? 'Editar gasto HART' : 'Registrar gasto HART'}</h2>
      <button type="button" disabled={busy} className={styles.secondary} onClick={handleClose}>Cerrar</button>
    </div>
    <fieldset disabled={busy} className={styles.fieldset}>
      <div className={styles.grid}>
        <label className={styles.field}>Fecha<input className={styles.input} type="date" required value={f.fecha} onChange={e => update('fecha', e.target.value)} /></label>
        <label className={styles.field}>Categoría<select className={styles.input} value={f.categoria} onChange={e => update('categoria', e.target.value)}>{CATEGORIES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      </div>
      <label className={styles.field}>Proveedor<input className={styles.input} required maxLength={200} value={f.proveedor} onChange={e => update('proveedor', e.target.value)} /></label>
      <label className={styles.field}>Descripción / motivo del gasto<textarea className={styles.input} required={!f.has_receipt} maxLength={2000} rows={3} value={f.descripcion} onChange={e => update('descripcion', e.target.value)} /></label>
      <div className={styles.grid}>
        <label className={styles.field}>Monto original<input className={styles.input} type="number" inputMode="decimal" min="0.01" max="10000000" step="0.01" required value={f.amount} onChange={e => update('amount', e.target.value)} /></label>
        <label className={styles.field}>Moneda<select className={styles.input} value={f.currency} onChange={e => {
          const nextCurrency = e.target.value as Currency;
          manual.current = false;
          preserveSavedRate.current = false;
          ++requestId.current;
          setFields({ ...f, currency: nextCurrency, rate: nextCurrency === 'USD' ? '1' : '', rate_source: 'api', rate_date: null });
        }}>{CURRENCIES.map(c => <option key={c}>{c}</option>)}</select></label>
      </div>
      <div className={styles.field}>
        <div className={styles.rowTop}>
          <label htmlFor="hart-exchange-rate">Tipo de cambio: USD por 1 {f.currency}</label>
          {f.currency !== 'USD' && (
            <button
              type="button"
              className={styles.linkButton}
              disabled={rateLoading}
              onClick={() => {
                manual.current = false;
                preserveSavedRate.current = false;
                fetchRate(f.currency);
              }}
            >
              Consultar tasa actual
            </button>
          )}
        </div>
        <input
          id="hart-exchange-rate"
          className={styles.input}
          type="number"
          inputMode="decimal"
          step="any"
          min="0.000000000001"
          max="10000"
          required
          disabled={f.currency === 'USD'}
          value={f.rate}
          onChange={e => {
            manual.current = true;
            preserveSavedRate.current = false;
            ++requestId.current;
            setRateLoading(false);
            setFields({ ...f, rate: e.target.value, rate_source: 'manual', rate_date: null });
            setRateNote('Tasa manual. Se conservará en el comprobante y el reporte.');
          }}
        />
      </div>
      {rateLoading && <p className={styles.muted} role="status">Consultando tasa…</p>}
      {rateNote && <p className={styles.notice}>{rateNote}</p>}
      <p className={styles.muted}><a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer" className={styles.link}>Tasas de ExchangeRate-API</a> · Actualización diaria.</p>
      <p className={styles.metric} aria-live="polite">Total: {validTotal ? money(total) : '—'}</p>
      <label className={styles.checkbox}><input type="checkbox" checked={f.has_receipt} onChange={e => { update('has_receipt', e.target.checked); setFile(null); }} />Tengo factura o recibo oficial</label>
      {!f.has_receipt && needsReceipt && <p role="alert" className={styles.error}>Desde 25,00 USD debes adjuntar una factura o recibo para finalizar.</p>}
      {f.has_receipt ? <>
        {hasSavedReceipt && !file && expense && (
          <div className={styles.notice}>
            <div className={styles.rowTop}>
              <strong>Comprobante actual conservado</strong>
              <a className={styles.link} href={expense.pdf_url} target="_blank" rel="noreferrer">Ver PDF actual</a>
            </div>
            <p className={styles.muted} style={{ marginTop: 4 }}>La portada del PDF se actualizará automáticamente con los cambios. Si deseas reemplazar el archivo, selecciona uno nuevo abajo.</p>
          </div>
        )}
        <ReceiptPicker onChange={setFile} title={hasSavedReceipt ? 'Reemplazar comprobante (opcional)' : 'Comprobante (factura o recibo)'} />
      </> : <>
        <p className={styles.notice}>Para gastos inferiores a 25,00 USD se generará automáticamente una declaración jurada en PDF con tu firma digital configurada, igual que en STLC.</p>
        <label className={styles.field}>Nombre completo del declarante<input className={styles.input} required maxLength={200} value={f.signer_name} onChange={e => update('signer_name', e.target.value)} /></label>
      </>}
      <p className={styles.muted} style={{ margin: '18px 0' }}>Los datos se guardan como borrador en este dispositivo. Después de recargar, vuelve a adjuntar el archivo si corresponde. Para finalizar necesitas conexión.</p>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <button className={styles.button} type="submit" disabled={busy || rateLoading || needsNewFile || (!f.has_receipt && needsReceipt)}>
        {busy ? status : (editing ? 'Guardar cambios' : 'Guardar gasto')}
      </button>
      {status && <p role="status" className={styles.muted}>{status}</p>}
    </fieldset>
  </form>;
}
