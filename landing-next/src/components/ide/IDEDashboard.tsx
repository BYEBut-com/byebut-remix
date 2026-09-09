'use client';

import { useState, useCallback, useEffect } from 'react';
import Editor from '@monaco-editor/react';
import { ByeButAgentConsole } from '../agent/ByeButAgentConsole';
import { 
  FileText, 
  Terminal, 
  GitBranch, 
  Search, 
  Settings, 
  Layout,
  ChevronRight,
  ChevronDown,
  Folder,
  File,
  Plus,
  X,
  CheckCircle,
  AlertCircle,
  Clock,
  Activity,
  MessageSquare,
  Split,
  Copy,
  RotateCcw,
  ThumbsUp,
  ThumbsDown,
  ExternalLink
} from 'lucide-react';

interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children?: FileNode[];
  expanded?: boolean;
}

interface Problem {
  id: string;
  file: string;
  line: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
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
  tone: 'emerald' | 'blue' | 'amber';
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

const DEVELOPMENT_TASKS: DevelopmentTask[] = [
  { id: 'frontend-types', label: 'Tipos frontend', command: 'npm run type-check', workingDirectory: 'landing-next', tone: 'blue' },
  { id: 'frontend-lint', label: 'Lint frontend', command: 'npm run lint -- --quiet', workingDirectory: 'landing-next', tone: 'blue' },
  { id: 'rust-check', label: 'Cargo check', command: 'cargo check --bin byebut-sidecar', workingDirectory: 'rust-sidecar', tone: 'amber' },
  { id: 'rust-tests', label: 'Tests Rust', command: 'cargo test --lib', workingDirectory: 'rust-sidecar', tone: 'amber' },
  { id: 'git-status', label: 'Git status', command: 'git status --short', workingDirectory: '.', tone: 'emerald' },
];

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
  const [activePanel, setActivePanel] = useState<'explorer' | 'search' | 'git' | 'problems' | 'activity'>('explorer');
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [editorContent, setEditorContent] = useState<string>('');
  const [originalContent, setOriginalContent] = useState<string>('');
  const [showSaveReview, setShowSaveReview] = useState(false);
  const [terminalOutput, setTerminalOutput] = useState<string[]>([]);
  const [runningTask, setRunningTask] = useState<string | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [rustAgent, setRustAgent] = useState<{ status: string; version?: string; capabilities: string[] }>({ status: 'connecting', capabilities: [] });
  const [problems, setProblems] = useState<Problem[]>([]);
  const [gitChanges, setGitChanges] = useState<GitChange[]>([]);
  const [showAgent, setShowAgent] = useState(true);
  const [fileTree, setFileTree] = useState<FileNode[]>([
    {
      name: 'landing-next',
      path: 'landing-next',
      type: 'folder',
      expanded: true,
      children: [
        { name: 'src', path: 'landing-next/src', type: 'folder', expanded: true, children: [
          { name: 'app', path: 'landing-next/src/app', type: 'folder', children: [
            { name: 'page.tsx', path: 'landing-next/src/app/page.tsx', type: 'file' },
            { name: 'layout.tsx', path: 'landing-next/src/app/layout.tsx', type: 'file' },
          ]},
          { name: 'components', path: 'landing-next/src/components', type: 'folder', children: [
            { name: 'sections', path: 'landing-next/src/components/sections', type: 'folder', children: [
              { name: 'HeroPremium.tsx', path: 'landing-next/src/components/sections/HeroPremium.tsx', type: 'file' },
              { name: 'ImpactCounter.tsx', path: 'landing-next/src/components/sections/ImpactCounter.tsx', type: 'file' },
            ]},
          ]},
        ]},
        { name: 'package.json', path: 'landing-next/package.json', type: 'file' },
      ]
    },
    {
      name: 'server',
      path: 'server',
      type: 'folder',
      children: [
        { name: 'src', path: 'server/src', type: 'folder', children: [
          { name: 'routes', path: 'server/src/routes', type: 'folder', children: [
            { name: 'landing.ts', path: 'server/src/routes/landing.ts', type: 'file' },
          ]},
        ]},
        { name: 'services', path: 'server/services', type: 'folder', children: [
          { name: 'rustBridge.ts', path: 'server/services/rustBridge.ts', type: 'file' },
        ]},
      ]
    },
    {
      name: 'rust-sidecar',
      path: 'rust-sidecar',
      type: 'folder',
      children: [
        { name: 'src', path: 'rust-sidecar/src', type: 'folder', children: [
          { name: 'api', path: 'rust-sidecar/src/api', type: 'folder', children: [
            { name: 'agent.rs', path: 'rust-sidecar/src/api/agent.rs', type: 'file' },
          ]},
        ]},
      ]
    },
  ]);

