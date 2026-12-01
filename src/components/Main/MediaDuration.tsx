import { useState, useEffect, useRef } from 'react';
import { Clock } from 'lucide-react';
import type { FileInfo } from '../../types';
import { formatTime } from '../../utils/format';
import { convertFileSrc } from '@tauri-apps/api/core';

interface MediaDurationProps {
  file: FileInfo;
}

export function MediaDuration({ file }: MediaDurationProps) {
  const [duration, setDuration] = useState<number | null>(null);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    // If it's an image, or duration is already fetched, or ref is not ready, do nothing.
    if (!ref.current || duration !== null || file.file_type === 'Image') return;
    
    // Set up an IntersectionObserver to only load metadata when the item is scrolled into view.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        // Disconnect immediately so we only fire this once.
        observer.disconnect();

        // Create a hidden media element in memory (not attached to DOM).
        const media = document.createElement(file.file_type === 'Audio' ? 'audio' : 'video');
        media.preload = 'metadata'; // Only fetch metadata (header), not the whole file.
        
        media.onloadedmetadata = () => {
          setDuration(media.duration);
          media.removeAttribute('src'); // Clean up memory immediately
        };
        
        media.onerror = () => {
          setDuration(0); // fallback on error
          media.removeAttribute('src');
        };

        // Trigger the loading
        media.src = convertFileSrc(file.path);
      }
    }, { rootMargin: '100px' }); // Preload slightly before it enters the viewport

    observer.observe(ref.current);

    return () => observer.disconnect();
  }, [file.path, file.file_type, duration]);

  if (file.file_type === 'Image') return null;

  return (
    <span 
      ref={ref} 
      className="flex items-center space-x-1 font-mono-data opacity-80"
    >
      <Clock size={12} className="opacity-70" />
      <span>{duration !== null && duration > 0 ? formatTime(duration) : '--:--'}</span>
    </span>
  );
}
