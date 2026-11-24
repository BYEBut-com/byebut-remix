import { useEffect, useState } from 'react';

interface Avatar {
  id: number;
  name: string;
  imageUrl: string;
}

interface GameSettings {
  avatar: Avatar;
  audioTier: number;
}

const avatars: Avatar[] = [
  { id: 1, name: 'Avatar 1', imageUrl: 'avatar1.png' },
  { id: 2, name: 'Avatar 2', imageUrl: 'avatar2.png' },
  { id: 3, name: 'Avatar 3', imageUrl: 'avatar3.png' },
];

const audioTiers = [1, 2, 3, 4, 5];

const useGameSettings = (): GameSettings => {
  const [settings, setSettings] = useState<GameSettings>({
    avatar: avatars[0],
    audioTier: audioTiers[0],
  });

  useEffect(() => {
    // Simulate fetching settings from an API
    const fetchSettings = async () => {
      try {
        const response = await fetch('/api/game/settings');
        const data = await response.json();
        setSettings(data);
      } catch (error) {
        console.error('Error fetching game settings:', error);
      }
    };

    fetchSettings();
  }, []);

  return settings;
};

const CasinoPanel: React.FC = () => {
  const { avatar, audioTier } = useGameSettings();

  return (
    <div className="casino-panel">
      <h1>Welcome to ByeBut Games</h1>
      <div className="avatar">
        <img src={avatar.imageUrl} alt={avatar.name} />
      </div>
      <div className="audio-tier">
        Audio Tier: {audioTier}
      </div>
    </div>
  );
};

export default CasinoPanel;