'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Bot,
  ChevronDown,
  ChevronRight,
  Code2,
  Cable,
  FileCode2,
  FileJson2,
  FileText,
  Folder,
  FolderOpen,
  GitBranch,
  PanelLeft,
  PlugZap,
  Play,
  Radio,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Store,
  TerminalSquare,
  Webhook,
  X,
} from 'lucide-react';
import { ByeButAgentConsole } from './ByeButAgentConsole';

type TreeNode = {
  name: string;
  type: 'folder' | 'file';
  tone?: 'rust' | 'typescript' | 'json' | 'markdown' | 'neutral';
  children?: TreeNode[];
};

type ControlPlaneItem = { id: string; source: string; status: string };
type MarketProfile = {
  id: string;
  family: string;
  stage: string;
  capabilities: string[];
  outputs: string[];
};
type ControlPlane = {
  connections: ControlPlaneItem[];
  mcp: ControlPlaneItem[];
  connectors: ControlPlaneItem[];
  skills: ControlPlaneItem[];
  instructions: ControlPlaneItem[];
  agents: ControlPlaneItem[];
  hooks: ControlPlaneItem[];
  prompts: ControlPlaneItem[];
  markets: MarketProfile[];
};

const tree: TreeNode[] = [
  {
    name: 'rust-sidecar',
    type: 'folder',
    children: [
      {
        name: 'src',
        type: 'folder',
        children: [
          { name: 'autonomous', type: 'folder' },
          { name: 'agent_interface', type: 'folder' },
          { name: 'modules', type: 'folder' },
        ],
      },
      { name: 'Cargo.toml', type: 'file', tone: 'rust' },
      { name: 'Cargo.lock', type: 'file', tone: 'rust' },
    ],
  },
  {
    name: 'landing-next',
    type: 'folder',
    children: [
      {
        name: 'src',
        type: 'folder',
        children: [
          { name: 'app', type: 'folder' },
          { name: 'components', type: 'folder' },
        ],
      },
      { name: 'package.json', type: 'file', tone: 'json' },
    ],
  },
  {
    name: 'server',
    type: 'folder',
    children: [
      { name: 'routes', type: 'folder' },
      { name: 'services', type: 'folder' },
    ],
  },
  { name: 'AGENTS.md', type: 'file', tone: 'markdown' },
  { name: 'package.json', type: 'file', tone: 'json' },
];

const controlItems = [
  { id: 'explorer', label: 'Explorer', icon: PanelLeft },
  { id: 'connections', label: 'Comunicaciones', icon: Cable },
  { id: 'mcp', label: 'MCP servers', icon: PlugZap },
  { id: 'skills', label: 'Skills', icon: Sparkles },
  { id: 'instructions', label: 'Instrucciones', icon: FileText },
  { id: 'agents', label: 'Agentes', icon: Bot },
  { id: 'hooks', label: 'Hooks', icon: Webhook },
  { id: 'prompts', label: 'Prompts', icon: Code2 },
  { id: 'markets', label: 'Mercados', icon: Store },
] as const;

const capabilityRows = {
  connections: [
    ['Rust Sidecar', '8080', 'online'],
    ['Express Gateway', '3002', 'online'],
    ['Next Dashboard', '3000', 'online'],
  ],
  mcp: [
    ['Filesystem', 'workspace', 'policy'],
    ['Git', 'repository', 'ready'],
    ['Supabase', 'schema', 'gated'],
  ],
  skills: [
    ['task-contract', '.kiro/skills', 'loaded'],
    ['claim-guard', 'KIRO_HARNESS', 'loaded'],
    ['benchmark-suite', 'KIRO_HARNESS', 'ready'],
  ],
  instructions: [
    ['AGENTS.md', 'repo root', 'active'],
    ['system_chat.md', 'rust-sidecar/prompts', 'active'],
    ['system_code.md', 'rust-sidecar/prompts', 'active'],
  ],
  agents: [
    ['Orchestrator', 'swarm', 'active'],
    ['Security', 'sentry', 'active'],
    ['Code Evolution', 'runtime', 'ready'],
  ],
  hooks: [
    ['pre-commit', 'quality', 'configured'],
    ['pre-push', 'validation', 'configured'],
    ['post-run', 'evidence', 'planned'],
  ],
  prompts: [
    ['system_chat', 'conversation', 'active'],
    ['system_code', 'implementation', 'active'],
    ['self_training', 'learning', 'active'],
  ],
} as const;

