import { useState } from 'react'
import './App.css'
import MermaidChart from './MermaidChart'

interface FileMappingResult {
  filename: string
  logic_manifest: string
  mermaid_code: string
}

interface MappingResponse {
  results: FileMappingResult[]
}

interface ReconstructResponse {
  scaffold: string
  logic: string
  tests: string
}

function App() {
  const [files, setFiles] = useState<File[]>([])
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<FileMappingResult[]>([])
  const [error, setError] = useState<string | null>(null)
  const [reconstructions, setReconstructions] = useState<Record<string, ReconstructResponse>>({})
  const [reconstructing, setReconstructing] = useState<Record<string, boolean>>({})

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (files.length === 0) return

    setLoading(true)
    setError(null)
    setResults([])
    setReconstructions({})

    const formData = new FormData()
    files.forEach((f) => formData.append('files', f))

    try {
      const res = await fetch('http://localhost:8000/map-legacy-code', {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        throw new Error(`Server error: ${res.status} ${res.statusText}`)
      }

      const data: MappingResponse = await res.json()
      setResults(data.results)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const handleReconstruct = async (item: FileMappingResult) => {
    setReconstructing((prev) => ({ ...prev, [item.filename]: true }))
    setError(null)

    try {
      const res = await fetch('http://localhost:8000/reconstruct-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          manifest: item.logic_manifest,
          mermaid_code: item.mermaid_code,
        }),
      })

      if (!res.ok) {
        throw new Error(`Server error: ${res.status} ${res.statusText}`)
      }

      const data: ReconstructResponse = await res.json()
      setReconstructions((prev) => ({ ...prev, [item.filename]: data }))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setReconstructing((prev) => ({ ...prev, [item.filename]: false }))
    }
  }

  return (
    <div className="container">
      <h1>Legacy Archaeologist Mapper</h1>
      <p className="subtitle">Upload one or more legacy code files to generate logic manifests and Mermaid.js flowcharts.</p>

      <form onSubmit={handleSubmit} className="upload-form">
        <label className="file-label">
          <input
            type="file"
            multiple
            accept=".py,.js,.ts,.java,.cs,.cpp,.c,.rb,.go,.php,.txt"
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          />
          {files.length > 0
            ? files.map((f) => f.name).join(', ')
            : 'Choose one or more files...'}
        </label>
        <button type="submit" disabled={files.length === 0 || loading}>
          {loading ? 'Analyzing...' : 'Analyze Code'}
        </button>
      </form>

      {error && <div className="error">{error}</div>}

      {results.map((item) => (
        <div key={item.filename}>
          <h2 className="file-heading">📄 {item.filename}</h2>

          <div className="results">
            <section>
              <h3>Logic Manifest</h3>
              <pre>{item.logic_manifest}</pre>
            </section>
            <section>
              <h3>Mermaid.js Flowchart</h3>
              <MermaidChart chart={item.mermaid_code} />
              <details>
                <summary>View raw source</summary>
                <pre>{item.mermaid_code}</pre>
              </details>
            </section>
          </div>

          <div className="reconstruct-bar">
            <button
              onClick={() => handleReconstruct(item)}
              disabled={reconstructing[item.filename]}
            >
              {reconstructing[item.filename] ? 'Reconstructing...' : '⚡ Reconstruct as Modern FastAPI App'}
            </button>
          </div>

          {reconstructions[item.filename] && (
            <div className="results">
              <section>
                <h3>Project Scaffold</h3>
                <pre>{reconstructions[item.filename].scaffold}</pre>
              </section>
              <section>
                <h3>Ported Logic</h3>
                <pre>{reconstructions[item.filename].logic}</pre>
              </section>
              <section>
                <h3>Pytest Cases</h3>
                <pre>{reconstructions[item.filename].tests}</pre>
              </section>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

export default App
