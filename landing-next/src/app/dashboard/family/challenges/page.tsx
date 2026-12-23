'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { authenticatedFetch, buildApiUrl } from '@/lib/api';
import { Trophy, Award, Plus, Calendar, TrendingUp, Users, Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useSearchParams } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/lib/supabase';

// Types based on database schema
interface Participant {
  member_id: string;
  joined_at: string;
  contribution: number;
}

interface Challenge {
  id: string;
  account_id: string;
  challenge_type: 'daily' | 'weekly' | 'monthly' | 'special_event';
  challenge_name: string;
  challenge_description: string | null;
  goal_type: 'screen_time_reduction' | 'co2_saved' | 'device_usage' | 'app_blocking';
  goal_target: Record<string, unknown>;
  reward_eco_points: number;
  reward_nft_id: string | null;
  status: 'active' | 'completed' | 'expired' | 'cancelled';
  progress: Record<string, unknown>;
  participants: Participant[];
  start_date: string;
  end_date: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

// ── ChallengeCard ─────────────────────────────────────────────────────────────

function ChallengeCard({
  challenge,
  onJoin,
  currentUserId,
}: {
  challenge: Challenge;
  onJoin?: (challengeId: string) => void;
  currentUserId?: string;
}) {
  const progress = (challenge.progress as any)?.percentage ?? 0;
  const hasJoined = challenge.participants.some((p) => p.member_id === currentUserId);
  const endDate = new Date(challenge.end_date);
  const today = new Date();
  const daysLeft = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  const durationText =
    challenge.status === 'completed'
      ? 'Completado'
      : challenge.status === 'expired'
        ? 'Expirado'
        : daysLeft > 1
          ? `${daysLeft} días restantes`
          : daysLeft === 1
            ? '1 día restante'
            : 'Termina hoy';

  return (
    <div className="rounded-lg border p-6 hover:bg-accent/50 transition-colors">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <h3 className="font-semibold text-lg">{challenge.challenge_name}</h3>
          <p className="text-sm text-muted-foreground mt-1">{challenge.challenge_description}</p>
        </div>
        <Badge
          variant={challenge.status === 'completed' ? 'default' : 'secondary'}
          className="shrink-0"
        >
          {challenge.status.charAt(0).toUpperCase() + challenge.status.slice(1)}
        </Badge>
      </div>

      <div className="mt-4 space-y-3">
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Progreso</span>
            <span className="font-medium">{Math.round(progress)}%</span>
          </div>
          <div
            className="h-2 rounded-full bg-secondary"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-1">
            <Users className="h-3 w-3" aria-hidden="true" />
            <span>{challenge.participants.length} participantes</span>
          </div>
          <div className="flex items-center gap-1">
            <Trophy className="h-3 w-3" aria-hidden="true" />
            <span>{challenge.reward_eco_points} puntos eco</span>
          </div>
          <div className="flex items-center gap-1">
            <Calendar className="h-3 w-3" aria-hidden="true" />
            <span>{durationText}</span>
          </div>
        </div>

        {/* Participant contributions */}
        {challenge.participants.length > 0 && (
          <div className="mt-3 pt-3 border-t">
            <p className="text-xs font-medium mb-2 text-muted-foreground">Contribuciones:</p>
            <div className="space-y-1">
              {challenge.participants.slice(0, 3).map((p) => (
                <div key={p.member_id} className="text-xs flex justify-between">
                  <span className="text-muted-foreground">Miembro {p.member_id.slice(0, 8)}</span>
                  <span className="font-medium">{(p.contribution as number).toFixed(2)}</span>
                </div>
              ))}
              {challenge.participants.length > 3 && (
                <p className="text-xs text-muted-foreground">
                  +{challenge.participants.length - 3} más
                </p>
              )}
            </div>
          </div>
        )}

        {/* Join button if not joined */}
        {onJoin && !hasJoined && challenge.status === 'active' && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onJoin(challenge.id)}
            className="w-full mt-3"
          >
            Unirse al desafío
          </Button>
        )}
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

function FamilyChallengesPageContent() {
  const searchParams = useSearchParams();
  const accountIdParam = searchParams.get('account_id');
  // account_id puede venir por query param o resolverse desde las cuentas del usuario
  const [accountId, setAccountId] = useState<string | null>(accountIdParam);
  const { toast } = useToast();

  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string>();
  const [memberId, setMemberId] = useState<string>();
  const [currentUserRole, setCurrentUserRole] = useState<string>();
  const [dialogOpen, setDialogOpen] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    challenge_name: '',
    challenge_description: '',
    challenge_type: 'weekly' as const,
    goal_type: 'screen_time_reduction' as string,
    goal_hours: '2',
    reward_eco_points: '250',
    duration_days: '7',
  });

  // Initialize Supabase client (using centralized instance)
  // supabase is already imported from @/lib/supabase

  // Resolver account_id: query param tiene prioridad; si no, primera cuenta del usuario
  useEffect(() => {
    if (accountIdParam) {
      setAccountId(accountIdParam);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await authenticatedFetch(buildApiUrl('/api/v1/dashboard/accounts'), {
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) return;
        const json = await res.json();
        const first = Array.isArray(json?.accounts) ? json.accounts[0] : null;
        const id = first?.account?.id ?? first?.id ?? null;
        if (!cancelled) setAccountId(id);
      } catch {
        // sin cuenta → la página muestra estado vacío
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [accountIdParam]);

  // Get current user and role
  useEffect(() => {
    const getCurrentUser = async () => {
      if (!supabase) return;
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        setCurrentUserId(user.id);

        // Get user role in account
        if (accountId) {
          const { data: member } = await supabase
            .from('account_members')
            .select('id, member_role')
            .eq('account_id', accountId)
            .eq('user_id', user.id)
            .eq('status', 'active')
            .single();

          if (member) {
            setMemberId(member.id);
            setCurrentUserRole(member.member_role);
          }
        }
      }
    };

    getCurrentUser();
  }, [supabase, accountId]);

  // Fetch challenges
  const fetchChallenges = useCallback(async () => {
    if (!accountId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const response = await authenticatedFetch(
        buildApiUrl(`/api/v1/dashboard/challenges?account_id=${accountId}`),
        {
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          signal: AbortSignal.timeout(10000),
        }
      );

      if (!response.ok) {
        throw new Error('Failed to fetch challenges');
      }

      const data = await response.json();
      setChallenges(data.challenges || []);
    } catch (error) {
      console.error('Error fetching challenges:', error);
      toast({
        title: 'Error',
        description: 'No se pudieron cargar los desafíos',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [accountId, toast]);

  useEffect(() => {
    fetchChallenges();

    // Set up real-time subscription
    if (accountId && supabase) {
      const channel = supabase
        .channel(`challenges:${accountId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'family_challenges',
            filter: `account_id=eq.${accountId}`,
          },
          () => {
            fetchChallenges();
          }
        )
        .subscribe();

      return () => {
        supabase?.removeChannel(channel);
      };
    }
  }, [accountId, fetchChallenges, supabase]);

  const handleCreateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!accountId) {
      toast({
        title: 'Sin cuenta familiar',
        description: 'Necesitás una cuenta familiar para crear desafíos.',
        variant: 'destructive',
      });
      return;
    }

    // Validate form
    if (!formData.challenge_name.trim()) {
      toast({
        title: 'Error de validación',
        description: 'El título del desafío es obligatorio',
        variant: 'destructive',
      });
      return;
    }

    try {
      setCreating(true);

      const startDate = new Date();
      const endDate = new Date();
      endDate.setDate(endDate.getDate() + parseInt(formData.duration_days));

      const goalTargetKey =
        formData.goal_type === 'co2_saved'
          ? 'target_kg_co2'
          : formData.goal_type === 'app_blocking'
            ? 'target_blocks'
            : 'target_hours';

      const payload = {
        account_id: accountId,
        challenge_type: formData.challenge_type,
        challenge_name: formData.challenge_name.trim(),
        challenge_description: formData.challenge_description.trim() || null,
        goal_type: formData.goal_type,
        goal_target: {
          [goalTargetKey]: parseInt(formData.goal_hours) || 0,
        },
        reward_eco_points: parseInt(formData.reward_eco_points),
        start_date: startDate.toISOString(),
        end_date: endDate.toISOString(),
      };

      const response = await authenticatedFetch(buildApiUrl('/api/v1/dashboard/challenges'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        throw new Error('Failed to create challenge');
      }

      toast({
        title: 'Éxito',
        description: 'Desafío creado correctamente',
      });

      // Reset form
      setFormData({
        challenge_name: '',
        challenge_description: '',
        challenge_type: 'weekly',
        goal_type: 'screen_time_reduction',
        goal_hours: '2',
        reward_eco_points: '250',
        duration_days: '7',
      });

      setDialogOpen(false);
      await fetchChallenges();
    } catch (error) {
      console.error('Error creating challenge:', error);
      toast({
        title: 'Error',
        description: 'No se pudo crear el desafío',
        variant: 'destructive',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleJoinChallenge = async (challengeId: string) => {
    if (!accountId || !memberId) return;

    try {
      const response = await authenticatedFetch(
        buildApiUrl(`/api/v1/dashboard/challenges/${challengeId}/join`),
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ member_id: memberId }),
          signal: AbortSignal.timeout(10000),
        }
      );

      if (!response.ok) {
        throw new Error('Failed to join challenge');
      }

      toast({
        title: 'Éxito',
        description: 'Te uniste al desafío',
      });

      await fetchChallenges();
    } catch (error) {
      console.error('Error joining challenge:', error);
      toast({
        title: 'Error',
        description: 'No se pudo unir al desafío',
        variant: 'destructive',
      });
    }
  };

  // Calculate stats
  const activeChallenges = challenges.filter((c) => c.status === 'active');
  const completedChallenges = challenges.filter((c) => c.status === 'completed');
  const expiredChallenges = challenges.filter((c) => c.status === 'expired');
  const allParticipants = new Set(challenges.flatMap((c) => c.participants.map((p) => p.member_id)))
    .size;
  const totalRewards = challenges
    .filter((c) => c.status === 'completed')
    .reduce((sum, c) => sum + c.reward_eco_points, 0);
  const completionRate =
    challenges.length > 0 ? Math.round((completedChallenges.length / challenges.length) * 100) : 0;

  const GOAL_FIELD_LABELS: Record<string, string> = {
    screen_time_reduction: 'Horas de pantalla a reducir',
    co2_saved: 'kg de CO₂ a ahorrar',
    device_usage: 'Horas de uso a reducir',
    app_blocking: 'Bloqueos de apps objetivo',
  };
  const goalFieldLabel = GOAL_FIELD_LABELS[formData.goal_type] ?? 'Valor objetivo';

  const canCreateChallenge = ['owner', 'admin', 'parent', 'manager', 'teacher'].includes(
    currentUserRole || ''
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight text-white">Desafíos familiares</h1>
            <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-400 border border-cyan-800/40">
              Sector: Familia
            </span>
          </div>
          <p className="text-slate-400">
            Seguí el progreso de tu familia hacia objetivos de bienestar digital
          </p>
        </div>
        {canCreateChallenge && (
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                Crear desafío
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[500px]">
              <DialogHeader>
                <DialogTitle>Crear nuevo desafío</DialogTitle>
                <DialogDescription>
                  Creá un desafío familiar para fomentar hábitos digitales saludables. Solo padres y
                  administradores pueden crear desafíos.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateChallenge} className="grid gap-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="ch-title">Título del desafío *</Label>
                  <Input
                    id="ch-title"
                    placeholder="Ej: Reducir tiempo de pantalla"
                    value={formData.challenge_name}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        challenge_name: e.target.value,
                      })
                    }
                    disabled={creating}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="ch-desc">Descripción</Label>
                  <Textarea
                    id="ch-desc"
                    placeholder="Describí los objetivos del desafío"
                    value={formData.challenge_description}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        challenge_description: e.target.value,
                      })
                    }
                    disabled={creating}
                    rows={3}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="ch-type">Tipo de desafío *</Label>
                    <Select
                      value={formData.challenge_type}
                      onValueChange={(value: any) =>
                        setFormData({
                          ...formData,
                          challenge_type: value,
                        })
                      }
                    >
                      <SelectTrigger id="ch-type" disabled={creating}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="daily">Diario</SelectItem>
                        <SelectItem value="weekly">Semanal</SelectItem>
                        <SelectItem value="monthly">Mensual</SelectItem>
                        <SelectItem value="special_event">Evento especial</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="ch-goal">Tipo de objetivo *</Label>
                    <Select
                      value={formData.goal_type}
                      onValueChange={(value: any) =>
                        setFormData({
                          ...formData,
                          goal_type: value,
                        })
                      }
                    >
                      <SelectTrigger id="ch-goal" disabled={creating}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="screen_time_reduction">
                          Reducción de tiempo de pantalla
                        </SelectItem>
                        <SelectItem value="co2_saved">CO₂ ahorrado</SelectItem>
                        <SelectItem value="device_usage">Uso de dispositivos</SelectItem>
                        <SelectItem value="app_blocking">Bloqueo de aplicaciones</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="ch-goal-hours">{goalFieldLabel}</Label>
                    <Input
                      id="ch-goal-hours"
                      type="number"
                      min="1"
                      placeholder="e.g., 2"
                      value={formData.goal_hours}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          goal_hours: e.target.value,
                        })
                      }
                      disabled={creating}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="ch-reward">Recompensa (puntos eco)</Label>
                    <Input
                      id="ch-reward"
                      type="number"
                      min="0"
                      placeholder="e.g., 250"
                      value={formData.reward_eco_points}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          reward_eco_points: e.target.value,
                        })
                      }
                      disabled={creating}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="ch-duration">Duración (días)</Label>
                    <Input
                      id="ch-duration"
                      type="number"
                      min="1"
                      placeholder="e.g., 7"
                      value={formData.duration_days}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          duration_days: e.target.value,
                        })
                      }
                      disabled={creating}
                    />
                  </div>
                </div>

                <DialogFooter>
                  <Button type="submit" disabled={creating}>
                    {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {creating ? 'Creando...' : 'Crear desafío'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Desafíos activos</CardTitle>
            <Trophy className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeChallenges.length}</div>
            <p className="text-xs text-muted-foreground">Con {allParticipants} participantes</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Recompensas totales</CardTitle>
            <Award className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalRewards}</div>
            <p className="text-xs text-muted-foreground">Puntos eco distribuidos</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tasa de completado</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{completionRate}%</div>
            <p className="text-xs text-muted-foreground">
              {completedChallenges.length} de {challenges.length} completados
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="active" className="space-y-4">
        <TabsList>
          <TabsTrigger value="active">Activos ({activeChallenges.length})</TabsTrigger>
          <TabsTrigger value="completed">Completados ({completedChallenges.length})</TabsTrigger>
          <TabsTrigger value="expired">Expirados ({expiredChallenges.length})</TabsTrigger>
        </TabsList>

        {loading ? (
          <Card>
            <CardContent className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </CardContent>
          </Card>
        ) : (
          <>
            <TabsContent value="active" className="space-y-4">
              {activeChallenges.length === 0 ? (
                <Card>
                  <CardContent className="flex items-center justify-center py-12">
                    <p className="text-muted-foreground">No hay desafíos activos</p>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle>Desafíos actuales</CardTitle>
                    <CardDescription>Desafíos activos con participación en curso</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {activeChallenges.map((challenge) => (
                      <ChallengeCard
                        key={challenge.id}
                        challenge={challenge}
                        onJoin={handleJoinChallenge}
                        currentUserId={memberId ?? currentUserId}
                      />
                    ))}
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="completed" className="space-y-4">
              {completedChallenges.length === 0 ? (
                <Card>
                  <CardContent className="flex items-center justify-center py-12">
                    <p className="text-muted-foreground">Todavía no hay desafíos completados</p>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle>Desafíos completados</CardTitle>
                    <CardDescription>Desafíos completados exitosamente</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {completedChallenges.map((challenge) => (
                      <ChallengeCard
                        key={challenge.id}
                        challenge={challenge}
                        currentUserId={memberId ?? currentUserId}
                      />
                    ))}
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="expired" className="space-y-4">
              {expiredChallenges.length === 0 ? (
                <Card>
                  <CardContent className="flex items-center justify-center py-12">
                    <p className="text-muted-foreground">No hay desafíos expirados</p>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle>Desafíos expirados</CardTitle>
                    <CardDescription>Desafíos que terminaron sin completarse</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {expiredChallenges.map((challenge) => (
                      <ChallengeCard
                        key={challenge.id}
                        challenge={challenge}
                        currentUserId={memberId ?? currentUserId}
                      />
                    ))}
                  </CardContent>
                </Card>
              )}
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}

export default function FamilyChallengesPage() {
  return (
    <Suspense
      fallback={<div className="p-6 text-sm text-muted-foreground">Cargando desafíos…</div>}
    >
      <FamilyChallengesPageContent />
    </Suspense>
  );
}
