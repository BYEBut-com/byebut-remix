/**
 * Gamification Types for FamilyDashboard
 * 
 * These types represent gamification elements powered by real device data
 * Part of the production gamification system (Plan P2 implementation)
 */

export interface FamilyMember {
  id: string;
  name: string;
  relation: string;
  role: 'padre' | 'hijo' | 'escuela';
  avatar: string; // emoji
  label?: string; // name of the avatar preset
}

export interface FamilyMessage {
  id: string;
  sender: 'padre' | 'hijo';
  title: string;
  text: string;
  badge: string;
  coinBonus: number;
  claimed: boolean;
  reply: string | null;
  timestamp: string;
}

export interface QuestTask {
  id: string;
  text: string;
  done: boolean;
}

export interface WeekendQuest {
  id: string;
  title: string;
  emoji: string;
  description: string;
  tasks: QuestTask[];
  xpReward: number;
  coinsReward: number;
  status: 'inactive' | 'active' | 'completed';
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

export interface MedalOfHonor {
  id: string;
  title: string;
  description: string;
  emoji: string;
  current: number;
  target: number;
  unlocked: boolean;
}

export interface GamificationState {
  totalXP: number;
  totalCoins: number;
  currentStreak: number;
  level: number;
  challenges: FamilyChallenge[];
  habits: KidHabit[];
  rewards: RewardRequest[];
  medals: MedalOfHonor[];
  messages: FamilyMessage[];
  quests: WeekendQuest[];
}