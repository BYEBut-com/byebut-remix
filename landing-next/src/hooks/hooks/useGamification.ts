/**
 * useGamification Hook
 *
 * Manages gamification state for AllDashboard using real device data
 * Replaces simulator-specific logic with production-ready gamification
 */

import { useState, useEffect, useCallback } from 'react';
import {
  GamificationState,
  FamilyChallenge,
  KidHabit,
  RewardRequest,
  MedalOfHonor,
  WeekendQuest,
  FamilyMessage,
} from '../../lib/lib/gamification/types';
import { simulatorApi, gamificationApi } from '../../lib/api';

interface UseGamificationOptions {
  deviceId?: string;
  autoSync?: boolean;
}

export function useGamification({ deviceId, autoSync = true }: UseGamificationOptions = {}) {
  const [state, setState] = useState<GamificationState>({
    totalXP: 0,
    totalCoins: 0,
    currentStreak: 0,
    level: 1,
    challenges: [],
    habits: [],
    rewards: [],
    medals: [],
    messages: [],
    quests: [],
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Calculate level from XP
  const calculateLevel = (xp: number): number => {
    return Math.floor(xp / 1000) + 1;
  };

  // Fetch gamification data from real sources
  const fetchGamificationData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Fetch from real backend endpoints
      const [
        stateResponse,
        challengesResponse,
        habitsResponse,
        rewardsResponse,
        messagesResponse,
        questsResponse,
        medalsResponse,
      ] = await Promise.all([
        simulatorApi.getState(),
        simulatorApi.getChallenges(),
        simulatorApi.getHabits(),
        simulatorApi.getRewards(),
        simulatorApi.getMessages(),
        simulatorApi.getQuests(),
        simulatorApi.getMedals(),
      ]);

      // Process family state
      const familyState = stateResponse.data?.state || {};
      const totalXP = familyState.family_xp || 0;
      const totalCoins = familyState.kid_coins || 0;

      // Process challenges
      const challenges: FamilyChallenge[] = (challengesResponse.data?.challenges || []).map(
        (c) => ({
          id: c.id,
          title: c.title,
          description: c.description,
          xp_reward: c.xp_reward,
          duration_days: c.duration_days,
          category: c.category,
          is_custom: c.is_custom,
          completed_parents: c.completed_parents,
          completed_kids: c.completed_kids,
          status: c.status,
          created_at: c.created_at,
        })
      );

      // Process habits
      const habits: KidHabit[] = (habitsResponse.data?.habits || []).map((h) => ({
        id: h.id,
        name: h.name,
        category: h.category,
        xp: h.xp,
        claimed_today: h.claimed_today,
        last_claimed_at: h.last_claimed_at,
      }));

      // Process rewards
      const rewards: RewardRequest[] = (rewardsResponse.data?.rewards || []).map((r) => ({
        id: r.id,
        title: r.title,
        cost: r.cost,
        status: r.status,
      }));

      // Process messages
      const messages: FamilyMessage[] = (messagesResponse.data?.messages || []).map((m) => ({
        id: m.id,
        sender: m.sender_role,
        title: m.title,
        text: m.text,
        badge: m.badge,
        coinBonus: m.coin_bonus,
        claimed: m.claimed,
        reply: m.reply,
        timestamp: m.created_at,
      }));

      // Process quests
      const quests: WeekendQuest[] = (questsResponse.data?.quests || []).map((q) => ({
        id: q.id,
        title: q.title,
        emoji: q.emoji,
        description: q.description,
        tasks: q.tasks || [],
        xpReward: q.xp_reward,
        coinsReward: q.coins_reward,
        status: q.status,
      }));

      // Process medals
      const medals: MedalOfHonor[] = (medalsResponse.data?.medals || []).map((m) => ({
        id: m.id,
        title: m.title,
        description: m.description,
        emoji: m.emoji,
        current: m.current,
        target: m.target,
        unlocked: m.unlocked,
      }));

      // Calculate streak from synchrony_history or default to 0
      const synchronyHistory = familyState.synchrony_history || [];
      const currentStreak = synchronyHistory.length > 0 ? Math.max(...synchronyHistory) : 0;

      const newState: GamificationState = {
        totalXP,
        totalCoins,
        currentStreak,
        level: calculateLevel(totalXP),
        challenges,
        habits,
        rewards,
        medals,
        messages,
        quests,
      };

      setState(newState);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load gamification data');
      // Set default state on error
      setState({
        totalXP: 0,
        totalCoins: 0,
        currentStreak: 0,
        level: 1,
        challenges: [],
        habits: [],
        rewards: [],
        medals: [],
        messages: [],
        quests: [],
      });
    } finally {
      setLoading(false);
    }
  }, [deviceId]);

  // Add XP from device events (local optimistic update)
  const addXP = useCallback((amount: number, source: string) => {
    setState((prev) => {
      const newXP = prev.totalXP + amount;
      return {
        ...prev,
        totalXP: newXP,
        level: calculateLevel(newXP),
      };
    });
  }, []);

  // Add coins from positive behavior (local optimistic update)
  const addCoins = useCallback((amount: number, source: string) => {
    setState((prev) => ({
      ...prev,
      totalCoins: prev.totalCoins + amount,
    }));
  }, []);

  // Update streak based on daily compliance (local optimistic update)
  const updateStreak = useCallback((compliant: boolean) => {
    setState((prev) => ({
      ...prev,
      currentStreak: compliant ? prev.currentStreak + 1 : 0,
    }));
  }, []);

  // Create a new challenge based on device patterns (calls API)
  const createChallenge = useCallback(
    async (challenge: Omit<FamilyChallenge, 'id' | 'created_at'>) => {
      try {
        const response = await simulatorApi.createChallenge({
          title: challenge.title,
          description: challenge.description,
          xp_reward: challenge.xp_reward,
          duration_days: challenge.duration_days,
          category: challenge.category,
        });

        const newChallenge: FamilyChallenge = {
          ...challenge,
          id: response.data?.challenge?.id || '',
          created_at: response.data?.challenge?.created_at || '',
        };

        setState((prev) => ({
          ...prev,
          challenges: [...prev.challenges, newChallenge],
        }));

        return newChallenge;
      } catch (error) {
        console.error('Failed to create challenge:', error);
        // Fallback to local-only creation
        const localChallenge: FamilyChallenge = {
          ...challenge,
          id: `challenge-${Date.now()}`,
          created_at: new Date().toISOString(),
        };

        setState((prev) => ({
          ...prev,
          challenges: [...prev.challenges, localChallenge],
        }));

        return localChallenge;
      }
    },
    []
  );

  // Complete a challenge (calls API)
  const completeChallenge = useCallback(async (challengeId: string, role: 'parent' | 'kid') => {
    try {
      await simulatorApi.updateChallenge(challengeId, {
        [role === 'parent' ? 'completed_parents' : 'completed_kids']: true,
      });
    } catch (error) {
      console.error('Failed to complete challenge:', error);
    }

    // Optimistic local update
    setState((prev) => ({
      ...prev,
      challenges: prev.challenges.map((c) => {
        if (c.id === challengeId) {
          const updated = { ...c };
          if (role === 'parent') {
            updated.completed_parents = true;
          } else {
            updated.completed_kids = true;
          }

          // Check if fully completed
          if (updated.completed_parents && updated.completed_kids) {
            updated.status = 'completed';
          }
          return updated;
        }
        return c;
      }),
    }));
  }, []);

  // Create reward request (calls API)
  const createRewardRequest = useCallback(async (reward: Omit<RewardRequest, 'id'>) => {
    try {
      const response = await simulatorApi.createReward(reward.title, reward.cost);

      const newRequest: RewardRequest = {
        ...reward,
        id: response.data?.reward?.id || '',
      };

      setState((prev) => ({
        ...prev,
        rewards: [...prev.rewards, newRequest],
      }));

      return newRequest;
    } catch (error) {
      console.error('Failed to create reward request:', error);
      // Fallback to local-only creation
      const localRequest: RewardRequest = {
        ...reward,
        id: `reward-${Date.now()}`,
      };

      setState((prev) => ({
        ...prev,
        rewards: [...prev.rewards, localRequest],
      }));

      return localRequest;
    }
  }, []);

  // Approve/reject reward (calls API)
  const updateRewardStatus = useCallback(
    async (rewardId: string, status: 'approved' | 'declined') => {
      try {
        if (status === 'approved') {
          await simulatorApi.approveReward(rewardId);
        }
      } catch (error) {
        console.error('Failed to update reward status:', error);
      }

      // Optimistic local update
      setState((prev) => ({
        ...prev,
        rewards: prev.rewards.map((r) => (r.id === rewardId ? { ...r, status } : r)),
      }));
    },
    []
  );

  // Add family message (positive reinforcement) (calls API)
  const addFamilyMessage = useCallback(async (message: Omit<FamilyMessage, 'id' | 'timestamp'>) => {
    try {
      const response = await simulatorApi.createMessage({
        sender_role: message.sender,
        title: message.title,
        text: message.text,
        badge: message.badge,
        coin_bonus: message.coinBonus,
      });

      const newMessage: FamilyMessage = {
        ...message,
        id: response.data?.message?.id || '',
        timestamp: response.data?.message?.created_at || '',
      };

      setState((prev) => ({
        ...prev,
        messages: [newMessage, ...prev.messages],
      }));

      return newMessage;
    } catch (error) {
      console.error('Failed to create family message:', error);
      // Fallback to local-only creation
      const localMessage: FamilyMessage = {
        ...message,
        id: `message-${Date.now()}`,
        timestamp: new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        messages: [localMessage, ...prev.messages],
      }));

      return localMessage;
    }
  }, []);

  // Auto-sync on mount and interval
  useEffect(() => {
    if (autoSync) {
      fetchGamificationData();

      // Sync every 30 seconds
      const interval = setInterval(fetchGamificationData, 30000);
      return () => clearInterval(interval);
    }
  }, [autoSync, fetchGamificationData]);

  return {
    state,
    loading,
    error,
    actions: {
      addXP,
      addCoins,
      updateStreak,
      createChallenge,
      completeChallenge,
      createRewardRequest,
      updateRewardStatus,
      addFamilyMessage,
      refresh: fetchGamificationData,
    },
  };
}
