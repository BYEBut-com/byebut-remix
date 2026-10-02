'use client';

import { useState, useCallback, useEffect, useTransition, useRef } from 'react';
import Editor from '@monaco-editor/react';
import { ByeButAgentConsole } from '../agent/ByeButAgentConsole';
// Self-contained SVG Icons to eliminate module factory cache issues
import PredictionsPanel from './PredictionsPanel';
import { DRPStatusPanel } from './DRPStatusPanel';
import { DRPSmokeTestPanel } from './DRPSmokeTestPanel';
// Self-contained SVG Icons to eliminate module factory cache issues
interface IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
}

const FileText = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>
  </svg>
);

const Terminal = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>
  </svg>
);

const Folder = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>
  </svg>
);

const FolderOpen = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>
  </svg>
);

const File = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>
  </svg>
);

const Search = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
  </svg>
);

const ChevronRight = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <path d="m9 18 6-6-6-6"/>
  </svg>
);

const ChevronDown = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <path d="m6 9 6 6 6-6"/>
  </svg>
);

const X = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
  </svg>
);

const CheckCircle = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>
  </svg>
);

const AlertCircle = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
  </svg>
);

const Clock = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
  </svg>
);

const Activity = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
  </svg>
);

const Sparkles = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>
  </svg>
);

const Play = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <polygon points="6 3 20 12 6 21 6 3"/>
  </svg>
);

const RefreshCw = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>
  </svg>
);

const Save = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/>
  </svg>
);

const ShieldAlert = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
  </svg>
);

const ExternalLink = ({ size = 16, className = '', ...props }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
    <path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
  </svg>
);

// Custom scrollbar styles
const customScrollbarStyles = `
  .custom-scrollbar::-webkit-scrollbar {
    width: 6px;
    height: 6px;
  }
  .custom-scrollbar::-webkit-scrollbar-track {
    background: rgba(15, 23, 42, 0.6);
    border-radius: 3px;
  }
  .custom-scrollbar::-webkit-scrollbar-thumb {
    background: rgba(71, 85, 105, 0.6);
    border-radius: 3px;
  }
  .custom-scrollbar::-webkit-scrollbar-thumb:hover {
    background: rgba(100, 116, 139, 0.9);
  }
`;

// Monaco Editor Premium Dark Theme
const monacoPremiumTheme = {
  base: 'vs-dark' as const,
  inherit: true,
  rules: [
    { token: '', foreground: 'D4D4D4', background: '0B0F19' },
    { token: 'comment', foreground: '64748B', fontStyle: 'italic' },
    { token: 'keyword', foreground: 'C084FC' },
    { token: 'string', foreground: '86EFAC' },
    { token: 'number', foreground: 'FDBA74' },
    { token: 'type', foreground: '38BDF8' },
    { token: 'function', foreground: '60A5FA' },
    { token: 'delimiter.bracket', foreground: '93C5FD', fontStyle: 'bold' },
  ],
  colors: {
    'editor.background': '#0B0F19',
    'editorLineNumber.foreground': '#475569',
    'editorLineNumber.activeForeground': '#94A3B8',
    'editorCursor.foreground': '#38BDF8',
    'editor.selectionBackground': '#1E3A5F88',
    'editor.inactiveSelectionBackground': '#1E293B55',
  },
};

// Inject custom scrollbar styles safely
if (typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = customScrollbarStyles;
  document.head.appendChild(style);
}

interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children?: FileNode[];
  expanded?: boolean;
  hasChildren?: boolean;
  loaded?: boolean;
}

interface OpenTab {
  path: string;
  name: string;
}

interface ProblemItem {
  id: string;
  file: string;
  line: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
  category?: string;
  suggestedFix?: string;
}

interface GitChange {
  file: string;
  status: 'modified' | 'added' | 'deleted';
  changes: number;
}

interface DevelopmentTask {
  id: string;
  label: string;
  command: string;
  workingDirectory: string;
  tone: 'emerald' | 'blue' | 'amber' | 'purple';
}

interface ActivityEntry {
  id: string;
  title: string;
  detail: string;
  command?: string;
  workingDirectory?: string;
  status: 'running' | 'success' | 'error' | 'info';
  timestamp: string;
  file?: string;
  output?: string;
  repeat?: () => void;
  rating?: 'up' | 'down';
}

interface SearchItem {
  file: string;
  line?: number;
  snippet?: string;
}

const DEVELOPMENT_TASKS: DevelopmentTask[] = [
  { id: 'rust-check', label: 'Cargo Check (Rust)', command: 'cargo check --bin byebut-sidecar', workingDirectory: 'rust-sidecar', tone: 'amber' },
  { id: 'rust-tests', label: 'Tests Rust', command: 'cargo test --lib', workingDirectory: 'rust-sidecar', tone: 'amber' },
  { id: 'frontend-types', label: 'Next Type-Check', command: 'npm run type-check', workingDirectory: 'landing-next', tone: 'blue' },
  { id: 'frontend-lint', label: 'Lint Frontend', command: 'npm run lint -- --quiet', workingDirectory: 'landing-next', tone: 'blue' },
  { id: 'git-status', label: 'Git Status', command: 'git status --short', workingDirectory: '.', tone: 'emerald' },
  { id: 'git-diff', label: 'Git Diff Resumen', command: 'git diff --stat', workingDirectory: '.', tone: 'purple' },
];

function getLanguageFromPath(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'rs': return 'rust';
    case 'ts':
    case 'tsx': return 'typescript';
    case 'js':
    case 'jsx': return 'javascript';
    case 'py': return 'python';
    case 'json': return 'json';
    case 'md': return 'markdown';
    case 'toml':
    case 'ini': return 'ini';
    case 'sql': return 'sql';
    case 'css': return 'css';
    case 'html': return 'html';
    case 'sh':
    case 'ps1': return 'shell';
    default: return 'plaintext';
  }
}

function getChangeSummary(before: string, after: string) {
  const beforeLines = before ? before.split('\n') : [];
  const afterLines = after ? after.split('\n') : [];
  const commonLines = Math.min(beforeLines.length, afterLines.length);
  let changedLines = 0;

  for (let index = 0; index < commonLines; index += 1) {
    if (beforeLines[index] !== afterLines[index]) changedLines += 1;
  }

  return {
    added: Math.max(afterLines.length - commonLines, 0) + changedLines,
    removed: Math.max(beforeLines.length - commonLines, 0) + changedLines,
    total: before === after ? 0 : 1,
  };
}

