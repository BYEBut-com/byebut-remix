'use client';

import { MediaGalleryProps } from './types';

export function MediaGallery({ images }: MediaGalleryProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-200">Galería de Medios</h3>
        <div className="flex space-x-2">
          <select className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-300">
            <option>Todos</option>
            <option>Imágenes</option>
            <option>Videos</option>
          </select>
          <button className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-300 hover:bg-slate-800">
            Limpiar
          </button>
        </div>
      </div>

      {images.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-slate-800 bg-slate-900/50 py-12 text-center">
          <div className="mb-4 h-16 w-16 rounded-full bg-slate-800 flex items-center justify-center">
            <svg
              className="h-8 w-8 text-slate-500"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
          </div>
          <p className="text-slate-400">No hay imágenes generadas aún</p>
          <p className="mt-2 text-sm text-slate-500">
            Genera imágenes en la pestaña "Image Generator"
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {images.map((image, idx) => (
            <div key={idx} className="group relative rounded-lg overflow-hidden bg-slate-900">
              <div className="aspect-square w-full overflow-hidden">
                <img
                  src={image.url}
                  alt={image.prompt}
                  className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200"
                />
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                <div className="absolute bottom-0 left-0 right-0 p-3">
                  <p className="text-sm text-white line-clamp-2">{image.prompt}</p>
                  <p className="text-xs text-slate-300 mt-1">
                    {new Date(image.timestamp).toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default MediaGallery;
