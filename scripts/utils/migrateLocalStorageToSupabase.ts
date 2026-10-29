/**
 * ByeBut Remix - LocalStorage to Supabase Migration Script
 *
 * Migrates existing localStorage data to Supabase backend.
 * Run this script in the browser console or as a standalone migration tool.
 */

interface LocalStorageData {
  byebut_latam_familyXP?: string;
  byebut_latam_kidCoins?: string;
  byebut_latam_challenges?: string;
  byebut_latam_habits?: string;
  byebut_latam_medals?: string;
  byebut_latam_familyMembers?: string;
  byebut_latam_messages?: string;
  byebut_latam_quests?: string;
  byebut_latam_rewardRequests?: string;
  byebut_latam_weightPactar?: string;
  byebut_latam_weightHabits?: string;
  byebut_latam_weightSchool?: string;
  byebut_latam_weightSleep?: string;
  byebut_latam_synchronyHistory?: string;
  byebut_latam_completedChallenges?: string;
  byebut_latam_curfewActive?: string;
  byebut_latam_schoolTeacherCertified?: string;
  byebut_latam_simulationActions?: string;
}

/**
 * Extract all ByeBut localStorage data
 */
function extractLocalStorageData(): LocalStorageData {
  const keys = Object.keys(localStorage).filter((key) => key.startsWith('byebut_latam_'));
  const data: LocalStorageData = {};

  keys.forEach((key) => {
    data[key as keyof LocalStorageData] = localStorage.getItem(key) || undefined;
  });

  return data;
}

/**
 * Convert localStorage format to backend format (camelCase to snake_case)
 */
