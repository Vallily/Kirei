import { useRef, useState, useEffect } from "react";
import { Play, Pause, Volume2, VolumeX, Maximize, Minimize, PanelRightOpen } from "lucide-react";
import { convertFileSrc } from "@tauri-apps/api/core";
import type { FileInfo } from "../../types";

function formatTime(timeInSeconds: number) {
  const m = Math.floor(timeInSeconds / 60).toString().padStart(2, '0');
  const s = Math.floor(timeInSeconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

interface CustomVideoProps {
  video: FileInfo;
  onEnded: () => void;
  showPlaylist?: boolean;
  onTogglePlaylist?: () => void;
  loop?: boolean;
}

export const CustomVideo = ({ video, onEnded, showPlaylist, onTogglePlaylist, loop }: CustomVideoProps) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);

  // Auto hide controls logic
  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    const handleMouseMove = () => {
      setShowControls(true);
      clearTimeout(timeout);
      if (isPlaying) {
        timeout = setTimeout(() => setShowControls(false), 2000);
      }
    };
    const container = containerRef.current;
    if (container) {
      container.addEventListener('mousemove', handleMouseMove);
      container.addEventListener('mouseleave', () => isPlaying && setShowControls(false));
    }
    return () => {
      if (container) {
        container.removeEventListener('mousemove', handleMouseMove);
        container.removeEventListener('mouseleave', () => {});
      }
      clearTimeout(timeout);
    };
  }, [isPlaying]);

  const togglePlay = () => {
    if (videoRef.current) {
      if (isPlaying) {
        videoRef.current.pause();
      } else {
        videoRef.current.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
    }
  };

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (videoRef.current && duration) {
      const rect = e.currentTarget.getBoundingClientRect();
      const pos = (e.clientX - rect.left) / rect.width;
      videoRef.current.currentTime = pos * duration;
    }
  };

  const toggleMute = () => {
    if (videoRef.current) {
      videoRef.current.muted = !isMuted;
      setIsMuted(!isMuted);
    }
  };

  const handleVolumeChange = (e: React.MouseEvent<HTMLDivElement>) => {
    if (videoRef.current) {
      const rect = e.currentTarget.getBoundingClientRect();
      const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      videoRef.current.volume = pos;
      setVolume(pos);
      if (isMuted && pos > 0) toggleMute();
    }
  };

  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await containerRef.current?.requestFullscreen();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  return (
    <div 
      ref={containerRef}
      className="w-full h-full bg-black relative shadow-2xl flex items-center justify-center overflow-hidden group font-mono-data"
    >
      <video 
        ref={videoRef}
        src={convertFileSrc(video.path)} 
        autoPlay 
        loop={loop}
        className="w-full h-full object-contain cursor-pointer"
        onClick={togglePlay}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={onEnded}
      />

      {/* Controls Overlay */}
      <div 
        className={`absolute bottom-0 left-0 right-0 p-lg bg-gradient-to-t from-black/80 to-transparent transition-opacity duration-500 flex flex-col gap-md ${showControls || !isPlaying ? 'opacity-100' : 'opacity-0'}`}
      >
        {/* Progress Bar (Thin line, expands on hover) */}
        <div 
          className="w-full h-1 bg-white/20 cursor-pointer relative group/progress transition-all hover:h-2"
          onClick={handleProgressClick}
        >
          <div 
            className="absolute top-0 left-0 h-full bg-white transition-all"
            style={{ width: `${duration ? (currentTime / duration) * 100 : 0}%` }}
          />
          <div 
            className="absolute top-1/2 -mt-1 w-2 h-2 bg-white rounded-full opacity-0 group-hover/progress:opacity-100 transition-opacity transform -translate-x-1/2"
            style={{ left: `${duration ? (currentTime / duration) * 100 : 0}%` }}
          />
        </div>

        {/* Bottom Controls */}
        <div className="flex justify-between items-center text-white/90">
          <div className="flex items-center space-x-lg">
            <button onClick={togglePlay} className="hover:text-white transition-colors" title={isPlaying ? 'Pause' : 'Play'}>
              {isPlaying ? <Pause size={20} strokeWidth={1.5} /> : <Play size={20} strokeWidth={1.5} />}
            </button>
            
            {/* Volume Control */}
            <div className="flex items-center space-x-sm group/volume">
              <button onClick={toggleMute} className="hover:text-white transition-colors">
                {isMuted || volume === 0 ? <VolumeX size={18} strokeWidth={1.5} /> : <Volume2 size={18} strokeWidth={1.5} />}
              </button>
              <div 
                className="w-16 h-1 bg-white/20 cursor-pointer relative opacity-0 group-hover/volume:opacity-100 transition-opacity hover:h-1.5"
                onClick={handleVolumeChange}
              >
                <div className="absolute top-0 left-0 h-full bg-white" style={{ width: `${isMuted ? 0 : volume * 100}%` }} />
              </div>
            </div>

            <div className="text-xs font-light tracking-wider opacity-80">
              {formatTime(currentTime)} / {formatTime(duration)}
            </div>
          </div>

          <div className="flex items-center space-x-md">
            {onTogglePlaylist && !showPlaylist && (
              <button onClick={onTogglePlaylist} className="hover:text-white transition-colors mr-2" title="Show Playlist">
                <PanelRightOpen size={18} strokeWidth={1.5} />
              </button>
            )}
            <button onClick={toggleFullscreen} className="hover:text-white transition-colors" title="Toggle Fullscreen">
              {isFullscreen ? <Minimize size={18} strokeWidth={1.5} /> : <Maximize size={18} strokeWidth={1.5} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