function FileIcon({ node }: { node: TreeNode }) {
  if (node.type === 'folder')
    return <Folder size={14} strokeWidth={1.7} className="text-amber-300/80" />;
  if (node.tone === 'rust')
    return <FileCode2 size={14} strokeWidth={1.7} className="text-orange-300" />;
  if (node.tone === 'typescript')
    return <FileCode2 size={14} strokeWidth={1.7} className="text-sky-300" />;
  if (node.tone === 'json')
    return <FileJson2 size={14} strokeWidth={1.7} className="text-yellow-300" />;
  if (node.tone === 'markdown')
    return <FileText size={14} strokeWidth={1.7} className="text-violet-300" />;
  return <FileText size={14} strokeWidth={1.7} className="text-slate-500" />;
}

function TreeItem({ node, depth = 0 }: { node: TreeNode; depth?: number }) {
  const [open, setOpen] = useState(depth < 1);
  const expandable = node.type === 'folder' && Boolean(node.children?.length);

  return (
    <div>
      <button
        type="button"
        onClick={() => expandable && setOpen((value) => !value)}
        className="group flex w-full items-center gap-1.5 px-2 py-1 text-left text-[11px] text-slate-400 transition hover:bg-white/[0.05] hover:text-slate-100"
        style={{ paddingLeft: 8 + depth * 14 }}
      >
        {expandable ? (
          open ? (
            <ChevronDown size={12} />
          ) : (
            <ChevronRight size={12} />
          )
        ) : (
          <span className="w-3" />
        )}
        {node.type === 'folder' && open ? (
          <FolderOpen size={14} className="text-amber-300/80" />
        ) : (
          <FileIcon node={node} />
        )}
        <span className="truncate">{node.name}</span>
      </button>
      {open &&
        node.children?.map((child) => (
          <TreeItem key={`${node.name}/${child.name}`} node={child} depth={depth + 1} />
        ))}
    </div>
  );
}

