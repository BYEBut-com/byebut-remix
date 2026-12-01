'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Users,
  MessageCircle,
  Plus,
  RefreshCw,
  LogOut,
  Send,
  UserPlus,
  ShieldAlert,
  Loader2,
  Lock,
  Globe,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { authenticatedFetch } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { DASHBOARD_TOKENS } from '@/lib/design-tokens';

// ─── Types (contrato real de server/routes/community.ts → /api/v1/community/*) ──

interface CommunityGroup {
  id: string;
  name: string;
  slug?: string;
  description?: string | null;
  type: string;
  member_count: number;
  max_members?: number | null;
  created_at?: string;
  userRole?: string;
  joinedAt?: string;
}

interface GroupsResponse {
  memberGroups: CommunityGroup[];
  availableGroups: CommunityGroup[];
}

interface GroupDetailResponse {
  group: CommunityGroup & { isMember: boolean; userRole: string | null };
}

interface CommunityMessage {
  id: string;
  group_id: string;
  author_id: string;
  content: string;
  message_type: string;
  created_at: string;
  author?: { id: string; display_name: string | null; avatar_url: string | null } | null;
}

interface MessagesResponse {
  messages: CommunityMessage[];
}

interface CommunityMember {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  role: string;
  joinedAt?: string;
}

interface MembersResponse {
  members: CommunityMember[];
}

