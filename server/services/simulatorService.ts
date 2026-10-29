/**
 * ByeBut Backend - Simulator Service
 *
 * Business logic for the ProductSimulator.
 * Handles challenges, habits, rewards, messages, quests, medals, and family state.
 * Replaces localStorage with Supabase persistence.
 */

import { supabaseAdmin } from './supabaseClient.js';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface FamilyChallenge {
  id: string;
  title: string;
  description: string;
  xp_reward: number;
  duration_days: number;
  category: 'almuerzos' | 'pantallas' | 'sueno' | 'movimiento' | 'lectura';
  is_custom: boolean;
  completed_parents: boolean;
  completed_kids: boolean;
  status: 'active' | 'completed' | 'pending';
  created_at: string;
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
  created_at: string;
}

export interface XpTransaction {
  id: string;
  transaction_type: string;
  amount: number;
  balance_after: number;
  description: string;
  reference_type: string;
  created_at: string;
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

export interface WeekendQuest {
  id: string;
  title: string;
  emoji: string;
  description: string;
  xp_reward: number;
  coins_reward: number;
  status: 'inactive' | 'active' | 'completed';
  tasks: QuestTask[];
  created_at: string;
}

export interface QuestTask {
  id: string;
  text: string;
  done: boolean;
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

export interface FamilyMember {
  id: string;
  name: string;
  relation: string;
  role: 'padre' | 'hijo' | 'escuela';
  avatar: string;
  avatar_label: string | null;
}

export interface FamilyState {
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

// ─── Default Data ───────────────────────────────────────────────────────────

const DEFAULT_CHALLENGES: Omit<FamilyChallenge, 'id' | 'created_at'>[] = [
  {
    title: 'Almuerzo en Sagrado',
    description:
      'Cero pantallas en la mesa durante la comida familiar. Toda la familia debe comprometerse.',
    xp_reward: 250,
    duration_days: 7,
    category: 'almuerzos',
    is_custom: false,
    completed_parents: false,
    completed_kids: false,
    status: 'active',
  },
  {
    title: 'Lectores del Mañana',
    description:
      'Cambiar 30 minutos de TikTok/YouTube por 30 minutos de lectura analógica antes de dormir.',
    xp_reward: 300,
    duration_days: 5,
    category: 'lectura',
    is_custom: false,
    completed_parents: false,
    completed_kids: false,
    status: 'active',
  },
  {
    title: 'Caminata Deportiva Colectiva',
    description:
      'Salir al parque sin celulares por 45 minutos a caminar o jugar fútbol en familia.',
    xp_reward: 400,
    duration_days: 3,
    category: 'movimiento',
    is_custom: false,
    completed_parents: false,
    completed_kids: false,
    status: 'pending',
  },
];

const DEFAULT_HABITS: Omit<KidHabit, 'id' | 'last_claimed_at'>[] = [
  { name: 'Leer 15 páginas de un libro', category: 'Lectura', xp: 30, claimed_today: false },
  {
    name: 'Limpiar y ordenar mi cuarto',
    category: 'Responsabilidad',
    xp: 40,
    claimed_today: false,
  },
  { name: 'Hacer 30 minutos de ejercicio físico', category: 'Salud', xp: 50, claimed_today: false },
  {
    name: 'Pasear a la mascota sin el teléfono',
    category: 'Naturaleza',
    xp: 35,
    claimed_today: false,
  },
  {
    name: 'Terminar la tarea escolar antes de cenar',
    category: 'Estudio',
    xp: 45,
    claimed_today: false,
  },
];

const DEFAULT_MEDALS: Omit<MedalOfHonor, 'id'>[] = [
  {
    title: 'Cena de Conexión 🍽️',
    description: 'Lograr que toda la familia cene 5 veces sin pantallas en la mesa.',
    emoji: '🍲',
    current: 4,
    target: 5,
    unlocked: false,
    claimed: false,
    reward_coins: 50,
    reward_xp: 150,
  },
  {
    title: 'Colaborador Estrella ⭐',
    description: 'Registrar hábitos saludables offline en el simulador 3 veces.',
    emoji: '🌟',
    current: 2,
    target: 3,
    unlocked: false,
    claimed: false,
    reward_coins: 30,
    reward_xp: 100,
  },
  {
    title: 'Héroe del Hangar 🌙',
    description: 'Respetar el Toque de Queda Digital antes de dormir 2 veces.',
    emoji: '🌌',
    current: 1,
    target: 2,
    unlocked: false,
    claimed: false,
    reward_coins: 40,
    reward_xp: 120,
  },
  {
    title: 'Erudito Escolar 📚',
    description: 'Completar 3 bloques de concentración profunda en el aula.',
    emoji: '🎓',
    current: 2,
    target: 3,
    unlocked: false,
    claimed: false,
    reward_coins: 60,
    reward_xp: 200,
  },
];

const DEFAULT_MEMBERS: Omit<FamilyMember, 'id'>[] = [
  { name: 'Elena', relation: 'Mamá', role: 'padre', avatar: '👩‍💼', avatar_label: 'Mamá Líder' },
  { name: 'Carlos', relation: 'Papá', role: 'padre', avatar: '👨‍💻', avatar_label: 'Papá Tecno' },
  { name: 'Mateo', relation: 'Hijo', role: 'hijo', avatar: '🐱', avatar_label: 'Gato Futbolista' },
  {
    name: 'Prof. Andrés',
    relation: 'Docente',
    role: 'escuela',
    avatar: '👨‍🏫',
    avatar_label: 'Maestro Guía',
  },
];

// ─── Helper: Add XP and Coins ──────────────────────────────────────────────

async function addXpAndCoins(
  userId: string,
  xp: number,
  coins: number,
  referenceType: string,
  referenceId: string,
  description: string
): Promise<void> {
  // Get current state
  const { data: state } = await supabaseAdmin
    .from('family_state')
    .select('family_xp, kid_coins')
    .eq('user_id', userId)
    .single();

  if (!state) return;

  const newXp = state.family_xp + xp;
  const newCoins = state.kid_coins + coins;

  // Update state
  await supabaseAdmin
    .from('family_state')
    .update({ family_xp: newXp, kid_coins: newCoins })
    .eq('user_id', userId);

  // Record transaction
  if (xp > 0) {
    await supabaseAdmin.from('xp_transactions').insert({
      user_id: userId,
      transaction_type: 'xp_earned',
      amount: xp,
      balance_after: newXp,
      description,
      reference_type: referenceType,
      reference_id: referenceId,
    });
  }

  if (coins > 0) {
    await supabaseAdmin.from('xp_transactions').insert({
      user_id: userId,
      transaction_type: 'coins_earned',
      amount: coins,
      balance_after: newCoins,
      description,
      reference_type: referenceType,
      reference_id: referenceId,
    });
  }
}

// ─── Service Functions ──────────────────────────────────────────────────────

/**
 * Initialize simulator data for a new user
 */
export async function initializeSimulatorData(userId: string): Promise<void> {
  // Check if already initialized
  const { data: existingState } = await supabaseAdmin
    .from('family_state')
    .select('id')
    .eq('user_id', userId)
    .single();

  if (existingState) return; // Already initialized

  // Create family state
  await supabaseAdmin.from('family_state').insert({
    user_id: userId,
    family_xp: 450,
    kid_coins: 120,
    synchrony_history: JSON.stringify([65, 72, 68, 78, 82, 75, 88]),
  });

  // Create default challenges
  const challengesWithUser = DEFAULT_CHALLENGES.map((c) => ({ ...c, user_id: userId }));
  await supabaseAdmin.from('family_challenges').insert(challengesWithUser);

  // Create default habits
  const habitsWithUser = DEFAULT_HABITS.map((h) => ({ ...h, user_id: userId }));
  await supabaseAdmin.from('kid_habits').insert(habitsWithUser);

  // Create default medals
  const medalsWithUser = DEFAULT_MEDALS.map((m) => ({ ...m, user_id: userId }));
  await supabaseAdmin.from('medals_of_honor').insert(medalsWithUser);

  // Create default family members
  const membersWithUser = DEFAULT_MEMBERS.map((m) => ({ ...m, user_id: userId }));
  await supabaseAdmin.from('family_members').insert(membersWithUser);
}

// ─── Challenges ─────────────────────────────────────────────────────────────

export async function getChallenges(userId: string): Promise<FamilyChallenge[]> {
  const { data, error } = await supabaseAdmin
    .from('family_challenges')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createChallenge(
  userId: string,
  challenge: {
    title: string;
    description?: string;
    xp_reward?: number;
    duration_days?: number;
    category?: string;
  }
): Promise<FamilyChallenge> {
  const { data, error } = await supabaseAdmin
    .from('family_challenges')
    .insert({
      user_id: userId,
      title: challenge.title,
      description: challenge.description || '',
      xp_reward: challenge.xp_reward || 150,
      duration_days: challenge.duration_days || 5,
      category: challenge.category || 'pantallas',
      is_custom: true,
      status: 'active',
      completed_parents: false,
      completed_kids: false,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateChallenge(
  userId: string,
  challengeId: string,
  updates: Partial<FamilyChallenge>
): Promise<FamilyChallenge> {
  const { data, error } = await supabaseAdmin
    .from('family_challenges')
    .update(updates)
    .eq('id', challengeId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteChallenge(userId: string, challengeId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('family_challenges')
    .delete()
    .eq('id', challengeId)
    .eq('user_id', userId);

  if (error) throw error;
}

// ─── Habits ─────────────────────────────────────────────────────────────────

export async function getHabits(userId: string): Promise<KidHabit[]> {
  const { data, error } = await supabaseAdmin
    .from('kid_habits')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function claimHabit(userId: string, habitId: string): Promise<KidHabit> {
  const { data: habit, error: fetchError } = await supabaseAdmin
    .from('kid_habits')
    .select('*')
    .eq('id', habitId)
    .eq('user_id', userId)
    .single();

  if (fetchError || !habit) throw new Error('Habit not found');
  if (habit.claimed_today) throw new Error('Habit already claimed today');

  const { data, error } = await supabaseAdmin
    .from('kid_habits')
    .update({
      claimed_today: true,
      last_claimed_at: new Date().toISOString(),
    })
    .eq('id', habitId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;

  // Add XP and coins
  const coinsEarned = Math.floor(habit.xp / 2);
  await addXpAndCoins(
    userId,
    habit.xp,
    coinsEarned,
    'habit',
    habitId,
    `Hábito completado: ${habit.name}`
  );

  return data;
}

export async function resetHabits(userId: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('kid_habits')
    .update({ claimed_today: false, last_claimed_at: null })
    .eq('user_id', userId);

  if (error) throw error;
}

// ─── Rewards ────────────────────────────────────────────────────────────────

export async function getRewardRequests(userId: string): Promise<RewardRequest[]> {
  const { data, error } = await supabaseAdmin
    .from('reward_requests')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createRewardRequest(
  userId: string,
  title: string,
  cost: number
): Promise<RewardRequest> {
  // Check if user has enough coins
  const state = await getFamilyState(userId);
  if (state.kid_coins < cost) {
    throw new Error('INSUFFICIENT_COINS');
  }

  // Deduct coins
  await supabaseAdmin
    .from('family_state')
    .update({ kid_coins: state.kid_coins - cost })
    .eq('user_id', userId);

  // Create transaction record
  await supabaseAdmin.from('xp_transactions').insert({
    user_id: userId,
    transaction_type: 'coins_spent',
    amount: -cost,
    balance_after: state.kid_coins - cost,
    description: `Recompensa solicitada: ${title}`,
    reference_type: 'reward',
  });

  // Create reward request
  const { data, error } = await supabaseAdmin
    .from('reward_requests')
    .insert({
      user_id: userId,
      title,
      cost,
      status: 'pending',
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function approveReward(userId: string, rewardId: string): Promise<RewardRequest> {
  const { data, error } = await supabaseAdmin
    .from('reward_requests')
    .update({ status: 'approved' })
    .eq('id', rewardId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

// ─── Messages ───────────────────────────────────────────────────────────────

export async function getMessages(userId: string): Promise<FamilyMessage[]> {
  const { data, error } = await supabaseAdmin
    .from('family_messages')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createMessage(
  userId: string,
  message: {
    sender_role: 'padre' | 'hijo';
    title: string;
    text: string;
    badge?: string;
    coin_bonus?: number;
  }
): Promise<FamilyMessage> {
  const { data, error } = await supabaseAdmin
    .from('family_messages')
    .insert({
      user_id: userId,
      sender_role: message.sender_role,
      title: message.title,
      text: message.text,
      badge: message.badge || null,
      coin_bonus: message.coin_bonus || 0,
      claimed: false,
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function claimMessageCoins(userId: string, messageId: string): Promise<FamilyMessage> {
  const { data: msg, error: fetchError } = await supabaseAdmin
    .from('family_messages')
    .select('*')
    .eq('id', messageId)
    .eq('user_id', userId)
    .single();

  if (fetchError || !msg) throw new Error('Message not found');
  if (msg.claimed) throw new Error('Message already claimed');

  // Mark as claimed
  const { data, error } = await supabaseAdmin
    .from('family_messages')
    .update({ claimed: true })
    .eq('id', messageId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;

  // Add coins
  if (msg.coin_bonus > 0) {
    await addXpAndCoins(
      userId,
      0,
      msg.coin_bonus,
      'message',
      messageId,
      `Monedas de mensaje: ${msg.title}`
    );
  }

  return data;
}

export async function replyToMessage(
  userId: string,
  messageId: string,
  reply: string
): Promise<FamilyMessage> {
  const { data, error } = await supabaseAdmin
    .from('family_messages')
    .update({ reply })
    .eq('id', messageId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

// ─── Quests ─────────────────────────────────────────────────────────────────

export async function getQuests(userId: string): Promise<WeekendQuest[]> {
  const { data, error } = await supabaseAdmin
    .from('weekend_quests')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data || []).map((q) => ({
    ...q,
    tasks: typeof q.tasks === 'string' ? JSON.parse(q.tasks) : q.tasks || [],
  }));
}

export async function updateQuest(
  userId: string,
  questId: string,
  updates: Partial<WeekendQuest>
): Promise<WeekendQuest> {
  const dbUpdates: Record<string, any> = {};
  if (updates.status) dbUpdates.status = updates.status;
  if (updates.tasks) dbUpdates.tasks = JSON.stringify(updates.tasks);

  const { data, error } = await supabaseAdmin
    .from('weekend_quests')
    .update(dbUpdates)
    .eq('id', questId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;
  return {
    ...data,
    tasks: typeof data.tasks === 'string' ? JSON.parse(data.tasks) : data.tasks || [],
  };
}

export async function completeQuest(
  userId: string,
  questId: string,
  xpReward: number,
  coinsReward: number
): Promise<WeekendQuest> {
  const quest = await updateQuest(userId, questId, { status: 'completed' });
  await addXpAndCoins(
    userId,
    xpReward,
    coinsReward,
    'quest',
    questId,
    `Misión completada: ${quest.title}`
  );
  return quest;
}

// ─── Medals ─────────────────────────────────────────────────────────────────

export async function getMedals(userId: string): Promise<MedalOfHonor[]> {
  const { data, error } = await supabaseAdmin
    .from('medals_of_honor')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function progressMedal(userId: string, medalId: string): Promise<MedalOfHonor> {
  const { data: medal, error: fetchError } = await supabaseAdmin
    .from('medals_of_honor')
    .select('*')
    .eq('id', medalId)
    .eq('user_id', userId)
    .single();

  if (fetchError || !medal) throw new Error('Medal not found');
  if (medal.claimed) throw new Error('Medal already claimed');

  const nextVal = Math.min(medal.target, medal.current + 1);
  const unlocked = nextVal === medal.target;

  const { data, error } = await supabaseAdmin
    .from('medals_of_honor')
    .update({ current: nextVal, unlocked })
    .eq('id', medalId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function claimMedal(userId: string, medalId: string): Promise<MedalOfHonor> {
  const { data: medal, error: fetchError } = await supabaseAdmin
    .from('medals_of_honor')
    .select('*')
    .eq('id', medalId)
    .eq('user_id', userId)
    .single();

  if (fetchError || !medal) throw new Error('Medal not found');
  if (!medal.unlocked) throw new Error('Medal not yet unlocked');
  if (medal.claimed) throw new Error('Medal already claimed');

  const { data, error } = await supabaseAdmin
    .from('medals_of_honor')
    .update({ claimed: true })
    .eq('id', medalId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;

  // Add rewards
  await addXpAndCoins(
    userId,
    medal.reward_xp,
    medal.reward_coins,
    'medal',
    medalId,
    `Medalla reclamada: ${medal.title}`
  );

  return data;
}

// ─── Family Members ─────────────────────────────────────────────────────────

export async function getFamilyMembers(userId: string): Promise<FamilyMember[]> {
  const { data, error } = await supabaseAdmin
    .from('family_members')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function updateFamilyMember(
  userId: string,
  memberId: string,
  updates: Partial<FamilyMember>
): Promise<FamilyMember> {
  const { data, error } = await supabaseAdmin
    .from('family_members')
    .update(updates)
    .eq('id', memberId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

// ─── Family State ───────────────────────────────────────────────────────────

export async function getFamilyState(userId: string): Promise<FamilyState> {
  const { data, error } = await supabaseAdmin
    .from('family_state')
    .select('*')
    .eq('user_id', userId)
    .single();

  if (error) {
    // Initialize if not exists
    await initializeSimulatorData(userId);
    const { data: newData, error: retryError } = await supabaseAdmin
      .from('family_state')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (retryError) throw retryError;
    return newData;
  }

  return {
    ...data,
    synchrony_history:
      typeof data.synchrony_history === 'string'
        ? JSON.parse(data.synchrony_history)
        : data.synchrony_history || [],
  };
}

export async function updateFamilyState(
  userId: string,
  updates: Partial<FamilyState>
): Promise<FamilyState> {
  const dbUpdates: Record<string, any> = { ...updates };
  if (updates.synchrony_history) {
    dbUpdates.synchrony_history = JSON.stringify(updates.synchrony_history);
  }

  const { data, error } = await supabaseAdmin
    .from('family_state')
    .update(dbUpdates)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) throw error;
  return {
    ...data,
    synchrony_history:
      typeof data.synchrony_history === 'string'
        ? JSON.parse(data.synchrony_history)
        : data.synchrony_history || [],
  };
}

// ─── Transactions ───────────────────────────────────────────────────────────

export async function getTransactions(
  userId: string,
  limit: number = 50
): Promise<XpTransaction[]> {
  const { data, error } = await supabaseAdmin
    .from('xp_transactions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data || [];
}
