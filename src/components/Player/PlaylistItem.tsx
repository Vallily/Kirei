import { useState, useRef, useEffect } from "react";
import { Trash2 } from "lucide-react";
import type { FileInfo } from "../../types";
import { formatSize } from "../../utils/format";

interface PlaylistItemProps {
  video: FileInfo;
  isPlaying: boolean;
  onSelect: (video: FileInfo) => void;
  onDelete: (e: React.MouseEvent, video: FileInfo) => void;
  onRename: (video: FileInfo, newName: string) => Promise<void>;
}

export const PlaylistItem = ({ video, isPlaying, onSelect, onDelete, onRename }: PlaylistItemProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const lastDot = video.name.lastIndexOf('.');
  const baseName = lastDot > 0 ? video.name.slice(0, lastDot) : video.name;
  const ext = lastDot > 0 ? video.name.slice(lastDot) : '';
  const [editName, setEditName] = useState(baseName);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isPlaying && itemRef.current) {
      itemRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [isPlaying]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleRenameSubmit = async () => {
    setIsEditing(false);
    if (editName.trim() && editName.trim() !== baseName) {
      await onRename(video, editName.trim() + ext);
    } else {
      setEditName(baseName); // reset
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleRenameSubmit();
    } else if (e.key === 'Escape') {
      setIsEditing(false);
      setEditName(baseName);
    }
  };

  return (
    <div 
      ref={itemRef}
      className={`group flex items-center p-md border-b border-outline-variant transition-colors cursor-pointer 
        ${isPlaying ? 'bg-surface-container-high border-l-2 border-l-primary' : 'hover:bg-surface-container-low border-l-2 border-l-transparent'}`}
      onClick={() => !isEditing && onSelect(video)}
    >
      <div className="flex-1 min-w-0 pr-sm flex flex-col justify-center">
        {isEditing ? (
          <div className="flex items-center w-full">
            <input
              ref={inputRef}
              type="text"
              className={`bg-transparent border-none outline-none ring-0 p-0 m-0 text-sm font-mono-data min-w-[50px] ${isPlaying ? 'text-primary font-medium' : 'text-on-surface'}`}
              style={{ width: `${Math.max(20, editName.length * 8)}px`, maxWidth: 'calc(100% - 40px)' }}
              value={editName}
              onChange={e => setEditName(e.target.value)}
              onBlur={handleRenameSubmit}
              onKeyDown={handleKeyDown}
              onClick={e => e.stopPropagation()}
            />
            <span className={`text-sm font-mono-data truncate opacity-70 ${isPlaying ? 'text-primary font-medium' : 'text-on-surface'}`}>
              {ext}
            </span>
          </div>
        ) : (
          <div 
            className={`text-sm font-mono-data truncate transition-colors ${isPlaying ? 'text-primary font-medium' : 'text-on-surface'}`}
            title={video.name}
            onClick={(e) => {
              e.stopPropagation();
              setEditName(baseName);
              setIsEditing(true);
            }}
          >
            {video.name}
          </div>
        )}
        <div className="text-[11px] font-mono-data text-on-surface-variant mt-0.5 tracking-wide">
          {formatSize(video.size)}
        </div>
      </div>
      <button 
        className="opacity-0 group-hover:opacity-100 text-danger hover:text-danger/80 transition-opacity p-1" 
        onClick={(e) => onDelete(e, video)}
        title="Delete Video"
      >
        <Trash2 size={16} strokeWidth={1.5} />
      </button>
    </div>
  );
};