function getDiffLines(before: string, after: string) {
  const beforeLines = before.split('\n');
  const afterLines = after.split('\n');
  const lines: Array<{ type: 'added' | 'removed' | 'context'; text: string }> = [];
  const maxLines = Math.max(beforeLines.length, afterLines.length);

  for (let index = 0; index < maxLines; index += 1) {
    const previous = beforeLines[index];
    const next = afterLines[index];
    if (previous === next) {
      lines.push({ type: 'context', text: next ?? '' });
    } else {
      if (previous !== undefined) lines.push({ type: 'removed', text: previous });
      if (next !== undefined) lines.push({ type: 'added', text: next });
    }
  }

  return lines;
}

export function IDEDashboard() {
  const [activePanel, setActivePanel] = useState<'explorer' | 'search' | 'git' | 'problems' | 'activity' | 'predictions'>('explorer');
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [openTabs, setOpenTabs] = useState<OpenTab[]>([]);
  const [editorContent, setEditorContent] = useState<string>('');
  const [originalContent, setOriginalContent] = useState<string>('');
  const [showSaveReview, setShowSaveReview] = useState(false);
  const [terminalOutput, setTerminalOutput] = useState<string[]>([]);
  const [terminalInput, setTerminalInput] = useState<string>('');
  const [runningTask, setRunningTask] = useState<string | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [rustAgent, setRustAgent] = useState<{ status: string; version?: string; capabilities: string[] }>({ status: 'connecting', capabilities: [] });
  const [problems, setProblems] = useState<ProblemItem[]>([]);
  const [isInspecting, setIsInspecting] = useState(false);
  const [gitChanges, setGitChanges] = useState<GitChange[]>([]);
  const [showAgent, setShowAgent] = useState(false);
  const [agentMaximized, setAgentMaximized] = useState(false);
  const [fileTree, setFileTree] = useState<FileNode[]>([]);
  const [treeLoading, setTreeLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // ─── Resizable panel dimensions ────────────────────────────────────────
  const [sidebarWidth, setSidebarWidth] = useState(272);   // px, min 160 max 480
  const [agentWidth, setAgentWidth]     = useState(400);   // px, min 300 max 780
  const [terminalHeight, setTerminalHeight] = useState(176); // px, min 80 max 520

  const containerRef    = useRef<HTMLDivElement>(null);
  const dragSidebarRef  = useRef<{ active: boolean; startX: number; startWidth: number }>({ active: false, startX: 0, startWidth: 0 });
  const dragAgentRef    = useRef<{ active: boolean; startX: number; startWidth: number }>({ active: false, startX: 0, startWidth: 0 });
  const dragTermRef     = useRef<{ active: boolean; startY: number; startHeight: number }>({ active: false, startY: 0, startHeight: 0 });

  // Global pointer-move / pointer-up handlers for all resizers
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (dragSidebarRef.current.active) {
        const delta = e.clientX - dragSidebarRef.current.startX;
        setSidebarWidth(Math.min(480, Math.max(160, dragSidebarRef.current.startWidth + delta)));
      }
      if (dragAgentRef.current.active) {
        const delta = dragAgentRef.current.startX - e.clientX; // drag left = wider
        setAgentWidth(Math.min(780, Math.max(300, dragAgentRef.current.startWidth + delta)));
      }
      if (dragTermRef.current.active) {
        const delta = dragTermRef.current.startY - e.clientY; // drag up = taller
        setTerminalHeight(Math.min(520, Math.max(80, dragTermRef.current.startHeight + delta)));
      }
    };
    const onUp = () => {
      dragSidebarRef.current.active = false;
      dragAgentRef.current.active   = false;
      dragTermRef.current.active    = false;
      document.body.style.cursor    = '';
      document.body.style.userSelect = '';
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);
  const [searchResults, setSearchResults] = useState<SearchItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [, startTransition] = useTransition();

  const addActivity = useCallback((entry: Omit<ActivityEntry, 'id' | 'timestamp'>) => {
    setActivity((current) => [
      {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        timestamp: new Date().toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      },
      ...current,
    ].slice(0, 40));
  }, []);

  // Cargar árbol raíz del repositorio completo ByeBut Remix
  const loadWorkspaceTree = useCallback(async () => {
    setTreeLoading(true);
    try {
      const res = await fetch('/api/ide/tree');
      if (res.ok) {
        const data = await res.json();
        setFileTree(data.items || []);
        addActivity({
          title: 'Espacio de trabajo cargado',
          detail: `Repositorio raíz: ${data.rootName || 'ByeBut Remix'} (${(data.items || []).length} elementos)`,
          status: 'success'
        });
      } else {
        throw new Error('Error al listar directorio raíz');
      }
    } catch (err) {
      console.error(err);
      addActivity({
        title: 'Error al explorar workspace',
        detail: 'No se pudo conectar a la API del explorador',
        status: 'error'
      });
    } finally {
      setTreeLoading(false);
    }
  }, [addActivity]);

  useEffect(() => {
    void loadWorkspaceTree();
  }, [loadWorkspaceTree]);

  // Verificar estado del Rust Sidecar (:8080)
  useEffect(() => {
    let cancelled = false;
    const checkRust = async () => {
      try {
        const res = await fetch('http://localhost:8080/health');
        if (!res.ok) throw new Error('health failed');
        const health = await res.json();
        
        let capabilities: string[] = [];
        try {
          const capRes = await fetch('/api/agent/capabilities');
          if (capRes.ok) {
            const capData = await capRes.json();
            capabilities = Object.values(capData.capabilities ?? {}).flatMap(items => Array.isArray(items) ? items : []) as string[];
          }
        } catch {
          // ignore capabilities fetch error
        }

        if (!cancelled) {
          setRustAgent({
            status: health.status ?? 'healthy',
            version: health.version ?? '0.1.0',
            capabilities
          });
        }
      } catch {
        if (!cancelled) {
          setRustAgent({ status: 'offline', capabilities: [] });
        }
      }
    };

    void checkRust();
    const interval = setInterval(() => { void checkRust(); }, 15000);
    return () => { cancelled = true; clearInterval(interval); };
  }, []);

  // Expandir carpeta con lazy-loading
  const toggleFolder = useCallback(async (targetPath: string) => {
    // Buscar si ya está cargada
    const updateNodes = async (nodes: FileNode[]): Promise<FileNode[]> => {
      const updated: FileNode[] = [];
      for (const node of nodes) {
        if (node.path === targetPath) {
          const nextExpanded = !node.expanded;
          let children = node.children;

          if (nextExpanded && (!children || children.length === 0)) {
            try {
              const res = await fetch(`/api/ide/tree?path=${encodeURIComponent(targetPath)}`);
              if (res.ok) {
                const data = await res.json();
                children = data.items || [];
              }
            } catch (err) {
              console.error('Error al cargar subcarpeta:', err);
            }
          }

          updated.push({
            ...node,
            expanded: nextExpanded,
            children: children || [],
            loaded: true
          });
        } else if (node.children && targetPath.startsWith(node.path + '/')) {
          updated.push({
            ...node,
            children: await updateNodes(node.children)
          });
        } else {
          updated.push(node);
        }
      }
      return updated;
    };

    const newTree = await updateNodes(fileTree);
    setFileTree(newTree);
  }, [fileTree]);

  // Seleccionar y abrir un archivo en el editor
  const selectFile = useCallback(async (path: string) => {
    setSelectedFile(path);

    // Agregar a pestañas si no está ya
    setOpenTabs((prev) => {
      if (prev.some(t => t.path === path)) return prev;
      return [...prev, { path, name: path.split('/').pop() || path }];
    });

    try {
      const res = await fetch(`/api/ide/file?path=${encodeURIComponent(path)}`);
      if (res.ok) {
        const data = await res.json();
        setEditorContent(data.content || '');
        setOriginalContent(data.content || '');
        setShowSaveReview(false);
        addActivity({
          title: 'Archivo cargado',
          detail: `${path} (${data.sizeBytes ?? 0} bytes)`,
          status: 'success',
          file: path
        });
      } else {
        // Fallback a Rust Sidecar
        const rustRes = await fetch('http://localhost:8080/agent/file/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path })
        });
        if (rustRes.ok) {
          const rustData = await rustRes.json();
          setEditorContent(rustData.content || '');
          setOriginalContent(rustData.content || '');
          setShowSaveReview(false);
          addActivity({
            title: 'Archivo leído desde Rust Sidecar',
            detail: path,
            status: 'success',
            file: path
          });
        } else {
          setEditorContent('// Error al leer archivo en el espacio de trabajo');
          addActivity({
            title: 'Error de lectura',
            detail: `No se pudo abrir ${path}`,
            status: 'error',
            file: path
          });
        }
      }
    } catch {
      setEditorContent('// Error de red al solicitar archivo');
      addActivity({
        title: 'Fallo de conexión',
        detail: `No se pudo conectar para leer ${path}`,
        status: 'error',
        file: path
      });
    }
  }, [addActivity]);

  const closeTab = useCallback((path: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setOpenTabs((prev) => {
      const filtered = prev.filter(t => t.path !== path);
      if (selectedFile === path) {
        if (filtered.length > 0) {
          void selectFile(filtered[filtered.length - 1].path);
        } else {
          setSelectedFile(null);
          setEditorContent('');
          setOriginalContent('');
        }
      }
      return filtered;
    });
  }, [selectedFile, selectFile]);

  // Ejecutar comando en terminal (vía Rust Sidecar)
  const executeCommand = useCallback(async (command: string, workingDirectory = '.') => {
    if (!command.trim()) return;
    setTerminalOutput(prev => [...prev, `$ ${command}`]);
    addActivity({
      title: 'Comando iniciado',
      detail: `${command} en [${workingDirectory}]`,
      command,
      workingDirectory,
      status: 'running'
    });

    try {
      const res = await fetch('http://localhost:8080/agent/shell/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command,
          working_directory: workingDirectory,
          timeout_ms: 60000
        })
      });

      if (res.ok) {
        const result = await res.json();
        const stdout = result.stdout || '';
        const stderr = result.stderr || '';
        const output = `${stdout}${stderr ? `\n${stderr}` : ''}`;

        setTerminalOutput(prev => [...prev, output || '(sin salida)']);
        addActivity({
          title: result.success ? 'Comando finalizado con éxito' : 'Comando terminó con errores',
          detail: `${command} (${result.execution_time_ms ?? 0}ms)`,
          command,
          workingDirectory,
          status: result.success ? 'success' : 'error',
          output
        });
      } else {
        const errData = await res.json().catch(() => ({}));
        const msg = errData.error || `HTTP ${res.status}`;
        setTerminalOutput(prev => [...prev, `❌ Error: ${msg}`]);
        addActivity({
          title: 'Comando rechazado por Rust Sidecar',
          detail: msg,
          command,
          workingDirectory,
          status: 'error'
        });
      }
    } catch {
      setTerminalOutput(prev => [...prev, '❌ Error: No se pudo contactar con Rust Sidecar (8080)']);
      addActivity({
        title: 'Error de conexión en Terminal',
        detail: 'Rust Sidecar inaccesible',
        command,
        workingDirectory,
        status: 'error'
      });
    }
  }, [addActivity]);

  const runDevelopmentTask = useCallback(async (task: DevelopmentTask) => {
    setRunningTask(task.id);
    try {
      await executeCommand(task.command, task.workingDirectory);
    } finally {
      setRunningTask(null);
    }
  }, [executeCommand]);

  // Guardar archivo
  const applySave = useCallback(async () => {
    if (!selectedFile) return;

    try {
      const res = await fetch('/api/ide/file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: selectedFile,
          content: editorContent
        })
      });

      if (res.ok) {
        setOriginalContent(editorContent);
        setShowSaveReview(false);
        setTerminalOutput(prev => [...prev, `✅ Archivo guardado: ${selectedFile}`]);
        addActivity({
          title: 'Archivo guardado',
          detail: selectedFile,
          status: 'success',
          file: selectedFile
        });
      } else {
        // Fallback a Rust
        const rustRes = await fetch('http://localhost:8080/agent/file/write', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            path: selectedFile,
            content: editorContent,
            create_dirs: false
          })
        });

        if (rustRes.ok) {
          setOriginalContent(editorContent);
          setShowSaveReview(false);
          setTerminalOutput(prev => [...prev, `✅ Guardado vía Rust Sidecar: ${selectedFile}`]);
          addActivity({
            title: 'Archivo guardado vía Rust',
            detail: selectedFile,
            status: 'success',
            file: selectedFile
          });
        } else {
          setTerminalOutput(prev => [...prev, `❌ Error al escribir archivo: ${selectedFile}`]);
          addActivity({
            title: 'Fallo al guardar',
            detail: 'El motor no autorizó la escritura',
            status: 'error',
            file: selectedFile
          });
        }
      }
    } catch {
      setTerminalOutput(prev => [...prev, `❌ Error de red al guardar: ${selectedFile}`]);
      addActivity({
        title: 'Error de red',
        detail: 'No se pudo guardar el archivo',
        status: 'error',
        file: selectedFile
      });
    }
  }, [selectedFile, editorContent, addActivity]);

  // Búsqueda en el repositorio
  const handleSearch = useCallback(async (query: string) => {
    setSearchQuery(query);
    if (query.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const res = await fetch(`/api/ide/search?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const data = await res.json();
        setSearchResults(data.results || []);
      }
    } catch (err) {
      console.error('Error buscando:', err);
    } finally {
      setIsSearching(false);
    }
  }, []);

  // Inspección de código proactiva con Rust
  const runCodeInspection = useCallback(async () => {
    setIsInspecting(true);
    addActivity({
      title: 'Inspección de código iniciada',
      detail: 'Rust Code Inspector analizando el repositorio...',
      status: 'running'
    });

    try {
      const res = await fetch('http://localhost:8080/agent/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paths: [
            'landing-next/src/app/page.tsx',
            'server/index.ts',
            'rust-sidecar/src/main.rs',
            'device-agent/main.py'
          ]
        })
      });

      if (res.ok) {
        const report = await res.json();
        const findings: ProblemItem[] = (report.findings || []).map((f: {
          id: string;
          file_path: string;
          line_start: number;
          severity: string;
          title: string;
          category?: string;
          suggested_fix?: string;
        }) => ({
          id: f.id,
          file: f.file_path,
          line: f.line_start || 1,
          severity: f.severity?.toLowerCase() === 'high' ? 'error' : f.severity?.toLowerCase() === 'medium' ? 'warning' : 'info',
          message: f.title,
          category: f.category,
          suggestedFix: f.suggested_fix
        }));

        setProblems(findings);
        setActivePanel('problems');
        addActivity({
          title: 'Inspección de Rust finalizada',
          detail: `Analizados ${report.files_analyzed ?? 0} archivos · ${findings.length} observaciones detectadas (${report.latency_us ?? 0}µs)`,
          status: 'success'
        });
      } else {
        throw new Error('Error devuelto por /agent/inspect');
      }
    } catch (err) {
      addActivity({
        title: 'Error al inspeccionar código',
        detail: 'No se pudo completar el escaneo con Rust Sidecar',
        status: 'error'
      });
    } finally {
      setIsInspecting(false);
    }
  }, [addActivity]);

  const hasUnsavedChanges = editorContent !== originalContent;
  const changeSummary = getChangeSummary(originalContent, editorContent);
  const diffLines = getDiffLines(originalContent, editorContent);

  // Renderizador recursivo de carpetas y archivos
  const renderTreeNodes = (nodes: FileNode[], depth = 0) => {
    return nodes.map((node) => {
      const isSelected = selectedFile === node.path;
      return (
        <div key={node.path}>
          <div
            onClick={() => {
              if (node.type === 'folder') {
                void toggleFolder(node.path);
              } else {
                void selectFile(node.path);
              }
            }}
            className={`flex items-center gap-1.5 py-1 px-2 rounded-md cursor-pointer transition-colors text-xs select-none ${
              isSelected 
                ? 'bg-blue-600/30 text-white font-medium border-l-2 border-blue-400' 
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
            style={{ paddingLeft: `${depth * 14 + 8}px` }}
          >
            {node.type === 'folder' ? (
              <>
                {node.expanded ? <ChevronDown size={13} className="text-slate-500 shrink-0" /> : <ChevronRight size={13} className="text-slate-500 shrink-0" />}
                {node.expanded ? <FolderOpen size={14} className="text-amber-400 shrink-0" /> : <Folder size={14} className="text-amber-500 shrink-0" />}
              </>
            ) : (
              <>
                <span className="w-3" />
                <File size={13} className={`${node.path.endsWith('.rs') ? 'text-orange-400' : node.path.endsWith('.tsx') || node.path.endsWith('.ts') ? 'text-blue-400' : node.path.endsWith('.py') ? 'text-emerald-400' : 'text-slate-400'} shrink-0`} />
              </>
            )}
            <span className="truncate">{node.name}</span>
          </div>

          {node.type === 'folder' && node.expanded && (
            <div>
              {node.children && node.children.length > 0 ? (
                renderTreeNodes(node.children, depth + 1)
              ) : (
                <div 
                  className="text-[11px] text-slate-600 italic py-0.5" 
                  style={{ paddingLeft: `${(depth + 1) * 14 + 18}px` }}
                >
                  (vacío)
                </div>
              )}
            </div>
          )}
        </div>
      );
    });
  };

  return (
    <div className="flex h-screen flex-col bg-[#07090E] text-slate-100 font-sans antialiased overflow-hidden">
      {/* Top Bar Header */}
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-slate-800/80 px-4 bg-[#0B0F19]/95 backdrop-blur z-20">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-tr from-orange-500 to-amber-400 text-black font-black text-xs shadow-md shadow-orange-500/20">
              🦀
            </div>
            <span className="font-bold text-xs tracking-wider text-white">BYEBUT IDE</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 font-mono">ByeBut Remix</span>
          </div>

          {/* Navigation panels */}
          <nav className="flex items-center gap-1 ml-4 border-l border-slate-800 pl-3">
            <button
              onClick={() => setActivePanel('explorer')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${activePanel === 'explorer' ? 'bg-slate-800 text-white font-medium shadow-sm' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'}`}
            >
              <Folder size={13} />
              <span>Explorador</span>
            </button>
            <button
              onClick={() => setActivePanel('search')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${activePanel === 'search' ? 'bg-slate-800 text-white font-medium shadow-sm' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'}`}
            >
              <Search size={13} />
              <span>Buscar</span>
            </button>
            <button
              onClick={() => setActivePanel('problems')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${activePanel === 'problems' ? 'bg-slate-800 text-white font-medium shadow-sm' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'}`}
            >
              <AlertCircle size={13} className="text-amber-400" />
              <span>Diagnósticos</span>
              {problems.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                  {problems.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActivePanel('activity')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${activePanel === 'activity' ? 'bg-slate-800 text-white font-medium shadow-sm' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'}`}
            >
              <Activity size={13} className="text-cyan-400" />
              <span>Actividad</span>
              {activity.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-bold">
                  {activity.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActivePanel('predictions')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${activePanel === 'predictions' ? 'bg-slate-800 text-white font-medium shadow-sm' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'}`}
            >
              <Sparkles size={13} className="text-purple-400" />
              <span>Predictions</span>
            </button>
          </nav>
        </div>

        {/* Right Status Actions */}
        <div className="flex items-center gap-2.5">
          {/* Rust Health Badge */}
          <div className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-all ${
            rustAgent.status === 'offline' 
              ? 'border-red-900/60 bg-red-950/40 text-red-300' 
              : 'border-emerald-800/60 bg-emerald-950/40 text-emerald-300'
          }`}>
            <span className={`h-1.5 w-1.5 rounded-full ${rustAgent.status === 'offline' ? 'bg-red-400' : 'bg-emerald-400 animate-pulse'}`} />
            <span>Rust Sidecar :8080 ({rustAgent.status})</span>
          </div>

          {/* Toggle Agent Console */}
          <button
            onClick={() => setShowAgent(!showAgent)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-all ${
              showAgent 
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/20' 
                : 'text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700/80'
            }`}
          >
            <Sparkles size={13} />
            <span>Agente Rust</span>
          </button>
        </div>
      </header>

      {/* Main Workspace Body */}
      <div ref={containerRef} className="flex flex-1 min-h-0 overflow-hidden relative">
        {/* Left Side Panel — resizable */}
        <aside
          style={{ width: sidebarWidth }}
          className="border-r border-slate-800/80 bg-[#0B0F19]/80 backdrop-blur flex flex-col shrink-0 select-none relative"
        >
          {activePanel === 'explorer' && (
            <div className="flex flex-col h-full overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800/60">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Explorador de Archivos
                </span>
                <button
                  onClick={() => void loadWorkspaceTree()}
                  className="text-slate-500 hover:text-white p-1 rounded hover:bg-slate-800"
                  title="Recargar árbol"
                >
                  <RefreshCw size={12} className={treeLoading ? 'animate-spin' : ''} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar p-2">
                {treeLoading ? (
                  <div className="flex items-center gap-2 p-3 text-xs text-slate-500">
                    <RefreshCw size={12} className="animate-spin text-blue-400" />
                    <span>Cargando repositorio completo...</span>
                  </div>
                ) : fileTree.length > 0 ? (
                  renderTreeNodes(fileTree)
                ) : (
                  <div className="p-3 text-xs text-slate-500 text-center">
                    No se encontraron elementos en el workspace
                  </div>
                )}
              </div>
            </div>
          )}

          {activePanel === 'search' && (
            <div className="flex flex-col h-full overflow-hidden p-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                Búsqueda Global
              </div>
              <div className="relative mb-3">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => void handleSearch(e.target.value)}
                  placeholder="Buscar archivo o texto en el repo..."
                  className="w-full rounded bg-slate-900 border border-slate-700/80 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-blue-500"
                />
                {isSearching && (
                  <RefreshCw size={12} className="absolute right-2.5 top-2.5 animate-spin text-blue-400" />
                )}
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar space-y-1">
                {searchResults.map((item, idx) => (
                  <div
                    key={idx}
                    onClick={() => void selectFile(item.file)}
                    className="p-2 rounded bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800 cursor-pointer text-xs transition-colors"
                  >
                    <div className="font-medium text-blue-300 truncate">{item.file}</div>
                    {item.line && <div className="text-[10px] text-slate-500 mt-0.5">Línea {item.line}</div>}
                    {item.snippet && <div className="text-[11px] text-slate-400 font-mono mt-1 truncate">{item.snippet}</div>}
                  </div>
                ))}
                {searchQuery && !isSearching && searchResults.length === 0 && (
                  <div className="text-xs text-slate-500 text-center py-4">
                    Sin coincidencias para &ldquo;{searchQuery}&rdquo;
                  </div>
                )}
              </div>
            </div>
          )}

          {activePanel === 'problems' && (
            <div className="flex flex-col h-full overflow-hidden p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Diagnósticos Rust
                </span>
                <button
                  onClick={() => void runCodeInspection()}
                  disabled={isInspecting}
                  className="flex items-center gap-1 px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-medium transition-colors disabled:opacity-50"
                >
                  <Play size={10} />
                  <span>{isInspecting ? 'Escaneando...' : 'Escanear Repo'}</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar space-y-2 mt-1">
                {problems.length === 0 ? (
                  <div className="p-4 rounded-lg bg-slate-900/50 border border-slate-800/80 text-center">
                    <CheckCircle size={20} className="mx-auto text-emerald-400 mb-2 opacity-80" />
                    <p className="text-xs text-slate-400">No hay problemas reportados</p>
                    <p className="text-[11px] text-slate-600 mt-1">Presiona &ldquo;Escanear Repo&rdquo; para que el Rust Code Inspector examine el código.</p>
                  </div>
                ) : (
                  problems.map((prob) => (
                    <div
                      key={prob.id}
                      onClick={() => void selectFile(prob.file)}
                      className={`p-2.5 rounded-lg border text-xs cursor-pointer transition-all hover:brightness-110 ${
                        prob.severity === 'error' 
                          ? 'border-red-900/60 bg-red-950/20 text-red-200' 
                          : prob.severity === 'warning'
                            ? 'border-amber-900/60 bg-amber-950/20 text-amber-200'
                            : 'border-blue-900/60 bg-blue-950/20 text-blue-200'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold text-[11px]">
                        <AlertCircle size={12} className={prob.severity === 'error' ? 'text-red-400' : 'text-amber-400'} />
                        <span className="uppercase tracking-wider">{prob.severity}</span>
                        {prob.category && <span className="text-[10px] text-slate-500 font-normal">· {prob.category}</span>}
                      </div>
                      <p className="mt-1 text-slate-300 font-medium">{prob.message}</p>
                      <div className="mt-1 text-[10px] text-slate-500 font-mono truncate">{prob.file}:{prob.line}</div>
                      {prob.suggestedFix && (
                        <div className="mt-2 p-1.5 rounded bg-black/40 text-[10px] font-mono text-emerald-300 border border-emerald-900/40">
                          Sugerencia: {prob.suggestedFix}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activePanel === 'activity' && (
            <div className="flex flex-col h-full overflow-hidden p-3">
              <div className="flex items-center justify-between mb-2 pb-1 border-b border-slate-800">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Historial de Actividad
                </span>
                <button
                  onClick={() => setActivity([])}
                  className="text-[10px] text-slate-500 hover:text-white px-1.5 py-0.5 rounded hover:bg-slate-800"
                >
                  Limpiar
                </button>
              </div>

              {/* ── Rust Sidecar status + capabilities ── */}
              <div className={`mb-3 rounded-lg border p-2 text-xs transition-all ${
                rustAgent.status === 'offline'
                  ? 'border-red-900/60 bg-red-950/30'
                  : 'border-emerald-900/50 bg-emerald-950/20'
              }`}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                    <span className={`h-1.5 w-1.5 rounded-full ${rustAgent.status === 'offline' ? 'bg-red-400' : 'bg-emerald-400 animate-pulse'}`} />
                    Rust Sidecar :8080
                  </span>
                  <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                    rustAgent.status === 'offline'
                      ? 'text-red-400 bg-red-950/60'
                      : 'text-emerald-400 bg-emerald-950/60'
                  }`}>
                    {rustAgent.status}
                    {rustAgent.version ? ` v${rustAgent.version}` : ''}
                  </span>
                </div>
                {rustAgent.status === 'offline' ? (
                  <p className="text-[10px] text-red-400/80">
                    Sidecar desconectado — ejecutá <span className="font-mono bg-slate-900 px-1 rounded">cargo run</span> en <span className="font-mono">rust-sidecar/</span>
                  </p>
                ) : rustAgent.capabilities.length === 0 ? (
                  <p className="text-[10px] text-slate-500">Cargando capacidades…</p>
                ) : (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {rustAgent.capabilities.map((cap, idx) => (
                      <span
                        key={`${cap}-${idx}`}
                        title={cap}
                        className="inline-block max-w-[120px] truncate rounded-full bg-slate-800 border border-slate-700 px-2 py-0.5 text-[9px] text-slate-300 font-medium"
                      >
                        {cap}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar space-y-2">
                {activity.map((entry) => (
                  <article key={entry.id} className="rounded border border-slate-800/80 bg-slate-900/50 p-2 text-xs">
                    <div className="flex items-start gap-1.5">
                      {entry.status === 'success' ? (
                        <CheckCircle size={13} className="text-emerald-400 mt-0.5 shrink-0" />
                      ) : entry.status === 'error' ? (
                        <AlertCircle size={13} className="text-red-400 mt-0.5 shrink-0" />
                      ) : (
                        <Clock size={13} className="text-blue-400 mt-0.5 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <strong className="text-slate-200 text-[11px] truncate">{entry.title}</strong>
                          <span className="text-[9px] text-slate-600">{entry.timestamp}</span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">{entry.detail}</p>
                        {entry.file && (
                          <button
                            onClick={() => void selectFile(entry.file!)}
                            className="mt-1 flex items-center gap-1 text-[10px] text-blue-400 hover:underline"
                          >
                            <ExternalLink size={10} />
                            <span className="truncate">{entry.file}</span>
                          </button>
                        )}
                        {entry.command && (
                          <div className="mt-1 font-mono text-[9px] text-slate-500 bg-slate-950 p-1 rounded truncate">
                            $ {entry.command}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}

          {activePanel === 'predictions' && (
            <div className="flex flex-col h-full overflow-hidden">
              <PredictionsPanel />
            </div>
          )}

          {/* Sidebar resize handle */}
          <div
            onPointerDown={(e) => {
              e.preventDefault();
              dragSidebarRef.current = { active: true, startX: e.clientX, startWidth: sidebarWidth };
              document.body.style.cursor = 'col-resize';
              document.body.style.userSelect = 'none';
            }}
            className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize z-30 group"
            title="Arrastrar para redimensionar"
          >
            <div className="absolute inset-y-0 right-0 w-px bg-slate-800/80 group-hover:bg-blue-500/60 group-active:bg-blue-400 transition-colors" />
            <div className="absolute top-1/2 right-[-3px] -translate-y-1/2 h-10 w-1.5 rounded-full bg-slate-700 group-hover:bg-blue-500 opacity-0 group-hover:opacity-100 transition-all" />
          </div>
        </aside>

        {/* Central Editor Area */}
        <main className="flex-1 flex flex-col overflow-hidden bg-[#07090E] min-w-0" style={{ minHeight: 0 }}>
          {/* Tabs Bar */}
          <div className="flex items-center border-b border-slate-800/80 bg-[#0B0F19] overflow-x-auto custom-scrollbar">
            {openTabs.map((tab) => {
              const isActive = selectedFile === tab.path;
              return (
                <div
                  key={tab.path}
                  onClick={() => void selectFile(tab.path)}
                  className={`flex items-center gap-2 px-3 py-1.5 text-xs border-r border-slate-800/60 cursor-pointer select-none transition-colors ${
                    isActive 
                      ? 'bg-[#07090E] text-white font-medium border-t-2 border-t-blue-500' 
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                  }`}
                >
                  <File size={12} className={tab.path.endsWith('.rs') ? 'text-orange-400' : 'text-blue-400'} />
                  <span className="truncate max-w-44">{tab.name}</span>
                  {isActive && hasUnsavedChanges && (
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-400" title="Cambios sin guardar" />
                  )}
                  <button
                    onClick={(e) => closeTab(tab.path, e)}
                    className="text-slate-500 hover:text-white rounded p-0.5 hover:bg-slate-700/50"
                  >
                    <X size={11} />
                  </button>
                </div>
              );
            })}

            {openTabs.length === 0 && (
              <div className="px-3 py-1.5 text-xs text-slate-500">
                Espacio de trabajo activo · Seleccioná cualquier archivo del explorador
              </div>
            )}

            <div className="flex-1" />

            {selectedFile && (
              <div className="flex items-center gap-2 pr-3">
                {hasUnsavedChanges && (
                  <span className="text-[10px] text-amber-300 font-medium">● Modificado</span>
                )}
                <button
                  onClick={() => setShowSaveReview(true)}
                  disabled={!hasUnsavedChanges}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-medium disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                >
                  <Save size={12} />
                  <span>Guardar</span>
                </button>
              </div>
            )}
          </div>

          {/* Monaco Editor Container */}
          <div className="flex-1 overflow-hidden relative">
            {selectedFile ? (
              <Editor
                height="100%"
                language={getLanguageFromPath(selectedFile)}
                value={editorContent}
                onChange={(value) => setEditorContent(value || '')}
                beforeMount={(monaco) => {
                  monaco.editor.defineTheme('premium-dark', monacoPremiumTheme);
                }}
                theme="premium-dark"
                options={{
                  minimap: { enabled: true },
                  fontSize: 13,
                  lineNumbers: 'on',
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
                  fontLigatures: true,
                  smoothScrolling: true,
                  cursorBlinking: 'smooth',
                  cursorSmoothCaretAnimation: 'on',
                  tabSize: 2,
                }}
              />
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-500 p-6 select-none">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-900/60 border border-slate-800 text-3xl mb-4 shadow-xl">
                  🦀
                </div>
                <h3 className="text-base font-semibold text-slate-300">ByeBut IDE · Repositorio Completo</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm text-center">
                  Explorá los archivos de <code className="text-blue-400">ByeBut Remix</code>, ejecutá comandos con Rust o consultá al Agente autónomo.
                </p>
                <div className="mt-6 flex flex-wrap gap-2 justify-center">
                  <button
                    onClick={() => void selectFile('AGENTS.md')}
                    className="px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900/40 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                  >
                    Abrir AGENTS.md
                  </button>
                  <button
                    onClick={() => void selectFile('rust-sidecar/src/main.rs')}
                    className="px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900/40 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                  >
                    Abrir Rust Sidecar
                  </button>
                  <button
                    onClick={() => void selectFile('server/index.ts')}
                    className="px-3 py-1.5 rounded-lg border border-slate-800 bg-slate-900/40 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
                  >
                    Abrir Server Express
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Integrated Terminal — resizable */}
          <div
            style={{ height: terminalHeight }}
            className="border-t border-slate-800/80 bg-[#090D16] flex flex-col relative shrink-0"
          >
            {/* Terminal resize handle (top edge) */}
            <div
              onPointerDown={(e) => {
                e.preventDefault();
                dragTermRef.current = { active: true, startY: e.clientY, startHeight: terminalHeight };
                document.body.style.cursor = 'row-resize';
                document.body.style.userSelect = 'none';
              }}
              className="absolute top-0 left-0 right-0 h-1 cursor-row-resize z-30 group"
              title="Arrastrar para redimensionar terminal"
            >
              <div className="absolute inset-x-0 top-0 h-px bg-slate-800/80 group-hover:bg-blue-500/60 group-active:bg-blue-400 transition-colors" />
              <div className="absolute left-1/2 top-[-3px] -translate-x-1/2 w-10 h-1.5 rounded-full bg-slate-700 group-hover:bg-blue-500 opacity-0 group-hover:opacity-100 transition-all" />
            </div>
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-800/60 bg-[#0B0F19]">
              <div className="flex items-center gap-2">
                <Terminal size={12} className="text-emerald-400" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">Terminal Integrada (Rust Shell)</span>
              </div>

              {/* Quick Task Buttons */}
              <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar">
                {DEVELOPMENT_TASKS.map((task) => (
                  <button
                    key={task.id}
                    onClick={() => void runDevelopmentTask(task)}
                    disabled={runningTask !== null}
                    className="px-2 py-0.5 rounded text-[10px] font-mono border border-slate-700/80 bg-slate-800/50 hover:bg-slate-700 text-slate-300 transition-colors disabled:opacity-50"
                  >
                    {runningTask === task.id ? '...' : task.label}
                  </button>
                ))}
                <button
                  onClick={() => setTerminalOutput([])}
                  className="text-[10px] text-slate-500 hover:text-white px-2 py-0.5 rounded hover:bg-slate-800"
                >
                  Limpiar
                </button>
              </div>
            </div>

            {/* Terminal Output */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 font-mono text-[11px] space-y-1">
              {terminalOutput.map((line, idx) => (
                <div
                  key={idx}
                  className={`whitespace-pre-wrap ${
                    line.startsWith('$') 
                      ? 'text-cyan-300 font-bold' 
                      : line.startsWith('✅') 
                        ? 'text-emerald-400' 
                        : line.startsWith('❌') 
                          ? 'text-red-400' 
                          : 'text-slate-400'
                  }`}
                >
                  {line}
                </div>
              ))}
              {terminalOutput.length === 0 && (
                <div className="text-slate-600 text-xs">
                  Terminal lista. Ejecutá tareas rápidas o escribí un comando abajo (cargo, git, npm, tsc, python).
                </div>
              )}
            </div>

            {/* Terminal Prompt Input */}
            <div className="flex items-center gap-2 px-3 py-1.5 border-t border-slate-800/60 bg-black/40">
              <span className="text-emerald-400 font-mono text-xs font-bold">$</span>
              <input
                type="text"
                value={terminalInput}
                onChange={(e) => setTerminalInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && terminalInput.trim()) {
                    void executeCommand(terminalInput);
                    setTerminalInput('');
                  }
                }}
                placeholder="Escribí un comando y presioná Enter..."
                className="flex-1 bg-transparent text-xs text-white placeholder-slate-600 outline-none font-mono"
              />
            </div>
          </div>
        </main>

        {/* Right Side Agent Console — resizable, Cursor/Devin style */}
        {showAgent && (
          <aside
            style={{ 
              width: agentMaximized ? '100%' : agentWidth,
              position: agentMaximized ? 'absolute' : 'relative',
              top: agentMaximized ? 0 : 'auto',
              right: agentMaximized ? 0 : 'auto',
              bottom: agentMaximized ? 0 : 'auto',
              height: agentMaximized ? '100%' : 'auto'
            }}
            className="border-l border-slate-800/80 bg-[#0B0F19] flex flex-col shrink-0 shadow-2xl z-10"
          >
            {/* Agent resize handle (left edge) */}
            {!agentMaximized && (
              <div
                onPointerDown={(e) => {
                  e.preventDefault();
                  dragAgentRef.current = { active: true, startX: e.clientX, startWidth: agentWidth };
                  document.body.style.cursor = 'col-resize';
                  document.body.style.userSelect = 'none';
                }}
                className="absolute left-0 top-0 bottom-0 w-1 cursor-col-resize z-30 group"
                title="Arrastrar para redimensionar consola del agente"
              >
                <div className="absolute inset-y-0 left-0 w-px bg-slate-800/80 group-hover:bg-blue-500/60 group-active:bg-blue-400 transition-colors" />
                <div className="absolute top-1/2 left-[-3px] -translate-y-1/2 h-10 w-1.5 rounded-full bg-slate-700 group-hover:bg-blue-500 opacity-0 group-hover:opacity-100 transition-all" />
              </div>
            )}

            {/* Agent Panel Header */}
            <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800/80 bg-gradient-to-r from-blue-950/40 to-transparent shrink-0">
              <div className="flex items-center gap-2">
                <Sparkles size={14} className="text-blue-400 animate-pulse" />
                <span className="text-xs font-bold tracking-wide text-white">AGENTE AUTÓNOMO RUST</span>
                {!agentMaximized && (
                  <span className="text-[9px] text-slate-500 font-mono ml-1">{agentWidth}px</span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {/* Maximize / Restore toggle */}
                <button
                  onClick={() => setAgentMaximized(v => !v)}
                  className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                  title={agentMaximized ? 'Restaurar tamaño' : 'Maximizar consola'}
                >
                  <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {agentMaximized
                      ? <><path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M21 8h-3a2 2 0 0 1-2-2V3"/><path d="M3 16h3a2 2 0 0 1 2 2v3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/></>
                      : <><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></>}
                  </svg>
                </button>
                <button
                  onClick={() => { setShowAgent(false); setAgentMaximized(false); }}
                  className="text-slate-400 hover:text-white p-1 rounded hover:bg-slate-800 transition-colors"
                  title="Cerrar consola"
                >
                  <X size={13} />
                </button>
              </div>
            </div>

            {/* Agent Console Body */}
            <div className="flex-1 min-h-0 overflow-hidden">
              <ByeButAgentConsole />
            </div>
          </aside>
        )}
      </div>

      {/* System Health — DRP Monitor */}
      <section className="shrink-0 border-t border-slate-800/80 p-4">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          System Health
        </h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <DRPStatusPanel />
          <DRPSmokeTestPanel />
        </div>
      </section>

      {/* Save Diff Review Modal */}
      {showSaveReview && selectedFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <section className="w-full max-w-xl rounded-xl border border-slate-700 bg-[#0D1117] p-5 shadow-2xl" role="dialog" aria-modal="true">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <ShieldAlert size={16} className="text-orange-400" />
                  Revisar y Validar Cambios
                </h2>
                <p className="mt-1 text-xs text-slate-400 font-mono">{selectedFile}</p>
              </div>
              <button onClick={() => setShowSaveReview(false)} className="text-slate-400 hover:text-white">
                <X size={16} />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/20 p-2.5">
                <div className="text-base font-bold text-emerald-400">+{changeSummary.added}</div>
                <div className="text-[10px] text-slate-400 uppercase mt-0.5">Líneas agregadas</div>
              </div>
              <div className="rounded-lg border border-red-900/60 bg-red-950/20 p-2.5">
                <div className="text-base font-bold text-red-400">-{changeSummary.removed}</div>
                <div className="text-[10px] text-slate-400 uppercase mt-0.5">Líneas eliminadas</div>
              </div>
              <div className="rounded-lg border border-blue-900/60 bg-blue-950/20 p-2.5">
                <div className="text-base font-bold text-blue-400">1</div>
                <div className="text-[10px] text-slate-400 uppercase mt-0.5">Archivo modificado</div>
              </div>
            </div>

            {/* Diff Preview */}
            <div className="mt-4 max-h-60 overflow-y-auto custom-scrollbar rounded-lg border border-slate-800 bg-black/60 font-mono text-[11px]">
              {diffLines.map((line, idx) => (
                <div
                  key={idx}
                  className={`px-3 py-0.5 whitespace-pre-wrap ${
                    line.type === 'added' 
                      ? 'bg-emerald-950/50 text-emerald-300' 
                      : line.type === 'removed' 
                        ? 'bg-red-950/50 text-red-300' 
                        : 'text-slate-500'
                  }`}
                >
                  <span className="select-none mr-2 opacity-50">{line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}</span>
                  {line.text || ' '}
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setEditorContent(originalContent);
                  setShowSaveReview(false);
                }}
                className="px-3 py-1.5 rounded-lg border border-red-900/60 text-red-400 hover:bg-red-950/30 transition-colors"
              >
                Descartar cambios
              </button>
              <button
                type="button"
                onClick={() => setShowSaveReview(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 transition-colors"
              >
                Seguir editando
              </button>
              <button
                type="button"
                onClick={() => void applySave()}
                className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white font-semibold transition-colors shadow-md shadow-orange-600/30"
              >
                Aplicar y Escribir en Disco
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}





