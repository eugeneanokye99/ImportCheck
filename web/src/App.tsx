import { useRef, useState } from 'react'
import { AlertCircle, ArrowDownToLine, Check, CheckCircle2, CircleHelp, FileSpreadsheet, LoaderCircle, RotateCw, Upload, X } from 'lucide-react'

type CsvError = { rowNumber: number; field: string; message: string }
type ProductRow = { rowNumber: number; sku: string; name: string; price: number | null; stock: number | null; valid: boolean; errors: CsvError[] }
type Validation = { rows: ProductRow[]; validCount: number; invalidCount: number; errors: CsvError[] }

const sampleCsv = `sku,name,price,stock\nAC-104,Desk lamp,34.99,24\nAC-105,Ceramic mug,12.50,80\nAC-106,Canvas tote,18.00,45\nAC-107,Notebook set,9.75,120`

// Used during the API handoff; the UI keeps the returned format identical to the API contract.
function mockValidate(csv: string): Validation {
  const lines = csv.trim().split(/\r?\n/)
  const headers = (lines.shift() ?? '').split(',').map(x => x.trim().toLowerCase())
  const errors: CsvError[] = []
  const skuSeen = new Set<string>()
  const rows: ProductRow[] = lines.map((line, index) => {
    const values = line.split(',')
    const get = (field: string) => values[headers.indexOf(field)]?.trim() ?? ''
    const sku = get('sku'), name = get('name'), rawPrice = get('price'), rawStock = get('stock')
    const rowErrors: CsvError[] = []
    const add = (field: string, message: string) => rowErrors.push({ rowNumber: index + 2, field, message })
    const normalizedSku = sku.toLocaleLowerCase()
    if (!sku) add('sku', 'SKU is required')
    else if (skuSeen.has(normalizedSku)) add('sku', 'SKU is duplicated in this file')
    if (sku) skuSeen.add(normalizedSku)
    if (!name) add('name', 'Product name is required')
    const price = rawPrice === '' || !Number.isFinite(Number(rawPrice)) ? null : Number(rawPrice)
    if (rawPrice === '') add('price', 'Price is required')
    else if (price === null) add('price', 'Enter a valid number')
    else if (price < 0) add('price', 'Price must be zero or more')
    const stock = rawStock === '' || !Number.isFinite(Number(rawStock)) ? null : Number(rawStock)
    if (rawStock === '') add('stock', 'Stock is required')
    else if (stock === null || !Number.isInteger(stock)) add('stock', 'Stock must be a whole number')
    else if (stock < 0) add('stock', 'Stock must be zero or more')
    errors.push(...rowErrors)
    return { rowNumber: index + 2, sku, name, price, stock, valid: rowErrors.length === 0, errors: rowErrors }
  })
  return { rows, validCount: rows.filter(r => r.valid).length, invalidCount: rows.filter(r => !r.valid).length, errors }
}

