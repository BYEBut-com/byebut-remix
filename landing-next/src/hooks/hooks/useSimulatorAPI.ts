/**
 * ByeBut Remix - useSimulatorAPI Hook
 *
 * DEPRECATED: This hook was used for the demo ProductSimulator component.
 * The real gamification system now uses useGamification hook and the production
 * gamification endpoints implemented in Plan P2.
 *
 * This file is kept for backward compatibility with existing tests.
 * Consider removing after confirming tests are updated to use useGamification.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { simulatorApi } from '../../lib/api';

// ═══════════════════════════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════════════════════════

export interface FamilyMember {
  id: string;
  name: string;
  relation: string;
  role: 'padre' | 'hijo' | 'escuela';
  avatar: string;
  label?: string;
}

export interface FamilyChallenge {
  id: string;
  title: string;
  description: string;
  xp_reward: number;
  duration_days: number;
  category: 'almuerzos' | 'pantallas' | 'sueno' | 'movimiento' | 'lectura';
  is_custom?: boolean;
  completed_parents: boolean;
  completed_kids: boolean;
  status: 'active' | 'completed' | 'pending';
  created_at?: string;
}

export interface KidHabit {
  id: string;
  name: string;
  category: string;
  xp: number;
  claimed_today: boolean;
  last_claimed_at: string | null;
}

export interface RewardRequest {
  id: string;
  title: string;
  cost: number;
  status: 'pending' | 'approved' | 'declined';
}

export interface FamilyMessage {
  id: string;
  sender_role: 'padre' | 'hijo';
  title: string;
  text: string;
  badge: string | null;
  coin_bonus: number;
  claimed: boolean;
  reply: string | null;
  created_at: string;
}

export interface MedalOfHonor {
  id: string;
  title: string;
  description: string;
  emoji: string;
  current: number;
  target: number;
  unlocked: boolean;
  claimed: boolean;
  reward_coins: number;
  reward_xp: number;
}

export interface WeekendQuest {
  id: string;
  title: string;
  emoji: string;
  description: string;
  xp_reward: number;
  coins_reward: number;
  status: 'inactive' | 'active' | 'completed';
  tasks: { id: string; text: string; done: boolean }[];
}

export type CompletedChallenge = FamilyChallenge;

export interface SimulatorState {
  family_xp: number;
  kid_coins: number;
  synchrony_history: number[];
  weight_pactar: number;
  weight_habits: number;
  weight_school: number;
  weight_sleep: number;
  curfew_active: boolean;
  curfew_start: string;
  curfew_end: string;
  curfew_nudge_message: string;
  avatar_preset: string;
  school_teacher_certified: boolean;
  teacher_approval_pending: boolean;
  focus_completed_count: number;
  school_tokens: number;
}

export interface SimulationActions {
  createdPact: boolean;
  sentNudge: boolean;
  adjustedWeights: boolean;
  registeredHistory: boolean;
  claimedHabit: boolean;
  validatedChallenge: boolean;
  redeemedPrize: boolean;
  startedTimer: boolean;
  certifiedFocus: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Hook
// ═══════════════════════════════════════════════════════════════════════════════

export function useSimulatorApi() {
  const [initialized, setInitialized] = useState(false);
  const [loading, setLoading] = useState(true);
  const initRef = useRef(false);

  // State initialized with empty values, loaded from backend on mount
  const [state, setState] = useState<SimulatorState>(() => ({
    family_xp: 0,
    kid_coins: 0,
    synchrony_history: [],
    weight_pactar: 0,
    weight_habits: 0,
    weight_school: 0,
    weight_sleep: 0,
    curfew_active: false,
    curfew_start: '21:30',
    curfew_end: '07:00',
    curfew_nudge_message: '',
    avatar_preset: '',
    school_teacher_certified: false,
    teacher_approval_pending: false,
    focus_completed_count: 0,
    school_tokens: 0,
  }));

  const [challenges, setChallenges] = useState<FamilyChallenge[]>([]);
  const [habits, setHabits] = useState<KidHabit[]>([]);
  const [rewardRequests, setRewardRequests] = useState<RewardRequest[]>([]);
  const [messages, setMessages] = useState<FamilyMessage[]>([]);
  const [quests, setQuests] = useState<WeekendQuest[]>([]);
  const [medals, setMedals] = useState<MedalOfHonor[]>([]);
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [completedChallenges, setCompletedChallenges] = useState<CompletedChallenge[]>([]);
  const [simulationActions, setSimulationActions] = useState<SimulationActions>(() => ({
    createdPact: false,
    sentNudge: false,
    adjustedWeights: false,
    registeredHistory: false,
    claimedHabit: false,
    validatedChallenge: false,
    redeemedPrize: false,
    startedTimer: false,
    certifiedFocus: false,
  }));

  // Initialize from backend on mount
  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    const load = async () => {
      setLoading(true);
      await simulatorApi.initialize();
      const [sr, cr, hr, rr, mr, qr, mdlr, memr] = await Promise.all([
        simulatorApi.getState(),
        simulatorApi.getChallenges(),
        simulatorApi.getHabits(),
        simulatorApi.getRewards(),
        simulatorApi.getMessages(),
        simulatorApi.getQuests(),
        simulatorApi.getMedals(),
        simulatorApi.getMembers(),
      ]);
      if (sr?.data?.state) {
        const bs = sr.data.state;
        setState((p) => ({
          ...p,
          family_xp: bs.family_xp ?? p.family_xp,
          kid_coins: bs.kid_coins ?? p.kid_coins,
          synchrony_history: bs.synchrony_history ?? p.synchrony_history,
          curfew_active: bs.curfew_active ?? p.curfew_active,
          curfew_start: bs.curfew_start ?? p.curfew_start,
          curfew_end: bs.curfew_end ?? p.curfew_end,
          curfew_nudge_message: bs.curfew_nudge_message ?? p.curfew_nudge_message,
          avatar_preset: bs.avatar_preset ?? p.avatar_preset,
          school_teacher_certified: bs.school_teacher_certified ?? p.school_teacher_certified,
          focus_completed_count: bs.focus_completed_count ?? p.focus_completed_count,
          school_tokens: bs.school_tokens ?? p.school_tokens,
          weight_pactar: bs.weight_pactar ?? p.weight_pactar,
          weight_habits: bs.weight_habits ?? p.weight_habits,
          weight_school: bs.weight_school ?? p.weight_school,
          weight_sleep: bs.weight_sleep ?? p.weight_sleep,
        }));
      }
      if (cr?.data?.challenges?.length) setChallenges(cr.data.challenges);
      if (hr?.data?.habits?.length) setHabits(hr.data.habits);
      if (rr?.data?.rewards) setRewardRequests(rr.data.rewards);
      if (mr?.data?.messages?.length) setMessages(mr.data.messages);
      if (qr?.data?.quests?.length) setQuests(qr.data.quests);
      if (mdlr?.data?.medals?.length) setMedals(mdlr.data.medals);
      if (memr?.data?.members?.length) setFamilyMembers(memr.data.members);
      setInitialized(true);
      setLoading(false);
    };
    load();
  }, []);

  // Sync helpers
  const syncState = useCallback((u: Partial<SimulatorState>) => {
    simulatorApi.updateState(u);
  }, []);

  const addXp = useCallback(
    (amt: number) => {
      setState((p) => {
        const n = { ...p, family_xp: p.family_xp + amt };
        syncState({ family_xp: n.family_xp });
        return n;
      });
    },
    [syncState]
  );

  const addCoins = useCallback(
    (amt: number) => {
      setState((p) => {
        const n = { ...p, kid_coins: p.kid_coins + amt };
        syncState({ kid_coins: n.kid_coins });
        return n;
      });
    },
    [syncState]
  );

  const updateState = useCallback(
    (u: Partial<SimulatorState>) => {
      setState((p) => ({ ...p, ...u }));
      syncState(u);
    },
    [syncState]
  );

  // Challenge actions
  const createChallenge = useCallback(
    async (d: {
      title: string;
      description?: string;
      xp_reward?: number;
      duration_days?: number;
      category?: string;
    }) => {
      const r = await simulatorApi.createChallenge(d);
      if (r.data?.challenge) {
        setChallenges((p) => [r.data?.challenge, ...p]);
        return r.data?.challenge;
      }
      throw new Error('Failed to create challenge');
    },
    []
  );

  const validateChallenge = useCallback(
    async (id: string, actor: 'parents' | 'kids') => {
      const u: Partial<FamilyChallenge> = {};
      if (actor === 'parents') u.completed_parents = true;
      if (actor === 'kids') u.completed_kids = true;
      await simulatorApi.updateChallenge(id, u);
      setChallenges((p) =>
        p.map((c) => {
          if (c.id !== id) return c;
          const up = { ...c, ...u } as FamilyChallenge;
          if (up.completed_parents && up.completed_kids) {
            up.status = 'completed';
            addXp(c.xp_reward);
            addCoins(Math.floor(c.xp_reward / 5));
            setCompletedChallenges((pc) =>
              pc.some((cc) => cc.id === id) ? pc : [{ ...up }, ...pc]
            );
          }
          return up;
        })
      );
    },
    [addXp, addCoins]
  );

  const deleteChallenge = useCallback(async (id: string) => {
    await simulatorApi.deleteChallenge(id);
    setChallenges((p) => p.filter((c) => c.id !== id));
  }, []);

  // Habit actions
  const claimHabit = useCallback(
    async (id: string) => {
      const r = await simulatorApi.claimHabit(id);
      if (r.data?.habit) {
        const h = r.data.habit;
        setHabits((p) => p.map((x) => (x.id === id ? h : x)));
        addXp(h.xp);
        addCoins(Math.floor(h.xp / 2));
        return h;
      }
      throw new Error('Failed to claim habit');
    },
    [addXp, addCoins]
  );

  const resetHabits = useCallback(async () => {
    await simulatorApi.resetHabits();
    setHabits((p) => p.map((h) => ({ ...h, claimed_today: false, last_claimed_at: null })));
  }, []);

  // Reward actions
  const createReward = useCallback(
    async (title: string, cost: number) => {
      if (state.kid_coins < cost) return false;
      const r = await simulatorApi.createReward(title, cost);
      if (r.data?.reward) {
        addCoins(-cost);
        setRewardRequests((p) => [r.data?.reward, ...p]);
        return true;
      }
      throw new Error('Failed to create reward');
    },
    [state.kid_coins, addCoins]
  );

  const approveReward = useCallback(async (id: string) => {
    await simulatorApi.approveReward(id);
    setRewardRequests((p) => p.map((r) => (r.id === id ? { ...r, status: 'approved' } : r)));
  }, []);

  // Message actions
  const createMessage = useCallback(
    async (d: {
      sender_role: 'padre' | 'hijo';
      title: string;
      text: string;
      badge?: string;
      coin_bonus?: number;
    }) => {
      const r = await simulatorApi.createMessage(d);
      if (r.data?.message) {
        setMessages((p) => [r.data?.message, ...p]);
        return r.data?.message;
      }
      throw new Error('Failed to create message');
    },
    []
  );

  const claimMessageCoins = useCallback(
    async (id: string, coins: number) => {
      await simulatorApi.claimMessageCoins(id);
      setMessages((p) => p.map((m) => (m.id === id ? { ...m, claimed: true } : m)));
      addCoins(coins);
    },
    [addCoins]
  );

  const replyToMessage = useCallback(async (id: string, reply: string) => {
    await simulatorApi.replyToMessage(id, reply);
    setMessages((p) => p.map((m) => (m.id === id ? { ...m, reply } : m)));
  }, []);

  // Quest actions
  const updateQuest = useCallback(async (id: string, updates: Partial<WeekendQuest>) => {
    await simulatorApi.updateQuest(id, updates);
    setQuests((p) => p.map((q) => (q.id === id ? { ...q, ...updates } : q)));
  }, []);

  const completeQuest = useCallback(
    async (id: string, xp: number, coins: number) => {
      await simulatorApi.completeQuest(id, xp, coins);
      setQuests((p) => p.map((q) => (q.id === id ? { ...q, status: 'completed' } : q)));
      addXp(xp);
      addCoins(coins);
    },
    [addXp, addCoins]
  );

  // Medal actions
  const progressMedal = useCallback(async (id: string) => {
    const r = await simulatorApi.progressMedal(id);
    if (r.data?.medal) {
      setMedals((p) => p.map((m) => (m.id === id ? r.data?.medal : m)));
      return;
    }
    throw new Error('Failed to progress medal');
  }, []);

  const claimMedal = useCallback(
    async (id: string) => {
      const r = await simulatorApi.claimMedal(id);
      if (r.data?.medal) {
        setMedals((p) => p.map((m) => (m.id === id ? r.data?.medal : m)));
        addXp(r.data?.medal?.reward_xp || 0);
        addCoins(r.data?.medal?.reward_coins || 0);
        return;
      }
      throw new Error('Failed to claim medal');
    },
    [addXp, addCoins]
  );

  const markAction = useCallback((action: string) => {
    setSimulationActions((p) => ({ ...p, [action]: true }));
  }, []);

  return {
    initialized,
    loading,
    state,
    challenges,
    habits,
    rewardRequests,
    messages,
    quests,
    medals,
    familyMembers,
    completedChallenges,
    simulationActions,
    getState: () => state,
    getChallenges: () => challenges,
    getHabits: () => habits,
    getRewards: () => rewardRequests,
    getMessages: () => messages,
    getQuests: () => quests,
    getMedals: () => medals,
    getMembers: () => familyMembers,
    updateState,
    addXp,
    addCoins,
    createChallenge,
    validateChallenge,
    deleteChallenge,
    setChallenges,
    claimHabit,
    resetHabits,
    createReward,
    approveReward,
    createMessage,
    claimMessageCoins,
    replyToMessage,
    updateQuest,
    completeQuest,
    progressMedal,
    claimMedal,
    markAction,
    setSimulationActions,
    setFamilyMembers,
    setMessages,
    setMedals,
    setQuests,
  };
}
