/**
 * ProductSimulator - DEMO COMPONENT
 *
 * This is a demonstration component showcasing the ByeBut family simulator features.
 * Located in src/components/demos/ as it is intended for demo purposes only.
 *
 * Size: 184KB - Large component with extensive UI for demonstration
 * @ts-nocheck - Component has legacy UI code with various type inconsistencies
 */

// @ts-nocheck

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Play, Pause, RotateCcw, Settings, Bell, 
  Award, Coins, Zap, ShieldCheck, Users, 
  ChevronRight, ChevronLeft, X, Plus, Minus,
  Clock, Calendar, TrendingUp, Flame, Star,
  Heart, MessageSquare, CheckCircle, AlertCircle,
  Lock, Unlock, Eye, EyeOff, Download, Upload,
  RefreshCw, LogOut, User, Crown, Gift,
  Compass, HelpCircle, PlusCircle, Sparkles,
  XCircle, GraduationCap, Smile, Info, Moon,
  CalendarPlus, Sliders, Send, BookOpen
} from 'lucide-react';
import { useSimulatorApi } from '../../hooks/useSimulatorAPI';
import { Language, translations } from '../../data/i18n';
import { trackSimulatorFullAccessed } from '../../lib/analytics';

// New Interactive types for the 5 improvements
interface FamilyMember {
  id: string;
  name: string;
  relation: string;
  role: 'padre' | 'hijo' | 'escuela';
  avatar: string; // emoji
  label?: string; // name of the avatar preset
}

interface FamilyMessage {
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

interface QuestTask {
  id: string;
  text: string;
  done: boolean;
}

interface WeekendQuest {
  id: string;
  title: string;
  emoji: string;
  description: string;
  tasks: QuestTask[];
  xpReward: number;
  coinsReward: number;
  status: 'inactive' | 'active' | 'completed';
}

const initialMessages: FamilyMessage[] = [
  {
    id: 'm-1',
    sender: 'padre',
    title: '¡Muy orgulloso de ti! 🌟',
    text: 'Mateo, me encantó verte leer tu libro anoche en lugar de estar pegado al celu. ¡Seguí así, sos un crack!',
    badge: 'Lectura de Oro 📚',
    coinBonus: 20,
    claimed: true,
    reply: '¡Gracias papá! Me está gustando mucho la historia del libro.',
    timestamp: 'Ayer, 8:45 PM'
  },
  {
    id: 'm-2',
    sender: 'padre',
    title: 'Paciencia en el almuerzo 🍽️',
    text: 'Gracias por poner tu teléfono en el hangar familiar durante la comida hoy. La pasamos súper bien charlando.',
    badge: 'Capitán de Sobremesa 🍽️',
    coinBonus: 15,
    claimed: false,
    reply: null,
    timestamp: 'Hoy, 2:30 PM'
  }
];

const initialQuests: WeekendQuest[] = [
  {
    id: 'q-1',
    title: 'Cine Familiar en la Sala 🍿',
    emoji: '🎬',
    description: 'Transformen la sala de estar en una sala de cine. El objetivo es cooperar para preparar la noche perfecta sin un solo celular encendido en la habitación.',
    tasks: [
      { id: 'qt-1', text: 'Cocinar o servir palomitas juntos en equipo sin mirar celulares', done: false },
      { id: 'qt-2', text: 'Guardar todos los teléfonos familiares en el Hangar por 2 horas', done: false },
      { id: 'qt-3', text: 'Conversar al final de la película sobre cuál fue el mensaje principal', done: false }
    ],
    xpReward: 350,
    coinsReward: 70,
    status: 'inactive'
  },
  {
    id: 'q-2',
    title: 'Cazadores de Hojas del Barrio 🌳',
    emoji: '🌿',
    description: 'Salgan a explorar la naturaleza del vecindario. Ideal para el sábado de tarde y respirar aire puro en familia.',
    tasks: [
      { id: 'qt-4', text: 'Hacer una caminata familiar de 45 minutos en el parque local', done: false },
      { id: 'qt-5', text: 'Encontrar y fotografiar 3 tipos diferentes de árboles de la zona', done: false },
      { id: 'qt-6', text: 'Saludar a un vecino o pasear a la mascota en equipo', done: false }
    ],
    xpReward: 400,
    coinsReward: 80,
    status: 'inactive'
  },
  {
    id: 'q-3',
    title: 'El Gran Torneo de Juegos de Mesa 🎲',
    emoji: '⚔️',
    description: 'Despolven los juegos tradicionales (Monopoly, Uno, Ajedrez o Cartas). ¡El perdedor junta la mesa de la cena!',
    tasks: [
      { id: 'qt-7', text: 'Jugar al menos 2 partidas completas a un juego físico de mesa', done: false },
      { id: 'qt-8', text: 'Tener una merienda compartida de galletas y té/jugo desconectada', done: false },
      { id: 'qt-9', text: 'El ganador del torneo dona 10 ByeBut coins a su hermano o hermana', done: false }
    ],
    xpReward: 300,
    coinsReward: 60,
    status: 'inactive'
  }
];

interface MedalOfHonor {
  id: string;
  title: string;
  description: string;
  emoji: string;
  current: number;
  target: number;
  unlocked: boolean;
  claimed: boolean;
  rewardCoins: number;
  rewardXp: number;
}

// Recharts Line/Area Chart for Historical Synchrony Trends
const ConnectionTrendChart = ({ history }: { history: number[] }) => {
  const days = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const chartData = history.slice(-7).map((val, idx, arr) => {
    const dayIndex = (days.length - arr.length + idx) % days.length;
    return {
      name: days[dayIndex],
      Sincronía: val
    };
  });

  const average = Math.round(
    history.slice(-7).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(7, history.length))
  );

  return (
    <div className="bg-slate-950/40 p-4 rounded-2xl border border-slate-800/60 mt-3.5 space-y-3">
      <div className="flex justify-between items-baseline">
        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Historial de Sincronía (7 Días)</span>
        <span className="text-[9px] text-orange-400 font-mono font-bold">Promedio: {average}%</span>
      </div>
      
      <div className="h-[105px] w-full text-[9px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 5, right: 5, left: -28, bottom: 0 }}>
            <defs>
              <linearGradient id="rechartsChartGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#f97316" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
            <XAxis 
              dataKey="name" 
              stroke="#64748b" 
              fontSize={8} 
              tickLine={false} 
              axisLine={false}
              dy={5}
            />
            <YAxis 
              stroke="#64748b" 
              fontSize={8} 
              domain={[0, 100]} 
              tickLine={false} 
              axisLine={false}
              ticks={[25, 50, 75, 100]}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#020617',
                borderColor: '#1e293b',
                borderRadius: '8px',
                fontSize: '9px',
                color: '#f8fafc',
                fontFamily: 'monospace'
              }}
              itemStyle={{ color: '#f97316' }}
              labelStyle={{ color: '#94a3b8', fontWeight: 'bold' }}
              formatter={(value: any) => [`${value}%`, 'Sincronía']}
            />
            <Area 
              type="monotone" 
              dataKey="Sincronía" 
              stroke="#f97316" 
              strokeWidth={2} 
              fillOpacity={1} 
              fill="url(#rechartsChartGrad)" 
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

interface ProductSimulatorProps {
  initialCustomChallenge?: FamilyChallenge | null;
}

