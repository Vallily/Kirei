import { useState, useRef, useEffect } from "react";
import { Music, Play, Pause, Trash2 } from "lucide-react";
import type { FileInfo } from "../../types";
import { formatSize } from "../../utils/format";
import { MediaDuration } from "./MediaDuration";
import { VideoThumbnail } from "./VideoThumbnail";
import { convertFileSrc } from "@tauri-apps/api/core";
import type { ReactNode } from "react";

interface WorkspaceListItemProps {
  video: FileInfo;
  thumbnail?: string;
  thumbError?: boolean;
  onPrioritizeThumbnail: (path: string) => void;
  onClick: () => void;
  onRename: (video: FileInfo, newName: string) => Promise<void>;
  onDelete: (e: React.MouseEvent, video: FileInfo) => void;
  // For audio exclusively
  isAudioExpanded?: boolean;
  onToggleAudio?: () => void;
  isLocked?: boolean;
  rowContent?: {
    highlighted?: boolean;
    badge?: ReactNode;
    details?: ReactNode;
    action?: ReactNode;
  };
}

export const WorkspaceListItem = ({
  video,
  thumbnail,
  thumbError,
  onPrioritizeThumbnail,
  onClick,
  onRename,
  onDelete,
  isAudioExpanded,
  onToggleAudio,
  isLocked,
  rowContent,
}: WorkspaceListItemProps) => {
  const [isRenaming, setIsRenaming] = useState(false);
  
  const lastDot = video.name.lastIndexOf('.');
  const baseName = lastDot > 0 ? video.name.slice(0, lastDot) : video.name;
  const ext = lastDot > 0 ? video.name.slice(lastDot) : '';
  const [renameValue, setRenameValue] = useState(baseName);
  
  const inputRef = useRef<HTMLInputElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const itemRef = useRef<HTMLDivElement>(null);


  useEffect(() => {
    if (isRenaming && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isRenaming]);

  // Audio lifecycle
  useEffect(() => {
    if (!isAudioExpanded && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      setCurrentTime(0);
    }
  }, [isAudioExpanded]);

  const handleRenameSubmit = async () => {
    setIsRenaming(false);
    if (renameValue.trim() && renameValue.trim() !== baseName) {
      await onRename(video, renameValue.trim() + ext);
    } else {
      setRenameValue(baseName);
    }
  };

  const handleAudioIconClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isAudioExpanded && onToggleAudio) {
      onToggleAudio();
      setIsPlaying(true); // Will play once audio element is mounted
    } else {
      if (audioRef.current) {
        if (isPlaying) {
          audioRef.current.pause();
          setIsPlaying(false);
        } else {
          audioRef.current.play();
          setIsPlaying(true);
        }
      }
    }
  };

  const formatTime = (time: number) => {
    if (isNaN(time)) return '0:00';
    const m = Math.floor(time / 60);
    const s = Math.floor(time % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div 
      ref={itemRef}
      className={`flex flex-col border-b border-outline-variant last:border-b-0 group transition-colors ${isAudioExpanded ? 'bg-surface-container-high border-l-2 border-l-primary' : 'bg-surface hover:bg-surface-container-high border-l-2 border-l-transparent'} ${rowContent?.highlighted ? 'bg-primary/5 ring-1 ring-inset ring-primary' : ''}`}
    >
      <div 
        className="flex items-center px-lg py-3 cursor-pointer"
        onClick={onClick}
      >
        {/* Left Icon / Thumbnail */}
        {video.file_type === 'Audio' ? (
          <div 
            className="w-12 h-12 bg-primary/10 text-primary rounded-xl flex items-center justify-center shrink-0 mr-4 shadow-sm border border-primary/20 hover:bg-primary/20 transition-colors cursor-pointer"
            onClick={handleAudioIconClick}
          >
            {isAudioExpanded ? (isPlaying ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />) : <Music size={24} strokeWidth={1.5} />}
          </div>
        ) : (
          <div className="w-32 aspect-video bg-surface-variant rounded-md border border-outline-variant relative overflow-hidden shrink-0 mr-4 group-hover:border-primary transition-colors">
            <VideoThumbnail 
              video={video} 
              src={thumbnail || ''} 
              hasError={thumbError || false} 
              onVisible={onPrioritizeThumbnail} 
              isLocked={isLocked}
            />
          </div>
        )}
        
        {/* Info Stack */}
        <div className="flex-1 flex flex-col min-w-0 pr-4 justify-center">
          {/* Filename (Renamable) */}
          {isRenaming ? (
            <div className="flex items-center mb-1.5" onClick={e => e.stopPropagation()}>
              <div className="relative flex items-center">
                <span 
                  className="invisible whitespace-pre pr-0 py-0 overflow-hidden font-body-md" 
                  style={{ maxWidth: '40vw' }}
                >
                  {renameValue || ' '}
                </span>
                <input
                  ref={inputRef}
                  type="text"
                  className="absolute inset-0 w-full h-full bg-transparent border-none outline-none ring-0 p-0 m-0 font-body-md text-on-surface text-left"
                  value={renameValue}
                  onChange={e => setRenameValue(e.target.value)}
                  onBlur={handleRenameSubmit}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleRenameSubmit();
                    if (e.key === 'Escape') {
                      setIsRenaming(false);
                      setRenameValue(baseName);
                    }
                  }}
                />
              </div>
              <span className="font-body-md text-on-surface-variant/80 shrink-0">
                {ext}
              </span>
            </div>
          ) : (
            <div 
              className="font-body-md text-on-surface truncate mb-1.5 cursor-pointer hover:text-primary transition-colors w-fit max-w-full"
              title={video.name}
              onClick={(e) => {
                e.stopPropagation();
                setRenameValue(baseName);
                setIsRenaming(true);
              }}
            >
              {rowContent?.badge}
              <span className="truncate">{baseName}</span>
              <span className="shrink-0 text-on-surface-variant/80">{ext}</span>
            </div>
          )}

          {/* Bottom Data / Progress Bar */}
          {isAudioExpanded ? (
            <div className="flex items-center space-x-3 text-[11px] font-mono-data text-on-surface-variant h-5" onClick={e => e.stopPropagation()}>
              <span>{formatTime(currentTime)}</span>
              <input 
                type="range" 
                min="0" 
                max={duration || 100} 
                value={currentTime}
                onChange={(e) => {
                  if (audioRef.current) {
                    audioRef.current.currentTime = Number(e.target.value);
                    setCurrentTime(Number(e.target.value));
                  }
                }}
                className="w-48 h-1 bg-outline-variant rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-2.5 [&::-webkit-slider-thumb]:h-2.5 [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:rounded-full"
              />
              <span>{formatTime(duration)}</span>
              <audio 
                ref={audioRef}
                src={convertFileSrc(video.path)}
                autoPlay
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onTimeUpdate={() => {
                  if (audioRef.current) {
                    setCurrentTime(audioRef.current.currentTime);
                  }
                }}
                onLoadedMetadata={() => {
                  if (audioRef.current) {
                    setDuration(audioRef.current.duration);
                  }
                }}
                onEnded={() => {
                  setIsPlaying(false);
                  if (onToggleAudio) onToggleAudio();
                }}
              />
            </div>
          ) : (
            <div className="flex items-center space-x-3 font-mono-data text-[11px] text-on-surface-variant h-5">
              <span className="bg-surface-variant px-1.5 py-0.5 rounded uppercase font-medium border border-outline-variant/50">
                {formatSize(video.size)}
              </span>
              <span className="opacity-80">
                {new Date(video.modified_time * 1000).toLocaleString()}
              </span>
              <MediaDuration file={video} />
            </div>
          )}
        </div>

        {rowContent?.details}
        {rowContent?.action ? (
          !isRenaming && rowContent.action
        ) : (
          <button 
            className={`opacity-0 group-hover:opacity-100 text-danger hover:text-danger/80 transition-opacity p-2 shrink-0 ${isRenaming ? 'hidden' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(e, video);
            }}
            title="Delete"
          >
            <Trash2 size={18} strokeWidth={1.5} />
          </button>
        )}
      </div>
    </div>
  );
};
