import { useEffect, useRef } from "react";
import { Play, FolderSearch, Trash2, FolderOpen, Copy } from "lucide-react";
import { useTranslation } from "../../i18n/TranslationContext";

export type ContextMenuData = {
  x: number;
  y: number;
  type: 'file' | 'folder';
  path: string;
};

interface ContextMenuProps {
  data: ContextMenuData;
  onClose: () => void;
  onAction: (action: string, path: string) => void;
}

export const ContextMenu = ({ data, onClose, onAction }: ContextMenuProps) => {
  const { t } = useTranslation();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      // Allow right clicks elsewhere to close this menu but maybe open another one
      // The main.tsx prevents default right click, so we can just close on any mousedown
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    
    // Using capture phase to close early
    document.addEventListener("mousedown", handleClickOutside, true);
    
    return () => {
      document.removeEventListener("mousedown", handleClickOutside, true);
    };
  }, [onClose]);

  // 计算安全位置，防止溢出屏幕
  const style: React.CSSProperties = {
    top: data.y,
    left: data.x,
  };

  useEffect(() => {
    if (menuRef.current) {
      const rect = menuRef.current.getBoundingClientRect();
      if (data.x + rect.width > window.innerWidth) {
        menuRef.current.style.left = `${window.innerWidth - rect.width - 8}px`;
      }
      if (data.y + rect.height > window.innerHeight) {
        menuRef.current.style.top = `${window.innerHeight - rect.height - 8}px`;
      }
    }
  }, [data.x, data.y]);

  const handleAction = (action: string) => {
    onAction(action, data.path);
    onClose();
  };

  return (
    <div 
      ref={menuRef}
      className="fixed z-[9999] min-w-[200px] bg-surface-container border border-outline-variant shadow-lg rounded-sm py-1 animate-in fade-in zoom-in duration-100 origin-top-left"
      style={style}
    >
      {data.type === 'file' && (
        <>
          <button onClick={() => handleAction('play')} className="w-full text-left px-4 py-2 text-sm text-on-surface hover:bg-surface-container-high transition-colors flex items-center gap-3">
            <Play size={16} className="text-on-surface-variant" />
            {t('playPreview')}
          </button>
          <button onClick={() => handleAction('reveal')} className="w-full text-left px-4 py-2 text-sm text-on-surface hover:bg-surface-container-high transition-colors flex items-center gap-3">
            <FolderOpen size={16} className="text-on-surface-variant" />
            {t('revealExplorer')}
          </button>
          <div className="h-px bg-outline-variant my-1" />
          <button onClick={() => handleAction('copy')} className="w-full text-left px-4 py-2 text-sm text-on-surface hover:bg-surface-container-high transition-colors flex items-center gap-3">
            <Copy size={16} className="text-on-surface-variant" />
            {t('copy') || '复制文件'}
          </button>
          <button onClick={() => handleAction('delete')} className="w-full text-left px-4 py-2 text-sm text-error hover:bg-error-container hover:text-on-error-container transition-colors flex items-center gap-3">
            <Trash2 size={16} />
            {t('moveTrash')}
          </button>
        </>
      )}

      {data.type === 'folder' && (
        <>
          <button onClick={() => handleAction('reveal')} className="w-full text-left px-4 py-2 text-sm text-on-surface hover:bg-surface-container-high transition-colors flex items-center gap-3">
            <FolderOpen size={16} className="text-on-surface-variant" />
            {t('revealExplorer')}
          </button>
          <div className="h-px bg-outline-variant my-1" />
          <button onClick={() => handleAction('scan')} className="w-full text-left px-4 py-2 text-sm text-on-surface hover:bg-surface-container-high transition-colors flex items-center gap-3">
            <FolderSearch size={16} className="text-primary" />
            {t('scanFromHere')}
          </button>
        </>
      )}
    </div>
  );
};
