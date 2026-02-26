'use client'

import { useState, useMemo } from 'react'
import JSZip from 'jszip'
import { Light as SyntaxHighlighter } from 'react-syntax-highlighter'
import python from 'react-syntax-highlighter/dist/esm/languages/hljs/python'
import typescript from 'react-syntax-highlighter/dist/esm/languages/hljs/typescript'
import javascript from 'react-syntax-highlighter/dist/esm/languages/hljs/javascript'
import java from 'react-syntax-highlighter/dist/esm/languages/hljs/java'
import { atomOneDark } from 'react-syntax-highlighter/dist/esm/styles/hljs'
import {
  Folder,
  FolderOpen,
  FileCode,
  FileText,
  ChevronRight,
  Copy,
  Check,
  Download,
} from 'lucide-react'

SyntaxHighlighter.registerLanguage('python', python)
SyntaxHighlighter.registerLanguage('typescript', typescript)
SyntaxHighlighter.registerLanguage('javascript', javascript)
SyntaxHighlighter.registerLanguage('java', java)

// ─────────────────────────── types ────────────────────────────

interface TreeNode {
  name: string
  path: string
  type: 'file' | 'dir'
  children: TreeNode[]
  content?: string
  language?: string
}

// ─────────────────────────── helpers ──────────────────────────

function detectLang(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() ?? ''
  const map: Record<string, string> = {
    py: 'python', js: 'javascript', jsx: 'javascript',
    ts: 'typescript', tsx: 'typescript', java: 'java',
    cs: 'csharp', go: 'go', rb: 'ruby', php: 'php', cpp: 'cpp', c: 'c',
    json: 'json', yaml: 'yaml', yml: 'yaml', toml: 'toml', txt: 'text',
    md: 'markdown', sh: 'bash',
  }
  return map[ext] ?? 'text'
}

function insertNode(root: TreeNode[], parts: string[], filePath: string, content?: string): void {
  if (parts.length === 0) return
  const [head, ...rest] = parts
  let node = root.find(n => n.name === head)
  if (!node) {
    node = {
      name: head,
      path: filePath,
      type: rest.length === 0 ? 'file' : 'dir',
      children: [],
      content,
      language: rest.length === 0 ? detectLang(head) : undefined,
    }
    root.push(node)
  } else if (rest.length === 0 && content && !node.content) {
    node.content = content
    node.language = detectLang(head)
  }
  if (rest.length > 0) {
    insertNode(node.children, rest, filePath, content)
  }
}

/**
 * Scan any block of text for patterns like:
 *   **path/to/file.py**        (bold markdown)
 *   `path/to/file.py`          (inline code)
 *   ### path/to/file.py        (heading)
 *   # path/to/file.py          (heading)
 *   File: path/to/file.py      (label)
 *   path/to/file.py:           (colon suffix)
 * followed (within ~4 lines) by a fenced code block.
 * Returns a map of normalised path → code content.
 */