export function AgentWorkspace() {
  const router = useRouter();
  const [leftWidth, setLeftWidth] = useState(242);
  const [terminalHeight, setTerminalHeight] = useState(176);
  const [terminalOpen, setTerminalOpen] = useState(true);
  const [controlView, setControlView] = useState<(typeof controlItems)[number]['id']>('explorer');
  const [controlPlane, setControlPlane] = useState<ControlPlane | null>(null);

  useEffect(() => {
    const loadControlPlane = async () => {
      try {
        const response = await fetch('/api/agent/control-plane', { credentials: 'include' });
        if (!response.ok) return;
        const payload = await response.json();
        setControlPlane({
          connections: payload.connectors ?? [],
          mcp: (payload.tools ?? []).map((tool: string) => ({
            id: tool,
            source: 'tool registry',
            status: 'ready',
          })),
          connectors: payload.connectors ?? [],
          skills: payload.skills ?? [],
          instructions: payload.instructions ?? [],
          agents: [],
          hooks: payload.hooks ?? [],
          prompts: payload.prompts ?? [],
          markets: payload.markets ?? [],
        });
      } catch {
        setControlPlane(null);
      }
    };
    void loadControlPlane();
  }, []);

  const resizeLeft = (event: React.MouseEvent<HTMLDivElement>) => {
    const startX = event.clientX;
    const startWidth = leftWidth;
    const move = (moveEvent: MouseEvent) =>
      setLeftWidth(Math.max(210, Math.min(360, startWidth + moveEvent.clientX - startX)));
    const stop = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', stop);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', stop);
  };

  const resizeTerminal = (event: React.MouseEvent<HTMLDivElement>) => {
    const startY = event.clientY;
    const startHeight = terminalHeight;
    const move = (moveEvent: MouseEvent) =>
      setTerminalHeight(Math.max(120, Math.min(340, startHeight - (moveEvent.clientY - startY))));
    const stop = () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', stop);
    };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', stop);
  };

  return (
    <main className="agent-workspace h-[calc(100vh-32px)] min-h-[680px] overflow-hidden rounded-[18px] border border-white/[0.09] bg-[#0b0f14] text-slate-100 shadow-2xl shadow-black/40">
      <div className="flex h-10 items-center justify-between border-b border-white/[0.08] bg-[#10151c] px-3">
        <div className="flex items-center gap-2 text-[11px] font-medium text-slate-300">
          <div className="grid h-6 w-6 place-items-center rounded-md bg-emerald-400/10 text-emerald-300">
            <Radio size={14} />
          </div>
          <span>BYEBUT / AGENT WORKSPACE</span>
          <span className="text-slate-600">·</span>
          <span className="font-mono text-[10px] text-slate-500">main</span>
        </div>
        <div className="flex items-center gap-1 text-slate-500">
          <button
            type="button"
            disabled
            title="Próximamente"
            className="grid h-7 w-7 place-items-center rounded-md text-slate-600 cursor-not-allowed"
          >
            <Activity size={14} />
          </button>
          <button
            type="button"
            disabled
            title="Próximamente"
            className="grid h-7 w-7 place-items-center rounded-md text-slate-600 cursor-not-allowed"
          >
            <Settings2 size={14} />
          </button>
          <button
            type="button"
            title="Cerrar workspace"
            onClick={() => router.back()}
            className="grid h-7 w-7 place-items-center rounded-md hover:bg-rose-400/10 hover:text-rose-300"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="flex h-[calc(100%-40px)] min-h-0">
        <aside
          style={{ width: leftWidth }}
          className="flex shrink-0 flex-col border-r border-white/[0.08] bg-[#0d1219]"
        >
          <div className="flex h-11 items-center justify-between border-b border-white/[0.06] px-3">
            <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              Control plane
            </div>
            <button
              type="button"
              title="Buscar en el repositorio"
              className="text-slate-600 hover:text-slate-200"
            >
              <Search size={14} />
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1 border-b border-white/[0.06] p-2">
            {controlItems.map((item) => {
              const Icon = item.icon;
              const active = controlView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setControlView(item.id)}
                  title={item.label}
                  className={`grid h-8 place-items-center rounded-md transition ${active ? 'bg-emerald-400/10 text-emerald-300' : 'text-slate-600 hover:bg-white/[0.05] hover:text-slate-200'}`}
                >
                  <Icon size={14} />
                </button>
              );
            })}
          </div>
          {controlView === 'explorer' ? (
            <>
              <div className="border-b border-white/[0.06] px-3 py-3">
                <div className="flex items-center gap-2 text-[11px] text-slate-200">
                  <FolderOpen size={14} className="text-amber-300/80" /> ByeBut Remix
                </div>
                <div className="mt-1 flex items-center gap-2 pl-5 text-[10px] text-slate-600">
                  <GitBranch size={11} /> main · workspace local
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto py-2">
                {tree.map((node) => (
                  <TreeItem key={node.name} node={node} />
                ))}
              </div>
            </>
          ) : (
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              <div className="mb-3 text-[11px] font-medium text-slate-200">
                {controlItems.find((item) => item.id === controlView)?.label}
              </div>
              <div className="space-y-1.5">
                {controlView === 'markets'
                  ? controlPlane?.markets?.map((market) => (
                      <div
                        key={market.id}
                        className="rounded-md border border-white/[0.06] bg-white/[0.025] p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[11px] text-slate-200">{market.id}</span>
                          <span className="text-[9px] uppercase tracking-[0.12em] text-emerald-300/70">
                            {market.stage}
                          </span>
                        </div>
                        <div className="mt-1 text-[9px] text-slate-600">{market.family}</div>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {market.capabilities.slice(0, 3).map((capability) => (
                            <span
                              key={capability}
                              className="rounded bg-white/[0.05] px-1.5 py-0.5 text-[9px] text-slate-500"
                            >
                              {capability}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))
                  : (
                      controlPlane?.[controlView as keyof ControlPlane]?.map((item) => {
                        const entry = item as ControlPlaneItem;
                        return [entry.id, entry.source, entry.status] as const;
                      }) ?? capabilityRows[controlView as keyof typeof capabilityRows]
                    )?.map(([name, source, status]) => (
                      <div
                        key={name}
                        className="rounded-md border border-white/[0.06] bg-white/[0.025] p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-[11px] text-slate-200">{name}</span>
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                        </div>
                        <div className="mt-1 truncate font-mono text-[9px] text-slate-600">
                          {source}
                        </div>
                        <div className="mt-2 text-[9px] uppercase tracking-[0.12em] text-emerald-300/70">
                          {status}
                        </div>
                      </div>
                    ))}
              </div>
            </div>
          )}
          <div className="border-t border-white/[0.06] p-3">
            <div className="flex items-center gap-2 text-[10px] text-emerald-300">
              <ShieldCheck size={13} /> Policy gate activo
            </div>
            <div className="mt-1 pl-5 text-[10px] text-slate-600">
              lectura · evidencia · aprobación
            </div>
          </div>
        </aside>

        <div
          onMouseDown={resizeLeft}
          className="w-1 shrink-0 cursor-col-resize bg-transparent transition hover:bg-emerald-400/40"
          title="Redimensionar Explorer"
        />

        <section className="flex min-w-0 flex-1 flex-col bg-[#0b0f14]">
          <div className="flex h-10 shrink-0 items-center justify-between border-b border-white/[0.07] px-4">
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <FileCode2 size={14} className="text-orange-300" /> Agent Console{' '}
              <span className="text-slate-700">/</span> chat
            </div>
            <div className="flex items-center gap-2 text-[10px] text-slate-600">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Rust sidecar · 8080
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden p-3">
            <ByeButAgentConsole />
          </div>

          {terminalOpen && (
            <div
              style={{ height: terminalHeight }}
              className="relative flex shrink-0 flex-col border-t border-white/[0.08] bg-[#090c10]"
            >
              <div
                onMouseDown={resizeTerminal}
                className="absolute -top-1 left-0 right-0 h-2 cursor-row-resize hover:bg-emerald-400/40"
                title="Redimensionar terminal"
              />
              <div className="flex h-9 items-center justify-between border-b border-white/[0.06] px-3">
                <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-500">
                  <TerminalSquare size={13} /> Terminal
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-slate-600">
                    PowerShell · workspace root
                  </span>
                  <button
                    type="button"
                    onClick={() => setTerminalOpen(false)}
                    title="Ocultar terminal"
                    className="text-slate-600 hover:text-slate-200"
                  >
                    <ChevronDown size={14} />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-auto p-3 font-mono text-[11px] leading-5 text-slate-500">
                <div>
                  <span className="text-emerald-400">PS&gt;</span> C:\Users\byebu\Desktop\ByeBut
                  Remix
                </div>
                <div className="text-slate-600">
                  workspace ready · command execution available through authenticated agent gateway
                </div>
                <div>
                  <span className="text-emerald-400">PS&gt;</span>{' '}
                  <span className="text-slate-300">_</span>
                </div>
              </div>
            </div>
          )}
          {!terminalOpen && (
            <button
              type="button"
              onClick={() => setTerminalOpen(true)}
              className="flex h-8 shrink-0 items-center gap-2 border-t border-white/[0.08] px-3 text-[10px] text-slate-500 hover:text-slate-200"
            >
              <Play size={12} /> Mostrar terminal
            </button>
          )}
        </section>
      </div>
    </main>
  );
}
