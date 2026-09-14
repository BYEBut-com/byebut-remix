// @ts-nocheck
/**
 * useSimulatorAPI Hook Tests
 */

import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useSimulatorApi } from './useSimulatorAPI';
import * as apiLib from '../../lib/api';

// Mock API
vi.mock('../../lib/api', () => ({
  simulatorApi: {
    initialize: vi.fn(),
    getState: vi.fn(),
    updateState: vi.fn(),
    getChallenges: vi.fn(),
    createChallenge: vi.fn(),
    updateChallenge: vi.fn(),
    deleteChallenge: vi.fn(),
    getHabits: vi.fn(),
    claimHabit: vi.fn(),
    resetHabits: vi.fn(),
    getRewards: vi.fn(),
    createReward: vi.fn(),
    updateReward: vi.fn(),
    deleteReward: vi.fn(),
    getMessages: vi.fn(),
    createMessage: vi.fn(),
    getQuests: vi.fn(),
    getMedals: vi.fn(),
    getMembers: vi.fn(),
  },
}));

describe('useSimulatorAPI', () => {
  const mockState = {
    family_xp: 1000,
    kid_coins: 500,
    synchrony_history: [10, 20, 30],
    weight_pactar: 0.25,
    weight_habits: 0.25,
    weight_school: 0.25,
    weight_sleep: 0.25,
    curfew_active: true,
    curfew_start: '21:30',
    curfew_end: '07:00',
    curfew_nudge_message: 'Time to sleep!',
    avatar_preset: 'preset1',
    school_teacher_certified: true,
    teacher_approval_pending: false,
    focus_completed_count: 5,
    school_tokens: 100,
  };

  const mockChallenge = {
    id: '1',
    title: 'Test Challenge',
    description: 'Test description',
    xp_reward: 100,
    duration_days: 7,
    category: 'pantallas' as const,
    completed_parents: false,
    completed_kids: false,
    status: 'active' as const,
  };

  const mockHabit = {
    id: '1',
    name: 'Reading',
    category: 'education',
    xp: 50,
    claimed_today: false,
    last_claimed_at: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('initialization', () => {
    it('should initialize with default state', async () => {
      vi.mocked(apiLib.simulatorApi.initialize).mockResolvedValue(undefined);
      vi.mocked(apiLib.simulatorApi.getState).mockResolvedValue({
        data: { state: mockState },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getChallenges).mockResolvedValue({
        data: { challenges: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getHabits).mockResolvedValue({
        data: { habits: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getRewards).mockResolvedValue({
        data: { rewards: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMessages).mockResolvedValue({
        data: { messages: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getQuests).mockResolvedValue({
        data: { quests: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMedals).mockResolvedValue({
        data: { medals: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMembers).mockResolvedValue({
        data: { members: [] },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSimulatorApi());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.state.family_xp).toBe(1000);
      expect(result.current.state.kid_coins).toBe(500);
      expect(result.current.initialized).toBe(true);
    });

    it('should load state from backend', async () => {
      vi.mocked(apiLib.simulatorApi.initialize).mockResolvedValue(undefined);
      vi.mocked(apiLib.simulatorApi.getState).mockResolvedValue({
        data: { state: mockState },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getChallenges).mockResolvedValue({
        data: { challenges: [mockChallenge] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getHabits).mockResolvedValue({
        data: { habits: [mockHabit] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getRewards).mockResolvedValue({
        data: { rewards: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMessages).mockResolvedValue({
        data: { messages: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getQuests).mockResolvedValue({
        data: { quests: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMedals).mockResolvedValue({
        data: { medals: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMembers).mockResolvedValue({
        data: { members: [] },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSimulatorApi());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.challenges).toEqual([mockChallenge]);
      expect(result.current.habits).toEqual([mockHabit]);
    });
  });

  describe('state management', () => {
    it('should add XP', async () => {
      vi.mocked(apiLib.simulatorApi.initialize).mockResolvedValue(undefined);
      vi.mocked(apiLib.simulatorApi.getState).mockResolvedValue({
        data: { state: mockState },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.updateState).mockResolvedValue({
        data: { success: true },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getChallenges).mockResolvedValue({
        data: { challenges: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getHabits).mockResolvedValue({
        data: { habits: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getRewards).mockResolvedValue({
        data: { rewards: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMessages).mockResolvedValue({
        data: { messages: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getQuests).mockResolvedValue({
        data: { quests: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMedals).mockResolvedValue({
        data: { medals: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMembers).mockResolvedValue({
        data: { members: [] },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSimulatorApi());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      act(() => {
        result.current.addXp(100);
      });

      expect(result.current.state.family_xp).toBe(1100);
      expect(apiLib.simulatorApi.updateState).toHaveBeenCalledWith({ family_xp: 1100 });
    });

    it('should add coins', async () => {
      vi.mocked(apiLib.simulatorApi.initialize).mockResolvedValue(undefined);
      vi.mocked(apiLib.simulatorApi.getState).mockResolvedValue({
        data: { state: mockState },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.updateState).mockResolvedValue({
        data: { success: true },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getChallenges).mockResolvedValue({
        data: { challenges: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getHabits).mockResolvedValue({
        data: { habits: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getRewards).mockResolvedValue({
        data: { rewards: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMessages).mockResolvedValue({
        data: { messages: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getQuests).mockResolvedValue({
        data: { quests: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMedals).mockResolvedValue({
        data: { medals: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMembers).mockResolvedValue({
        data: { members: [] },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSimulatorApi());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      act(() => {
        result.current.addCoins(50);
      });

      expect(result.current.state.kid_coins).toBe(550);
      expect(apiLib.simulatorApi.updateState).toHaveBeenCalledWith({ kid_coins: 550 });
    });

    it('should update state', async () => {
      vi.mocked(apiLib.simulatorApi.initialize).mockResolvedValue(undefined);
      vi.mocked(apiLib.simulatorApi.getState).mockResolvedValue({
        data: { state: mockState },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.updateState).mockResolvedValue({
        data: { success: true },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getChallenges).mockResolvedValue({
        data: { challenges: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getHabits).mockResolvedValue({
        data: { habits: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getRewards).mockResolvedValue({
        data: { rewards: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMessages).mockResolvedValue({
        data: { messages: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getQuests).mockResolvedValue({
        data: { quests: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMedals).mockResolvedValue({
        data: { medals: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMembers).mockResolvedValue({
        data: { members: [] },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSimulatorApi());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      act(() => {
        result.current.updateState({ curfew_active: false });
      });

      expect(result.current.state.curfew_active).toBe(false);
      expect(apiLib.simulatorApi.updateState).toHaveBeenCalledWith({ curfew_active: false });
    });
  });

  describe('challenge management', () => {
    it('should create challenge', async () => {
      vi.mocked(apiLib.simulatorApi.initialize).mockResolvedValue(undefined);
      vi.mocked(apiLib.simulatorApi.getState).mockResolvedValue({
        data: { state: mockState },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.createChallenge).mockResolvedValue({
        data: { challenge: mockChallenge },
        error: null,
        status: 201,
      });
      vi.mocked(apiLib.simulatorApi.getChallenges).mockResolvedValue({
        data: { challenges: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getHabits).mockResolvedValue({
        data: { habits: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getRewards).mockResolvedValue({
        data: { rewards: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMessages).mockResolvedValue({
        data: { messages: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getQuests).mockResolvedValue({
        data: { quests: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMedals).mockResolvedValue({
        data: { medals: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMembers).mockResolvedValue({
        data: { members: [] },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSimulatorApi());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const challenge = await result.current.createChallenge({
          title: 'Test Challenge',
          description: 'Test description',
        });
        
        expect(challenge).toEqual(mockChallenge);
      });

      await waitFor(() => {
        expect(result.current.challenges).toContain(mockChallenge);
      });
    });
  });

  describe('habit management', () => {
    it('should claim habit', async () => {
      vi.mocked(apiLib.simulatorApi.initialize).mockResolvedValue(undefined);
      vi.mocked(apiLib.simulatorApi.getState).mockResolvedValue({
        data: { state: mockState },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.claimHabit).mockResolvedValue({
        data: { habit: mockHabit },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getChallenges).mockResolvedValue({
        data: { challenges: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getHabits).mockResolvedValue({
        data: { habits: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getRewards).mockResolvedValue({
        data: { rewards: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMessages).mockResolvedValue({
        data: { messages: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getQuests).mockResolvedValue({
        data: { quests: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMedals).mockResolvedValue({
        data: { medals: [] },
        error: null,
        status: 200,
      });
      vi.mocked(apiLib.simulatorApi.getMembers).mockResolvedValue({
        data: { members: [] },
        error: null,
        status: 200,
      });

      const { result } = renderHook(() => useSimulatorApi());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      await act(async () => {
        const habit = await result.current.claimHabit('habit-1');
        expect(habit).toEqual(mockHabit);
      });
    });
  });
});