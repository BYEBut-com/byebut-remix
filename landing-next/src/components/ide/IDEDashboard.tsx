'use client';

import { useState, useCallback } from 'react';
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
  Split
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

export function IDEDashboard() {
  const [activePanel, setActivePanel] = useState<'explorer' | 'search' | 'git' | 'problems'>('explorer');
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [editorContent, setEditorContent] = useState<string>('');
  const [terminalOutput, setTerminalOutput] = useState<string[]>([]);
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
    
    // Leer el archivo usando el poder del agente
    try {
      const response = await fetch('http://localhost:8080/api/agent/file/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: `C:\\Users\\byebu\\Desktop\\ByeBut Remix\\${path}` }),
      });
      
      if (response.ok) {
        const result = await response.json();
        setEditorContent(result.content);
      } else {
        setEditorContent('// Error al leer archivo');
      }
    } catch (error) {
      setEditorContent('// Error de conexión al servidor');
    }
  }, []);

  const executeCommand = useCallback(async (command: string) => {
    setTerminalOutput(prev => [...prev, `$ ${command}`]);
    
    try {
      const response = await fetch('http://localhost:8080/api/agent/shell/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command,
          working_directory: 'C:\\Users\\byebu\\Desktop\\ByeBut Remix',
          timeout_ms: 30000,
        }),
      });
      
      if (response.ok) {
        const result = await response.json();
        setTerminalOutput(prev => [...prev, result.stdout, result.stderr || '']);
      } else {
        setTerminalOutput(prev => [...prev, 'Error: Comando falló']);
      }
    } catch (error) {
      setTerminalOutput(prev => [...prev, 'Error: No se pudo conectar al servidor']);
    }
  }, []);

  const saveFile = useCallback(async () => {
    if (!selectedFile) return;
    
    try {
      const response = await fetch('http://localhost:8080/api/agent/file/write', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: `C:\\Users\\byebu\\Desktop\\ByeBut Remix\\${selectedFile}`,
          content: editorContent,
          create_dirs: false,
        }),
      });
      
      if (response.ok) {
        setTerminalOutput(prev => [...prev, `✅ Archivo guardado: ${selectedFile}`]);
      } else {
        setTerminalOutput(prev => [...prev, '❌ Error al guardar archivo']);
      }
    } catch (error) {
      setTerminalOutput(prev => [...prev, '❌ Error de conexión']);
    }
  }, [selectedFile, editorContent]);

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
          </div>
        </div>
        <div className="flex items-center gap-2">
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
              <button
                onClick={saveFile}
                className="px-3 py-1.5 rounded text-xs bg-green-600 hover:bg-green-700 text-white"
              >
                Guardar
              </button>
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
    </div>
  );
}