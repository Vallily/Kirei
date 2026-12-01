import { useEffect, useRef, useState } from "react";
import { Play, XCircle, Music, Loader2 } from "lucide-react";
import type { FileInfo } from "../../types";
import { convertFileSrc } from "@tauri-apps/api/core";

interface VideoThumbnailProps {
  video: FileInfo;
  src?: string;
  hasError?: boolean;
  isLocked?: boolean;
  onVisible: (path: string) => void;
}

export function VideoThumbnail({ video, src, hasError, isLocked, onVisible }: VideoThumbnailProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  const isImage = video.file_type === 'Image';
  const isAudio = video.file_type === 'Audio';
  const displaySrc = (!isLocked && isImage && isVisible) ? convertFileSrc(video.path) : (!isLocked ? src : undefined);

  useEffect(() => {
    if (!ref.current || isAudio) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setIsVisible(true);
        onVisible(video.path);
        observer.disconnect();
      }
    }, { rootMargin: '200px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [video.path, isAudio, onVisible]);

  return (
    <div className="video-thumbnail-placeholder" ref={ref}>
      {displaySrc ? (
        <img src={displaySrc} style={{width: '100%', height: '100%', objectFit: 'cover', borderRadius: '4px'}} alt="thumbnail" />
      ) : (
        <span className="play-icon flex items-center justify-center w-full h-full">
          {isLocked ? (
            <Loader2 size={32} opacity={0.5} className="animate-spin" />
          ) : isAudio ? (
            <Music size={32} opacity={0.5} />
          ) : hasError ? (
            <XCircle size={32} opacity={0.5} />
          ) : (
            <Play size={32} opacity={0.5} />
          )}
        </span>
      )}
    </div>
  );
}