const MESSAGES_POLL_MS = 15000;

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const json = (await res.json()) as { error?: string; message?: string };
    return json.message || json.error || fallback;
  } catch {
    return fallback;
  }
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function GroupTypeBadge({ type }: { type: string }) {
  const isPrivate = type === 'private';
  return (
    <Badge variant="secondary" className="gap-1 text-[10px] uppercase">
      {isPrivate ? <Lock className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
      {isPrivate ? 'Privado' : 'Público'}
    </Badge>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function FamilyCommunityPage() {
  const { session } = useAuth();
  const { toast } = useToast();
  const userId = session?.user?.id;
  const isInternalAdmin =
    (session?.user?.app_metadata?.role as string | undefined) === 'admin' ||
    (session?.user?.app_metadata?.role as string | undefined) === 'super_admin';

  const [groupsData, setGroupsData] = useState<GroupsResponse | null>(null);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [groupsError, setGroupsError] = useState<string | null>(null);

  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [groupDetail, setGroupDetail] = useState<GroupDetailResponse['group'] | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [messages, setMessages] = useState<CommunityMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const [members, setMembers] = useState<CommunityMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({ name: '', description: '', type: 'public' });
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteUserId, setInviteUserId] = useState('');
  const [inviting, setInviting] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Fetch grupos ──────────────────────────────────────────────────────────

  const fetchGroups = useCallback(async () => {
    setGroupsLoading(true);
    setGroupsError(null);
    try {
      const res = await authenticatedFetch('/api/v1/community/groups?type=public');
      if (!res.ok) {
        setGroupsError(await readError(res, `Error ${res.status} al cargar grupos`));
        setGroupsData(null);
        return;
      }
      setGroupsData((await res.json()) as GroupsResponse);
    } catch (err) {
      setGroupsError(err instanceof Error ? err.message : 'Error de conexión');
      setGroupsData(null);
    } finally {
      setGroupsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchGroups();
  }, [fetchGroups]);

  // ── Fetch detalle del grupo seleccionado ──────────────────────────────────

  const fetchGroupDetail = useCallback(async (groupId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const res = await authenticatedFetch(`/api/v1/community/groups/${groupId}`);
      if (!res.ok) {
        setDetailError(await readError(res, `Error ${res.status} al cargar el grupo`));
        setGroupDetail(null);
        return;
      }
      const json = (await res.json()) as GroupDetailResponse;
      setGroupDetail(json.group);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Error de conexión');
      setGroupDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  const fetchMessages = useCallback(async (groupId: string) => {
    setMessagesLoading(true);
    setMessagesError(null);
    try {
      const res = await authenticatedFetch(`/api/v1/community/groups/${groupId}/messages?limit=50`);
      if (!res.ok) {
        setMessagesError(await readError(res, `Error ${res.status} al cargar mensajes`));
        setMessages([]);
        return;
      }
      const json = (await res.json()) as MessagesResponse;
      // El backend devuelve orden descendente (más nuevo primero); invertimos para chat.
      setMessages([...(json.messages ?? [])].reverse());
    } catch (err) {
      setMessagesError(err instanceof Error ? err.message : 'Error de conexión');
      setMessages([]);
    } finally {
      setMessagesLoading(false);
    }
  }, []);

  const fetchMembers = useCallback(async (groupId: string) => {
    setMembersLoading(true);
    try {
      const res = await authenticatedFetch(`/api/v1/community/groups/${groupId}/members`);
      if (!res.ok) {
        setMembers([]);
        return;
      }
      const json = (await res.json()) as MembersResponse;
      setMembers(json.members ?? []);
    } catch {
      setMembers([]);
    } finally {
      setMembersLoading(false);
    }
  }, []);

  const selectGroup = useCallback(
    (groupId: string) => {
      setSelectedGroupId(groupId);
      setMessages([]);
      setMessagesError(null);
      void fetchGroupDetail(groupId);
      void fetchMessages(groupId);
      void fetchMembers(groupId);
    },
    [fetchGroupDetail, fetchMessages, fetchMembers]
  );

  // Polling de mensajes cada 15s mientras haya grupo seleccionado y sea miembro.
  useEffect(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    if (!selectedGroupId || !groupDetail?.isMember) return;

    pollRef.current = setInterval(() => {
      void fetchMessages(selectedGroupId);
    }, MESSAGES_POLL_MS);

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [selectedGroupId, groupDetail?.isMember, fetchMessages]);

  // Scroll al último mensaje
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // ── Acciones ──────────────────────────────────────────────────────────────

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.name.trim()) return;
    setCreating(true);
    try {
      const res = await authenticatedFetch('/api/v1/community/groups', {
        method: 'POST',
        body: JSON.stringify({
          name: createForm.name.trim(),
          description: createForm.description.trim() || undefined,
          type: createForm.type,
        }),
      });
      if (!res.ok) {
        toast({
          title: 'No se pudo crear el grupo',
          description: await readError(res, `Error ${res.status}`),
          variant: 'destructive',
        });
        return;
      }
      toast({ title: 'Grupo creado', description: 'Tu grupo ya está disponible.' });
      setCreateOpen(false);
      setCreateForm({ name: '', description: '', type: 'public' });
      await fetchGroups();
    } catch (err) {
      toast({
        title: 'Error de conexión',
        description: err instanceof Error ? err.message : 'No se pudo crear el grupo',
        variant: 'destructive',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (groupId: string) => {
    setActionLoading(`join-${groupId}`);
    try {
      const res = await authenticatedFetch(`/api/v1/community/groups/${groupId}/join`, {
        method: 'POST',
      });
      if (!res.ok) {
        toast({
          title: 'No se pudo unir',
          description: await readError(res, `Error ${res.status}`),
          variant: 'destructive',
        });
        return;
      }
      toast({ title: 'Te uniste al grupo' });
      await fetchGroups();
      if (selectedGroupId === groupId) {
        await fetchGroupDetail(groupId);
        await fetchMessages(groupId);
        await fetchMembers(groupId);
      }
    } catch (err) {
      toast({
        title: 'Error de conexión',
        description: err instanceof Error ? err.message : 'No se pudo unir',
        variant: 'destructive',
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handleLeave = async () => {
    if (!selectedGroupId) return;
    const groupId = selectedGroupId;
    setActionLoading('leave');
    try {
      const res = await authenticatedFetch(`/api/v1/community/groups/${groupId}/leave`, {
        method: 'POST',
      });
      if (!res.ok) {
        toast({
          title: 'No se pudo salir del grupo',
          description: await readError(res, `Error ${res.status}`),
          variant: 'destructive',
        });
        return;
      }
      toast({ title: 'Saliste del grupo' });
      setSelectedGroupId(null);
      setGroupDetail(null);
      setMessages([]);
      setMembers([]);
      await fetchGroups();
    } catch (err) {
      toast({
        title: 'Error de conexión',
        description: err instanceof Error ? err.message : 'No se pudo salir',
        variant: 'destructive',
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroupId || !draft.trim() || sending) return;
    setSending(true);
    try {
      const res = await authenticatedFetch(`/api/v1/community/groups/${selectedGroupId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: draft.trim(), message_type: 'text' }),
      });
      if (!res.ok) {
        toast({
          title: 'No se pudo enviar',
          description: await readError(res, `Error ${res.status}`),
          variant: 'destructive',
        });
        return;
      }
      setDraft('');
      await fetchMessages(selectedGroupId);
    } catch (err) {
      toast({
        title: 'Error de conexión',
        description: err instanceof Error ? err.message : 'No se pudo enviar',
        variant: 'destructive',
      });
    } finally {
      setSending(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroupId || !inviteUserId.trim()) return;
    setInviting(true);
    try {
      const res = await authenticatedFetch(`/api/v1/community/groups/${selectedGroupId}/members`, {
        method: 'POST',
        body: JSON.stringify({ user_id: inviteUserId.trim(), role: 'member' }),
      });
      if (!res.ok) {
        toast({
          title: 'No se pudo invitar',
          description: await readError(res, `Error ${res.status}`),
          variant: 'destructive',
        });
        return;
      }
      toast({ title: 'Miembro agregado' });
      setInviteOpen(false);
      setInviteUserId('');
      await fetchMembers(selectedGroupId);
      await fetchGroupDetail(selectedGroupId);
    } catch (err) {
      toast({
        title: 'Error de conexión',
        description: err instanceof Error ? err.message : 'No se pudo invitar',
        variant: 'destructive',
      });
    } finally {
      setInviting(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  const memberGroups = groupsData?.memberGroups ?? [];
  const availableGroups = groupsData?.availableGroups ?? [];

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-white">Comunidad familiar</h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              Sector: Familia
            </span>
          </div>
          <p className="text-sm text-slate-400 mt-1">
            Grupos de padres y tutores para compartir experiencias y consejos
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => void fetchGroups()}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Actualizar
          </Button>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="mr-2 h-4 w-4" />
                Crear grupo
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[480px]">
              <DialogHeader>
                <DialogTitle>Crear grupo de comunidad</DialogTitle>
                <DialogDescription>
                  Los grupos públicos pueden ser descubiertos y unidos por cualquier adulto de la
                  plataforma. Los privados requieren invitación de un administrador.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateGroup} className="grid gap-4 py-2">
                <div className="space-y-2">
                  <Label htmlFor="cg-name">Nombre del grupo *</Label>
                  <Input
                    id="cg-name"
                    placeholder="Ej: Padres primerizos"
                    value={createForm.name}
                    onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                    disabled={creating}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cg-desc">Descripción</Label>
                  <Textarea
                    id="cg-desc"
                    placeholder="¿De qué trata este grupo?"
                    value={createForm.description}
                    onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                    disabled={creating}
                    rows={3}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cg-type">Visibilidad</Label>
                  <Select
                    value={createForm.type}
                    onValueChange={(value) => setCreateForm({ ...createForm, type: value })}
                  >
                    <SelectTrigger id="cg-type" disabled={creating}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="public">Público — cualquiera puede unirse</SelectItem>
                      <SelectItem value="private">Privado — solo por invitación</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={creating || !createForm.name.trim()}>
                    {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Crear grupo
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Aviso de privacidad — honesto, sin features inventadas */}
      <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30">
        <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-sm text-amber-200/90">
          <p className="font-semibold text-amber-300">Espacio para adultos</p>
          <p className="mt-0.5">
            La comunidad es un espacio de intercambio entre padres, madres y tutores mayores de edad.
            No está diseñada para que participen menores de edad: los perfiles de hijos no acceden a
            estos grupos. Escribí solo lo que estarías cómodo compartiendo con otros adultos. Podés
            revisar cómo tratamos tus datos en nuestra{' '}
            <Link href="/privacy" className="underline font-medium hover:text-amber-200">
              política de privacidad
            </Link>
            .
          </p>
        </div>
      </div>

      {groupsError && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          No se pudieron cargar los grupos: {groupsError}
          <button
            onClick={() => void fetchGroups()}
            className="ml-2 underline font-semibold hover:text-rose-200"
          >
            Reintentar
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* ── Columna de grupos ─────────────────────────────────────────── */}
        <div className="space-y-4">
          {/* Mis grupos */}
          <Card className={DASHBOARD_TOKENS.surfaces.card}>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2 text-white">
                <Users className="h-4 w-4 text-cyan-400" />
                Mis grupos
              </CardTitle>
              <CardDescription>Grupos a los que pertenecés</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {groupsLoading ? (
                <div className="flex items-center gap-2 text-sm text-slate-400 py-4 justify-center">
                  <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
                </div>
              ) : memberGroups.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-4">
                  Todavía no pertenecés a ningún grupo. Explorá los disponibles o creá uno nuevo.
                </p>
              ) : (
                memberGroups.map((g) => (
                  <button
                    key={g.id}
                    onClick={() => selectGroup(g.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors ${
                      selectedGroupId === g.id
                        ? 'bg-cyan-500/10 border-cyan-500/40'
                        : 'bg-slate-950/40 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white truncate">{g.name}</span>
                      <GroupTypeBadge type={g.type} />
                    </div>
                    {g.description && (
                      <p className="text-xs text-slate-400 mt-1 line-clamp-2">{g.description}</p>
                    )}
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      {g.member_count} miembro{g.member_count === 1 ? '' : 's'}
                      {g.userRole ? ` · rol: ${g.userRole}` : ''}
                    </p>
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          {/* Grupos disponibles */}
          <Card className={DASHBOARD_TOKENS.surfaces.card}>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2 text-white">
                <Globe className="h-4 w-4 text-emerald-400" />
                Grupos disponibles
              </CardTitle>
              <CardDescription>Públicos a los que podés unirte</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {groupsLoading ? (
                <div className="flex items-center gap-2 text-sm text-slate-400 py-4 justify-center">
                  <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
                </div>
              ) : availableGroups.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-4">
                  No hay grupos públicos disponibles por ahora.
                </p>
              ) : (
                availableGroups.map((g) => (
                  <div
                    key={g.id}
                    className="p-3 rounded-xl bg-slate-950/40 border border-slate-800 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white truncate">{g.name}</span>
                      <GroupTypeBadge type={g.type} />
                    </div>
                    {g.description && (
                      <p className="text-xs text-slate-400 line-clamp-2">{g.description}</p>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-500">
                        {g.member_count} miembro{g.member_count === 1 ? '' : 's'}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={actionLoading === `join-${g.id}`}
                        onClick={() => void handleJoin(g.id)}
                      >
                        {actionLoading === `join-${g.id}` ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          'Unirse'
                        )}
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* ── Detalle del grupo / chat ──────────────────────────────────── */}
        <div className="lg:col-span-2 space-y-4">
          {!selectedGroupId ? (
            <Card className={DASHBOARD_TOKENS.surfaces.card}>
              <CardContent className="py-16 flex flex-col items-center text-center">
                <MessageCircle className="h-10 w-10 text-slate-600 mb-3" />
                <p className="text-slate-300 font-medium">Seleccioná un grupo para ver la conversación</p>
                <p className="text-sm text-slate-500 mt-1">
                  Los mensajes se actualizan automáticamente cada 15 segundos.
                </p>
              </CardContent>
            </Card>
          ) : detailLoading ? (
            <Card className={DASHBOARD_TOKENS.surfaces.card}>
              <CardContent className="py-16 flex items-center justify-center gap-2 text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" /> Cargando grupo…
              </CardContent>
            </Card>
          ) : detailError ? (
            <Card className={DASHBOARD_TOKENS.surfaces.card}>
              <CardContent className="py-16 flex flex-col items-center text-center gap-3">
                <ShieldAlert className="h-8 w-8 text-rose-400" />
                <p className="text-rose-300 text-sm">{detailError}</p>
                <Button size="sm" variant="outline" onClick={() => selectGroup(selectedGroupId)}>
                  Reintentar
                </Button>
              </CardContent>
            </Card>
          ) : groupDetail ? (
            <>
              {/* Header del grupo */}
              <Card className={DASHBOARD_TOKENS.surfaces.card}>
                <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-semibold text-white">{groupDetail.name}</h2>
                      <GroupTypeBadge type={groupDetail.type} />
                      {groupDetail.userRole && (
                        <Badge variant="outline" className="text-[10px] uppercase">
                          {groupDetail.userRole}
                        </Badge>
                      )}
                    </div>
                    {groupDetail.description && (
                      <p className="text-sm text-slate-400 mt-1">{groupDetail.description}</p>
                    )}
                    <p className="text-xs text-slate-500 mt-1">
                      {groupDetail.member_count} miembro{groupDetail.member_count === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {groupDetail.isMember && isInternalAdmin && (
                      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
                        <DialogTrigger asChild>
                          <Button size="sm" variant="outline">
                            <UserPlus className="mr-2 h-4 w-4" />
                            Invitar
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-[420px]">
                          <DialogHeader>
                            <DialogTitle>Agregar miembro al grupo</DialogTitle>
                            <DialogDescription>
                              Ingresá el ID de usuario (UUID) de la persona que querés sumar.
                              Solo disponible para administradores de la plataforma.
                            </DialogDescription>
                          </DialogHeader>
                          <form onSubmit={handleInvite} className="grid gap-4 py-2">
                            <div className="space-y-2">
                              <Label htmlFor="invite-uid">ID de usuario</Label>
                              <Input
                                id="invite-uid"
                                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                                value={inviteUserId}
                                onChange={(e) => setInviteUserId(e.target.value)}
                                disabled={inviting}
                                required
                              />
                            </div>
                            <DialogFooter>
                              <Button type="submit" disabled={inviting || !inviteUserId.trim()}>
                                {inviting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Agregar
                              </Button>
                            </DialogFooter>
                          </form>
                        </DialogContent>
                      </Dialog>
                    )}
                    {groupDetail.isMember ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={actionLoading === 'leave'}
                        onClick={() => void handleLeave()}
                      >
                        {actionLoading === 'leave' ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <>
                            <LogOut className="mr-2 h-4 w-4" />
                            Salir
                          </>
                        )}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        disabled={actionLoading === `join-${groupDetail.id}`}
                        onClick={() => void handleJoin(groupDetail.id)}
                      >
                        {actionLoading === `join-${groupDetail.id}` ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          'Unirse al grupo'
                        )}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>

              <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
                {/* Chat */}
                <Card className={`${DASHBOARD_TOKENS.surfaces.card} xl:col-span-3`}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base text-white">Conversación</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {!groupDetail.isMember ? (
                      <div className="py-10 text-center">
                        <Lock className="h-8 w-8 text-slate-600 mx-auto mb-2" />
                        <p className="text-sm text-slate-400">
                          Solo los miembros pueden ver los mensajes. Unite al grupo para participar.
                        </p>
                      </div>
                    ) : messagesError ? (
                      <div className="py-10 text-center">
                        <p className="text-sm text-rose-300">{messagesError}</p>
                        <Button
                          size="sm"
                          variant="outline"
                          className="mt-3"
                          onClick={() => void fetchMessages(groupDetail.id)}
                        >
                          Reintentar
                        </Button>
                      </div>
                    ) : messagesLoading && messages.length === 0 ? (
                      <div className="py-10 flex items-center justify-center gap-2 text-slate-400">
                        <Loader2 className="h-4 w-4 animate-spin" /> Cargando mensajes…
                      </div>
                    ) : messages.length === 0 ? (
                      <div className="py-10 text-center">
                        <MessageCircle className="h-8 w-8 text-slate-600 mx-auto mb-2" />
                        <p className="text-sm text-slate-400">
                          Todavía no hay mensajes. ¡Sé el primero en escribir!
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                        {messages.map((m) => {
                          const mine = m.author_id === userId;
                          const authorName =
                            m.author?.display_name ||
                            (mine ? 'Vos' : `Miembro ${m.author_id.slice(0, 8)}`);
                          return (
                            <div
                              key={m.id}
                              className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                            >
                              <div
                                className={`max-w-[75%] rounded-2xl px-4 py-2.5 ${
                                  mine
                                    ? 'bg-cyan-600/20 border border-cyan-500/30'
                                    : 'bg-slate-800/60 border border-slate-700/60'
                                }`}
                              >
                                {!mine && (
                                  <p className="text-[11px] font-semibold text-cyan-300 mb-0.5">
                                    {authorName}
                                  </p>
                                )}
                                <p className="text-sm text-slate-100 whitespace-pre-wrap break-words">
                                  {m.content}
                                </p>
                                <p className="text-[10px] text-slate-500 mt-1 text-right">
                                  {formatTime(m.created_at)}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                        <div ref={messagesEndRef} />
                      </div>
                    )}

                    {groupDetail.isMember && (
                      <form onSubmit={handleSendMessage} className="flex gap-2 pt-2 border-t border-slate-800">
                        <Input
                          placeholder="Escribí un mensaje…"
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          disabled={sending}
                          maxLength={2000}
                        />
                        <Button type="submit" size="sm" disabled={sending || !draft.trim()}>
                          {sending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Send className="h-4 w-4" />
                          )}
                        </Button>
                      </form>
                    )}
                  </CardContent>
                </Card>

                {/* Miembros */}
                <Card className={DASHBOARD_TOKENS.surfaces.card}>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base text-white">Miembros</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {membersLoading ? (
                      <div className="flex items-center gap-2 text-sm text-slate-400 py-4 justify-center">
                        <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
                      </div>
                    ) : !groupDetail.isMember ? (
                      <p className="text-sm text-slate-500 py-4 text-center">
                        Unite al grupo para ver sus miembros.
                      </p>
                    ) : members.length === 0 ? (
                      <p className="text-sm text-slate-500 py-4 text-center">
                        No se pudieron cargar los miembros.
                      </p>
                    ) : (
                      <ul className="space-y-2 max-h-[480px] overflow-y-auto">
                        {members.map((m) => (
                          <li key={m.id} className="flex items-center gap-2.5">
                            <div className="h-8 w-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-semibold text-cyan-300 shrink-0">
                              {(m.display_name || '?').slice(0, 1).toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm text-slate-200 truncate">
                                {m.display_name || `Miembro ${m.id.slice(0, 8)}`}
                                {m.id === userId && (
                                  <span className="text-slate-500"> (vos)</span>
                                )}
                              </p>
                              {m.role && m.role !== 'member' && (
                                <p className="text-[10px] uppercase text-slate-500">{m.role}</p>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