function extractNamedBlocks(text: string): Record<string, string> {
  const map: Record<string, string> = {}

  // Match "some filename indicator" then optional blank lines then a code fence
  // Filename pattern: something like app/main.py, models.py, tests/test_foo.py etc.
  const filenameRe = /(?:^|\n)[ \t]*(?:\*{1,2}|#{1,3}|`)?[ \t]*([\w./\\-]+\.[\w]+)`?\*{0,2}:?[ \t]*(?:\n[ \t]*\n?){0,3}```(\w*)\n([\s\S]*?)```/gm

  let m
  while ((m = filenameRe.exec(text)) !== null) {
    const rawPath = m[1].replace(/\\/g, '/').replace(/^\.\//, '')
    const code = m[3].trim()
    if (code && rawPath.includes('.') && !rawPath.startsWith('http')) {
      map[rawPath] = code
    }
  }

  return map
}

/**
 * Extract all box-drawing / indented tree paths from scaffold text.
 */
function extractTreePaths(text: string): string[] {
  const paths: string[] = []
  const lines = text.split('\n')
  const stack: { level: number; name: string }[] = []

  for (const raw of lines) {
    const line = raw.replace(/\r/g, '')

    // ├── or └── patterns
    const boxMatch = /^([ │\t]*)([├└])──\s*(.+?)\s*$/.exec(line)
    if (boxMatch) {
      const indent = boxMatch[1].replace(/│/g, ' ').length
      const level = Math.floor(indent / 4) + 1
      const name = boxMatch[3].replace(/\/$/, '').replace(/[*`]/g, '').trim()
      while (stack.length > 0 && stack[stack.length - 1].level >= level) stack.pop()
      stack.push({ level, name })
      if (name.includes('.')) {
        paths.push(stack.map(s => s.name).join('/'))
      }
      continue
    }

    // plain indented path like "  app/main.py" or "app/main.py"
    const pathMatch = /^[ \t]*([\w./\\-]+\/[\w./\\-]+)$/.exec(line.trim())
    if (pathMatch) {
      paths.push(pathMatch[1].replace(/\\/g, '/'))
    }
  }

  return [...new Set(paths)]
}

function parseScaffold(scaffoldText: string, logicCode: string, testsCode: string): TreeNode[] {
  // 1. Extract named code blocks from ALL three responses
  const allContent: Record<string, string> = {
    ...extractNamedBlocks(scaffoldText),
    ...extractNamedBlocks(logicCode),
    ...extractNamedBlocks(testsCode),
  }

  // 2. Extract all file paths mentioned in the scaffold tree
  const treePaths = extractTreePaths(scaffoldText)

  // 3. Merge: start from tree paths, add any extra files found in code blocks
  const allPaths = [...new Set([...treePaths, ...Object.keys(allContent)])]

  // 4. Fallback: find main app file and test file for the primary code blobs
  const isCodeFile = (p: string) => /\.(py|js|ts|java|go|rb|cs)$/.test(p)
  const mainFallback = allPaths.find(p => isCodeFile(p) && !p.includes('test') && !p.includes('__init__') && !p.includes('model') && !p.includes('schema')) ?? 'app/main.py'
  const testFallback = allPaths.find(p => /test/.test(p) && isCodeFile(p)) ?? 'tests/test_main.py'

  // If those files aren't already populated from named blocks, use the full response
  if (!allContent[mainFallback]) {
    // pull first code block from logicCode
    const m = logicCode.match(/```[\w]*\n([\s\S]*?)```/)
    if (m) allContent[mainFallback] = m[1].trim()
  }
  if (!allContent[testFallback]) {
    const m = testsCode.match(/```[\w]*\n([\s\S]*?)```/)
    if (m) allContent[testFallback] = m[1].trim()
  }

  // 5. Ensure requirements.txt exists
  const reqPath = allPaths.find(p => p.endsWith('requirements.txt')) ?? 'requirements.txt'
  if (!allContent[reqPath]) {
    allContent[reqPath] = 'fastapi\nuvicorn[standard]\npydantic\npython-dotenv'
  }

  const finalPaths = [...new Set([...allPaths, mainFallback, testFallback, reqPath])]

  // 6. Build tree
  const root: TreeNode[] = []
  for (const p of finalPaths) {
    const parts = p.split('/').filter(Boolean)
    insertNode(root, parts, p, allContent[p])
  }

  return root
}

function collectFiles(nodes: TreeNode[]): TreeNode[] {
  return nodes.flatMap(n => (n.type === 'file' ? [n] : collectFiles(n.children)))
}

async function downloadZip(tree: TreeNode[], projectName: string) {
  const zip = new JSZip()
  const files = collectFiles(tree)
  for (const f of files) {
    zip.file(f.path, f.content ?? '')
  }
  const blob = await zip.generateAsync({ type: 'blob' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${projectName}.zip`
  a.click()
  URL.revokeObjectURL(url)
}

// ─────────────────────────── sub-components ───────────────────

function FileIcon({ name, className = '' }: { name: string; className?: string }) {
  const ext = name.split('.').pop()?.toLowerCase()
  if (!ext || !name.includes('.')) return <Folder className={`w-4 h-4 text-amber-400/80 ${className}`} />
  const codeExts = ['py', 'js', 'ts', 'tsx', 'jsx', 'java', 'cs', 'go', 'rb', 'cpp', 'c']
  return codeExts.includes(ext)
    ? <FileCode className={`w-4 h-4 text-indigo-400/80 ${className}`} />
    : <FileText className={`w-4 h-4 text-white/40 ${className}`} />
}

function TreeRow({
  node,
  depth,
  selected,
  onSelect,
}: {
  node: TreeNode
  depth: number
  selected: string | null
  onSelect: (node: TreeNode) => void
}) {
  const [open, setOpen] = useState(true)
  const isDir = node.type === 'dir'
  const isSelected = selected === node.path

  return (
    <>
      <button
        type="button"
        onClick={() => isDir ? setOpen(o => !o) : onSelect(node)}
        className={`w-full flex items-center gap-2 px-3 py-1.5 text-left text-sm transition-colors rounded-lg ${
          isSelected
            ? 'bg-indigo-500/20 text-white'
            : 'text-white/60 hover:text-white hover:bg-white/[0.04]'
        }`}
        style={{ paddingLeft: `${12 + depth * 16}px` }}
      >
        {isDir ? (
          <>
            <ChevronRight className={`w-3 h-3 text-white/30 transition-transform shrink-0 ${open ? 'rotate-90' : ''}`} />
            {open
              ? <FolderOpen className="w-4 h-4 text-amber-400/80 shrink-0" />
              : <Folder className="w-4 h-4 text-amber-400/60 shrink-0" />
            }
          </>
        ) : (
          <>
            <span className="w-3 h-3 shrink-0" />
            <FileIcon name={node.name} />
          </>
        )}
        <span className="truncate font-mono text-xs">{node.name}</span>
        {!isDir && node.content && (
          <span className="ml-auto text-[10px] text-white/20 shrink-0">{node.language}</span>
        )}
      </button>

      {isDir && open && node.children.map(child => (
        <TreeRow key={child.path} node={child} depth={depth + 1} selected={selected} onSelect={onSelect} />
      ))}
    </>
  )
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }
  return (
    <button
      onClick={copy}
      className="flex items-center gap-1.5 text-xs text-white/30 hover:text-white/70 transition-colors"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

// ─────────────────────────── main export ──────────────────────

export interface FileTreeViewerProps {
  scaffold: string
  logic: string
  tests: string
}

export default function FileTreeViewer({ scaffold, logic, tests }: FileTreeViewerProps) {
  const tree = useMemo(() => parseScaffold(scaffold, logic, tests), [scaffold, logic, tests])
  const allFiles = useMemo(() => collectFiles(tree), [tree])

  const [selectedPath, setSelectedPath] = useState<string | null>(
    () => allFiles.find(f => f.content)?.path ?? null
  )
  const [downloading, setDownloading] = useState(false)

  const selectedNode = allFiles.find(f => f.path === selectedPath) ?? null

  const handleDownload = async () => {
    setDownloading(true)
    await downloadZip(tree, 'modernised-project')
    setDownloading(false)
  }

  return (
    <div className="rounded-xl border border-white/8 overflow-hidden bg-[#0e0e10] flex min-h-[420px]">
      {/* Sidebar */}
      <div className="w-56 border-r border-white/8 flex flex-col shrink-0">
        <div className="px-4 py-3 border-b border-white/8 flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-widest text-white/25">Project Files</p>
          <button
            onClick={handleDownload}
            disabled={downloading}
            title="Download as ZIP"
            className="flex items-center gap-1.5 text-xs text-white/30 hover:text-emerald-400 disabled:opacity-40 transition-colors"
          >
            {downloading
              ? <span className="text-[10px]">…</span>
              : <Download className="w-3.5 h-3.5" />}
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {tree.map(node => (
            <TreeRow
              key={node.path}
              node={node}
              depth={0}
              selected={selectedPath}
              onSelect={n => setSelectedPath(n.path)}
            />
          ))}
        </nav>
      </div>

      {/* Code pane */}
      <div className="flex-1 flex flex-col min-w-0">
        {selectedNode ? (
          <>
            {/* Tab bar */}
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/8 bg-white/[0.02]">
              <div className="flex items-center gap-2">
                <FileIcon name={selectedNode.name} />
                <span className="text-xs font-mono text-white/70">{selectedNode.path}</span>
              </div>
              <div className="flex items-center gap-3">
                {selectedNode.content && <CopyButton text={selectedNode.content} />}
                <button
                  onClick={handleDownload}
                  disabled={downloading}
                  className="flex items-center gap-1.5 text-xs text-white/30 hover:text-emerald-400 disabled:opacity-40 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download ZIP
                </button>
              </div>
            </div>

            {/* Code */}
            <div className="flex-1 overflow-auto">
              {selectedNode.content ? (
                <SyntaxHighlighter
                  language={selectedNode.language ?? 'text'}
                  style={atomOneDark}
                  showLineNumbers
                  wrapLongLines={false}
                  customStyle={{
                    margin: 0,
                    padding: '1.25rem',
                    background: 'transparent',
                    fontSize: '0.75rem',
                    lineHeight: '1.6',
                  }}
                  lineNumberStyle={{ color: '#3a3a4a', minWidth: '2.5em' }}
                >
                  {selectedNode.content}
                </SyntaxHighlighter>
              ) : (
                <div className="flex items-center justify-center h-full text-white/20 text-sm">
                  No content for this file
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-white/20 text-sm">Select a file to view its contents</p>
          </div>
        )}
      </div>
    </div>
  )
}
