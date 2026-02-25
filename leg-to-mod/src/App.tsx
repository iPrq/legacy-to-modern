import { useState } from 'react'
import './App.css'
import MermaidChart from './MermaidChart'

interface MappingResponse {
  logic_manifest: string
  mermaid_code: string
}

interface ReconstructResponse {
  scaffold: string
  logic: string
  tests: string
}

function App() {
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<MappingResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reconstructing, setReconstructing] = useState(false)
  const [reconstruction, setReconstruction] = useState<ReconstructResponse | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) return

    setLoading(true)
    setError(null)
    setResult(null)
    setReconstruction(null)

    const formData = new FormData()
    formData.append('file', file)

    try {
      const res = await fetch('http://localhost:8000/map-legacy-code', {
        method: 'POST',
        body: formData,
      })

      if (!res.ok) {
        throw new Error(`Server error: ${res.status} ${res.statusText}`)
      }

      const data: MappingResponse = await res.json()
      setResult(data)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const handleReconstruct = async () => {
    if (!result) return

    setReconstructing(true)
    setError(null)

    try {
      const res = await fetch('http://localhost:8000/reconstruct-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          manifest: result.logic_manifest,
          mermaid_code: result.mermaid_code,
        }),
      })

      if (!res.ok) {
        throw new Error(`Server error: ${res.status} ${res.statusText}`)
      }

      const data: ReconstructResponse = await res.json()
      setReconstruction(data)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setReconstructing(false)
    }
  }

  return (
    <div className="container">
      <h1>Legacy Archaeologist Mapper</h1>
      <p className="subtitle">Upload a legacy code file to generate a logic manifest and Mermaid.js flowchart.</p>

      <form onSubmit={handleSubmit} className="upload-form">
        <label className="file-label">
          <input
            type="file"
            accept=".py,.js,.ts,.java,.cs,.cpp,.c,.rb,.go,.php,.txt"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          {file ? file.name : 'Choose a file...'}
        </label>
        <button type="submit" disabled={!file || loading}>
          {loading ? 'Analyzing...' : 'Analyze Code'}
        </button>
      </form>

      {error && <div className="error">{error}</div>}

      {result && (
        <>
          <div className="results">
            <section>
              <h2>Logic Manifest</h2>
              <pre>{result.logic_manifest}</pre>
            </section>
            <section>
              <h2>Mermaid.js Flowchart</h2>
              <MermaidChart chart={result.mermaid_code} />
              <details>
                <summary>View raw source</summary>
                <pre>{result.mermaid_code}</pre>
              </details>
            </section>
          </div>

          <div className="reconstruct-bar">
            <button onClick={handleReconstruct} disabled={reconstructing}>
              {reconstructing ? 'Reconstructing...' : '⚡ Reconstruct as Modern FastAPI App'}
            </button>
          </div>
        </>
      )}

      {reconstruction && (
        <div className="results">
          <section>
            <h2>Project Scaffold</h2>
            <pre>{reconstruction.scaffold}</pre>
          </section>
          <section>
            <h2>Ported Logic</h2>
            <pre>{reconstruction.logic}</pre>
          </section>
          <section>
            <h2>Pytest Cases</h2>
            <pre>{reconstruction.tests}</pre>
          </section>
        </div>
      )}
    </div>
  )
}

export default App