function convertToBackendFormat(localStorageData: LocalStorageData) {
  const backendData: any = {
    family_state: {},
    challenges: [],
    habits: [],
    medals: [],
    members: [],
    messages: [],
    quests: [],
    rewards: [],
  };

  // Family State
  if (localStorageData.byebut_latam_familyXP) {
    backendData.family_state.family_xp = parseInt(localStorageData.byebut_latam_familyXP, 10);
  }
  if (localStorageData.byebut_latam_kidCoins) {
    backendData.family_state.kid_coins = parseInt(localStorageData.byebut_latam_kidCoins, 10);
  }
  if (localStorageData.byebut_latam_curfewActive) {
    backendData.family_state.curfew_active = localStorageData.byebut_latam_curfewActive === 'true';
  }
  if (localStorageData.byebut_latam_weightPactar) {
    backendData.family_state.weight_pactar = parseInt(
      localStorageData.byebut_latam_weightPactar,
      10
    );
  }
  if (localStorageData.byebut_latam_weightHabits) {
    backendData.family_state.weight_habits = parseInt(
      localStorageData.byebut_latam_weightHabits,
      10
    );
  }
  if (localStorageData.byebut_latam_weightSchool) {
    backendData.family_state.weight_school = parseInt(
      localStorageData.byebut_latam_weightSchool,
      10
    );
  }
  if (localStorageData.byebut_latam_weightSleep) {
    backendData.family_state.weight_sleep = parseInt(localStorageData.byebut_latam_weightSleep, 10);
  }
  if (localStorageData.byebut_latam_synchronyHistory) {
    backendData.family_state.synchrony_history = JSON.parse(
      localStorageData.byebut_latam_synchronyHistory
    );
  }
  if (localStorageData.byebut_latam_schoolTeacherCertified) {
    backendData.family_state.school_teacher_certified =
      localStorageData.byebut_latam_schoolTeacherCertified === 'true';
  }

  // Challenges
  if (localStorageData.byebut_latam_challenges) {
    const challenges = JSON.parse(localStorageData.byebut_latam_challenges);
    backendData.challenges = challenges.map((c: any) => ({
      title: c.title,
      description: c.description,
      xp_reward: c.xpReward || c.xp_reward || 150,
      duration_days: c.durationDays || c.duration_days || 5,
      category: c.category || 'pantallas',
      is_custom: c.isCustom || c.is_custom || false,
      status: c.status || 'active',
      completed_parents: c.completedParents || c.completed_parents || false,
      completed_kids: c.completedKids || c.completed_kids || false,
    }));
  }

  // Habits
  if (localStorageData.byebut_latam_habits) {
    const habits = JSON.parse(localStorageData.byebut_latam_habits);
    backendData.habits = habits.map((h: any) => ({
      name: h.name,
      category: h.category,
      xp: h.xp,
      claimed_today: h.claimedToday || h.claimed_today || false,
    }));
  }

  // Medals
  if (localStorageData.byebut_latam_medals) {
    const medals = JSON.parse(localStorageData.byebut_latam_medals);
    backendData.medals = medals.map((m: any) => ({
      title: m.title,
      description: m.description,
      emoji: m.emoji,
      current: m.current,
      target: m.target,
      unlocked: m.unlocked,
      claimed: m.claimed,
      reward_coins: m.rewardCoins || m.reward_coins || 0,
      reward_xp: m.rewardXp || m.reward_xp || 0,
    }));
  }

  // Family Members
  if (localStorageData.byebut_latam_familyMembers) {
    const members = JSON.parse(localStorageData.byebut_latam_familyMembers);
    backendData.members = members.map((m: any) => ({
      name: m.name,
      relation: m.relation,
      role: m.role,
      avatar: m.avatar,
      avatar_label: m.label || m.avatar_label,
    }));
  }

  // Messages
  if (localStorageData.byebut_latam_messages) {
    const messages = JSON.parse(localStorageData.byebut_latam_messages);
    backendData.messages = messages.map((m: any) => ({
      sender_role: m.sender || m.sender_role || 'padre',
      title: m.title,
      text: m.text,
      badge: m.badge,
      coin_bonus: m.coinBonus || m.coin_bonus || 0,
      claimed: m.claimed,
      reply: m.reply,
    }));
  }

  // Quests
  if (localStorageData.byebut_latam_quests) {
    const quests = JSON.parse(localStorageData.byebut_latam_quests);
    backendData.quests = quests.map((q: any) => ({
      title: q.title,
      emoji: q.emoji,
      description: q.description,
      xp_reward: q.xpReward || q.xp_reward || 0,
      coins_reward: q.coinsReward || q.coins_reward || 0,
      status: q.status || 'inactive',
      tasks: q.tasks || [],
    }));
  }

  // Rewards
  if (localStorageData.byebut_latam_rewardRequests) {
    const rewards = JSON.parse(localStorageData.byebut_latam_rewardRequests);
    backendData.rewards = rewards.map((r: any) => ({
      title: r.title,
      cost: r.cost,
      status: r.status || 'pending',
    }));
  }

  return backendData;
}

/**
 * Send migrated data to backend API
 */
