'use client'

import { useState, useRef } from 'react'
import {
  Code2,
  Upload as UploadIcon,
  FileCode,
  Loader2,
  Sparkles,
  ChevronDown,
  Trash2,
  Cpu,
} from 'lucide-react'
import MermaidChart from './components/MermaidChart'
import ManifestViewer from './components/ManifestViewer'
import FileTreeViewer from './components/FileTreeViewer'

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

const FILE_ACCEPT = '.py,.js,.ts,.java,.cs,.cpp,.c,.rb,.go,.php,.txt,.jsx,.tsx'

export default function Home() {
  const [activeTab, setActiveTab] = useState<'upload' | 'paste'>('upload')
  const [files, setFiles] = useState<File[]>([])
  const [pasteCode, setPasteCode] = useState('')
  const [pasteFileName, setPasteFileName] = useState('snippet.py')
  const [loading, setLoading] = useState(false)
  const [results, setResults] = useState<FileMappingResult[]>([])
  const [error, setError] = useState<string | null>(null)
  const [reconstructions, setReconstructions] = useState<Record<string, ReconstructResponse>>({})
  const [reconstructing, setReconstructing] = useState<Record<string, boolean>>({})
  const [dragOver, setDragOver] = useState(false)
  const [expandedSections, setExpandedSections] = useState<Record<string, Record<string, boolean>>>({})
  const inputRef = useRef<HTMLInputElement>(null)

  const hasInput = activeTab === 'upload' ? files.length > 0 : pasteCode.trim().length > 0

  const toggleSection = (filename: string, section: string) => {
    setExpandedSections(prev => ({
      ...prev,
      [filename]: { ...prev[filename], [section]: !prev[filename]?.[section] },
    }))
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const dropped = Array.from(e.dataTransfer.files)
    if (dropped.length) setFiles(prev => [...prev, ...dropped])
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!hasInput) return

    setLoading(true)
    setError(null)
    setResults([])
    setReconstructions({})
    setExpandedSections({})

    const formData = new FormData()

    if (activeTab === 'upload') {
      files.forEach(f => formData.append('files', f))
    } else {
      const blob = new Blob([pasteCode], { type: 'text/plain' })
      formData.append('files', blob, pasteFileName || 'snippet.py')
    }

    try {
      const res = await fetch('http://localhost:8000/map-legacy-code', {
        method: 'POST',
        body: formData,
      })
      if (!res.ok) throw new Error(`Server error: ${res.status} ${res.statusText}`)
      const data: MappingResponse = await res.json()
      setResults(data.results)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  const handleReconstruct = async (item: FileMappingResult) => {
    setReconstructing(prev => ({ ...prev, [item.filename]: true }))
    setError(null)
    try {
      const res = await fetch('http://localhost:8000/reconstruct-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ manifest: item.logic_manifest, mermaid_code: item.mermaid_code }),
      })
      if (!res.ok) throw new Error(`Server error: ${res.status} ${res.statusText}`)
      const data: ReconstructResponse = await res.json()
      setReconstructions(prev => ({ ...prev, [item.filename]: data }))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setReconstructing(prev => ({ ...prev, [item.filename]: false }))
    }
  }

  return (
    <div className="min-h-screen bg-[#0d0d0f] text-white">
      {/* Ambient gradient top accent */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-500 to-transparent opacity-60" />

      {/* Header */}
      <header className="border-b border-white/8 backdrop-blur-sm sticky top-0 z-20 bg-[#0d0d0f]/80">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/40">
              <Code2 className="w-4 h-4 text-white" />
            </div>
            <span className="font-semibold text-lg tracking-tight">Legacy Archaeologist</span>
          </div>
          <span className="text-xs text-white/40 font-mono border border-white/10 rounded-full px-3 py-1">
            AI-Powered
          </span>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-14">
        {/* Hero */}
        <div className="mb-12 text-center space-y-3">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 rounded-full px-3 py-1 mb-2">
            <Sparkles className="w-3 h-3" />
            Powered by Gemini
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold tracking-tight bg-gradient-to-br from-white to-white/50 bg-clip-text text-transparent">
            Decode Legacy Code
          </h1>
          <p className="text-white/50 max-w-xl mx-auto">
            Upload your legacy files to extract logic manifests, generate flow diagrams,
            and reconstruct them as modern, production-ready apps.
          </p>
        </div>

        {/* Upload Card */}
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] overflow-hidden shadow-2xl shadow-black/50">
          {/* Tabs */}
          <div className="flex border-b border-white/8">
            {(['upload', 'paste'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex items-center gap-2 px-6 py-4 text-sm font-medium transition-all ${
                  activeTab === tab
                    ? 'text-white border-b-2 border-indigo-500 bg-white/[0.03]'
                    : 'text-white/40 hover:text-white/70'
                }`}
              >
                {tab === 'upload' ? <UploadIcon className="w-4 h-4" /> : <FileCode className="w-4 h-4" />}
                {tab === 'upload' ? 'Upload Files' : 'Paste Code'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {/* Upload Tab */}
            {activeTab === 'upload' && (
              <div className="space-y-4">
                <div
                  onDragOver={e => { e.preventDefault(); setDragOver(true) }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => inputRef.current?.click()}
                  className={`relative rounded-xl border-2 border-dashed p-12 text-center cursor-pointer transition-all ${
                    dragOver
                      ? 'border-indigo-500 bg-indigo-500/10'
                      : 'border-white/10 hover:border-white/25 hover:bg-white/[0.02]'
                  }`}
                >
                  <input
                    ref={inputRef}
                    type="file"
                    multiple
                    accept={FILE_ACCEPT}
                    className="hidden"
                    onChange={e => setFiles(Array.from(e.target.files ?? []))}
                  />
                  <div className="flex flex-col items-center gap-3">
                    <div className={`w-14 h-14 rounded-full flex items-center justify-center transition-colors ${dragOver ? 'bg-indigo-500/20' : 'bg-white/5'}`}>
                      <UploadIcon className={`w-6 h-6 ${dragOver ? 'text-indigo-400' : 'text-white/30'}`} />
                    </div>
                    <div>
                      <p className="font-medium text-white/80">Drop files here or <span className="text-indigo-400">browse</span></p>
                      <p className="text-xs text-white/30 mt-1">.py · .js · .ts · .java · .cs · .go · .cpp and more</p>
                    </div>
                  </div>
                </div>

                {files.length > 0 && (
                  <ul className="space-y-2">
                    {files.map((f, i) => (
                      <li key={i} className="flex items-center justify-between rounded-lg bg-white/[0.04] border border-white/8 px-4 py-3">
                        <div className="flex items-center gap-3">
                          <FileCode className="w-4 h-4 text-indigo-400 shrink-0" />
                          <span className="text-sm text-white/80 truncate max-w-[320px]">{f.name}</span>
                          <span className="text-xs text-white/25 shrink-0">{(f.size / 1024).toFixed(1)} KB</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setFiles(prev => prev.filter((_, j) => j !== i))}
                          className="text-white/25 hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Paste Tab */}
            {activeTab === 'paste' && (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    value={pasteFileName}
                    onChange={e => setPasteFileName(e.target.value)}
                    placeholder="filename.py"
                    className="w-48 bg-white/[0.04] border border-white/10 rounded-lg px-3 py-2 text-sm text-white/80 placeholder-white/20 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <span className="text-xs text-white/30">Give your snippet a filename</span>
                </div>
                <textarea
                  value={pasteCode}
                  onChange={e => setPasteCode(e.target.value)}
                  placeholder="// Paste your legacy code here..."
                  className="w-full h-64 bg-white/[0.03] border border-white/10 rounded-xl p-4 font-mono text-sm text-white/80 placeholder-white/20 focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-y"
                />
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={!hasInput || loading}
              className="w-full flex items-center justify-center gap-2.5 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-sm transition-all shadow-lg shadow-indigo-600/25"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Analyzing…
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Analyze Code
                </>
              )}
            </button>
          </form>
        </div>

        {/* Error */}
        {error && (
          <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-5 py-4 text-sm text-red-400">
            {error}
          </div>
        )}

        {/* Results */}
        {results.map(item => (
          <div key={item.filename} className="mt-10 space-y-4">
            {/* File header */}
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-md bg-indigo-500/15 flex items-center justify-center">
                <FileCode className="w-4 h-4 text-indigo-400" />
              </div>
              <h2 className="font-semibold text-lg text-white/90">{item.filename}</h2>
            </div>

            {/* Result cards */}
            <div className="grid gap-4">
              {/* Logic Manifest */}
              <ResultCard
                icon={<span className="text-base">🗂️</span>}
                title="Logic Manifest"
                accent="violet"
                expanded={expandedSections[item.filename]?.manifest ?? true}
                onToggle={() => toggleSection(item.filename, 'manifest')}
              >
                <ManifestViewer manifest={item.logic_manifest} />
              </ResultCard>

              {/* Mermaid Flowchart */}
              <ResultCard
                icon={<Cpu className="w-4 h-4 text-cyan-400" />}
                title="Flow Diagram"
                accent="cyan"
                expanded={expandedSections[item.filename]?.diagram ?? true}
                onToggle={() => toggleSection(item.filename, 'diagram')}
              >
                <MermaidChart chart={item.mermaid_code} />
                <details className="mt-3">
                  <summary className="text-xs text-white/25 cursor-pointer hover:text-white/50 transition-colors">Show raw source</summary>
                  <pre className="mt-2 text-xs text-white/40 whitespace-pre-wrap break-words">{item.mermaid_code}</pre>
                </details>
              </ResultCard>
            </div>

            {/* Reconstruct button */}
            {!reconstructions[item.filename] && (
              <button
                onClick={() => handleReconstruct(item)}
                disabled={reconstructing[item.filename]}
                className="w-full py-3.5 flex items-center justify-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-semibold text-sm disabled:opacity-50 transition-all"
              >
                {reconstructing[item.filename] ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Reconstructing…</>
                ) : (
                  <><Sparkles className="w-4 h-4" /> Reconstruct as Modern FastAPI App</>
                )}
              </button>
            )}

            {/* Reconstruct results */}
            {reconstructions[item.filename] && (
              <ResultCard
                icon={<FileCode className="w-4 h-4 text-emerald-400" />}
                title="Reconstructed Project"
                accent="emerald"
                expanded={expandedSections[item.filename]?.recon ?? true}
                onToggle={() => toggleSection(item.filename, 'recon')}
              >
                <FileTreeViewer
                  scaffold={reconstructions[item.filename].scaffold}
                  logic={reconstructions[item.filename].logic}
                  tests={reconstructions[item.filename].tests}
                />
              </ResultCard>
            )}
          </div>
        ))}

        {/* Footer note */}
        <p className="mt-16 text-center text-xs text-white/20">
          All analysis runs through the local FastAPI backend. Your code stays on your machine.
        </p>
      </main>
    </div>
  )
}

function ResultCard({
  icon,
  title,
  accent,
  expanded,
  onToggle,
  children,
}: {
  icon: React.ReactNode
  title: string
  accent: 'violet' | 'cyan' | 'orange' | 'indigo' | 'pink' | 'emerald'
  expanded: boolean
  onToggle: () => void
  children: React.ReactNode
}) {
  const border = {
    violet: 'border-violet-500/20',
    cyan: 'border-cyan-500/20',
    orange: 'border-orange-500/20',
    indigo: 'border-indigo-500/20',
    pink: 'border-pink-500/20',
    emerald: 'border-emerald-500/20',
  }[accent]

  return (
    <div className={`rounded-xl border ${border} bg-white/[0.03] overflow-hidden`}>
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between px-5 py-4 hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-2.5">
          {icon}
          <span className="text-sm font-semibold text-white/80">{title}</span>
        </div>
        <ChevronDown className={`w-4 h-4 text-white/30 transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>
      {expanded && (
        <div className="px-5 pb-5 border-t border-white/5 pt-4 max-h-[480px] overflow-y-auto">
          {children}
        </div>
      )}
    </div>
  )
}