  const addActivity = useCallback((entry: Omit<ActivityEntry, 'id' | 'timestamp'>) => {
    setActivity((current) => [
      {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        timestamp: new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
      },
      ...current,
    ].slice(0, 30));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;

    const loadRustAgent = async () => {
      try {
        const healthResponse = await fetch('/health');
        if (!healthResponse.ok) throw new Error('health');
        const health = await healthResponse.json();
        let capabilities: string[] = [];
        if (token) {
          const capabilitiesResponse = await fetch('/api/agent/capabilities', {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (capabilitiesResponse.ok) {
            const payload = await capabilitiesResponse.json();
            capabilities = Object.values(payload.capabilities ?? {}).flatMap((items) => Array.isArray(items) ? items : []) as string[];
          }
        }
        if (!cancelled) {
          setRustAgent({ status: health.status ?? 'healthy', version: health.version, capabilities });
          addActivity({ title: 'Agente Rust conectado', detail: `${health.status ?? 'healthy'} · ${capabilities.length} capacidades disponibles`, status: 'success' });
        }
      } catch {
        if (!cancelled) {
          setRustAgent({ status: 'offline', capabilities: [] });
          addActivity({ title: 'Agente Rust desconectado', detail: 'Iniciá el servidor local para habilitar el IDE', status: 'error' });
        }
      }
    };

    void loadRustAgent();
    return () => { cancelled = true; };
  }, [addActivity]);

  const toggleFolder = useCallback((path: string) => {
    const toggleNode = (nodes: FileNode[]): FileNode[] => {
      return nodes.map(node => {
        if (node.path === path) {
          return { ...node, expanded: !node.expanded };
        }
        if (node.children) {
          return { ...node, children: toggleNode(node.children) };
        }
        return node;
      });
    };
    setFileTree(toggleNode(fileTree));
  }, [fileTree]);

  const selectFile = useCallback(async (path: string) => {
    setSelectedFile(path);
    setActivePanel('explorer');
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    
    // Leer el archivo usando el poder del agente
    try {
      const response = await fetch('/api/agent/file/read', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ path }),
      });
      
      if (response.ok) {
        const result = await response.json();
        setEditorContent(result.content);
        setOriginalContent(result.content);
        setShowSaveReview(false);
        addActivity({ title: 'Archivo abierto', detail: 'Contenido cargado en el editor', status: 'success', file: path });
      } else {
        setEditorContent('// Error al leer archivo');
        addActivity({ title: 'No se pudo abrir el archivo', detail: 'El sidecar devolvió un error de lectura', status: 'error', file: path });
      }
    } catch (error) {
      setEditorContent('// Error de conexión al servidor');
      addActivity({ title: 'Conexión fallida', detail: 'No se pudo contactar al sidecar Rust', status: 'error', file: path });
    }
  }, [addActivity]);

  const executeCommand = useCallback(async (command: string, workingDirectory = '.') => {
    setTerminalOutput(prev => [...prev, `$ ${command}`]);
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    addActivity({ title: 'Comando iniciado', detail: 'El agente está ejecutando la tarea', command, workingDirectory, status: 'running', repeat: () => { void executeCommand(command, workingDirectory); } });
    
    try {
      const response = await fetch('/api/agent/shell/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          command,
          working_directory: workingDirectory,
          timeout_ms: 30000,
        }),
      });
      
      if (response.ok) {
        const result = await response.json();
        setTerminalOutput(prev => [...prev, result.stdout, result.stderr || '']);
        addActivity({ title: result.success ? 'Comando completado' : 'Comando terminó con errores', detail: result.success ? 'Validación completada correctamente' : 'Revisá la salida del terminal', command, workingDirectory, status: result.success ? 'success' : 'error', output: `${result.stdout || ''}${result.stderr || ''}`, repeat: () => { void executeCommand(command, workingDirectory); } });
      } else {
        setTerminalOutput(prev => [...prev, 'Error: Comando falló']);
        addActivity({ title: 'Comando rechazado', detail: 'El sidecar no autorizó la operación', command, workingDirectory, status: 'error', repeat: () => { void executeCommand(command, workingDirectory); } });
      }
    } catch (error) {
      setTerminalOutput(prev => [...prev, 'Error: No se pudo conectar al servidor']);
      addActivity({ title: 'Comando sin conexión', detail: 'No se pudo contactar al sidecar Rust', command, workingDirectory, status: 'error', repeat: () => { void executeCommand(command, workingDirectory); } });
    }
  }, [addActivity]);

  const runDevelopmentTask = useCallback(async (task: DevelopmentTask) => {
    setRunningTask(task.id);
    setTerminalOutput(prev => [...prev, `> Tarea: ${task.label} (${task.workingDirectory})`]);
    try {
      await executeCommand(task.command, task.workingDirectory);
    } finally {
      setRunningTask(null);
    }
  }, [executeCommand]);

  const saveFile = useCallback(async () => {
    if (!selectedFile) return;
    if (editorContent === originalContent) return;
    setShowSaveReview(true);
  }, [selectedFile, editorContent, originalContent]);

  const applySave = useCallback(async () => {
    if (!selectedFile || editorContent === originalContent) return;
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    
    try {
      const response = await fetch('/api/agent/file/write', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          path: selectedFile,
          content: editorContent,
          create_dirs: false,
        }),
      });
      
      if (response.ok) {
        setOriginalContent(editorContent);
        setShowSaveReview(false);
        setTerminalOutput(prev => [...prev, `✅ Archivo guardado: ${selectedFile}`]);
        addActivity({ title: 'Cambios aplicados', detail: 'El archivo fue escrito con aprobación', status: 'success', file: selectedFile });
      } else {
        setTerminalOutput(prev => [...prev, '❌ Error al guardar archivo']);
        addActivity({ title: 'Cambios rechazados', detail: 'El sidecar no permitió escribir el archivo', status: 'error', file: selectedFile });
      }
    } catch (error) {
      setTerminalOutput(prev => [...prev, '❌ Error de conexión']);
      addActivity({ title: 'No se pudieron aplicar cambios', detail: 'No se pudo contactar al sidecar Rust', status: 'error', file: selectedFile });
    }
  }, [selectedFile, editorContent, originalContent, addActivity]);

  const changeSummary = getChangeSummary(originalContent, editorContent);
  const diffLines = getDiffLines(originalContent, editorContent);
  const hasUnsavedChanges = editorContent !== originalContent;

  const renderFileTree = (nodes: FileNode[], level = 0) => {
    return nodes.map((node) => (
      <div key={node.path}>
        <div
          className="flex items-center gap-2 px-2 py-1 hover:bg-slate-800 cursor-pointer rounded text-sm"
          style={{ paddingLeft: `${level * 12 + 8}px` }}
          onClick={() => {
            if (node.type === 'folder') {
              toggleFolder(node.path);
            } else {
              selectFile(node.path);
            }
          }}
        >
          {node.type === 'folder' ? (
            <>
              {node.expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <Folder size={14} className="text-blue-400" />
            </>
          ) : (
            <>
              <File size={14} className="text-slate-400" />
            </>
          )}
          <span className={node.type === 'file' ? 'text-slate-300' : 'text-slate-200 font-medium'}>
            {node.name}
          </span>
        </div>
        {node.type === 'folder' && node.expanded && node.children && (
          <div>{renderFileTree(node.children, level + 1)}</div>
        )}
      </div>
    ));
  };

  return (
    <div className="h-screen flex flex-col" style={{ background: '#0D1117' }}>
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-2 border-b border-slate-800" style={{ background: '#161B22' }}>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #1A5F1A, #10B981)' }}>
              🦀
            </div>
            <span className="text-white font-semibold text-sm">ByeBut IDE</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setActivePanel('explorer')}
              className={`px-3 py-1.5 rounded text-xs ${activePanel === 'explorer' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:bg-slate-800'}`}
            >
              <Layout size={14} className="inline mr-1" />
              Explorador
            </button>
            <button
              onClick={() => setActivePanel('search')}
              className={`px-3 py-1.5 rounded text-xs ${activePanel === 'search' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:bg-slate-800'}`}
            >
              <Search size={14} className="inline mr-1" />
              Buscar
            </button>
            <button
              onClick={() => setActivePanel('git')}
              className={`px-3 py-1.5 rounded text-xs ${activePanel === 'git' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:bg-slate-800'}`}
            >
              <GitBranch size={14} className="inline mr-1" />
              Git
            </button>
            <button
              onClick={() => setActivePanel('problems')}
              className={`px-3 py-1.5 rounded text-xs ${activePanel === 'problems' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:bg-slate-800'}`}
            >
              <AlertCircle size={14} className="inline mr-1" />
              Problemas
            </button>
            <button
              onClick={() => setActivePanel('activity')}
              className={`px-3 py-1.5 rounded text-xs ${activePanel === 'activity' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:bg-slate-800'}`}
            >
              <Activity size={14} className="inline mr-1" />
              Actividad {activity.length > 0 && `(${activity.length})`}
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className={`flex items-center gap-2 rounded border px-2 py-1 text-[10px] ${rustAgent.status === 'offline' ? 'border-red-900/70 text-red-300' : rustAgent.status === 'warning' ? 'border-amber-900/70 text-amber-300' : 'border-emerald-900/70 text-emerald-300'}`} title={`Rust sidecar${rustAgent.version ? ` ${rustAgent.version}` : ''}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${rustAgent.status === 'offline' ? 'bg-red-400' : rustAgent.status === 'warning' ? 'bg-amber-400' : 'bg-emerald-400'}`} />
            Rust {rustAgent.status} {rustAgent.capabilities.length > 0 && `· ${rustAgent.capabilities.length}`}
          </div>
          <button
            onClick={() => setShowAgent(!showAgent)}
            className={`px-3 py-1.5 rounded text-xs ${showAgent ? 'bg-blue-600 text-white' : 'text-slate-400 hover:bg-slate-800'}`}
          >
            <MessageSquare size={14} className="inline mr-1" />
            Agente
          </button>
          <button className="px-3 py-1.5 rounded text-xs text-slate-400 hover:bg-slate-800">
            <Settings size={14} className="inline mr-1" />
            Config
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <aside className="w-64 border-r border-slate-800 flex flex-col" style={{ background: '#161B22' }}>
          {/* Agent Panel or Explorer */}
          {showAgent ? (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="p-2 border-b border-slate-800">
                <div className="text-xs text-slate-400 mb-2">Agente ByeBut</div>
              </div>
              <div className="flex-1 overflow-hidden">
                <ByeButAgentConsole />
              </div>
            </div>
          ) : (
            <>
              {activePanel === 'explorer' && (
                <div className="flex-1 overflow-y-auto">
                  <div className="p-2">
                    {renderFileTree(fileTree)}
                  </div>
                </div>
              )}
              
              {activePanel === 'search' && (
                <div className="p-3">
                  <input
                    type="text"
                    placeholder="Buscar archivos..."
                    className="w-full px-3 py-2 rounded text-sm bg-slate-800 border border-slate-700 text-white placeholder-slate-500"
                  />
                  <div className="mt-3 text-xs text-slate-500">
                    Resultados de búsqueda aparecerán aquí
                  </div>
                </div>
              )}
              
              {activePanel === 'git' && (
                <div className="p-3">
                  <div className="text-xs text-slate-400 mb-3">Cambios sin commitear</div>
                  {gitChanges.length === 0 ? (
                    <div className="text-xs text-slate-500">No hay cambios pendientes</div>
                  ) : (
                    gitChanges.map((change, idx) => (
                      <div key={idx} className="flex items-center gap-2 px-2 py-1 text-xs text-slate-300">
                        <span className={
                          change.status === 'modified' ? 'text-yellow-400' :
                          change.status === 'added' ? 'text-green-400' :
                          'text-red-400'
                        }>
                          {change.status === 'modified' ? 'M' : change.status === 'added' ? 'A' : 'D'}
                        </span>
                        <span className="flex-1 truncate">{change.file}</span>
                        <span className="text-slate-500">+{change.changes}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
              
              {activePanel === 'problems' && (
                <div className="p-3">
                  <div className="text-xs text-slate-400 mb-3">Problemas detectados</div>
                  {problems.length === 0 ? (
                    <div className="text-xs text-slate-500">No hay problemas detectados</div>
                  ) : (
                    problems.map((problem, idx) => (
                      <div key={idx} className="flex items-start gap-2 px-2 py-2 text-xs border-l-2" style={{
                        borderColor: problem.severity === 'error' ? '#EF4444' : 
                                      problem.severity === 'warning' ? '#F59E0B' : '#3B82F6'
                      }}>
                        {problem.severity === 'error' && <AlertCircle size={12} className="text-red-400 mt-0.5" />}
                        {problem.severity === 'warning' && <AlertCircle size={12} className="text-yellow-400 mt-0.5" />}
                        {problem.severity === 'info' && <CheckCircle size={12} className="text-blue-400 mt-0.5" />}
                        <div className="flex-1">
                          <div className="text-slate-300">{problem.message}</div>
                          <div className="text-slate-500">{problem.file}:{problem.line}</div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activePanel === 'activity' && (
                <div className="flex-1 overflow-y-auto p-3">
                  <div className="mb-3 flex items-center justify-between">
                    <div className="text-xs text-slate-400">Historial de actividad</div>
                    <button type="button" onClick={() => setActivity([])} className="text-[10px] text-slate-500 hover:text-white">Limpiar</button>
                  </div>
                  {activity.length === 0 ? (
                    <div className="text-xs text-slate-500">Las acciones del agente aparecerán aquí.</div>
                  ) : activity.map((entry) => (
                    <article key={entry.id} className="mb-2 rounded border border-slate-800 bg-slate-900/60 p-2">
                      <div className="flex items-start gap-2">
                        {entry.status === 'success' ? <CheckCircle size={14} className="mt-0.5 text-emerald-400" /> : entry.status === 'error' ? <AlertCircle size={14} className="mt-0.5 text-red-400" /> : <Clock size={14} className="mt-0.5 text-blue-400" />}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <strong className="truncate text-xs text-slate-200">{entry.title}</strong>
                            <span className="shrink-0 text-[10px] text-slate-600">{entry.timestamp}</span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-400">{entry.detail}</p>
                          {entry.file && (
                            <button type="button" onClick={() => { void selectFile(entry.file!); }} className="mt-1 flex max-w-full items-center gap-1 truncate text-[10px] text-blue-300 hover:text-blue-200" title="Abrir archivo">
                              <ExternalLink size={10} /> {entry.file}
                            </button>
                          )}
                          {entry.command && <div className="mt-1 truncate font-mono text-[10px] text-slate-500">{entry.workingDirectory} $ {entry.command}</div>}
                          <div className="mt-2 flex items-center gap-1">
                            {entry.repeat && <button type="button" onClick={entry.repeat} className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-white" title="Repetir"><RotateCcw size={12} /></button>}
                            {entry.output && <button type="button" onClick={() => void navigator.clipboard?.writeText(entry.output ?? '')} className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-white" title="Copiar salida"><Copy size={12} /></button>}
                            <button type="button" onClick={() => setActivity((current) => current.map((item) => item.id === entry.id ? { ...item, rating: 'up' } : item))} className={`rounded p-1 hover:bg-slate-800 ${entry.rating === 'up' ? 'text-emerald-400' : 'text-slate-500 hover:text-white'}`} title="Útil"><ThumbsUp size={12} /></button>
                            <button type="button" onClick={() => setActivity((current) => current.map((item) => item.id === entry.id ? { ...item, rating: 'down' } : item))} className={`rounded p-1 hover:bg-slate-800 ${entry.rating === 'down' ? 'text-red-400' : 'text-slate-500 hover:text-white'}`} title="No útil"><ThumbsDown size={12} /></button>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
        </aside>

        {/* Editor Area */}
        <main className="flex-1 flex flex-col overflow-hidden">
          {/* Tabs */}
          <div className="flex items-center gap-1 px-2 py-1 border-b border-slate-800" style={{ background: '#161B22' }}>
            {selectedFile ? (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded text-xs bg-slate-800 text-white">
                <FileText size={12} />
                <span className="truncate max-w-32">{selectedFile.split('/').pop()}</span>
                <button 
                  onClick={() => setSelectedFile(null)}
                  className="text-slate-400 hover:text-white"
                >
                  <X size={12} />
                </button>
              </div>
            ) : (
              <div className="px-3 py-1.5 text-xs text-slate-500">
                Selecciona un archivo para editar
              </div>
            )}
            <div className="flex-1" />
            {selectedFile && (
              <div className="flex items-center gap-2">
                {hasUnsavedChanges && <span className="text-[10px] text-amber-300">Cambios sin guardar</span>}
                <button
                  onClick={saveFile}
                  disabled={!hasUnsavedChanges}
                  className="px-3 py-1.5 rounded text-xs bg-green-600 hover:bg-green-700 text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Revisar cambios
                </button>
              </div>
            )}
          </div>

          {/* Code Editor */}
          <div className="flex-1 overflow-hidden">
            {selectedFile ? (
              <Editor
                height="100%"
                defaultLanguage={selectedFile.endsWith('.tsx') || selectedFile.endsWith('.ts') ? 'typescript' : 
                              selectedFile.endsWith('.rs') ? 'rust' :
                              selectedFile.endsWith('.py') ? 'python' : 'javascript'}
                value={editorContent}
                onChange={(value) => setEditorContent(value || '')}
                theme="vs-dark"
                options={{
                  minimap: { enabled: true },
                  fontSize: 14,
                  lineNumbers: 'on',
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                }}
              />
            ) : (
              <div className="h-full flex items-center justify-center text-slate-500">
                <div className="text-center">
                  <FileText size={48} className="mx-auto mb-4 opacity-50" />
                  <div className="text-sm">Selecciona un archivo del explorador para editar</div>
                </div>
              </div>
            )}
          </div>

          {/* Terminal Panel */}
          <div className="h-48 border-t border-slate-800 flex flex-col" style={{ background: '#0D1117' }}>
            <div className="flex items-center justify-between px-3 py-1 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Terminal size={12} className="text-slate-400" />
                <span className="text-xs text-slate-400">Terminal</span>
              </div>
              <button
                onClick={() => setTerminalOutput([])}
                className="text-xs text-slate-500 hover:text-slate-300"
              >
                Limpiar
              </button>
            </div>
            <div className="flex items-center gap-1 overflow-x-auto px-3 py-2 border-b border-slate-800">
              <span className="shrink-0 text-[10px] uppercase tracking-wide text-slate-500">Tareas</span>
              {DEVELOPMENT_TASKS.map((task) => {
                const toneClass = task.tone === 'amber'
                  ? 'border-amber-800/70 text-amber-300 hover:bg-amber-950/40'
                  : task.tone === 'blue'
                    ? 'border-blue-800/70 text-blue-300 hover:bg-blue-950/40'
                    : 'border-emerald-800/70 text-emerald-300 hover:bg-emerald-950/40';
                return (
                  <button
                    key={task.id}
                    type="button"
                    title={`${task.command} · ${task.workingDirectory}`}
                    disabled={runningTask !== null}
                    onClick={() => runDevelopmentTask(task)}
                    className={`shrink-0 rounded border px-2 py-1 text-[10px] transition-colors disabled:cursor-wait disabled:opacity-50 ${toneClass}`}
                  >
                    {runningTask === task.id ? 'Ejecutando...' : task.label}
                  </button>
                );
              })}
            </div>
            <div className="flex-1 overflow-y-auto p-3 font-mono text-xs">
              <div className="space-y-1">
                {terminalOutput.map((line, idx) => (
                  <div key={idx} className={line.startsWith('$') ? 'text-slate-300' : line.startsWith('✅') ? 'text-green-400' : line.startsWith('❌') ? 'text-red-400' : 'text-slate-400'}>
                    {line}
                  </div>
                ))}
                {terminalOutput.length === 0 && (
                  <div className="text-slate-500">Ejecuta comandos en la terminal del agente ByeBut</div>
                )}
              </div>
            </div>
            <div className="px-3 py-2 border-t border-slate-800">
              <div className="flex items-center gap-2">
                <span className="text-slate-500 text-xs">$</span>
                <input
                  type="text"
                  placeholder="Ejecutar comando..."
                  className="flex-1 bg-transparent text-white text-sm outline-none placeholder-slate-600"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const target = e.target as HTMLInputElement;
                      if (target.value.trim()) {
                        executeCommand(target.value);
                        target.value = '';
                      }
                    }
                  }}
                />
              </div>
            </div>
          </div>
        </main>
      </div>

      {showSaveReview && selectedFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <section className="w-full max-w-lg rounded-lg border border-slate-700 bg-slate-900 p-5 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="save-review-title">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="save-review-title" className="text-base font-semibold text-white">Revisar cambios</h2>
                <p className="mt-1 text-xs text-slate-400">{selectedFile}</p>
              </div>
              <button type="button" onClick={() => setShowSaveReview(false)} className="text-slate-400 hover:text-white" aria-label="Cerrar revisión">
                <X size={16} />
              </button>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2 text-center">
              <div className="rounded border border-emerald-800/60 bg-emerald-950/30 p-3">
                <div className="text-lg font-semibold text-emerald-300">+{changeSummary.added}</div>
                <div className="text-[10px] uppercase text-slate-500">Agregadas</div>
              </div>
              <div className="rounded border border-red-800/60 bg-red-950/30 p-3">
                <div className="text-lg font-semibold text-red-300">-{changeSummary.removed}</div>
                <div className="text-[10px] uppercase text-slate-500">Eliminadas</div>
              </div>
              <div className="rounded border border-blue-800/60 bg-blue-950/30 p-3">
                <div className="text-lg font-semibold text-blue-300">{changeSummary.total}</div>
                <div className="text-[10px] uppercase text-slate-500">Archivo</div>
              </div>
            </div>
            <p className="mt-4 text-xs leading-5 text-slate-400">El agente aplicará el contenido actual mediante el workspace autenticado. Podés descartar el cambio y volver al contenido original.</p>
            <div className="mt-4 max-h-56 overflow-auto rounded border border-slate-800 bg-slate-950 font-mono text-[11px]">
              {diffLines.map((line, index) => (
                <div key={`${index}-${line.type}`} className={`whitespace-pre-wrap px-3 py-1 ${line.type === 'added' ? 'bg-emerald-950/60 text-emerald-200' : line.type === 'removed' ? 'bg-red-950/60 text-red-200' : 'text-slate-500'}`}>
                  <span className="mr-2 select-none text-slate-600">{line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}</span>{line.text || ' '}
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => { setEditorContent(originalContent); setShowSaveReview(false); }} className="rounded border border-red-800/70 px-3 py-2 text-xs text-red-300 hover:bg-red-950/40">
                Descartar
              </button>
              <button type="button" onClick={() => setShowSaveReview(false)} className="rounded border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800">
                Seguir editando
              </button>
              <button type="button" onClick={applySave} className="rounded bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500">
                Aplicar cambios
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}