async function migrateToBackend(backendData: any): Promise<{ success: boolean; errors: string[] }> {
  const errors: string[] = [];
  const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001';

  try {
    // Get auth token
    const token =
      localStorage.getItem('sb-access-token') || localStorage.getItem('supabase-auth-token');
    if (!token) {
      throw new Error('No auth token found. Please login first.');
    }

    const headers = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${JSON.parse(token).access_token || token}`,
    };

    // Initialize simulator if not already done
    const initResponse = await fetch(`${API_BASE}/api/simulator/state/initialize`, {
      method: 'POST',
      headers,
    });

    if (!initResponse.ok && initResponse.status !== 409) {
      // 409 = already initialized
      errors.push(`Failed to initialize simulator: ${initResponse.statusText}`);
    }

    // Update family state
    if (Object.keys(backendData.family_state).length > 0) {
      const stateResponse = await fetch(`${API_BASE}/api/simulator/state`, {
        method: 'PUT',
        headers,
        body: JSON.stringify(backendData.family_state),
      });

      if (!stateResponse.ok) {
        errors.push(`Failed to update family state: ${stateResponse.statusText}`);
      }
    }

    // Migrate challenges
    for (const challenge of backendData.challenges) {
      try {
        const response = await fetch(`${API_BASE}/api/simulator/challenges`, {
          method: 'POST',
          headers,
          body: JSON.stringify(challenge),
        });
        if (!response.ok) {
          errors.push(`Failed to migrate challenge "${challenge.title}": ${response.statusText}`);
        }
      } catch (e) {
        errors.push(`Error migrating challenge "${challenge.title}": ${e}`);
      }
    }

    // Migrate habits
    for (const habit of backendData.habits) {
      try {
        const response = await fetch(`${API_BASE}/api/simulator/habits`, {
          method: 'POST',
          headers,
          body: JSON.stringify(habit),
        });
        if (!response.ok) {
          errors.push(`Failed to migrate habit "${habit.name}": ${response.statusText}`);
        }
      } catch (e) {
        errors.push(`Error migrating habit "${habit.name}": ${e}`);
      }
    }

    // Migrate medals
    for (const medal of backendData.medals) {
      try {
        const response = await fetch(`${API_BASE}/api/simulator/medals`, {
          method: 'POST',
          headers,
          body: JSON.stringify(medal),
        });
        if (!response.ok) {
          errors.push(`Failed to migrate medal "${medal.title}": ${response.statusText}`);
        }
      } catch (e) {
        errors.push(`Error migrating medal "${medal.title}": ${e}`);
      }
    }

    // Migrate family members
    for (const member of backendData.members) {
      try {
        const response = await fetch(`${API_BASE}/api/simulator/members`, {
          method: 'POST',
          headers,
          body: JSON.stringify(member),
        });
        if (!response.ok) {
          errors.push(`Failed to migrate member "${member.name}": ${response.statusText}`);
        }
      } catch (e) {
        errors.push(`Error migrating member "${member.name}": ${e}`);
      }
    }

    // Migrate messages
    for (const message of backendData.messages) {
      try {
        const response = await fetch(`${API_BASE}/api/simulator/messages`, {
          method: 'POST',
          headers,
          body: JSON.stringify(message),
        });
        if (!response.ok) {
          errors.push(`Failed to migrate message "${message.title}": ${response.statusText}`);
        }
      } catch (e) {
        errors.push(`Error migrating message "${message.title}": ${e}`);
      }
    }

    // Migrate quests
    for (const quest of backendData.quests) {
      try {
        const response = await fetch(`${API_BASE}/api/simulator/quests`, {
          method: 'POST',
          headers,
          body: JSON.stringify(quest),
        });
        if (!response.ok) {
          errors.push(`Failed to migrate quest "${quest.title}": ${response.statusText}`);
        }
      } catch (e) {
        errors.push(`Error migrating quest "${quest.title}": ${e}`);
      }
    }

    // Migrate rewards
    for (const reward of backendData.rewards) {
      try {
        const response = await fetch(`${API_BASE}/api/simulator/rewards`, {
          method: 'POST',
          headers,
          body: JSON.stringify(reward),
        });
        if (!response.ok) {
          errors.push(`Failed to migrate reward "${reward.title}": ${response.statusText}`);
        }
      } catch (e) {
        errors.push(`Error migrating reward "${reward.title}": ${e}`);
      }
    }
  } catch (e) {
    errors.push(`Migration failed: ${e}`);
  }

  return {
    success: errors.length === 0,
    errors,
  };
}

/**
 * Main migration function - run in browser console
 */
export async function runMigration() {
  console.log('🚀 Starting localStorage to Supabase migration...');

  try {
    // Extract data
    const localStorageData = extractLocalStorageData();
    console.log('📦 Extracted localStorage data:', localStorageData);

    // Convert to backend format
    const backendData = convertToBackendFormat(localStorageData);
    console.log('🔄 Converted to backend format:', backendData);

    // Migrate to backend
    const result = await migrateToBackend(backendData);

    if (result.success) {
      console.log('✅ Migration completed successfully!');
      console.log('💡 You can now clear localStorage if desired');
    } else {
      console.error('❌ Migration completed with errors:', result.errors);
    }

    return result;
  } catch (e) {
    console.error('💥 Migration failed:', e);
    return { success: false, errors: [String(e)] };
  }
}

// Auto-run if in browser console
if (typeof window !== 'undefined') {
  (window as any).migrateLocalStorageToSupabase = runMigration;
  console.log('💡 Migration function available as: migrateLocalStorageToSupabase()');
}