export default function ProductSimulator({ initialCustomChallenge }: ProductSimulatorProps) {
  const apiSync = useSimulatorApi();
  const [role, setRole] = useState<'padre' | 'hijo' | 'escuela'>('padre');

  // Track when authenticated user accesses full simulator
  useEffect(() => {
    trackSimulatorFullAccessed();
  }, []);

  // Welcome Tour State (kept in localStorage for UX persistence)
  const [tourActive, setTourActive] = useState<boolean>(() => {
    const stored = localStorage.getItem('byebut_latam_tourActive');
    return stored ? stored === 'true' : true;
  });
  const [tourStep, setTourStep] = useState<number>(() => {
    const stored = localStorage.getItem('byebut_latam_tourStep');
    return stored ? parseInt(stored, 10) : 1;
  });

  // Use backend state when available, localStorage as fallback
  const [medals, setMedals] = useState<MedalOfHonor[]>(() => {
    if (apiSync.initialized && apiSync.medals.length > 0) return apiSync.medals;
    const stored = localStorage.getItem('byebut_latam_medals');
    return stored ? JSON.parse(stored) : [
      {
        id: 'medal-1',
        title: 'Cena de Conexión 🍽️',
        description: 'Lograr que toda la familia cene 5 veces sin pantallas en la mesa.',
        emoji: '🍲',
        current: 4,
        target: 5,
        unlocked: false,
        claimed: false,
        rewardCoins: 50,
        rewardXp: 150
      },
      {
        id: 'medal-2',
        title: 'Colaborador Estrella ⭐',
        description: 'Registrar hábitos saludables offline en el simulador 3 veces.',
        emoji: '🌟',
        current: 2,
        target: 3,
        unlocked: false,
        claimed: false,
        rewardCoins: 30,
        rewardXp: 100
      },
      {
        id: 'medal-3',
        title: 'Héroe del Hangar 🌙',
        description: 'Respetar el Toque de Queda Digital antes de dormir 2 veces.',
        emoji: '🌌',
        current: 1,
        target: 2,
        unlocked: false,
        claimed: false,
        rewardCoins: 40,
        rewardXp: 120
      },
      {
        id: 'medal-4',
        title: 'Erudito Escolar 📚',
        description: 'Completar 3 bloques de concentración profunda en el aula.',
        emoji: '🎓',
        current: 2,
        target: 3,
        unlocked: false,
        claimed: false,
        rewardCoins: 60,
        rewardXp: 200
      }
    ];
  });

  const [familyXP, setFamilyXP] = useState<number>(() => {
    if (apiSync.initialized && apiSync.state.family_xp > 0) return apiSync.state.family_xp;
    const stored = localStorage.getItem('byebut_latam_familyXP');
    return stored ? parseInt(stored, 10) : 450;
  });

  const [kidCoins, setKidCoins] = useState<number>(() => {
    if (apiSync.initialized && apiSync.state.kid_coins > 0) return apiSync.state.kid_coins;
    const stored = localStorage.getItem('byebut_latam_kidCoins');
    return stored ? parseInt(stored, 10) : 120;
  });

  const [challenges, setChallenges] = useState<FamilyChallenge[]>(() => {
    if (apiSync.initialized && apiSync.challenges.length > 0) return apiSync.challenges;
    const stored = localStorage.getItem('byebut_latam_challenges');
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch (e) {}
    }
    if (initialCustomChallenge) {
      const exists = defaultSimulatorChallenges.some(c => c.id === initialCustomChallenge.id);
      if (!exists) {
        return [initialCustomChallenge, ...defaultSimulatorChallenges];
      }
    }
    return defaultSimulatorChallenges;
  });

  const [habits, setHabits] = useState<KidHabit[]>(() => {
    if (apiSync.initialized && apiSync.habits.length > 0) return apiSync.habits;
    const stored = localStorage.getItem('byebut_latam_habits');
    return stored ? JSON.parse(stored) : defaultKidHabits;
  });
  const [recommendations] = useState<Recommendation[]>(defaultRecommendations);
  const [activeRecIndex, setActiveRecIndex] = useState<number>(0);
  const [avatarPreset, setAvatarPreset] = useState<string>('🐱 Gato Futbolista');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Avatar presets constant for profiles customization
  const avatarPresets = [
    { emoji: '🐱', label: 'Gato Futbolista' },
    { emoji: '🦉', label: 'Búho Lector' },
    { emoji: '🦁', label: 'León del Parque' },
    { emoji: '🦊', label: 'Zorro Astuto' },
    { emoji: '🐼', label: 'Oso Pérez' },
    { emoji: '🐸', label: 'Rana Saltarina' },
    { emoji: '🦄', label: 'Unicornio Soñador' },
    { emoji: '🚀', label: 'Astronauta de Tareas' },
    { emoji: '👨‍💻', label: 'Papá Tecno' },
    { emoji: '👩‍💼', label: 'Mamá Líder' },
    { emoji: '👩‍🎨', label: 'Artista Creativa' },
    { emoji: '👨‍🏫', label: 'Maestro Guía' },
    { emoji: '🤖', label: 'Amigo Robot' },
    { emoji: '👾', label: 'Jugador Retro' },
    { emoji: '🐯', label: 'Tigre Veloz' },
    { emoji: '🐨', label: 'Koala Calmado' },
    { emoji: '⚡', label: 'Rayo de Enfoque' },
    { emoji: '⚽', label: 'Campeón Real' }
  ];

  // Family Members Profiles & Customized Identity
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>(() => {
    if (apiSync.initialized && apiSync.familyMembers.length > 0) return apiSync.familyMembers;
    const stored = localStorage.getItem('byebut_latam_familyMembers');
    return stored ? JSON.parse(stored) : [
      { id: 'mama', name: 'Elena', relation: 'Mamá', role: 'padre', avatar: '👩‍💼', label: 'Mamá Líder' },
      { id: 'papa', name: 'Carlos', relation: 'Papá', role: 'padre', avatar: '👨‍💻', label: 'Papá Tecno' },
      { id: 'hijo', name: 'Mateo', relation: 'Hijo', role: 'hijo', avatar: '🐱', label: 'Gato Futbolista' },
      { id: 'docente', name: 'Prof. Andrés', relation: 'Docente', role: 'escuela', avatar: '👨‍🏫', label: 'Maestro Guía' }
    ];
  });
  const [activeMemberId, setActiveMemberId] = useState<string>(() => {
    const stored = localStorage.getItem('byebut_latam_activeMemberId');
    return stored || 'mama';
  });

  // Keep selected active profile role synchronized with the legacy active role state
  useEffect(() => {
    const activeM = familyMembers.find(m => m.id === activeMemberId);
    if (activeM && activeM.role !== role) {
      const match = familyMembers.find(m => m.role === role);
      if (match) {
        setActiveMemberId(match.id);
      }
    }
  }, [role]);

  useEffect(() => {
    if (!apiSync.initialized) localStorage.setItem('byebut_latam_familyMembers', JSON.stringify(familyMembers));
  }, [familyMembers, apiSync.initialized]);

  useEffect(() => {
    localStorage.setItem('byebut_latam_activeMemberId', activeMemberId);
  }, [activeMemberId]);

  const activeMember = familyMembers.find(m => m.id === activeMemberId) || familyMembers[0];
  const kidMember = familyMembers.find(m => m.role === 'hijo') || { name: 'Mateo', avatar: '🐱' };

  const handleChangeAvatar = (memberId: string, newAvatar: string, label?: string) => {
    setFamilyMembers(prev => prev.map(m => {
      if (m.id === memberId) {
        if (m.role === 'hijo') {
          setAvatarPreset(`${newAvatar} ${label || 'Customizado'}`);
        }
        return { ...m, avatar: newAvatar, label: label || m.label };
      }
      return m;
    }));
    showToast(`¡Identidad digital actualizada con el avatar ${newAvatar}!`);
  };

  const handleUpdateName = (memberId: string, newName: string) => {
    setFamilyMembers(prev => prev.map(m => {
      if (m.id === memberId) {
        return { ...m, name: newName };
      }
      return m;
    }));
  };

  const handleSelectMember = (id: string) => {
    setActiveMemberId(id);
    const member = familyMembers.find(m => m.id === id);
    if (member) {
      setRole(member.role);
      showToast(`¡Hola ${member.name}! Has iniciado sesión como ${member.relation}.`);
    }
  };

  // Parent Interactive Tools State
  const [activeParentToolTab, setActiveParentToolTab] = useState<'pactar' | 'intercambio' | 'toque' | 'aliento'>('pactar');
  const [curfewActive, setCurfewActive] = useState<boolean>(() => {
    if (apiSync.initialized) return apiSync.state.curfew_active;
    const stored = localStorage.getItem('byebut_latam_curfewActive');
    return stored ? stored === 'true' : false;
  });
  const [curfewStart, setCurfewStart] = useState<string>(apiSync.state.curfew_start || '21:30');
  const [curfewEnd, setCurfewEnd] = useState<string>(apiSync.state.curfew_end || '07:00');
  const [curfewNudgeMessage, setCurfewNudgeMessage] = useState<string>(apiSync.state.curfew_nudge_message || '¡A descansar campeón! Las pantallas duermen en el hangar.');
  
  const [customTitle, setCustomTitle] = useState<string>('');
  const [customCategory, setCustomCategory] = useState<'almuerzos' | 'pantallas' | 'sueno' | 'movimiento' | 'lectura'>('pantallas');
  const [customXp, setCustomXp] = useState<number>(150);
  const [customDesc, setCustomDesc] = useState<string>('');

  const [offlineActivity, setOfflineActivity] = useState<string>('Lectura Analógica 📚');
  const [offlineDuration, setOfflineDuration] = useState<number>(45);

  // Rewards requests state
  const [rewardRequests, setRewardRequests] = useState(() => {
    if (apiSync.initialized && apiSync.rewardRequests.length > 0) return apiSync.rewardRequests;
    const stored = localStorage.getItem('byebut_latam_rewardRequests');
    return stored ? JSON.parse(stored) : [
      { id: 'r-1', title: 'Tarde de Helado en Familia', cost: 80, status: 'pending' },
      { id: 'r-2', title: 'Elegir Película del Sábado', cost: 50, status: 'approved' }
    ];
  });

  // --- NEW STATES FOR THE 5 IMPROVEMENTS ---
  // 1. Dopamine Calculator Sliders
  const [passiveHours, setPassiveHours] = useState<number>(4.5);
  const [offlineHours, setOfflineHours] = useState<number>(1.5);

  // 2. Empathetic Message Box
  const [messages, setMessages] = useState<FamilyMessage[]>(() => {
    if (apiSync.initialized && apiSync.messages.length > 0) return apiSync.messages;
    const stored = localStorage.getItem('byebut_latam_messages');
    return stored ? JSON.parse(stored) : initialMessages;
  });
  const [newParentMsgText, setNewParentMsgText] = useState<string>('');
  const [newParentMsgTitle, setNewParentMsgTitle] = useState<string>('');
  const [newParentMsgBadge, setNewParentMsgBadge] = useState<string>('¡Excelente actitud! 🌟');
  const [newParentMsgCoins, setNewParentMsgCoins] = useState<number>(15);

  // 3. Weekend Quests
  const [quests, setQuests] = useState<WeekendQuest[]>(() => {
    if (apiSync.initialized && apiSync.quests.length > 0) return apiSync.quests;
    const stored = localStorage.getItem('byebut_latam_quests');
    return stored ? JSON.parse(stored) : initialQuests;
  });

  // 4. School Focus Timer
  const [focusTimerActive, setFocusTimerActive] = useState<boolean>(false);
  const [focusSecondsLeft, setFocusSecondsLeft] = useState<number>(1500); // 25 mins
  const [focusSubject, setFocusSubject] = useState<string>('Matemáticas 📚');
  const [focusCompletedCount, setFocusCompletedCount] = useState<number>(2);
  const [schoolTokens, setSchoolTokens] = useState<number>(1);
  const [schoolTeacherCertified, setSchoolTeacherCertified] = useState<boolean>(() => {
    if (apiSync.initialized) return apiSync.state.school_teacher_certified;
    const stored = localStorage.getItem('byebut_latam_schoolTeacherCertified');
    return stored ? stored === 'true' : false;
  });
  const [teacherApprovalPending, setTeacherApprovalPending] = useState<boolean>(apiSync.state.teacher_approval_pending || true);

  // --- PERSISTENT SYNCHRONY GRAPH & WEIGHT SLIDERS & ACHIEVEMENT WALL ---
  const [weightPactar, setWeightPactar] = useState<number>(() => {
    if (apiSync.initialized && apiSync.state.weight_pactar > 0) return apiSync.state.weight_pactar;
    const stored = localStorage.getItem('byebut_latam_weightPactar');
    return stored ? parseInt(stored, 10) : 35;
  });
  const [weightHabits, setWeightHabits] = useState<number>(() => {
    if (apiSync.initialized && apiSync.state.weight_habits > 0) return apiSync.state.weight_habits;
    const stored = localStorage.getItem('byebut_latam_weightHabits');
    return stored ? parseInt(stored, 10) : 25;
  });
  const [weightSchool, setWeightSchool] = useState<number>(() => {
    if (apiSync.initialized && apiSync.state.weight_school > 0) return apiSync.state.weight_school;
    const stored = localStorage.getItem('byebut_latam_weightSchool');
    return stored ? parseInt(stored, 10) : 20;
  });
  const [weightSleep, setWeightSleep] = useState<number>(() => {
    if (apiSync.initialized && apiSync.state.weight_sleep > 0) return apiSync.state.weight_sleep;
    const stored = localStorage.getItem('byebut_latam_weightSleep');
    return stored ? parseInt(stored, 10) : 20;
  });
  const [synchronyHistory, setSynchronyHistory] = useState<number[]>(() => {
    if (apiSync.initialized && apiSync.state.synchrony_history.length > 0) return apiSync.state.synchrony_history;
    const stored = localStorage.getItem('byebut_latam_synchronyHistory');
    return stored ? JSON.parse(stored) : [65, 72, 68, 78, 82, 75, 88];
  });
  const [completedChallenges, setCompletedChallenges] = useState<FamilyChallenge[]>(() => {
    if (apiSync.initialized && apiSync.completedChallenges.length > 0) return apiSync.completedChallenges;
    const stored = localStorage.getItem('byebut_latam_completedChallenges');
    return stored ? JSON.parse(stored) : [
      {
        id: 'completed-archived-1',
        title: 'Desconectados en el Almuerzo del Domingo 🧺',
        description: 'Toda la familia guardó sus celus por 2 horas durante la parrillada familiar del domingo pasado.',
        category: 'almuerzos',
        xpReward: 200,
        completedParents: true,
        completedKids: true,
        status: 'completed',
        durationDays: 1
      },
      {
        id: 'completed-archived-2',
        title: 'Lectura nocturna compartida 📖',
        description: 'Leer un cuento juntos antes de dormir apagando la tele.',
        category: 'sueño',
        xpReward: 150,
        completedParents: true,
        completedKids: true,
        status: 'completed',
        durationDays: 1
      }
    ];
  });

  const [showAdjustWeights, setShowAdjustWeights] = useState<boolean>(false);
  const [showCompletedWall, setShowCompletedWall] = useState<boolean>(false);

  // Simulation checklist states to track user interactions and guide them
  const [simulationActions, setSimulationActions] = useState(() => {
    if (apiSync.initialized) return apiSync.simulationActions;
    const stored = localStorage.getItem('byebut_latam_simulationActions');
    return stored ? JSON.parse(stored) : {
      createdPact: false,
      sentNudge: false,
      adjustedWeights: false,
      registeredHistory: false,
      claimedHabit: false,
      validatedChallenge: false,
      redeemedPrize: false,
      startedTimer: false,
      certifiedFocus: false
    };
  });

  const markSimulationAction = (action: string) => {
    setSimulationActions(prev => {
      const typedAction = action as keyof typeof prev;
      if (prev[typedAction]) return prev;
      const updated = { ...prev, [typedAction]: true };
      apiSync.markAction(action);
      return updated;
    });
  };

  const getFriendlyActionName = (action: string) => {
    switch (action) {
      case 'createdPact': return 'Co-crear un Reto Familiar';
      case 'sentNudge': return 'Enviar Nota de Aliento';
      case 'adjustedWeights': return 'Personalizar Ponderaciones de Crianza';
      case 'registeredHistory': return 'Registrar Historial de Sincronía';
      case 'claimedHabit': return 'Registrar Hábito Saludable';
      case 'validatedChallenge': return 'Validar un Reto Familiar';
      case 'redeemedPrize': return 'Solicitar un Premio';
      case 'startedTimer': return 'Iniciar Enfoque Escolar';
      case 'certifiedFocus': return 'Certificar Enfoque como Docente';
      default: return action;
    }
  };

  // Synchronize values to LocalStorage only when backend not initialized (fallback mode)
  useEffect(() => {
    if (!apiSync.initialized) {
      localStorage.setItem('byebut_latam_tourActive', tourActive.toString());
      localStorage.setItem('byebut_latam_tourStep', tourStep.toString());
    }
  }, [tourActive, tourStep, apiSync.initialized]);

  useEffect(() => {
    if (!apiSync.initialized) localStorage.setItem('byebut_latam_medals', JSON.stringify(medals));
  }, [medals, apiSync.initialized]);

  useEffect(() => {
    if (!apiSync.initialized) localStorage.setItem('byebut_latam_familyXP', familyXP.toString());
  }, [familyXP, apiSync.initialized]);

  useEffect(() => {
    if (!apiSync.initialized) localStorage.setItem('byebut_latam_kidCoins', kidCoins.toString());
  }, [kidCoins, apiSync.initialized]);

  useEffect(() => {
    if (!apiSync.initialized) localStorage.setItem('byebut_latam_challenges', JSON.stringify(challenges));
  }, [challenges, apiSync.initialized]);

  useEffect(() => {
    if (!apiSync.initialized) localStorage.setItem('byebut_latam_habits', JSON.stringify(habits));
  }, [habits, apiSync.initialized]);

  useEffect(() => {
    if (!apiSync.initialized) localStorage.setItem('byebut_latam_curfewActive', curfewActive.toString());
  }, [curfewActive, apiSync.initialized]);

  useEffect(() => {
    if (!apiSync.initialized) localStorage.setItem('byebut_latam_rewardRequests', JSON.stringify(rewardRequests));
  }, [rewardRequests, apiSync.initialized]);

  useEffect(() => {
    if (!apiSync.initialized) localStorage.setItem('byebut_latam_messages', JSON.stringify(messages));
  }, [messages, apiSync.initialized]);

  useEffect(() => {
    if (!apiSync.initialized) localStorage.setItem('byebut_latam_quests', JSON.stringify(quests));
  }, [quests, apiSync.initialized]);

  useEffect(() => {
    if (!apiSync.initialized) localStorage.setItem('byebut_latam_schoolTeacherCertified', schoolTeacherCertified.toString());
  }, [schoolTeacherCertified, apiSync.initialized]);

  useEffect(() => {
    if (!apiSync.initialized) {
      localStorage.setItem('byebut_latam_weightPactar', weightPactar.toString());
      localStorage.setItem('byebut_latam_weightHabits', weightHabits.toString());
      localStorage.setItem('byebut_latam_weightSchool', weightSchool.toString());
      localStorage.setItem('byebut_latam_weightSleep', weightSleep.toString());
    }
  }, [weightPactar, weightHabits, weightSchool, weightSleep, apiSync.initialized]);

  useEffect(() => {
    if (!apiSync.initialized) localStorage.setItem('byebut_latam_synchronyHistory', JSON.stringify(synchronyHistory));
  }, [synchronyHistory, apiSync.initialized]);

  useEffect(() => {
    if (!apiSync.initialized) localStorage.setItem('byebut_latam_completedChallenges', JSON.stringify(completedChallenges));
  }, [completedChallenges, apiSync.initialized]);

  useEffect(() => {
    if (!apiSync.initialized) localStorage.setItem('byebut_latam_simulationActions', JSON.stringify(simulationActions));
  }, [simulationActions, apiSync.initialized]);

  // Sync state changes to Express / Supabase backend via apiSync (fire-and-forget)
  useEffect(() => {
    apiSync.updateState({
      family_xp: familyXP,
      kid_coins: kidCoins,
      curfew_active: curfewActive,
      weight_pactar: weightPactar,
      weight_habits: weightHabits,
      weight_school: weightSchool,
      weight_sleep: weightSleep,
    });
  }, [familyXP, kidCoins, curfewActive, weightPactar, weightHabits, weightSchool, weightSleep]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  const triggerCelebration = () => {
    try {
      confetti({
        particleCount: 140,
        spread: 80,
        origin: { y: 0.6 },
        colors: ['#f97316', '#f59e0b', '#fbbf24', '#10b981', '#3b82f6']
      });
    } catch (e) {
      console.warn("Confetti error", e);
    }
  };

  // --- MEDALS AND TOUR INTERACTIVE HANDLERS ---
  const handleProgressMedal = (id: string) => {
    setMedals(prev =>
      prev.map(m => {
        if (m.id === id) {
          if (m.claimed) return m;
          const nextVal = Math.min(m.target, m.current + 1);
          const unlocked = nextVal === m.target;
          if (unlocked && !m.unlocked) {
            triggerCelebration();
            showToast(`🏆 ¡Hito alcanzado! Medalla de Honor "${m.title}" desbloqueada.`);
          } else if (nextVal > m.current) {
            showToast(`📈 Progreso en medalla "${m.title}": ${nextVal}/${m.target}`);
          }
          return { ...m, current: nextVal, unlocked };
        }
        return m;
      })
    );
  };

  const handleClaimMedal = (id: string) => {
    setMedals(prev =>
      prev.map(m => {
        if (m.id === id && m.unlocked && !m.claimed) {
          setKidCoins(coins => coins + m.rewardCoins);
          setFamilyXP(xp => xp + m.rewardXp);
          triggerCelebration();
          showToast(`🎁 ¡Medalla "${m.title}" reclamada! Ganas +${m.rewardCoins} Coins y +${m.rewardXp} XP.`);
          return { ...m, claimed: true };
        }
        return m;
      })
    );
  };

  const handleGoToStep = (step: number) => {
    setTourStep(step);
    if (step === 2) {
      setRole('padre');
      setActiveParentToolTab('pactar');
    } else if (step === 4) {
      setRole('padre');
    }
  };

  const handleNextTourStep = () => {
    const nextStep = tourStep + 1;
    setTourStep(nextStep);
    if (nextStep === 2) {
      setRole('padre');
      setActiveParentToolTab('pactar');
    } else if (nextStep === 4) {
      setRole('padre');
    }
  };

  const handlePrevTourStep = () => {
    const prevStep = tourStep - 1;
    setTourStep(prevStep);
    if (prevStep === 2) {
      setRole('padre');
      setActiveParentToolTab('pactar');
    } else if (prevStep === 4) {
      setRole('padre');
    }
  };

  // --- NEW HANDLERS FOR THE 5 IMPROVEMENTS ---
  const handleSendParentMessage = () => {
    const title = newParentMsgTitle.trim() || '¡Mensaje de tus Padres! ❤️';
    const text = newParentMsgText.trim() || 'Te enviamos una nota de cariño. ¡Seguí así con tus buenos hábitos!';
    const newMsg: FamilyMessage = {
      id: `m-${Date.now()}`,
      sender: 'padre',
      title,
      text,
      badge: newParentMsgBadge,
      coinBonus: newParentMsgCoins,
      claimed: false,
      reply: null,
      timestamp: 'Hace un momento'
    };
    setMessages(prev => [newMsg, ...prev]);
    showToast(`✉️ ¡Mensaje "${title}" enviado al buzón de ${kidMember.name} con +${newParentMsgCoins} ByeBut Coins!`);
    setNewParentMsgText('');
    setNewParentMsgTitle('');
    markSimulationAction('sentNudge');
  };

  const handleClaimMessageCoins = (id: string, coins: number) => {
    setMessages(prev => prev.map(m => m.id === id ? { ...m, claimed: true } : m));
    setKidCoins(c => c + coins);
    showToast(`🎁 ¡Monedas de cariño reclamadas! +${coins} ByeBut Coins en tu billetera.`);
  };

  const handleReplyMessage = (id: string, replyText: string) => {
    setMessages(prev => prev.map(m => m.id === id ? { ...m, reply: replyText } : m));
    showToast(`❤️ ¡Respuesta de gratitud enviada a tus padres!`);
  };

  const handleActivateQuest = (id: string) => {
    setQuests(prev => prev.map(q => q.id === id ? { ...q, status: 'active' } : { ...q, status: 'inactive' }));
    showToast(`🏕️ ¡Aventura de fin de semana activada! Trabajen en equipo para completar las tareas.`);
  };

  const handleToggleQuestTask = (questId: string, taskId: string) => {
    setQuests(prev => prev.map(q => {
      if (q.id === questId) {
        const updatedTasks = q.tasks.map(t => t.id === taskId ? { ...t, done: !t.done } : t);
        return { ...q, tasks: updatedTasks };
      }
      return q;
    }));
    showToast(`✅ Tarea de la aventura familiar actualizada.`);
  };

  const handleCompleteQuest = (questId: string, title: string, xp: number, coins: number) => {
    setQuests(prev => prev.map(q => q.id === questId ? { ...q, status: 'completed' } : q));
    setFamilyXP(prev => prev + xp);
    setKidCoins(prev => prev + coins);
    triggerCelebration();
    showToast(`🎉 ¡MISIÓN COMPLETADA! Ganan +${xp} XP familiar y +${coins} ByeBut Coins. ¡Son un gran equipo!`);
  };

  const handleSimulateCompleteFocus = () => {
    setFocusTimerActive(false);
    setFocusCompletedCount(prev => prev + 1);
    setSchoolTokens(prev => prev + 1);
    setTeacherApprovalPending(true); // Trigger teacher's request
    handleProgressMedal('medal-4'); // Increment school focus medal progress
    showToast(`📚 ¡Sesión de 25m completada! Solicitud de Token enviada al panel docente.`);
  };

  const handleTeacherApprove = () => {
    setSchoolTeacherCertified(true);
    setTeacherApprovalPending(false);
    setSchoolTokens(prev => Math.max(0, prev - 1));
    setFamilyXP(prev => prev + 120);
    setKidCoins(prev => prev + 60);
    triggerCelebration();
    showToast(`🏫 ¡El docente certificó el enfoque escolar! Recompensa otorgada: +120 XP familiar y +60 ByeBut Coins.`);
    markSimulationAction('certifiedFocus');
  };

  // Complete a family challenge
  const handleValidateChallenge = (id: string, actor: 'parents' | 'kids') => {
    markSimulationAction('validatedChallenge');
    setChallenges(prev =>
      prev.map(c => {
        if (c.id === id) {
          const updated = { ...c };
          if (actor === 'parents') updated.completedParents = true;
          if (actor === 'kids') updated.completedKids = true;

          // If both completed, status is completed
          if (updated.completedParents && updated.completedKids) {
            if (c.status !== 'completed') {
              updated.status = 'completed';
              setFamilyXP(xp => xp + c.xpReward);
              setKidCoins(coins => coins + Math.floor(c.xpReward / 5));
              handleProgressMedal('medal-1'); // Increment co-creation / dinner challenge progress
              triggerCelebration();
              
              // Archive the completed challenge
              setCompletedChallenges(prevCompleted => {
                const alreadyExists = prevCompleted.some(item => item.id === c.id);
                if (alreadyExists) return prevCompleted;
                return [
                  { ...updated, status: 'completed' },
                  ...prevCompleted
                ];
              });

              showToast(`¡RETO COMPLETADO! Toda la familia cooperó. Ganan +${c.xpReward} XP y +${Math.floor(c.xpReward / 5)} ByeBut Coins!`);
            }
          } else {
            showToast(`¡Progreso registrado! Esperando la validación de la otra parte.`);
          }
          return updated;
        }
        return c;
      })
    );
  };

  // Claim healthy habits (Kid side)
  const handleClaimHabit = (id: string) => {
    setHabits(prev =>
      prev.map(h => {
        if (h.id === id && !h.claimedToday) {
          setFamilyXP(xp => xp + h.xp);
          setKidCoins(coins => coins + Math.floor(h.xp / 2));
          handleProgressMedal('medal-2'); // Increment healthy habits medal progress
          showToast(`¡Excelente hábito registrado! +${h.xp} XP familiar y +${Math.floor(h.xp / 2)} ByeBut Coins de recompensa.`);
          markSimulationAction('claimedHabit');
          return { ...h, claimedToday: true };
        }
        return h;
      })
    );
  };

  // Reset habits for tomorrow
  const handleResetHabits = () => {
    setHabits(prev => prev.map(h => ({ ...h, claimedToday: false })));
    showToast("Hábitos diarios reiniciados para la simulación.");
  };

  // Request rewards (Kid side)
  const handleRequestReward = (title: string, cost: number) => {
    if (kidCoins >= cost) {
      setKidCoins(coins => coins - cost);
      setRewardRequests(prev => [
        ...prev,
        { id: `r-${Date.now()}`, title, cost, status: 'pending' }
      ]);
      showToast(`¡Recompensa '${title}' solicitada! Esperando aprobación de tus padres.`);
      markSimulationAction('redeemedPrize');
    } else {
      showToast(`⚠️ No tienes suficientes ByeBut Coins. ¡Sigue registrando buenos hábitos!`);
    }
  };

  // Approve rewards (Parent side)
  const handleApproveReward = (id: string, title: string) => {
    setRewardRequests(prev =>
      prev.map(req => (req.id === id ? { ...req, status: 'approved' } : req))
    );
    showToast(`¡Recompensa '${title}' aprobada con éxito para el fin de semana!`);
  };

  // Create a custom challenge from parent co-creation tool
  const handleCreateCustomChallenge = () => {
    if (!customTitle.trim()) {
      showToast("⚠️ Escribe un título para el reto o acuerdo familiar.");
      return;
    }
    const descriptionText = customDesc.trim() || `Desafío familiar para regular las pantallas y promover la convivencia en ${customCategory === 'almuerzos' ? 'la mesa' : customCategory === 'sueno' ? 'el sueño' : customCategory === 'lectura' ? 'la lectura' : customCategory === 'movimiento' ? 'el deporte' : 'la tecnología'}.`;
    
    const newChallenge: FamilyChallenge = {
      id: `custom-${Date.now()}`,
      title: customTitle,
      description: descriptionText,
      xpReward: customXp,
      durationDays: 5,
      category: customCategory,
      completedParents: false,
      completedKids: false,
      status: 'active'
    };
    
    setChallenges(prev => [newChallenge, ...prev]);
    showToast(`✨ ¡Acuerdo co-creado "${customTitle}" lanzado al equipo familiar!`);
    setCustomTitle('');
    setCustomDesc('');
    markSimulationAction('createdPact');
  };

  // Convert offline effort to coins and family XP
  const handleApplyOfflineEffort = () => {
    const calculatedCoins = Math.round(offlineDuration * 0.75);
    const calculatedXp = Math.round(calculatedCoins / 2);
    setKidCoins(coins => coins + calculatedCoins);
    setFamilyXP(xp => xp + calculatedXp);
    showToast(`✅ ¡Abonado! +${calculatedCoins} ByeBut Coins y +${calculatedXp} XP para ${kidMember.name} por hacer ${offlineDuration} mins de ${offlineActivity}.`);
  };

  // Export mock report
  const handleExportData = () => {
    showToast("💾 Generando reporte PDF certificado sin espionaje para la asamblea familiar...");
    setTimeout(() => {
      alert("ByeBut Export Engine:\n\nSe ha descargado el reporte de bienestar digital familiar.\nResumen:\n- Desafíos completados: 2\n- Hábitos cumplidos por niños: 8\n- Mensajes de confianza: 100%\n- Ningún chat privado fue leído (Privacidad Protegida).");
    }, 800);
  };

  return (
    <div className="bg-slate-100 min-h-screen p-4 md:p-8 space-y-8 font-sans" id="product-simulator-wrapper">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-5 py-3 rounded-xl border border-slate-700 shadow-xl flex items-center gap-3 animate-slideIn">
          <Zap className="w-5 h-5 text-amber-400 fill-amber-400" />
          <p className="text-xs font-semibold">{toastMessage}</p>
        </div>
      )}

      {/* Control panel & Role Switcher */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row justify-between items-center gap-6">
        <div>
          <span className="text-[10px] bg-orange-100 text-orange-800 font-bold px-2.5 py-1 rounded-full uppercase tracking-widest font-sans">
            Simulador de Producto Interactivo
          </span>
          <div className="flex flex-wrap items-center gap-2 mt-1.5">
            <h2 className="text-2xl font-bold font-display text-slate-900">
              Descubre ByeBut en Acción
            </h2>
            <button
              onClick={() => {
                setTourActive(true);
                setTourStep(1);
                setRole('padre');
                showToast("🚀 Tour de Bienvenida iniciado.");
              }}
              className="flex items-center gap-1.5 px-3 py-1 bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-black rounded-lg transition-all shadow-md shadow-amber-500/10 cursor-pointer ml-2"
              title="Iniciar Tour de Bienvenida"
            >
              <HelpCircle className="w-3.5 h-3.5 text-white" />
              Guía de Inicio 🚀
            </button>
          </div>
          <p className="text-slate-500 text-xs font-sans mt-0.5">
            Haz clic en los diferentes roles familiares para simular la interacción, registrar hábitos y aprobar acuerdos.
          </p>
        </div>

        <div className={`flex bg-slate-100 p-1.5 rounded-2xl border transition-all shrink-0 ${
          tourActive && tourStep === 1 ? 'ring-4 ring-amber-500 scale-[1.03] border-amber-400 shadow-md shadow-amber-500/20' : 'border-slate-200'
        }`}>
          <button
            onClick={() => setRole('padre')}
            className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-black transition-all cursor-pointer hover:scale-[1.02] duration-200 ${
              role === 'padre'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/15 font-black'
                : 'text-slate-600 hover:text-orange-600 font-black'
            }`}
            id="role-btn-parent"
          >
            <User className="w-4 h-4" />
            Vista de Padres
          </button>
          <button
            onClick={() => setRole('hijo')}
            className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-black transition-all cursor-pointer hover:scale-[1.02] duration-200 ${
              role === 'hijo'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/15 font-black'
                : 'text-slate-600 hover:text-orange-600 font-black'
            }`}
            id="role-btn-kid"
          >
            <Smile className="w-4 h-4" />
            Vista del Hijo/a
          </button>
          <button
            onClick={() => setRole('escuela')}
            className={`flex items-center gap-2 px-5 py-3 rounded-xl text-xs font-black transition-all cursor-pointer hover:scale-[1.02] duration-200 ${
              role === 'escuela'
                ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/15 font-black'
                : 'text-slate-600 hover:text-orange-600 font-black'
            }`}
            id="role-btn-school"
          >
            <GraduationCap className="w-4 h-4" />
            Vista de Escuelas
          </button>
        </div>
      </div>

      {/* 🚀 Welcome Tour / Interactive Onboarding Wizard */}
      {tourActive && (
        <div className="bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600 text-white p-6 rounded-3xl shadow-xl space-y-4 animate-fadeIn border border-orange-400/40 relative overflow-hidden text-left" id="welcome-tour-container">
          {/* Subtle background graphic */}
          <div className="absolute -right-12 -bottom-12 w-44 h-44 rounded-full bg-white/10 blur-2xl"></div>
          <div className="absolute -left-12 -top-12 w-32 h-32 rounded-full bg-white/10 blur-xl"></div>
          
          <div className="flex justify-between items-start gap-4 relative z-10">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-white text-orange-600 flex items-center justify-center font-black shadow-md shrink-0">
                🚀
              </div>
              <div>
                <span className="text-[10px] bg-white/20 text-white font-bold px-2 py-0.5 rounded-full uppercase tracking-widest font-mono">
                  Tour de Bienvenida Familiar • Paso {tourStep} de 4
                </span>
                <h4 className="font-black text-base md:text-lg font-display text-white mt-1">
                  {tourStep === 1 && "¡Bienvenido a la Co-Crianza Digital ByeBut! 🌟"}
                  {tourStep === 2 && "Co-crear tu Primer Desafío Familiar 🤝"}
                  {tourStep === 3 && "Doble Validación y Confianza Mutua ✅"}
                  {tourStep === 4 && "Gamificación Positiva y Medallas de Honor 🎖️"}
                </h4>
              </div>
            </div>
            
            <button 
              onClick={() => {
                setTourActive(false);
                showToast("¡Tour finalizado! Puedes volver a iniciarlo cuando quieras.");
              }}
              className="text-white/80 hover:text-white hover:bg-white/10 px-2.5 py-1.5 rounded-lg transition-all cursor-pointer text-xs font-bold shrink-0 border border-white/20"
              title="Saltar Tour"
            >
              Saltar
            </button>
          </div>

          <p className="text-white/90 text-xs md:text-sm leading-relaxed font-sans max-w-5xl relative z-10">
            {tourStep === 1 && (
              <>
                ByeBut está diseñado para regular las pantallas con <strong>empatía y juego de equipo</strong> en lugar de control autoritario. Actualmente estás en el <strong>Panel de Padres</strong>. Para probar la app como lo harían tus hijos, utiliza el selector de arriba para alternar instantáneamente entre la <strong>Vista de Padres</strong> y la <strong>Vista del Hijo/a</strong>.
              </>
            )}
            {tourStep === 2 && (
              <>
                Los límites impuestos a la fuerza generan rebeldía. Con ByeBut, configuras desafíos colaborativos en la pestaña de abajo <strong>"Pactar Reto"</strong>. Definid juntos el título, la categoría (comida, sueño, etc.) y una <strong>recompensa real del mundo offline</strong> (por ejemplo: elegir el postre o una tarde en bicicleta). ¡El 94% de las familias disminuye fricciones con este método!
              </>
            )}
            {tourStep === 3 && (
              <>
                Una vez configurado un reto, verás que aparece en la sección <strong>"Desafíos Activos"</strong>. Para promover la confianza y honestidad del menor, tanto tú desde la <strong>Vista de Padres</strong> como tu hijo desde la <strong>Vista de Hijo/a</strong> deben presionar el botón de confirmación. ¡Al completarse mutuamente, se liberan las monedas <strong>ByeBut Coins</strong>!
              </>
            )}
            {tourStep === 4 && (
              <>
                El esfuerzo positivo diario de tu hijo se consolida en el panel de la derecha. Verás el Scoreboard familiar, el nivel de equipo y la nueva sección de <strong>"Medallas de Honor"</strong> para premiar la constancia. Además, puedes felicitarlo enviándole notas afectivas sorpresa con monedas de regalo en la pestaña <strong>"Buzón de Aliento"</strong>. ¡Es hora de jugar en equipo!
              </>
            )}
          </p>

          {/* Tour Controls */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-white/10 relative z-10">
            <div className="flex gap-1.5">
              {[1, 2, 3, 4].map((step) => (
                <button
                  key={step}
                  onClick={() => handleGoToStep(step)}
                  className={`w-2.5 h-2.5 rounded-full transition-all cursor-pointer ${
                    tourStep === step ? 'bg-white w-6' : 'bg-white/30 hover:bg-white/50'
                  }`}
                  aria-label={`Ir al paso ${step}`}
                />
              ))}
            </div>

            <div className="flex gap-2 w-full sm:w-auto justify-end">
              {tourStep > 1 && (
                <button
                  onClick={() => handlePrevTourStep()}
                  className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl transition-all cursor-pointer border border-white/15"
                >
                  Anterior
                </button>
              )}
              {tourStep < 4 ? (
                <button
                  onClick={() => handleNextTourStep()}
                  className="px-5 py-2 bg-white text-orange-600 hover:bg-orange-50 font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1 border border-transparent"
                >
                  Siguiente
                  <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
              ) : (
                <button
                  onClick={() => {
                    setTourActive(false);
                    showToast("🎉 ¡Todo listo! Ya eres un experto en co-crianza ByeBut.");
                  }}
                  className="px-5 py-2 bg-white text-emerald-600 hover:bg-emerald-50 font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1 border border-transparent animate-bounce"
                >
                  ¡Entendido, Empecemos!
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Custom Challenge Activation Banner */}
      {initialCustomChallenge && (
        <div className="bg-amber-50/75 border border-amber-200/80 p-5 rounded-3xl flex flex-col md:flex-row items-center justify-between gap-5 animate-fadeIn">
          <div className="flex items-start gap-4">
            <div className="bg-orange-500 text-white p-3 rounded-2xl shadow-lg shrink-0 mt-0.5">
              <Sparkles className="w-5 h-5 fill-white" />
            </div>
            <div>
              <h4 className="font-bold text-slate-900 text-sm font-display flex items-center gap-1.5 flex-wrap">
                ✨ ¡Tu desafío personalizado está activo en el simulador!
              </h4>
              <p className="text-slate-600 text-xs mt-1 leading-relaxed font-sans">
                Has importado el desafío: <strong className="text-orange-600">"{initialCustomChallenge.title}"</strong>. Pruébalo completándolo: primero valida el cumplimiento en la <strong className="text-slate-800 font-semibold">Vista de Padres</strong>, luego cambia a la <strong className="text-slate-800 font-semibold">Vista del Hijo/a</strong> y haz lo mismo para ver cómo ByeBut fomenta el trabajo en equipo y otorga XP y ByeBut Coins reales.
              </p>
            </div>
          </div>
          <div className="flex gap-2 shrink-0 w-full md:w-auto">
            <button
              onClick={() => setRole(role === 'padre' ? 'hijo' : 'padre')}
              className="w-full md:w-auto px-4.5 py-2.5 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-xl border border-slate-200 shadow-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              Ver {role === 'padre' ? 'Vista de Hijo/a' : 'Vista de Padres'}
              <Zap className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />
            </button>
          </div>
        </div>
      )}

      {/* MEJORA: GUÍA DE SIMULACIÓN Y CHECKLIST DEL ROL ACTIVO */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs p-6 space-y-5 text-left animate-fadeIn" id="active-persona-guide-banner">
        {/* PROFILE IDENTITIES & SELECTOR BAR */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="space-y-1">
            <span className="text-[10px] uppercase font-bold text-orange-500 tracking-wider font-mono">
              Identidad Familiar Digital: Selecciona tu Perfil
            </span>
            <h3 className="text-base font-black text-slate-900 font-display">
              Sesión de Co-Crianza Activa
            </h3>
          </div>

          {/* Elegant row of interactive family member circular badges */}
          <div className="flex flex-wrap gap-2 items-center">
            {familyMembers.map((member) => (
              <button
                key={member.id}
                onClick={() => handleSelectMember(member.id)}
                className={`px-3 py-2 rounded-2xl border transition-all cursor-pointer flex items-center gap-2 text-left ${
                  activeMemberId === member.id
                    ? 'bg-slate-900 text-white border-slate-950 shadow-sm ring-2 ring-orange-500/20'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span className="text-base filter drop-shadow-xs shrink-0 select-none">
                  {member.avatar}
                </span>
                <div className="leading-none">
                  <div className="text-[11px] font-black truncate max-w-[80px]">{member.name}</div>
                  <div className={`text-[8px] font-black uppercase font-mono tracking-wide ${
                    activeMemberId === member.id ? 'text-orange-400' : 'text-slate-400'
                  }`}>
                    {member.relation}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* CUSTOMIZER CARD FOR ACTIVE IDENTITY */}
        <div className="bg-gradient-to-r from-orange-50/40 to-amber-50/30 border border-orange-100/60 p-4.5 rounded-2xl space-y-4 animate-fadeIn">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-orange-100/30">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full flex items-center justify-center text-xl bg-white shadow-xs border border-orange-100 select-none shrink-0">
                {activeMember.avatar}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[9px] uppercase font-extrabold text-orange-600 tracking-wider font-mono">
                    Personalizar Perfil
                  </span>
                  <span className="bg-orange-500/10 text-orange-700 text-[8.5px] font-bold px-2 py-0.5 rounded-full uppercase font-mono">
                    {activeMember.relation}
                  </span>
                </div>
                <h4 className="text-xs font-black text-slate-800 font-sans">
                  Nombre: <span className="text-orange-700 font-black">{activeMember.name}</span>
                </h4>
              </div>
            </div>

            {/* Dynamic Inline Name input */}
            <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-orange-100 shadow-3xs">
              <span className="text-[10px] text-slate-400 font-bold uppercase font-mono">Editar:</span>
              <input
                id="sim-member-name"
                name="memberName"
                type="text"
                value={activeMember.name}
                onChange={(e) => handleUpdateName(activeMember.id, e.target.value)}
                className="w-28 text-xs border-0 p-0 font-bold text-slate-800 bg-transparent focus:ring-0 focus:outline-none"
                maxLength={14}
                placeholder="Nombre"
              />
            </div>
          </div>

          {/* Quick Avatar Emojis Tray */}
          <div className="space-y-2">
            <span className="text-[9.5px] text-slate-500 font-extrabold uppercase tracking-wider block font-mono">
              Elige un avatar para {activeMember.name}:
            </span>
            <div className="grid grid-cols-6 sm:grid-cols-9 md:grid-cols-12 gap-1.5">
              {avatarPresets.map((av) => (
                <button
                  key={av.emoji}
                  title={av.label}
                  onClick={() => handleChangeAvatar(activeMember.id, av.emoji, av.label)}
                  className={`h-9 w-full rounded-xl text-lg flex items-center justify-center transition-all cursor-pointer ${
                    activeMember.avatar === av.emoji
                      ? 'bg-orange-500 text-white scale-110 shadow-sm ring-2 ring-orange-500/20'
                      : 'bg-white text-slate-700 hover:bg-slate-100 hover:scale-105 border border-slate-200/50'
                  }`}
                >
                  {av.emoji}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Dynamic Vibe Explanation */}
        <p className="text-slate-600 text-xs leading-relaxed max-w-4xl font-sans pt-1 border-t border-slate-100">
          {role === 'padre' && (
            <>
              <strong>Vista de {activeMember.name} ({activeMember.relation}):</strong> Regular el tiempo de pantalla de tu hijo sin convertirte en un &ldquo;policía digital&rdquo; ni violar su privacidad. Con ByeBut, configuras <strong>Pactos</strong> (desafíos consensuados) y lo motivas positivamente reconociendo sus esfuerzos. Puedes ajustar las prioridades del hogar (ponderaciones) en el pilar derecho para reflejar tu enfoque pedagógico particular.
            </>
          )}
          {role === 'hijo' && (
            <>
              <strong>Vista de {activeMember.name} ({activeMember.relation}):</strong> Divertirte, demostrar tu autonomía y canjear tus hábitos reales y tiempo de estudio sin pantallas por recompensas pactadas con tus padres (como <em>ByeBut Coins</em>). El <strong>Hangar Escolar</strong> bloquea distracciones para que completes tus tareas rápido y con orgullo.
            </>
          )}
          {role === 'escuela' && (
            <>
              <strong>Vista de {activeMember.name} ({activeMember.relation}):</strong> Un aula concentrada y participativa. A través de la <strong>Alianza Escolar</strong>, certificas los bloques de enfoque profundo que el alumno realiza durante las horas lectivas, validando su esfuerzo de forma oficial para que sea recompensado en casa.
            </>
          )}
        </p>

        {/* Dynamic Interactive Checklist */}
        <div className="bg-slate-50 border border-slate-200/60 p-4.5 rounded-2xl space-y-3 text-left">
          <div className="flex justify-between items-center flex-wrap gap-2">
            <span className="text-[11px] font-extrabold text-slate-500 uppercase tracking-wider block">
              Misiones sugeridas para experimentar este rol:
            </span>
            {/* Completion status */}
            {(() => {
              const items = role === 'padre' 
                ? [simulationActions.createdPact, simulationActions.sentNudge, simulationActions.adjustedWeights, simulationActions.registeredHistory]
                : role === 'hijo'
                ? [simulationActions.claimedHabit, simulationActions.validatedChallenge, simulationActions.startedTimer, simulationActions.redeemedPrize]
                : [simulationActions.certifiedFocus];
              const completedCount = items.filter(Boolean).length;
              const allDone = completedCount === items.length;

              return (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-700">
                    Progreso del Rol: {completedCount}/{items.length}
                  </span>
                  {allDone ? (
                    <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2.5 py-1 rounded-lg flex items-center gap-1 animate-pulse">
                      🎖️ ¡Experiencia Completada!
                    </span>
                  ) : (
                    <div className="w-20 bg-slate-200 h-2 rounded-full overflow-hidden">
                      <div 
                        className="bg-orange-500 h-full transition-all duration-300" 
                        style={{ width: `${(completedCount / items.length) * 100}%` }}
                      ></div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {role === 'padre' && (
              <>
                <div className={`p-3 rounded-xl border transition-all ${simulationActions.createdPact ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900' : 'bg-white border-slate-200 text-slate-700'}`}>
                  <div className="flex items-center gap-2">
                    <span className="text-base">{simulationActions.createdPact ? '✅' : '👉'}</span>
                    <div className="text-xs font-semibold leading-snug">
                      1. Co-crear un Reto Familiar
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1 pl-6">
                    Usa la pestaña "Pactar" para diseñar un acuerdo y lanzarlo.
                  </p>
                </div>

                <div className={`p-3 rounded-xl border transition-all ${simulationActions.sentNudge ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900' : 'bg-white border-slate-200 text-slate-700'}`}>
                  <div className="flex items-center gap-2">
                    <span className="text-base">{simulationActions.sentNudge ? '✅' : '👉'}</span>
                    <div className="text-xs font-semibold leading-snug">
                      2. Enviar Nota de Aliento
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1 pl-6">
                    Ve a la pestaña "Alentar" y envíale un mensaje con coins a {kidMember.name}.
                  </p>
                </div>

                <div className={`p-3 rounded-xl border transition-all ${simulationActions.adjustedWeights ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900' : 'bg-white border-slate-200 text-slate-700'}`}>
                  <div className="flex items-center gap-2">
                    <span className="text-base">{simulationActions.adjustedWeights ? '✅' : '👉'}</span>
                    <div className="text-xs font-semibold leading-snug">
                      3. Personalizar Prioridades
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1 pl-6">
                    Abre "Personalizar Ponderaciones" en la columna derecha y mueve un slider.
                  </p>
                </div>

                <div className={`p-3 rounded-xl border transition-all ${simulationActions.registeredHistory ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900' : 'bg-white border-slate-200 text-slate-700'}`}>
                  <div className="flex items-center gap-2">
                    <span className="text-base">{simulationActions.registeredHistory ? '✅' : '👉'}</span>
                    <div className="text-xs font-semibold leading-snug">
                      4. Registrar en Historial
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1 pl-6">
                    Haz clic en "Registrar Día 📈" para guardar la sincronía del día.
                  </p>
                </div>
              </>
            )}

            {role === 'hijo' && (
              <>
                <div className={`p-3 rounded-xl border transition-all ${simulationActions.claimedHabit ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900' : 'bg-white border-slate-200 text-slate-700'}`}>
                  <div className="flex items-center gap-2">
                    <span className="text-base">{simulationActions.claimedHabit ? '✅' : '👉'}</span>
                    <div className="text-xs font-semibold leading-snug">
                      1. Reclamar Hábito Offline
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1 pl-6">
                    Haz clic en "¡Completé! ⭐" en hábitos como Almuerzo Conversado.
                  </p>
                </div>

                <div className={`p-3 rounded-xl border transition-all ${simulationActions.validatedChallenge ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900' : 'bg-white border-slate-200 text-slate-700'}`}>
                  <div className="flex items-center gap-2">
                    <span className="text-base">{simulationActions.validatedChallenge ? '✅' : '👉'}</span>
                    <div className="text-xs font-semibold leading-snug">
                      2. Validar Reto Familiar
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1 pl-6">
                    Abajo en "Retos Co-Creados", haz clic en tu botón para validar.
                  </p>
                </div>

                <div className={`p-3 rounded-xl border transition-all ${simulationActions.startedTimer ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900' : 'bg-white border-slate-200 text-slate-700'}`}>
                  <div className="flex items-center gap-2">
                    <span className="text-base">{simulationActions.startedTimer ? '✅' : '👉'}</span>
                    <div className="text-xs font-semibold leading-snug">
                      3. Iniciar Enfoque Escolar
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1 pl-6">
                    Inicia el cronómetro del Hangar Escolar y simula completarlo.
                  </p>
                </div>

                <div className={`p-3 rounded-xl border transition-all ${simulationActions.redeemedPrize ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900' : 'bg-white border-slate-200 text-slate-700'}`}>
                  <div className="flex items-center gap-2">
                    <span className="text-base">{simulationActions.redeemedPrize ? '✅' : '👉'}</span>
                    <div className="text-xs font-semibold leading-snug">
                      4. Solicitar Recompensa
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1 pl-6">
                    En la tienda virtual, solicita "Tarde de fútbol" usando tus Coins.
                  </p>
                </div>
              </>
            )}

            {role === 'escuela' && (
              <>
                <div className={`p-3 rounded-xl border transition-all ${simulationActions.certifiedFocus ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900' : 'bg-white border-slate-200 text-slate-700'} col-span-1 md:col-span-2 lg:col-span-4`}>
                  <div className="flex items-center gap-2">
                    <span className="text-base">{simulationActions.certifiedFocus ? '✅' : '👉'}</span>
                    <div className="text-xs font-semibold leading-snug">
                      Certificar Concentración Docente
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1 pl-6">
                    <strong>Paso a paso:</strong> 1. Cambia a "Hijo 👦" ➔ 2. Inicia un Enfoque Escolar y simula completarlo ➔ 3. Regresa a esta pestaña "Escuela 🏫" ➔ 4. Aprueba la solicitud de {kidMember.name} en la bandeja de entrada.
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Main Experience Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* LEFT COLUMN: SCORE & PRIMARY ACTIONS */}
        <div className="lg:col-span-8 space-y-6">
          <AnimatePresence mode="wait">
            {/* PARENT DASHBOARD EXPERIENCE */}
            {role === 'padre' && (
              <motion.div
                key="padre"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
                className="space-y-6"
                id="simulator-parent-workspace"
              >
              {/* Header Info */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                <div className="flex justify-between items-center pb-4 border-b border-slate-100">
                  <h3 className="font-bold text-slate-800 text-lg font-display flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-orange-600" />
                    Panel de Control Parental Formativo
                  </h3>
                  <button
                    onClick={handleExportData}
                    className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors border border-slate-200 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar Reporte Familiar
                  </button>
                </div>

                {/* Challenges Section */}
                <div className={`space-y-4 p-4 rounded-3xl transition-all ${
                  tourActive && tourStep === 3
                    ? 'ring-4 ring-amber-500 scale-[1.01] bg-amber-50/20 border border-amber-300 shadow-md shadow-amber-500/10'
                    : ''
                }`}>
                  <div className="flex justify-between items-center">
                    <h4 className="font-bold text-slate-700 text-xs uppercase tracking-wider font-sans">
                      Desafíos Activos de la Semana
                    </h4>
                    <span className="text-[10px] text-orange-600 font-bold font-mono">
                      Ambas partes deben presionar su botón para validar el acuerdo.
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {challenges.map((c) => (
                      <div key={c.id} className="bg-slate-50 p-5 rounded-2xl border border-slate-200/60 space-y-3 flex flex-col justify-between">
                        <div className="space-y-1">
                          <div className="flex justify-between items-start gap-2">
                            <h5 className="font-bold text-slate-900 text-sm font-display flex flex-wrap items-center gap-1.5">
                              {c.title}
                              {c.isCustom && (
                                <span className="bg-orange-500 text-white text-[8px] font-bold px-1.5 py-0.5 rounded-md uppercase tracking-wider flex items-center gap-0.5 shrink-0">
                                  <Sparkles className="w-2.5 h-2.5 fill-white" />
                                  Personalizado
                                </span>
                              )}
                            </h5>
                            <span className="bg-orange-50 text-orange-700 text-[9px] font-mono font-bold px-2 py-0.5 rounded-full shrink-0">
                              +{c.xpReward} XP
                            </span>
                          </div>
                          <p className="text-slate-600 text-xs leading-relaxed font-sans">{c.description}</p>
                        </div>

                        {/* Status elements */}
                        <div className="pt-2 border-t border-slate-100/80 space-y-3">
                          <div className="flex justify-between text-[10px] font-semibold text-slate-500">
                            <span>Madre/Padre: {c.completedParents ? '✅ Completado' : '⏳ Pendiente'}</span>
                            <span>Hijo: {c.completedKids ? '✅ Completado' : '⏳ Pendiente'}</span>
                          </div>

                          {c.status === 'completed' ? (
                            <div className="w-full text-center py-2 bg-emerald-100 text-emerald-800 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5">
                              <CheckCircle className="w-4 h-4 text-emerald-600" />
                              Desafío Exitoso Completado
                            </div>
                          ) : (
                            <button
                              onClick={() => handleValidateChallenge(c.id, 'parents')}
                              disabled={c.completedParents}
                              className={`w-full py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                c.completedParents
                                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                  : 'bg-orange-500 hover:bg-orange-600 text-white shadow-md shadow-orange-500/10'
                              }`}
                            >
                              {c.completedParents ? 'Esperando al Hijo/a' : 'Validar mi cumplimiento'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Smart Recommendations */}
              <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 text-white p-6 rounded-3xl border border-slate-800 space-y-4">
                <div className="flex justify-between items-center pb-3 border-b border-slate-800/60">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-amber-400 fill-amber-400" />
                    <h4 className="font-bold font-display text-sm">
                      Asistente de Inteligencia Empática para Padres
                    </h4>
                  </div>
                  <div className="flex gap-1.5">
                    {recommendations.map((_, idx) => (
                      <button
                        key={idx}
                        onClick={() => setActiveRecIndex(idx)}
                        className={`w-2.5 h-2.5 rounded-full transition-all cursor-pointer ${
                          activeRecIndex === idx ? 'bg-amber-400 w-5' : 'bg-slate-700 hover:bg-slate-600'
                        }`}
                      ></button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <span className="bg-orange-500/30 text-orange-300 text-[9px] font-mono font-bold px-2 py-0.5 rounded-full border border-orange-500/20 uppercase">
                    Evento: {recommendations[activeRecIndex].trigger}
                  </span>
                  <p className="text-slate-200 text-xs md:text-sm leading-relaxed font-sans italic">
                    &ldquo;{recommendations[activeRecIndex].suggestion}&rdquo;
                  </p>
                  <div className="text-[10px] font-semibold text-amber-300 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-amber-400" />
                    Enfoque Psicopedagógico: No autoritario, formativo y basado en metas compartidas.
                  </div>
                </div>
              </div>

              {/* Approve Rewards Section */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider font-sans">
                  Aprobación de Premios Solicitados
                </h4>
                <div className="space-y-3">
                  {rewardRequests.map((req) => (
                    <div key={req.id} className="flex justify-between items-center p-4 bg-slate-50 rounded-2xl border border-slate-200/60">
                      <div>
                        <h5 className="font-bold text-slate-900 text-xs md:text-sm font-display">{req.title}</h5>
                        <p className="text-slate-400 text-[10px] mt-0.5">Costo: {req.cost} ByeBut Coins</p>
                      </div>

                      <div className="flex items-center gap-2">
                        {req.status === 'approved' ? (
                          <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-3 py-1 rounded-full uppercase">
                            Aprobado para Canje
                          </span>
                        ) : (
                          <>
                            <button
                              onClick={() => handleApproveReward(req.id, req.title)}
                              className="px-3.5 py-1.5 bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold rounded-xl shadow-md shadow-orange-500/10 transition-all cursor-pointer"
                            >
                              Aprobar Premio
                            </button>
                            <button
                              onClick={() => {
                                showToast(`Se iniciará una charla familiar constructiva para ajustar las metas de ${req.title}.`);
                              }}
                              className="px-3.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-bold rounded-xl transition-all cursor-pointer"
                            >
                              Conversar
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* CAJA DE HERRAMIENTAS DE CRIANZA POSITIVA */}
              <div className={`bg-white p-6 rounded-3xl border transition-all space-y-6 ${
                tourActive && tourStep === 2 && role === 'padre'
                  ? 'ring-4 ring-amber-500 scale-[1.01] border-amber-400 shadow-lg shadow-amber-500/15'
                  : 'border-slate-200/80 shadow-xs'
              }`} id="parents-positive-toolkit">
                <div className="border-b border-slate-100 pb-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div>
                    <h4 className="font-bold text-slate-800 text-sm font-display flex items-center gap-1.5">
                      <Sliders className="w-4.5 h-4.5 text-orange-600" />
                      Caja de Herramientas de Crianza Activa
                    </h4>
                    <p className="text-slate-500 text-[11px] font-sans mt-0.5">
                      Herramientas formativas para orientar los hábitos de tus hijos sin espionaje ni autoritarismo.
                    </p>
                  </div>
                  
                  {/* Tool selection tabs */}
                  <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200/60 shrink-0 w-full md:w-auto overflow-x-auto">
                    <button
                      onClick={() => setActiveParentToolTab('pactar')}
                      className={`flex-1 md:flex-initial px-3 py-2 rounded-lg text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                        activeParentToolTab === 'pactar'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                      id="tab-co-create"
                    >
                      Pactar Reto
                    </button>
                    <button
                      onClick={() => setActiveParentToolTab('intercambio')}
                      className={`flex-1 md:flex-initial px-3 py-2 rounded-lg text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                        activeParentToolTab === 'intercambio'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                      id="tab-exchange"
                    >
                      Intercambiar
                    </button>
                    <button
                      onClick={() => setActiveParentToolTab('toque')}
                      className={`flex-1 md:flex-initial px-3 py-2 rounded-lg text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                        activeParentToolTab === 'toque'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                      id="tab-curfew"
                    >
                      Hangar Sueño
                    </button>
                    <button
                      onClick={() => setActiveParentToolTab('aliento')}
                      className={`flex-1 md:flex-initial px-3 py-2 rounded-lg text-[10px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                        activeParentToolTab === 'aliento'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                      id="tab-encouragement"
                    >
                      Buzón Aliento 💌
                    </button>
                  </div>
                </div>

                {/* TAB 1: CO-CREACION DE RETOS */}
                {activeParentToolTab === 'pactar' && (
                  <div className="space-y-4 animate-fadeIn">
                    <div className="bg-orange-50/50 p-4 rounded-2xl border border-orange-100/60 space-y-1.5 text-left">
                      <span className="text-[9px] bg-orange-100 text-orange-800 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider font-mono">
                        Herramienta de Asamblea Familiar
                      </span>
                      <h5 className="font-bold text-slate-900 text-xs font-display">Creador de Acuerdos Mutuos</h5>
                      <p className="text-slate-600 text-[11px] font-sans leading-relaxed">
                        Los límites impuestos generan conflicto; los acuerdos negociados fomentan la responsabilidad. Define junto a tu hijo/a un desafío constructivo para la semana. ¡Aparecerá inmediatamente en su panel de compromisos!
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Left Inputs */}
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <label htmlFor="sim-custom-title" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">1. Título del Reto / Pacto:</label>
                          <input
                            id="sim-custom-title"
                            name="customTitle"
                            type="text"
                            value={customTitle}
                            onChange={(e) => setCustomTitle(e.target.value)}
                            placeholder="Ej: Cenar conversando sin pantallas, 45 min de lectura"
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent font-sans"
                          />
                        </div>

                        <div className="space-y-1">
                          <label htmlFor="sim-custom-category" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">2. Categoría de Hábito:</label>
                          <select
                            id="sim-custom-category"
                            name="customCategory"
                            value={customCategory}
                            onChange={(e) => setCustomCategory(e.target.value as any)}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent font-sans cursor-pointer"
                          >
                            <option value="pantallas">📱 Regulación Inteligente (pantallas)</option>
                            <option value="almuerzos">🍽️ Comida en Familia sin Celular (almuerzos)</option>
                            <option value="sueno">🌙 Higiene del Sueño Reparador (sueno)</option>
                            <option value="movimiento">🏃 Deporte o Actividad Física (movimiento)</option>
                            <option value="lectura">📚 Tiempo de Lectura Analógica (lectura)</option>
                          </select>
                        </div>
                      </div>

                      {/* Right Inputs */}
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">3. Descripción del Compromiso:</label>
                          <textarea
                            value={customDesc}
                            onChange={(e) => setCustomDesc(e.target.value)}
                            placeholder="Ej: Durante la cena, todos colocamos los celulares en el Hangar para hablar sobre cómo estuvo nuestro día."
                            rows={2}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent font-sans resize-none"
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between items-center mb-1">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">4. Recompensa al Completar:</label>
                            <span className="text-xs text-orange-600 font-bold font-mono">{customXp} XP</span>
                          </div>
                          <input
                            id="sim-custom-xp"
                            name="customXp"
                            type="range"
                            min="50"
                            max="500"
                            step="50"
                            value={customXp}
                            onChange={(e) => setCustomXp(Number(e.target.value))}
                            className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-orange-500"
                          />
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={handleCreateCustomChallenge}
                      className="w-full py-3 bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs rounded-xl shadow-md shadow-orange-500/10 hover:shadow-lg hover:shadow-orange-500/15 transition-all flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider"
                    >
                      <CalendarPlus className="w-4 h-4" />
                      Lanzar este Reto al Equipo Familiar
                    </button>
                  </div>
                )}

                {/* TAB 2: INTERCAMBIO DE ESFUERZOS */}
                {activeParentToolTab === 'intercambio' && (
                  <div className="space-y-4 animate-fadeIn">
                    <div className="bg-emerald-50/50 p-4 rounded-2xl border border-emerald-100/60 space-y-1.5 text-left">
                      <span className="text-[9px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider font-mono">
                        Dopamina de Esfuerzo (Lenta) vs Pantalla (Rápida)
                      </span>
                      <h5 className="font-bold text-slate-900 text-xs font-display">Intercambio de Tiempo Saludable</h5>
                      <p className="text-slate-600 text-[11px] font-sans leading-relaxed">
                        Compensa las actividades analógicas y desconectadas de tu hijo. Fomentar la lectura, el deporte o la colaboración en el hogar genera monedas de bienestar que pueden canjearse de forma voluntaria.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">1. Actividad Analógica Realizada:</label>
                          <div className="grid grid-cols-2 gap-2">
                            {[
                              'Lectura Analógica 📚',
                              'Práctica Deportiva ⚽',
                              'Tareas de la Casa 🧹',
                              'Instrumento Musical 🎹',
                              'Juego Libre al Aire Libre 🌳',
                              'Manualidad / Dibujo 🎨'
                            ].map((act) => (
                              <button
                                key={act}
                                onClick={() => setOfflineActivity(act)}
                                className={`p-2 rounded-xl text-[11px] font-semibold border transition-all text-left cursor-pointer ${
                                  offlineActivity === act
                                    ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100/80'
                                }`}
                              >
                                {act}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex justify-between">
                            <label htmlFor="sim-offline-duration" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">2. Tiempo Dedicado:</label>
                            <span className="text-xs text-emerald-600 font-bold font-mono">{offlineDuration} minutos</span>
                          </div>
                          <input
                            id="sim-offline-duration"
                            name="offlineDuration"
                            type="range"
                            min="15"
                            max="120"
                            step="15"
                            value={offlineDuration}
                            onChange={(e) => setOfflineDuration(Number(e.target.value))}
                            className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
                          />
                        </div>
                      </div>

                      {/* Resulting coins calculator */}
                      <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200/80 space-y-4 text-left">
                        <h6 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Compensación ByeBut sugerida:</h6>
                        
                        <div className="grid grid-cols-2 gap-3">
                          <div className="p-3 bg-white rounded-xl border border-slate-100 text-center space-y-0.5 shadow-2xs">
                            <span className="text-[9px] text-slate-400 font-semibold block">Minutos de Pantalla</span>
                            <span className="text-lg font-extrabold text-slate-800 font-mono block">
                              +{Math.round(offlineDuration * 0.5)} min
                            </span>
                            <span className="text-[8px] text-emerald-600 font-medium block">Uso con Propósito</span>
                          </div>

                          <div className="p-3 bg-white rounded-xl border border-slate-100 text-center space-y-0.5 shadow-2xs">
                            <span className="text-[9px] text-slate-400 font-semibold block">Monedas Recibidas</span>
                            <span className="text-lg font-extrabold text-amber-600 font-mono flex items-center justify-center gap-1">
                              <Coins className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                              +{Math.round(offlineDuration * 0.75)}
                            </span>
                            <span className="text-[8px] text-slate-400 block">Canje en Catálogo</span>
                          </div>
                        </div>

                        <button
                          onClick={handleApplyOfflineEffort}
                          className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-600/10 hover:shadow-lg transition-all cursor-pointer uppercase tracking-wider"
                        >
                          🎁 Abonar Premio a {kidMember.name}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 3: HANGAR DE SUEÑO */}
                {activeParentToolTab === 'toque' && (
                  <div className="space-y-4 animate-fadeIn">
                    <div className="bg-slate-900 text-white p-4 rounded-2xl border border-slate-800 space-y-1.5 text-left">
                      <span className="text-[9px] bg-orange-500/20 text-orange-300 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider font-mono border border-orange-500/20">
                        Higiene del Sueño Familiar
                      </span>
                      <h5 className="font-bold text-white text-xs font-display">Carga Protegida en Hangar Común</h5>
                      <p className="text-slate-300 text-[11px] font-sans leading-relaxed">
                        El desvelo por notificaciones nocturnas afecta a millones de niños. Con la app ByeBut, la familia acuerda que los celulares descansan juntos de noche en un lugar común (la cocina o sala). ¡Evita la tentación nocturna sin sermones!
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Controls */}
                      <div className="space-y-3.5 text-left">
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label htmlFor="sim-curfew-start" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Hora Desconexión:</label>
                            <input
                              id="sim-curfew-start"
                              name="curfewStart"
                              type="time"
                              value={curfewStart}
                              onChange={(e) => setCurfewStart(e.target.value)}
                              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent font-sans cursor-pointer"
                            />
                          </div>

                          <div className="space-y-1">
                            <label htmlFor="sim-curfew-end" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Hora de Despertar:</label>
                            <input
                              id="sim-curfew-end"
                              name="curfewEnd"
                              type="time"
                              value={curfewEnd}
                              onChange={(e) => setCurfewEnd(e.target.value)}
                              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent font-sans cursor-pointer"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label htmlFor="sim-curfew-message" className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Mensaje de Conexión de Padres:</label>
                          <input
                            id="sim-curfew-message"
                            name="curfewNudgeMessage"
                            type="text"
                            value={curfewNudgeMessage}
                            onChange={(e) => setCurfewNudgeMessage(e.target.value)}
                            placeholder={`Ej: ¡Buenas noches ${kidMember.name}! Descansa que mañana jugamos juntos.`}
                            className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-transparent font-sans"
                          />
                        </div>
                      </div>

                      {/* Simulation Actions */}
                      <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 flex flex-col justify-between space-y-4 text-left">
                        <div className="space-y-1">
                          <h6 className="text-xs font-bold text-slate-800 font-display flex items-center gap-1.5">
                            <Moon className="w-4 h-4 text-slate-700" />
                            Toque de Queda Interactivo
                          </h6>
                          <p className="text-[10px] text-slate-500 font-sans leading-relaxed">
                            Simula activar el Hangar nocturno. Al encenderlo, si cambias a la <strong>Vista del Hijo</strong> verás el bloqueo educativo con tu mensaje empático.
                          </p>
                        </div>

                        <button
                          onClick={() => {
                            setCurfewActive(!curfewActive);
                            if (!curfewActive) {
                              handleProgressMedal('medal-3'); // Increment sleep hygiene medal progress
                              showToast("🛌 Hangar Activo. Cambia a 'Vista del Hijo/a' en el selector superior para ver la pantalla protectora.");
                            } else {
                              showToast("☀️ Toque de queda inactivo. Los dispositivos volvieron al modo habitual.");
                            }
                          }}
                          className={`w-full py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                            curfewActive
                              ? 'bg-red-600 hover:bg-red-700 text-white shadow-md'
                              : 'bg-slate-900 hover:bg-slate-800 text-white shadow-md'
                          }`}
                        >
                          {curfewActive ? '🔓 Desactivar Bloqueo de Sueño' : '🛌 Activar Simulación Hangar Nocturno'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: BUZÓN DE ALIENTO Y GRATITUD */}
                {activeParentToolTab === 'aliento' && (
                  <div className="space-y-4 animate-fadeIn">
                    <div className="bg-amber-50/50 p-4 rounded-2xl border border-amber-100/60 space-y-1.5 text-left">
                      <span className="text-[9px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider font-mono">
                        Mejora 2: Conexión Empática
                      </span>
                      <h5 className="font-bold text-slate-900 text-xs font-display">Buzón de Mensajes de Aliento y Gratitud</h5>
                      <p className="text-slate-600 text-[11px] font-sans leading-relaxed">
                        Los límites necesitan una base de afecto para funcionar. En lugar de alertas punitivas, envía una nota sorpresa de apoyo a tu hijo y acompáñala con un incentivo de ByeBut Coins para reconocer su esfuerzo offline.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Left: Send note form */}
                      <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200/60 text-left">
                        <h6 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Escribir Nota de Aliento:</h6>
                        
                        <div className="space-y-1">
                          <label htmlFor="sim-msg-title" className="text-[9px] font-bold text-slate-500">Título / Motivo:</label>
                          <input
                            id="sim-msg-title"
                            name="newParentMsgTitle"
                            type="text"
                            placeholder="Ej: ¡Buen esfuerzo en el partido de hoy! ⚽"
                            value={newParentMsgTitle}
                            onChange={(e) => setNewParentMsgTitle(e.target.value)}
                            className="w-full p-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-1 focus:ring-orange-500"
                          />
                        </div>

                        <div className="space-y-1">
                          <label htmlFor="sim-msg-badge" className="text-[9px] font-bold text-slate-500">Insignia Emocional:</label>
                          <select
                            id="sim-msg-badge"
                            name="newParentMsgBadge"
                            value={newParentMsgBadge}
                            onChange={(e) => setNewParentMsgBadge(e.target.value)}
                            className="w-full p-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none"
                          >
                            <option value="Lectura de Oro 📚">Lectura de Oro 📚</option>
                            <option value="Capitán de Sobremesa 🍽️">Capitán de Sobremesa 🍽️</option>
                            <option value="Estrella del Deporte 🏃">Estrella del Deporte 🏃</option>
                            <option value="Superador de Pantallas 📵">Superador de Pantallas 📵</option>
                            <option value="Corazón Colaborador ❤️">Corazón Colaborador ❤️</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[9px] font-bold text-slate-500">Mensaje de Apoyo:</label>
                          <textarea
                            placeholder="Ej: Te vi ayudar hoy en la cena sin celular en mano. Me encanta ver cómo te comprometés con la familia."
                            value={newParentMsgText}
                            onChange={(e) => setNewParentMsgText(e.target.value)}
                            rows={3}
                            className="w-full p-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none resize-none"
                          />
                        </div>

                        <div className="space-y-1">
                          <div className="flex justify-between text-[9px] font-bold text-slate-500">
                            <span>Incentivo Extra (Regalar Monedas):</span>
                            <span className="text-amber-600 font-mono font-bold">+{newParentMsgCoins} Coins</span>
                          </div>
                          <input
                            id="sim-msg-coins"
                            name="newParentMsgCoins"
                            type="range"
                            min="5"
                            max="30"
                            step="5"
                            value={newParentMsgCoins}
                            onChange={(e) => setNewParentMsgCoins(Number(e.target.value))}
                            className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-amber-500"
                          />
                        </div>

                        <button
                          onClick={handleSendParentMessage}
                          className="w-full py-2 bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Enviar al Buzón de {kidMember.name}
                        </button>
                      </div>

                      {/* Right: History & Replies */}
                      <div className="space-y-3 text-left">
                        <h6 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">Historial de Notas de Aliento:</h6>
                        <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                          {messages.map((m) => (
                            <div key={m.id} className="p-3 bg-white rounded-xl border border-slate-200/80 space-y-2 text-xs">
                              <div className="flex justify-between items-start">
                                <div>
                                  <h6 className="font-bold text-slate-900">{m.title}</h6>
                                  <span className="text-[8px] text-slate-400">{m.timestamp}</span>
                                </div>
                                <span className="bg-amber-50 text-amber-700 text-[8px] font-mono font-bold px-1.5 py-0.5 rounded-full border border-amber-200">
                                  {m.badge} (+{m.coinBonus} C)
                                </span>
                              </div>
                              <p className="text-slate-600 leading-relaxed font-sans text-[11px]">{m.text}</p>
                              <div className="pt-2 border-t border-slate-100 flex justify-between items-center text-[10px]">
                                <span className={m.claimed ? "text-emerald-600 font-bold" : "text-amber-600 font-semibold animate-pulse"}>
                                  {m.claimed ? `Reclamado por ${kidMember.name} ✅` : "Pendiente de lectura ⏳"}
                                </span>
                              </div>
                              {m.reply && (
                                <div className="p-2 bg-emerald-50 border border-emerald-100 rounded-lg space-y-0.5">
                                  <span className="text-[8px] font-bold text-emerald-800 uppercase tracking-wider block">Respuesta de {kidMember.name} ❤️:</span>
                                  <p className="text-emerald-900 italic font-sans text-[10px] leading-relaxed">&ldquo;{m.reply}&rdquo;</p>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* MEJORA 3: MISIONES ESPECIALES DE FIN DE SEMANA */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4 animate-fadeIn" id="weekend-quests-section">
                <div className="pb-3 border-b border-slate-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                  <div>
                    <h4 className="font-bold text-slate-800 text-sm font-display flex items-center gap-1.5">
                      <Award className="w-5 h-5 text-orange-500" />
                      Misiones de Fin de Semana (Co-creación Aventuras)
                    </h4>
                    <p className="text-slate-500 text-[11px] font-sans mt-0.5">
                      Sustituyan las pantallas pasivas con misiones lúdicas colaborativas de gran recompensa.
                    </p>
                  </div>
                  <span className="bg-orange-500 text-white text-[8px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider">
                    Fomento Familiar Cohesivo
                  </span>
                </div>

                {/* Main View: list of quests or active quest tracking */}
                {(() => {
                  const activeQuest = quests.find(q => q.status === 'active');
                  const completedQuests = quests.filter(q => q.status === 'completed');

                  if (activeQuest) {
                    const doneCount = activeQuest.tasks.filter(t => t.done).length;
                    const pct = Math.round((doneCount / activeQuest.tasks.length) * 100);

                    return (
                      <div className="bg-gradient-to-br from-amber-50 to-orange-50/30 p-5 rounded-2xl border border-orange-200/50 space-y-4 text-left animate-fadeIn">
                        <div className="flex justify-between items-start gap-4">
                          <div className="space-y-1 flex-1">
                            <span className="text-[9px] bg-orange-100 text-orange-800 font-bold px-2 py-0.5 rounded-full uppercase tracking-wider font-mono">
                              Aventura en Curso 🏕️
                            </span>
                            <h5 className="font-bold text-slate-900 text-base font-display flex items-center gap-1.5">
                              <span className="text-xl">{activeQuest.emoji}</span>
                              {activeQuest.title}
                            </h5>
                            <p className="text-slate-600 text-xs font-sans leading-relaxed">{activeQuest.description}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-xs text-orange-600 font-bold block">+{activeQuest.xpReward} XP</span>
                            <span className="text-[10px] text-amber-600 font-bold flex items-center justify-end gap-0.5">
                              <Coins className="w-3 h-3 fill-amber-500 text-amber-500" />
                              +{activeQuest.coinsReward} C
                            </span>
                          </div>
                        </div>

                        {/* Checklist */}
                        <div className="space-y-2.5 pt-2">
                          <h6 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Tareas de Misión (Completen en Equipo):</h6>
                          <div className="space-y-2">
                            {activeQuest.tasks.map(t => (
                              <button
                                key={t.id}
                                onClick={() => handleToggleQuestTask(activeQuest.id, t.id)}
                                className="w-full flex items-start gap-2.5 p-3 bg-white hover:bg-slate-50 rounded-xl border border-slate-200/80 transition-all text-left group cursor-pointer"
                              >
                                <div className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition-all ${
                                  t.done ? 'bg-orange-500 border-orange-500 text-white' : 'border-slate-300 group-hover:border-slate-400 bg-white'
                                }`}>
                                  {t.done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                </div>
                                <span className={`text-xs font-medium font-sans leading-relaxed flex-1 ${t.done ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                                  {t.text}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Progress Bar */}
                        <div className="space-y-1.5 pt-2">
                          <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                            <span>Progreso de Aventura</span>
                            <span>{doneCount} de {activeQuest.tasks.length} completados ({pct}%)</span>
                          </div>
                          <div className="w-full bg-slate-200/70 rounded-full h-2 overflow-hidden">
                            <div className="bg-orange-500 h-full transition-all duration-300" style={{ width: `${pct}%` }}></div>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex gap-2 pt-2">
                          <button
                            onClick={() => handleCompleteQuest(activeQuest.id, activeQuest.title, activeQuest.xpReward, activeQuest.coinsReward)}
                            disabled={pct < 100}
                            className={`flex-1 py-3 text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer ${
                              pct < 100
                                ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                                : 'bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white shadow-orange-500/10'
                            }`}
                          >
                            <Sparkles className="w-4 h-4 text-white fill-white animate-spin" style={{ animationDuration: '3s' }} />
                            ¡Completar Aventura y Reclamar Premio!
                          </button>
                          <button
                            onClick={() => {
                              setQuests(prev => prev.map(q => q.id === activeQuest.id ? { ...q, status: 'inactive' } : q));
                              showToast("Aventura pospuesta.");
                            }}
                            className="px-3 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded-xl text-xs font-bold transition-all cursor-pointer"
                          >
                            Pausar
                          </button>
                        </div>
                      </div>
                    );
                  }

                  // If no active quest
                  return (
                    <div className="space-y-3 text-left animate-fadeIn">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {quests.map(q => (
                          <div
                            key={q.id}
                            className={`p-4 bg-slate-50 border rounded-2xl flex flex-col justify-between space-y-3 transition-all ${
                              q.status === 'completed'
                                ? 'border-emerald-200 opacity-75 bg-emerald-50/20'
                                : 'border-slate-200/60 hover:border-slate-300'
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="flex justify-between items-start">
                                <span className="text-2xl">{q.emoji}</span>
                                {q.status === 'completed' ? (
                                  <span className="bg-emerald-100 text-emerald-800 text-[8px] font-bold px-2 py-0.5 rounded-full uppercase font-sans">
                                    Hecha ✅
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-orange-600 font-bold font-mono">
                                    +{q.xpReward} XP
                                  </span>
                                )}
                              </div>
                              <h5 className="font-bold text-slate-900 text-xs font-display">{q.title}</h5>
                              <p className="text-slate-500 text-[10px] leading-relaxed font-sans">{q.description}</p>
                            </div>

                            {q.status === 'completed' ? (
                              <button
                                disabled
                                className="w-full py-1.5 bg-emerald-100 text-emerald-800 rounded-xl text-[10px] font-bold cursor-not-allowed"
                              >
                                Misión Completada
                              </button>
                            ) : (
                              <button
                                onClick={() => handleActivateQuest(q.id)}
                                className="w-full py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl text-[10px] font-bold transition-colors cursor-pointer"
                              >
                                Lanzar Aventura
                              </button>
                            )}
                          </div>
                        ))}
                      </div>

                      {completedQuests.length > 0 && (
                        <div className="text-center pt-2 text-xs font-bold text-emerald-600 flex items-center justify-center gap-1.5">
                          <CheckCircle className="w-4 h-4 text-emerald-600" />
                          ¡Gran trabajo! Han completado {completedQuests.length} aventuras lúdicas este mes.
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </motion.div>
          )}

          {/* KID/TEENS WORKSPACE EXPERIENCE */}
          {role === 'hijo' && (
            <motion.div
              key="hijo"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: "easeInOut" }}
              className="space-y-6"
              id="simulator-kid-workspace"
            >
              {curfewActive ? (
                <div className="bg-slate-950 text-white p-8 rounded-3xl border border-slate-800 shadow-2xl text-center space-y-6 py-12 animate-fadeIn">
                  <div className="w-20 h-20 bg-orange-500/10 text-orange-400 border border-orange-500/30 rounded-full flex items-center justify-center mx-auto animate-pulse">
                    <Moon className="w-10 h-10" />
                  </div>
                  
                  <div className="space-y-2 max-w-md mx-auto">
                    <span className="bg-orange-500/20 text-orange-300 border border-orange-500/20 text-[9px] font-mono font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                      🦉 Estación del Sueño ByeBut Hangar Activa
                    </span>
                    <h3 className="text-2xl font-bold font-display text-white">Es hora de un descanso real</h3>
                    <p className="text-slate-300 text-xs font-sans leading-relaxed">
                      Este dispositivo está durmiendo plácidamente junto a los de tus papás en el Hangar Familiar para proteger tu sueño y asegurar un despertar lleno de energía.
                    </p>
                  </div>

                  {/* Nudge message received from parents */}
                  <div className="p-4 bg-slate-900/60 rounded-2xl border border-slate-800 max-w-sm mx-auto space-y-1">
                    <span className="text-[9px] text-orange-400 font-bold uppercase tracking-wider block">Mensaje de Conexión de tus Padres:</span>
                    <p className="text-xs text-slate-200 font-sans italic">
                      &ldquo;{curfewNudgeMessage}&rdquo;
                    </p>
                  </div>

                  <div className="pt-2 flex flex-col sm:flex-row justify-center gap-3 max-w-sm mx-auto">
                    <button
                      onClick={() => {
                        setCurfewActive(false);
                        showToast("Simulación de toque de queda desactivada por el hijo.");
                      }}
                      className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl border border-slate-700 transition-colors cursor-pointer"
                    >
                      🔓 Apagar Simulación de Sueño
                    </button>
                    <button
                      onClick={() => {
                        showToast("🎧 Iniciando sonidos de lluvia y audiolibro analógico en la app...");
                      }}
                      className="px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      🎧 Sonidos para Relajarse
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 font-sans">
                    * En la app real, el botón de llamadas de emergencia siempre permanece activo para garantizar la seguridad de los niños.
                  </p>
                </div>
              ) : (
                <>
                  {/* Gamified header */}
                  <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-slate-100">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center text-orange-700 font-bold font-display text-lg">
                          👾
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-900 text-sm font-display">
                            Tu Personaje: {avatarPreset}
                          </h3>
                          <p className="text-slate-500 text-xs">
                            Nivel 4: Explorador del Mundo Real
                          </p>
                        </div>
                      </div>

                      {/* Avatar preset selector */}
                      <div className="flex flex-wrap gap-2">
                        {['🐱 Gato Futbolista', '🦉 Búho Lector', '🦁 León del Parque'].map((av) => (
                          <button
                            key={av}
                            onClick={() => {
                              setAvatarPreset(av);
                              showToast(`Avatar cambiado a ${av}!`);
                            }}
                            className={`px-3 py-1 rounded-full text-[10px] font-bold transition-all cursor-pointer ${
                              avatarPreset === av
                                ? 'bg-orange-500 text-white shadow-sm'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {av}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Habit Logging Section */}
                    <div className="space-y-4">
                      <div className="flex justify-between items-center">
                        <h4 className="font-bold text-slate-700 text-xs uppercase tracking-wider font-sans">
                          Hábitos del Mundo Real: Gana XP y Coins
                        </h4>
                        <button
                          onClick={handleResetHabits}
                          className="text-[10px] text-slate-400 hover:text-orange-600 font-bold uppercase transition-all cursor-pointer"
                        >
                          Reiniciar Hábitos
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {habits.map((h) => (
                          <div key={h.id} className="bg-slate-50 p-4 rounded-2xl border border-slate-200/60 flex justify-between items-center">
                            <div className="space-y-1">
                              <span className="text-[9px] bg-orange-50 text-orange-700 font-bold px-2 py-0.5 rounded-full uppercase">
                                {h.category}
                              </span>
                              <h5 className="font-bold text-slate-900 text-xs md:text-sm font-display">{h.name}</h5>
                              <p className="text-slate-400 text-[10px]">Recompensa: +{h.xp} XP / +{Math.floor(h.xp / 2)} Coins</p>
                            </div>

                            <button
                              onClick={() => handleClaimHabit(h.id)}
                              disabled={h.claimedToday}
                              className={`p-2.5 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer ${
                                h.claimedToday
                                  ? 'bg-emerald-100 text-emerald-800 font-semibold'
                                  : 'bg-orange-500 hover:bg-orange-600 text-white'
                              }`}
                            >
                              {h.claimedToday ? 'Reclamado ✅' : '¡Completé! ⭐'}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* MEJORA 4: CRONÓMETRO DE ENFOQUE PROFUNDO (POMODORO) */}
                  <div className="bg-slate-900 text-white p-6 rounded-3xl border border-slate-800 space-y-4 shadow-xl">
                    <div className="pb-3 border-b border-slate-800/80 flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <BookOpen className="w-5 h-5 text-indigo-400" />
                        <h4 className="font-bold font-display text-sm">
                          Hangar Escolar & Cronómetro de Enfoque Profundo 📚
                        </h4>
                      </div>
                      <span className="bg-indigo-500/20 text-indigo-300 border border-indigo-500/20 text-[9px] font-mono font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                        Foco Académico Blindado
                      </span>
                    </div>

                    {!focusTimerActive ? (
                      <div className="space-y-4 text-left animate-fadeIn">
                        <p className="text-slate-300 text-xs font-sans leading-relaxed">
                          ¿Hora de estudiar o hacer la tarea? Activa el **Hangar Escolar**. Tu teléfono físico quedará resguardado, bloqueando las notificaciones distractoras de TikTok, Instagram o juegos para que termines más rápido.
                        </p>

                        <div className="space-y-2">
                          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">1. Selecciona la materia de estudio:</label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {[
                              'Matemáticas 📐',
                              'Lenguaje ✍️',
                              'Ciencias 🔬',
                              'Estudio Libre 🧠'
                            ].map((sub) => (
                              <button
                                key={sub}
                                onClick={() => setFocusSubject(sub)}
                                className={`p-2 rounded-xl text-[11px] font-semibold border transition-all text-center cursor-pointer ${
                                  focusSubject === sub
                                    ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
                                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-750'
                                }`}
                              >
                                {sub}
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          onClick={() => {
                            setFocusTimerActive(true);
                            showToast(`📚 ¡Sesión de Enfoque en ${focusSubject} Iniciada! Tu concentración está blindada.`);
                            markSimulationAction('startedTimer');
                          }}
                          className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md transition-all uppercase tracking-wider cursor-pointer"
                        >
                          Iniciar 25 min de Concentración sin Distracciones 🚀
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4 text-center py-4 animate-fadeIn">
                        <div className="relative w-28 h-28 mx-auto flex items-center justify-center">
                          <div className="absolute inset-0 rounded-full border-4 border-slate-800"></div>
                          <div className="absolute inset-0 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" style={{ animationDuration: '4s' }}></div>
                          <div className="space-y-0.5">
                            <span className="text-2xl font-extrabold font-mono text-white block">25:00</span>
                            <span className="text-[8px] text-slate-400 font-bold uppercase tracking-wider block">Tiempo de Foco</span>
                          </div>
                        </div>

                        <div className="space-y-1.5 max-w-md mx-auto">
                          <h5 className="font-bold text-indigo-300 text-xs uppercase tracking-wider">Estudiando activamente: {focusSubject}</h5>
                          <p className="text-slate-400 text-[11px] font-sans">
                            Hangar Escolar Activo: Tus notificaciones están en pausa. ¡Disfruta la calma del enfoque profundo!
                          </p>
                        </div>

                        <div className="pt-2 flex justify-center gap-3 max-w-xs mx-auto">
                          <button
                            onClick={handleSimulateCompleteFocus}
                            className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-xl transition-all cursor-pointer shadow-md"
                          >
                            ⚡ Simular Completar (25m)
                          </button>
                          <button
                            onClick={() => {
                              setFocusTimerActive(false);
                              showToast("Sesión de enfoque cancelada.");
                            }}
                            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-400 text-[11px] font-bold rounded-xl transition-all cursor-pointer border border-slate-700"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row justify-between text-[10px] text-slate-400 gap-2 text-left">
                      <span>🎒 Sesiones de enfoque completadas esta semana: <strong>{focusCompletedCount}</strong></span>
                      <span>🏅 Tokens de Enfoque Escolar acumulados: <strong>{schoolTokens} Token(s)</strong></span>
                    </div>
                  </div>

                  {/* MEJORA 2: BUZÓN DE MENSAJES DE ALIENTO DE TUS PADRES */}
                  <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4 text-left">
                    <div className="pb-3 border-b border-slate-100 flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="w-5 h-5 text-orange-500" />
                        <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider font-sans">
                          Notas de Aliento de tus Padres 💌
                        </h4>
                      </div>
                      <span className="bg-amber-100 text-amber-800 text-[8px] font-bold px-2 py-0.5 rounded-full font-mono uppercase">
                        Apoyo Emocional
                      </span>
                    </div>

                    <p className="text-slate-500 text-[11px] leading-relaxed">
                      ¡La crianza es un juego de equipo! Lee los mensajes que tus papás te dejaron para reconocer tus esfuerzos analógicos y desbloquea monedas.
                    </p>

                    <div className="space-y-3">
                      {messages.map((m) => {
                        if (!m.claimed) {
                          return (
                            <div key={m.id} className="p-4 bg-amber-50/50 border border-amber-200/50 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 animate-pulse">
                              <div className="space-y-1">
                                <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider font-mono">✉️ Tienes una nota sellada de tus padres</span>
                                <h5 className="font-bold text-slate-900 text-xs">Asunto: {m.title}</h5>
                                <p className="text-slate-500 text-[10px] italic">¡Contiene un regalo especial de +{m.coinBonus} ByeBut Coins!</p>
                              </div>
                              <button
                                onClick={() => handleClaimMessageCoins(m.id, m.coinBonus)}
                                className="w-full sm:w-auto px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold rounded-xl shadow-md shadow-orange-500/10 flex items-center justify-center gap-1.5 transition-all cursor-pointer shrink-0"
                              >
                                <Gift className="w-4 h-4" />
                                Abrir Nota & Reclamar Coins 🎁
                              </button>
                            </div>
                          );
                        }

                        // Message is claimed/opened
                        return (
                          <div key={m.id} className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                            <div className="flex justify-between items-start border-b border-slate-200/50 pb-2">
                              <div>
                                <h5 className="font-bold text-slate-950 text-xs font-display flex items-center gap-1.5">
                                  {m.title}
                                </h5>
                                <span className="text-[8px] text-slate-400 font-mono">{m.timestamp}</span>
                              </div>
                              <span className="bg-emerald-50 text-emerald-800 text-[8px] font-bold px-2 py-0.5 rounded-full border border-emerald-100 flex items-center gap-1">
                                <Award className="w-3 h-3 text-emerald-600" />
                                {m.badge} (Canjeado ✅)
                              </span>
                            </div>

                            <p className="text-slate-700 text-xs leading-relaxed font-sans italic p-3 bg-white rounded-xl border border-slate-100 font-medium">
                              &ldquo;{m.text}&rdquo;
                            </p>

                            {/* Reply Block */}
                            {!m.reply ? (
                              <div className="space-y-2 pt-1">
                                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider block">Enviar tarjeta de gratitud a tus papás:</span>
                                <div className="flex flex-wrap gap-2">
                                  {[
                                    '¡Gracias papá y mamá por apoyarme! 🥰',
                                    '¡Prometo seguir dándolo todo en el equipo! 🚀',
                                    '¡Los quiero mucho! ❤️',
                                  ].map((replyText) => (
                                    <button
                                      key={replyText}
                                      onClick={() => handleReplyMessage(m.id, replyText)}
                                      className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 text-[10px] font-semibold rounded-lg border border-slate-200 transition-all cursor-pointer text-left"
                                    >
                                      {replyText}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl space-y-1">
                                <span className="text-[8px] font-bold text-emerald-800 uppercase tracking-wider block">Tu respuesta enviada:</span>
                                <p className="text-emerald-900 italic text-[11px] font-sans font-medium leading-relaxed">&ldquo;{m.reply}&rdquo;</p>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Kid rewards catalog */}
                  <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
                    <div className="flex justify-between items-center">
                      <h4 className="font-bold text-slate-700 text-xs uppercase tracking-wider font-sans">
                        Catálogo de Recompensas de la Familia
                      </h4>
                      <span className="text-xs text-amber-600 font-bold flex items-center gap-1.5">
                        <Coins className="w-4 h-4 text-amber-500 fill-amber-500" />
                        Tienes: {kidCoins} ByeBut Coins
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {[
                        { title: 'Tarde de Helado en Familia', cost: 80, emoji: '🍦' },
                        { title: 'Elegir Película del Sábado', cost: 50, emoji: '🍿' },
                        { title: '30 min Extra de Pantalla', cost: 60, emoji: '🎮' }
                      ].map((p, idx) => (
                        <div key={idx} className="bg-slate-50 p-4 rounded-2xl border border-slate-200/60 flex flex-col justify-between space-y-3">
                          <div className="space-y-1">
                            <span className="text-2xl">{p.emoji}</span>
                            <h5 className="font-bold text-slate-900 text-xs font-display">{p.title}</h5>
                            <p className="text-slate-400 text-[10px] font-semibold">{p.cost} Coins</p>
                          </div>

                          <button
                            onClick={() => handleRequestReward(p.title, p.cost)}
                            className="w-full py-2 bg-orange-500 hover:bg-orange-600 text-white text-[11px] font-bold rounded-xl shadow-xs transition-all cursor-pointer"
                          >
                            Canjear Coins
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Kid validations of family challenges */}
                  <div className="bg-orange-50/50 p-6 rounded-3xl border border-orange-100/60 space-y-4">
                    <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wider font-sans">
                      Tus Compromisos del Equipo Familiar
                    </h4>
                    <div className="space-y-3">
                      {challenges.map((c) => (
                        <div key={c.id} className="flex justify-between items-center p-4 bg-white rounded-2xl border border-slate-200/60">
                          <div>
                            <h5 className="font-bold text-slate-950 text-xs font-display flex flex-wrap items-center gap-1.5">
                              {c.title}
                              {c.isCustom && (
                                <span className="bg-orange-500 text-white text-[8px] font-bold px-1.5 py-0.5 rounded-md uppercase tracking-wider flex items-center gap-0.5">
                                  <Sparkles className="w-2.5 h-2.5 fill-white" />
                                  Personalizado
                                </span>
                              )}
                            </h5>
                            <p className="text-slate-500 text-[10px]">{c.description}</p>
                          </div>

                          <button
                            onClick={() => handleValidateChallenge(c.id, 'kids')}
                            disabled={c.completedKids}
                            className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all cursor-pointer ${
                              c.completedKids
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                : 'bg-orange-500 hover:bg-orange-600 text-white'
                            }`}
                          >
                            {c.completedKids ? 'Validado por ti' : '¡Yo cumplí mi parte!'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* KID VIEW: ACTIVE WEEKEND QUEST */}
                  {(() => {
                    const activeQuest = quests.find(q => q.status === 'active');
                    if (!activeQuest) return null;

                    const doneCount = activeQuest.tasks.filter(t => t.done).length;
                    const pct = Math.round((doneCount / activeQuest.tasks.length) * 100);

                    return (
                      <div className="bg-gradient-to-br from-amber-50 to-orange-50/40 p-6 rounded-3xl border border-orange-200/60 text-left space-y-4 animate-fadeIn">
                        <div className="flex justify-between items-start gap-4">
                          <div className="space-y-1">
                            <span className="bg-orange-500 text-white text-[8px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider font-sans">
                              Aventura Familiar Activa 🏕️
                            </span>
                            <h4 className="font-bold text-slate-900 text-sm font-display flex items-center gap-1.5">
                              <span className="text-xl">{activeQuest.emoji}</span>
                              {activeQuest.title}
                            </h4>
                            <p className="text-slate-600 text-[11px] leading-relaxed font-sans">{activeQuest.description}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-xs text-orange-600 font-bold block">+{activeQuest.xpReward} XP</span>
                            <span className="text-[10px] text-amber-600 font-bold flex items-center justify-end gap-0.5 font-mono">
                              +{activeQuest.coinsReward} Coins
                            </span>
                          </div>
                        </div>

                        {/* Checklist for Kid */}
                        <div className="space-y-2">
                          <h5 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Misión del Fin de Semana (Chequea tu avance):</h5>
                          <div className="space-y-2">
                            {activeQuest.tasks.map(t => (
                              <button
                                key={t.id}
                                onClick={() => handleToggleQuestTask(activeQuest.id, t.id)}
                                className="w-full flex items-start gap-2.5 p-3 bg-white hover:bg-slate-50 rounded-xl border border-slate-200/80 transition-all text-left group cursor-pointer"
                              >
                                <div className={`w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition-all ${
                                  t.done ? 'bg-orange-500 border-orange-500 text-white' : 'border-slate-300 group-hover:border-slate-400 bg-white'
                                }`}>
                                  {t.done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                </div>
                                <span className={`text-xs font-medium font-sans leading-relaxed flex-1 ${t.done ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                                  {t.text}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Progress */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] font-semibold text-slate-500">
                            <span>Avance del equipo</span>
                            <span>{doneCount} de {activeQuest.tasks.length} ({pct}%)</span>
                          </div>
                          <div className="w-full bg-slate-200/70 rounded-full h-1.5 overflow-hidden">
                            <div className="bg-orange-500 h-full transition-all duration-300" style={{ width: `${pct}%` }}></div>
                          </div>
                        </div>
                        <p className="text-[10px] text-slate-500 text-center italic">
                          * Completen las tareas en familia. Una vez al 100%, tus papás podrán validar la misión desde su panel para recibir los premios.
                        </p>
                      </div>
                    );
                  })()}
                </>
              )}
            </motion.div>
          )}

          {/* SCHOOLS WORKSPACE EXPERIENCE */}
          {role === 'escuela' && (
            <motion.div
              key="escuela"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.25, ease: "easeInOut" }}
              className="space-y-6"
              id="simulator-school-workspace"
            >
              <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-6">
                <div className="pb-4 border-b border-slate-100">
                  <span className="bg-orange-100 text-orange-800 text-[10px] font-bold px-2.5 py-1 rounded-full uppercase font-sans">
                    Alianza Escolares & Ciudadanía Digital
                  </span>
                  <h3 className="font-bold text-slate-900 text-lg font-display mt-2">
                    Módulo Escolar Colaborativo
                  </h3>
                  <p className="text-slate-500 text-xs font-sans">
                    El colegio se asocia con ByeBut para unificar el discurso educativo, promoviendo recreos saludables y reduciendo la distracción en el aula.
                  </p>
                </div>

                {/* Inter-school leaderboards - Requires backend implementation */}
                <div className="space-y-4">
                  <h4 className="font-bold text-slate-700 text-xs uppercase tracking-wider font-sans">
                    Desafíos Inter-Aulas de Ciudadanía Digital
                  </h4>

                  <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 flex flex-col md:flex-row gap-6 items-start">
                    <div className="p-3 bg-slate-200 rounded-xl text-slate-500">
                      <GraduationCap className="w-8 h-8" />
                    </div>
                    <div className="space-y-1.5 flex-1">
                      <h5 className="font-bold text-slate-900 text-sm font-display">
                        Leaderboards Escolares - Próximamente
                      </h5>
                      <p className="text-slate-600 text-xs leading-relaxed font-sans">
                        Los leaderboards inter-aulas requieren implementación de backend con tablas de Supabase para rastrear XP de ciudadanía por aula. Esta funcionalidad estará disponible próximamente.
                      </p>
                      <div className="pt-2">
                        <span className="text-[10px] text-slate-400 font-mono">
                          Estado: En desarrollo 🚧
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Educational stats */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60 space-y-1.5">
                    <span className="text-[9px] text-slate-400 uppercase tracking-wider font-mono">Foco en Bienestar Escolar</span>
                    <h5 className="font-bold text-slate-900 text-xs font-display">Consejería Psicosocial Escolar</h5>
                    <p className="text-slate-600 text-xs font-sans leading-relaxed">
                      El colegio envía sugerencias pedagógicas anónimas a las familias basándose en tendencias agregadas de uso diario, abordando de raíz el ciberacoso antes de que ocurra.
                    </p>
                  </div>
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/60 space-y-1.5">
                    <span className="text-[9px] text-slate-400 uppercase tracking-wider font-mono">Consistencia Hogar-Colegio</span>
                    <h5 className="font-bold text-slate-900 text-xs font-display">Reglas Sincronizadas</h5>
                    <p className="text-slate-600 text-xs font-sans leading-relaxed">
                      Los horarios de restricción del colegio se integran automáticamente en la app ByeBut del hogar para evitar que el estudiante reciba avisos o juegue en horas lectivas.
                    </p>
                  </div>
                </div>
              </div>

              {/* MEJORA 4: PANEL DEL PROFESOR (VALIDACIÓN CO-CRIANZA ESCOLAR) */}
              <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4 animate-fadeIn" id="teacher-validation-panel">
                <div className="pb-3 border-b border-slate-100 flex justify-between items-center text-left">
                  <div className="flex items-center gap-2">
                    <GraduationCap className="w-5 h-5 text-orange-500" />
                    <h4 className="font-bold text-slate-800 text-sm font-display">
                      Panel del Docente: Validar Esfuerzo en Aula 🎓
                    </h4>
                  </div>
                  <span className="bg-orange-100 text-orange-800 text-[8px] font-bold px-2 py-0.5 rounded-full font-mono uppercase">
                    Mejora 4: Alianza Escolar
                  </span>
                </div>

                <p className="text-slate-500 text-[11px] text-left leading-relaxed">
                  Para promover la concentración real en clases, los alumnos pueden activar el Cronómetro de Enfoque ByeBut. Cuando terminen, aprueba su esfuerzo aquí para acreditarles su Token de Enfoque Académico.
                </p>

                {teacherApprovalPending ? (
                  <div className="bg-amber-50 border border-amber-200 p-5 rounded-2xl text-left space-y-4 animate-bounce" style={{ animationDuration: '3s' }}>
                    <div className="flex justify-between items-start">
                      <div className="space-y-1">
                        <span className="text-[9px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full font-mono uppercase block w-max">
                          Solicitud de Aprobación Recibida 📥
                        </span>
                        <h5 className="font-bold text-slate-900 text-xs">Alumno: {kidMember.name} Rodríguez (5to Grado A)</h5>
                        <p className="text-slate-600 text-xs leading-relaxed font-sans">
                          Completó un bloque de <strong>25 minutos</strong> de enfoque profundo en: <span className="bg-amber-200/60 font-semibold px-1 rounded">{focusSubject}</span>
                        </p>
                      </div>
                      <span className="text-2xl">⚡</span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <button
                        onClick={handleTeacherApprove}
                        className="flex-1 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs rounded-xl transition-all shadow-md shadow-orange-500/10 cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                        Aprobar y Entregar Token Escolar 🏅
                      </button>
                      <button
                        onClick={() => {
                          setTeacherApprovalPending(false);
                          showToast("Solicitud rechazada/archivada.");
                        }}
                        className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-500 text-xs font-bold rounded-xl transition-all cursor-pointer"
                      >
                        Rechazar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-8 bg-slate-50 rounded-2xl border border-slate-200/60 text-center space-y-3">
                    <div className="w-12 h-12 bg-slate-100 border border-slate-200 rounded-full flex items-center justify-center text-slate-400 mx-auto">
                      <Check className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h5 className="font-bold text-slate-800 text-xs font-display">Bandeja de Entrada al Día</h5>
                      <p className="text-slate-500 text-[10px] max-w-sm mx-auto font-sans">
                        No hay solicitudes de aprobación de Tokens pendientes en este momento para 5to Grado A.
                      </p>
                    </div>
                    <div className="pt-2">
                      <span className="inline-block bg-orange-50 text-orange-700 text-[9px] font-medium font-sans px-2.5 py-1 rounded-lg">
                        💡 Tip: Ve a "Vista del Hijo/a" e inicia/completa un Cronómetro de Enfoque para probar este flujo escolar.
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}
          </AnimatePresence>
        </div>

        {/* RIGHT COLUMN: FAMILY STATISTICS & ACTIVE METRICS */}
        <div className="lg:col-span-4 space-y-6">
          {/* DASHBOARD DE CONEXIÓN: METRICA DE SINCRONÍA FAMILIAR */}
          <div className={`bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-white p-6 rounded-3xl border border-slate-800 shadow-xl space-y-5 text-left transition-all ${
            tourActive && tourStep === 4
              ? 'ring-4 ring-amber-500 scale-[1.02] shadow-amber-500/10'
              : ''
          }`} id="family-connection-dashboard">
            <div className="flex justify-between items-center pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-gradient-to-br from-orange-500 to-amber-500 rounded-lg text-white">
                  <Users className="w-4 h-4 text-white" />
                </div>
                <h4 className="font-extrabold font-display text-white text-xs uppercase tracking-wider">
                  Dashboard de Conexión Familiar ⚡
                </h4>
              </div>
              <span className="bg-gradient-to-r from-orange-500/20 to-amber-500/20 text-orange-400 text-[8.5px] font-black px-2.5 py-0.5 rounded-full font-mono uppercase border border-orange-500/30">
                Alianza Activa
              </span>
            </div>

            <p className="text-slate-300 text-[11px] leading-relaxed">
              En ByeBut LATAM, creemos que <strong>el respeto mutuo vale más que el control parental invasivo</strong>. Este indicador mide la armonía real y cooperación de hoy en lugar de espiar sus pantallas.
            </p>

            {/* Main Synchrony Gauge */}
            {(() => {
              const currentSynchrony = Math.min(100, Math.max(10, Math.round(
                ((challenges.filter(c => c.status === 'completed').length / Math.max(1, challenges.length)) * 100 * weightPactar +
                 (habits.filter(h => h.claimedToday).length / Math.max(1, habits.length)) * 100 * weightHabits +
                 (schoolTeacherCertified ? 100 : 25) * weightSchool +
                 (curfewActive ? 100 : 15) * weightSleep) / ((weightPactar + weightHabits + weightSchool + weightSleep) || 100)
              )));

              return (
                <>
                  <div className="bg-slate-900/60 p-4.5 rounded-2xl border border-slate-800/80 flex flex-col sm:flex-row items-center gap-5 justify-between">
                    <div className="space-y-1.5 text-center sm:text-left">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Sincronía del Día</span>
                      <div className="flex items-baseline gap-1 justify-center sm:justify-start">
                        <span className="text-4xl font-black font-display text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-amber-400">
                          {currentSynchrony}%
                        </span>
                        <span className="text-xs text-emerald-400 font-extrabold font-sans">↑ Saludable</span>
                      </div>
                      <p className="text-[10.5px] text-slate-400 max-w-xs leading-relaxed">
                        {currentSynchrony >= 80 
                          ? "🎉 ¡Sintonía fantástica! Gran nivel de autonomía y confianza hoy." 
                          : "💡 ¡Sigue sumando! Completad retos conjuntos para elevar la armonía familiar."}
                      </p>
                    </div>

                    {/* Graphical Circular Meter */}
                    <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
                      <div className="absolute inset-0 rounded-full border-4 border-slate-800"></div>
                      <div 
                        className="absolute inset-0 rounded-full border-4 border-amber-500 border-t-transparent border-l-transparent transition-transform duration-500"
                        style={{ 
                          transform: `rotate(${currentSynchrony * 3.6}deg)` 
                        }}
                      ></div>
                      <Heart className="w-6 h-6 text-orange-500 fill-orange-500/20 animate-pulse" />
                    </div>
                  </div>

                  {/* Synchrony Checklist */}
                  <div className="space-y-2 text-xs">
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block pb-1">
                      Pilares de la Sincronía Familiar de Hoy:
                    </span>

                    {/* Pilar 1: Co-creation */}
                    <div className="flex justify-between items-center bg-slate-900/35 p-2.5 rounded-xl border border-slate-800/40">
                      <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${challenges.some(c => c.status === 'completed') ? 'bg-emerald-500 animate-ping' : 'bg-amber-500'}`}></div>
                        <span className="text-slate-200 font-sans text-[11px]">Pactos y Retos Completados ({Math.round((weightPactar / (weightPactar+weightHabits+weightSchool+weightSleep || 1)) * 100)}%)</span>
                      </div>
                      <span className="font-mono text-[10px] font-bold text-slate-300">
                        {challenges.filter(c => c.status === 'completed').length} / {challenges.length} listos
                      </span>
                    </div>

                    {/* Pilar 2: Habits */}
                    <div className="flex justify-between items-center bg-slate-900/35 p-2.5 rounded-xl border border-slate-800/40">
                      <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${habits.filter(h => h.claimedToday).length >= 2 ? 'bg-emerald-500' : 'bg-slate-500'}`}></div>
                        <span className="text-slate-200 font-sans text-[11px]">Hábitos de Bienestar Offline ({Math.round((weightHabits / (weightPactar+weightHabits+weightSchool+weightSleep || 1)) * 100)}%)</span>
                      </div>
                      <span className="font-mono text-[10px] font-bold text-slate-300">
                        {habits.filter(h => h.claimedToday).length} / {habits.length} registrados
                      </span>
                    </div>

                    {/* Pilar 3: School validation */}
                    <div className="flex justify-between items-center bg-slate-900/35 p-2.5 rounded-xl border border-slate-800/40">
                      <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${schoolTeacherCertified ? 'bg-emerald-500' : 'bg-slate-500'}`}></div>
                        <span className="text-slate-200 font-sans text-[11px]">Enfoque en Aula Validado ({Math.round((weightSchool / (weightPactar+weightHabits+weightSchool+weightSleep || 1)) * 100)}%)</span>
                      </div>
                      <span className="font-mono text-[10px] font-bold text-slate-300">
                        {schoolTeacherCertified ? 'Completado (Docente ✅)' : 'Pendiente o sin validar'}
                      </span>
                    </div>

                    {/* Pilar 4: Sleep hygiene */}
                    <div className="flex justify-between items-center bg-slate-900/35 p-2.5 rounded-xl border border-slate-800/40">
                      <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${curfewActive ? 'bg-emerald-500' : 'bg-slate-500'}`}></div>
                        <span className="text-slate-200 font-sans text-[11px]">Hangar de Sueño Activado ({Math.round((weightSleep / (weightPactar+weightHabits+weightSchool+weightSleep || 1)) * 100)}%)</span>
                      </div>
                      <span className="font-mono text-[10px] font-bold text-slate-300">
                        {curfewActive ? 'Resguardado 🌙' : 'Inactivo'}
                      </span>
                    </div>
                  </div>

                  {/* Collapsible parenting weight customizer */}
                  <div className="pt-2">
                    <button
                      onClick={() => setShowAdjustWeights(!showAdjustWeights)}
                      className="w-full py-2 bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-xl text-[11px] font-bold text-slate-300 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5 text-orange-400" />
                      {showAdjustWeights ? 'Ocultar Prioridades de Crianza ⚙️' : 'Personalizar Ponderaciones de Crianza ⚙️'}
                    </button>

                    {showAdjustWeights && (
                      <div className="bg-slate-950/50 p-4 rounded-xl border border-slate-800/40 mt-2 space-y-3 animate-fadeIn text-left">
                        <span className="text-[10px] text-orange-400 font-extrabold uppercase tracking-wider block pb-1">Prioridades del Score de Sincronía:</span>
                        
                        {/* Pactar slider */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] text-slate-300">
                            <label htmlFor="sim-weight-pactar">Retos y Pactos Co-Creados</label>
                            <span className="font-bold font-mono text-orange-400">{weightPactar} pts</span>
                          </div>
                          <input 
                            id="sim-weight-pactar"
                            name="weightPactar"
                            type="range" 
                            min="5" 
                            max="60" 
                            value={weightPactar} 
                            onChange={(e) => { setWeightPactar(parseInt(e.target.value, 10)); markSimulationAction('adjustedWeights'); }}
                            className="w-full accent-orange-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                          />
                        </div>

                        {/* Habits slider */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] text-slate-300">
                            <label htmlFor="sim-weight-habits">Hábitos Offline Co-Creados</label>
                            <span className="font-bold font-mono text-orange-400">{weightHabits} pts</span>
                          </div>
                          <input 
                            id="sim-weight-habits"
                            name="weightHabits"
                            type="range" 
                            min="5" 
                            max="60" 
                            value={weightHabits} 
                            onChange={(e) => setWeightHabits(parseInt(e.target.value, 10))}
                            className="w-full accent-orange-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                          />
                        </div>

                        {/* School focus slider */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] text-slate-300">
                            <label htmlFor="sim-weight-school">Validación Docente Aula</label>
                            <span className="font-bold font-mono text-orange-400">{weightSchool} pts</span>
                          </div>
                          <input 
                            id="sim-weight-school"
                            name="weightSchool"
                            type="range" 
                            min="5" 
                            max="60" 
                            value={weightSchool} 
                            onChange={(e) => setWeightSchool(parseInt(e.target.value, 10))}
                            className="w-full accent-orange-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                          />
                        </div>

                        {/* Curfew slider */}
                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] text-slate-300">
                            <label htmlFor="sim-weight-sleep">Hangar de Sueño Familiar</label>
                            <span className="font-bold font-mono text-orange-400">{weightSleep} pts</span>
                          </div>
                          <input 
                            id="sim-weight-sleep"
                            name="weightSleep"
                            type="range" 
                            min="5" 
                            max="60" 
                            value={weightSleep} 
                            onChange={(e) => setWeightSleep(parseInt(e.target.value, 10))}
                            className="w-full accent-orange-500 h-1 bg-slate-800 rounded-lg cursor-pointer"
                          />
                        </div>

                        <p className="text-[9px] text-slate-400 leading-relaxed pt-1 font-sans">
                          ℹ️ Ajusta el peso de cada pilar según la etapa de crecimiento de tu hijo. Las ponderaciones se recalibran y normalizan automáticamente al instante.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Connection Trend Historical SVG Graph */}
                  <ConnectionTrendChart history={synchronyHistory} />

                  <div className="flex gap-2.5 pt-1">
                    <button 
                      onClick={() => {
                        setSynchronyHistory(prev => {
                          const nextHistory = [...prev, currentSynchrony];
                          if (nextHistory.length > 7) nextHistory.shift();
                          return nextHistory;
                        });
                        triggerCelebration();
                        showToast(`📈 ¡Día guardado en el historial! Sincronía registrada de ${currentSynchrony}%.`);
                        markSimulationAction('registeredHistory');
                      }}
                      className="flex-1 py-2 bg-slate-950 hover:bg-slate-900 border border-slate-800 text-orange-400 text-[10px] font-black rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1 uppercase"
                    >
                      <Zap className="w-3.5 h-3.5 text-orange-400 animate-pulse" />
                      Registrar Día 📈
                    </button>

                    <button 
                      onClick={() => {
                        setFamilyXP(prev => prev + 30);
                        triggerCelebration();
                        showToast("✨ Charla familiar sincera registrada. ¡Sincronía fortalecida con +30 XP!");
                      }}
                      className="flex-1 py-2 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-extrabold text-[10px] rounded-xl transition-all shadow-md shadow-orange-500/10 cursor-pointer text-center uppercase tracking-wider flex items-center justify-center gap-1"
                    >
                      <Smile className="w-3.5 h-3.5" />
                      Charla Acuerdos 💬
                    </button>
                  </div>

                  {/* Collapsible Wall of Achievements (Muro de los Logros) */}
                  <div className="pt-2 border-t border-slate-800/70">
                    <button
                      onClick={() => setShowCompletedWall(!showCompletedWall)}
                      className="w-full py-2 bg-slate-900/40 hover:bg-slate-800/50 border border-slate-800/50 rounded-xl text-[10px] font-black text-slate-300 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Award className="w-3.5 h-3.5 text-amber-500" />
                      {showCompletedWall ? 'Ocultar Muro de los Logros 🏆' : `Muro de los Logros (${completedChallenges.length}) 🏆`}
                    </button>

                    {showCompletedWall && (
                      <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/40 mt-2 space-y-2.5 animate-fadeIn max-h-[220px] overflow-y-auto custom-scrollbar text-left">
                        <span className="text-[10px] text-amber-400 font-extrabold uppercase tracking-wider block border-b border-slate-800/60 pb-1">
                          🏛️ Desafíos Co-Creados Completados:
                        </span>
                        
                        {completedChallenges.length === 0 ? (
                          <p className="text-[10px] text-slate-500 italic text-center py-4">No hay retos archivados en el historial todavía. ¡Sigue completando pactos!</p>
                        ) : (
                          <div className="space-y-2">
                            {completedChallenges.map((c, i) => (
                              <div key={c.id || i} className="p-2.5 bg-slate-900/50 rounded-lg border border-slate-800/40 flex items-start gap-2.5 transition-all hover:bg-slate-800/20">
                                <span className="text-base shrink-0">
                                  {c.category === 'almuerzos' ? '🍽️' : c.category === 'sueno' ? '🌙' : c.category === 'lectura' ? '📚' : c.category === 'movimiento' ? '⚽' : '🛡️'}
                                </span>
                                <div className="space-y-0.5 flex-grow min-w-0">
                                  <h6 className="text-[11px] font-black text-slate-200 truncate leading-tight">{c.title}</h6>
                                  <p className="text-[9.5px] text-slate-400 leading-normal line-clamp-2 font-sans">{c.description}</p>
                                  <div className="flex justify-between items-center pt-1 text-[8.5px] text-slate-500 font-mono">
                                    <span className="text-emerald-400 font-black">✓ Validado por ambos</span>
                                    <span className="bg-orange-500/10 text-orange-400 px-1 rounded font-bold">+{c.xpReward} XP</span>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </div>

          {/* Family Scoreboard Indicator */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs text-center space-y-4">
            <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider font-sans">
              Puntuación de Equipo Familiar
            </h4>

            {/* Circular Gauge simulation */}
            <div className="relative w-36 h-36 mx-auto flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-8 border-slate-100"></div>
              <div className="absolute inset-0 rounded-full border-8 border-orange-500 border-t-transparent border-l-transparent transform rotate-45"></div>
              <div className="space-y-0.5">
                <span className="text-4xl font-extrabold font-display text-slate-950 block">{familyXP}</span>
                <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider block">XP Acumulada</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 text-left">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-center">
                <span className="text-xs text-slate-400 font-semibold block">Nivel Familiar</span>
                <span className="text-base font-bold text-slate-900 font-display">Nivel 4</span>
              </div>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-center">
                <span className="text-xs text-slate-400 font-semibold block">ByeBut Coins</span>
                <span className="text-base font-bold text-amber-600 font-display flex items-center justify-center gap-1">
                  <Coins className="w-4 h-4 text-amber-500 fill-amber-500 animate-pulse" />
                  {kidCoins}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 font-sans italic leading-relaxed">
              🏆 ¡Faltan 150 XP para subir al Nivel 5: Equipo Sabio Digital!
            </p>
          </div>

          {/* MEDALLAS DE HONOR PANEL */}
          <div className={`bg-white p-6 rounded-3xl border transition-all space-y-4 text-left ${
            tourActive && tourStep === 4
              ? 'ring-4 ring-amber-500 scale-[1.02] border-amber-400 shadow-lg shadow-amber-500/15 animate-pulse'
              : 'border-slate-200/80 shadow-xs'
          }`} id="medals-of-honor-panel">
            <div className="flex justify-between items-center pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-500 fill-amber-500/10" />
                <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider font-sans">
                  Medallas de Honor 🎖️
                </h4>
              </div>
              <span className="bg-orange-100 text-orange-800 text-[8px] font-bold px-2 py-0.5 rounded-full font-mono uppercase">
                Gamificación Activa
              </span>
            </div>
            
            <p className="text-slate-500 text-[11px] leading-relaxed">
              Los hitos positivos refuerzan el comportamiento cooperativo. {kidMember.name} puede progresar en estas medallas realizando actividades reales y reclamar premios de Coins y XP.
            </p>

            <div className="space-y-3.5">
              {medals.map((m) => {
                const percent = Math.round((m.current / m.target) * 100);
                return (
                  <div key={m.id} className={`p-3 rounded-2xl border transition-all space-y-2 ${
                    m.claimed 
                      ? 'bg-slate-50 border-slate-200 opacity-60' 
                      : m.unlocked 
                        ? 'bg-amber-50/55 border-amber-300 ring-2 ring-amber-400/10' 
                        : 'bg-slate-50/50 border-slate-100'
                  }`}>
                    <div className="flex items-start gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0 border ${
                        m.claimed 
                          ? 'bg-slate-100 border-slate-200' 
                          : m.unlocked 
                            ? 'bg-amber-100 border-amber-200 animate-pulse' 
                            : 'bg-white border-slate-200/60'
                      }`}>
                        {m.emoji}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-baseline gap-1">
                          <h5 className="font-bold text-slate-900 text-xs truncate">{m.title}</h5>
                          <span className="text-[9px] text-slate-400 font-mono font-bold">
                            {m.current}/{m.target}
                          </span>
                        </div>
                        <p className="text-slate-500 text-[10px] leading-relaxed mt-0.5">{m.description}</p>
                      </div>
                    </div>

                    {/* Progress Bar & Buttons */}
                    <div className="space-y-1.5 pt-1">
                      <div className="w-full bg-slate-200/70 rounded-full h-1.5 overflow-hidden">
                        <div 
                          className={`h-full transition-all duration-300 ${m.unlocked ? 'bg-amber-500' : 'bg-orange-500'}`} 
                          style={{ width: `${percent}%` }}
                        ></div>
                      </div>

                      <div className="flex justify-between items-center text-[10px]">
                        <span className="text-slate-400 font-semibold font-mono flex items-center gap-1">
                          🎁 +{m.rewardCoins} Coins / +{m.rewardXp} XP
                        </span>

                        {m.claimed ? (
                          <span className="text-emerald-600 font-bold flex items-center gap-0.5">
                            <Check className="w-3 h-3 stroke-[3]" /> Reclamada
                          </span>
                        ) : m.unlocked ? (
                          <button
                            onClick={() => handleClaimMedal(m.id)}
                            className="bg-amber-500 hover:bg-amber-600 text-white font-extrabold px-2.5 py-1 rounded-lg shadow-sm cursor-pointer transition-colors text-[9px] uppercase tracking-wider"
                          >
                            Reclamar 🎁
                          </button>
                        ) : (
                          <button
                            onClick={() => handleProgressMedal(m.id)}
                            className="text-slate-500 hover:text-slate-800 hover:bg-slate-100 font-bold px-2 py-1 rounded-lg border border-slate-200 cursor-pointer transition-all text-[9px]"
                          >
                            Simular Avance
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* LATAM Cultural Agreement Board */}
          <div className="bg-amber-50/50 p-6 rounded-3xl border border-amber-200/50 space-y-3">
            <h4 className="font-bold text-amber-900 text-xs uppercase tracking-wider font-sans flex items-center gap-1.5">
              <Award className="w-4 h-4 text-amber-600" />
              Pacto de Confianza Firmado
            </h4>
            <p className="text-slate-700 text-xs font-sans leading-relaxed">
              &ldquo;Nosotros, el Equipo Familiar, prometemos respetar el tiempo de los demás a la hora de comer y antes de dormir. Reconocemos que el celular no define nuestro valor, sino nuestras interacciones reales.&rdquo;
            </p>
            <div className="flex justify-between items-center text-[10px] font-bold text-amber-800 pt-2 border-t border-amber-200/50">
              <span>✍️ Firma del Padre</span>
              <span>✍️ Firma del Hijo</span>
            </div>
          </div>

          {/* Live Data Simulation - No Tech jargon, just real product values */}
          <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
            <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider font-sans">
              Tendencia de Hábitos Familiares
            </h4>

            <div className="space-y-2.5">
              {[
                { label: 'Tiempo de Conversación Real', value: '75%', color: 'bg-orange-500' },
                { label: 'Hábitos Saludables Offline', value: '85%', color: 'bg-emerald-500' },
                { label: 'Uso de Pantalla con Propósito', value: '60%', color: 'bg-amber-500' }
              ].map((stat, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex justify-between text-xs font-medium text-slate-600">
                    <span>{stat.label}</span>
                    <span className="font-bold text-slate-900">{stat.value}</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                    <div className={`${stat.color} h-full`} style={{ width: stat.value }}></div>
                  </div>
                </div>
              ))}
            </div>

            <p className="text-[10px] text-slate-400 font-sans leading-relaxed">
              * Datos anónimos y locales, analizados únicamente para guiar a la familia. Sin telemetría de comportamiento comercial de terceros.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
