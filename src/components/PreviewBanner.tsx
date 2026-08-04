interface PreviewBannerProps {
  title?: string;
  message?: string;
}

export default function PreviewBanner({
  title = 'Preview',
  message = 'Este módulo muestra datos simulados. No forma parte del MVP familiar.',
}: PreviewBannerProps) {
  return (
    <div className="bg-amber-950/40 border-b border-amber-500/30 px-6 py-2.5">
      <div className="max-w-7xl mx-auto flex items-center gap-2 text-xs">
        <span className="shrink-0 px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/40 font-black uppercase tracking-wider">
          {title}
        </span>
        <p className="text-amber-200/90 font-medium">{message}</p>
      </div>
    </div>
  );
}
