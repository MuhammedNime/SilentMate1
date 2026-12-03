import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import type { Translations } from '../i18n/translations';
import type { VideoProject } from '../types/chess';

interface VideoPlayerModalProps {
  t: Translations;
  project: VideoProject | null;
  onClose: () => void;
}

export const VideoPlayerModal: React.FC<VideoPlayerModalProps> = ({ t, project, onClose }) => {
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!project?.mp4Blob) {
      setVideoUrl(null);
      return;
    }
    const url = URL.createObjectURL(project.mp4Blob);
    setVideoUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [project]);

  if (!project) return null;

  const handleDownload = () => {
    if (!project.mp4Blob) return;
    const url = URL.createObjectURL(project.mp4Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_')}.mp4`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-4xl rounded-2xl border border-white/12 bg-[#12151C] overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/8">
          <div>
            <h3 className="text-base font-bold text-white">{project.name}</h3>
            <p className="text-xs text-gray-400 font-mono">
              {project.settings.aspectRatio} · {project.settings.resolution} · {project.durationSec.toFixed(1)}s
            </p>
          </div>
          <div className="flex items-center gap-2">
            {project.mp4Blob && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D4A853] hover:bg-[#E2BA6A] text-[#0B0D11] text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t.actions.downloadMp4}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.actions.close}
              className="p-2 rounded-lg bg-white/8 hover:bg-white/14 text-gray-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="bg-black flex items-center justify-center p-4 max-h-[75vh]">
          {videoUrl ? (
            <video
              src={videoUrl}
              controls
              autoPlay
              playsInline
              className="max-h-[68vh] w-auto rounded-lg"
            />
          ) : (
            <p className="text-sm text-gray-400 py-16">
              Video binary not found in this project. Re-open in Video Studio to generate MP4.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