function App() {
  const [result, setResult] = useState<Validation | null>(() => mockValidate(sampleCsv))
  const [fileName, setFileName] = useState('sample-products.csv')
  const [loading, setLoading] = useState(false)
  const [failure, setFailure] = useState('')
  const [mockMode, setMockMode] = useState(true)
  const [currentFile, setCurrentFile] = useState<File | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  async function validateFile(file: File) {
    setCurrentFile(file); setFileName(file.name); setLoading(true); setFailure('')
    try {
      const body = new FormData()
      body.append('file', file)
      const response = await fetch('/api/validate-csv', { method: 'POST', body })
      if (!response.ok) throw new Error(`Validator returned ${response.status}. Check that the API is running, then try again.`)
      const data = await response.json() as Validation
      if (!Array.isArray(data.rows) || typeof data.validCount !== 'number' || typeof data.invalidCount !== 'number') throw new Error('The validator returned an unexpected response.')
      setResult(data); setMockMode(false)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not reach the CSV validator.'
      setFailure(message)
      // Keep the preview usable while the API is being built, but label local validation clearly.
      try { setResult(mockValidate(await file.text())); setMockMode(true) }
      catch { setResult(null) }
    } finally { setLoading(false) }
  }

  function downloadSample() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([sampleCsv], { type: 'text/csv;charset=utf-8' }))
    link.download = 'sample-products.csv'; link.click(); URL.revokeObjectURL(link.href)
  }

  const resultRows = result?.rows ?? []
  return <main className="shell">
    <header className="topbar"><a className="brand" href="#"><span className="brand-icon"><FileSpreadsheet size={19}/></span>importcheck</a><span className="local-tag"><span/> LOCAL PREVIEW</span></header>
    <section className="intro"><div className="eyebrow">PRODUCT DATA · CSV REVIEW</div><h1>Know before<br/>you import.</h1><p>Catch product data issues early. Upload a CSV to review every row before it reaches your catalog.</p></section>
    <section className="upload-card">
      <div className="card-head"><div><h2>Review your file</h2><p>CSV files with <code>sku</code>, <code>name</code>, <code>price</code>, and <code>stock</code> columns.</p></div><button className="sample-btn" onClick={downloadSample}><ArrowDownToLine size={16}/> Download sample</button></div>
      <button className="dropzone" onClick={() => inputRef.current?.click()} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const file = e.dataTransfer.files[0]; if (file) void validateFile(file) }}>
        <span className="upload-icon"><Upload size={19}/></span><span><strong>Choose a CSV file</strong><small>or drag and drop it here · .csv</small></span><span className="browse">Browse files</span>
      </button>
      <input ref={inputRef} type="file" accept=".csv,text/csv" hidden onChange={e => { const file = e.target.files?.[0]; if (file) void validateFile(file); e.currentTarget.value = '' }}/>
      {fileName && <div className="file-line"><FileSpreadsheet size={16}/><span>{fileName}</span><span className="file-meta">{resultRows.length} product rows</span>{loading ? <LoaderCircle className="spin" size={16}/> : <button className="icon-btn" aria-label="Remove file" onClick={() => { setResult(null); setFileName(''); setCurrentFile(null); setFailure('') }}><X size={15}/></button>}</div>}
      {failure && <div className="notice"><CircleHelp size={16}/><span><strong>API unavailable.</strong> {failure} Showing local preview results for now.</span><button onClick={() => { if (currentFile) void validateFile(currentFile) }}><RotateCw size={14}/> Retry</button></div>}
      {result && !failure && <div className={`connection ${mockMode ? 'local' : 'connected'}`}><span/>{mockMode ? 'Local preview · API handoff in progress' : 'Validated by local API'}</div>}
    </section>

    <section className="results">
      <div className="results-head"><div><div className="eyebrow">VALIDATION RESULTS</div><h2>Your file at a glance</h2></div><span className="check-time">{loading ? <><LoaderCircle size={14} className="spin"/> Checking file…</> : result ? 'Just now' : 'Waiting for a file'}</span></div>
      {loading && <div className="loading-bar"><span/></div>}
      {result && <>
        <div className="summary"><div className="stat"><span className="stat-icon green"><CheckCircle2 size={18}/></span><div><strong>{result.validCount}</strong><small>Valid rows</small></div></div><div className="stat"><span className="stat-icon red"><AlertCircle size={18}/></span><div><strong>{result.invalidCount}</strong><small>Rows with errors</small></div></div><div className="stat total"><div><strong>{result.rows.length}</strong><small>Total rows</small></div></div></div>
        <div className="table-wrap"><table><thead><tr><th>ROW</th><th>STATUS</th><th>SKU</th><th>PRODUCT NAME</th><th>PRICE</th><th>STOCK</th><th>ISSUES</th></tr></thead><tbody>
          {result.rows.map(row => <tr key={`${row.rowNumber}-${row.sku}`} className={!row.valid ? 'invalid-row' : ''}><td className="row-num">{String(row.rowNumber).padStart(2, '0')}</td><td><span className={`status ${row.valid ? 'ok' : 'bad'}`}>{row.valid ? <><Check size={12}/> Valid</> : <><X size={12}/> Needs review</>}</span></td><td className="sku">{row.sku || <span className="empty">—</span>}{row.errors.some(e => e.field === 'sku') && <ErrorTip items={row.errors.filter(e => e.field === 'sku')}/>}</td><td>{row.name || <span className="empty">—</span>}{row.errors.some(e => e.field === 'name') && <ErrorTip items={row.errors.filter(e => e.field === 'name')}/>}</td><td>{row.price === null ? <span className="empty">—</span> : `$${row.price.toFixed(2)}`}{row.errors.some(e => e.field === 'price') && <ErrorTip items={row.errors.filter(e => e.field === 'price')}/>}</td><td>{row.stock ?? <span className="empty">—</span>}{row.errors.some(e => e.field === 'stock') && <ErrorTip items={row.errors.filter(e => e.field === 'stock')}/>}</td><td>{row.errors.length ? <span className="issue-count">{row.errors.length} {row.errors.length === 1 ? 'issue' : 'issues'}</span> : <span className="no-issues">—</span>}</td></tr>)}
        </tbody></table>{result.rows.length === 0 && <div className="empty-state">No product rows found in this file.</div>}</div>
        <p className="table-note"><span className="legend-dot"/> Hover an issue marker to see the field error. Row numbers include the CSV header.</p>
      </>}
      {!result && !loading && <div className="empty-state">Choose a CSV file above to see its validation results.</div>}
    </section>
    <footer><span>IMPORTCHECK <b>·</b> A LOCAL DATA QUALITY PREVIEW</span><span>Nothing is imported or stored.</span></footer>
  </main>
}

function ErrorTip({ items }: { items: CsvError[] }) { return <span className="error-mark" title={items.map(e => `${e.field}: ${e.message}`).join('\n')} aria-label={items.map(e => e.message).join('; ')}><AlertCircle size={14}/></span> }

export default App
