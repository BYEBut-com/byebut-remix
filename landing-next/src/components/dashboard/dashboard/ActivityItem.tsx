import { AlertTriangle, CheckCircle, Wifi } from 'lucide-react';

interface ActivityLog {
  id: string | number;
  text: string;
  time: string;
  type: 'alert' | 'success' | 'info';
}

interface ActivityItemProps {
  activity: ActivityLog;
}

export default function ActivityItem({ activity }: ActivityItemProps) {
  const icons = {
    alert: <AlertTriangle className="w-4 h-4 text-red-400" />,
    success: <CheckCircle className="w-4 h-4 text-emerald-400" />,
    info: <Wifi className="w-4 h-4 text-orange-400" />,
  };

  return (
    <div className="p-4 flex items-center justify-between hover:bg-slate-800/50 transition-colors">
      <div className="flex items-center gap-3">
        {icons[activity.type]}
        <span className="text-sm text-slate-200">{activity.text}</span>
      </div>
      <span className="text-xs text-slate-500 shrink-0 ml-4">{activity.time}</span>
    </div>
  );
}
