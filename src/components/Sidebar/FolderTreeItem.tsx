import type { TreeNode } from "../../types";
import { Folder, FolderOpen } from "lucide-react";
import { useTranslation } from '../../i18n/TranslationContext';

import { formatSize } from "../../utils/format";

export const FolderTreeItem = ({ 
  node, level, selected, onSelect, collapsed, onToggle, onContextMenu,
}: { 
  node: TreeNode; level: number; selected: string | null; 
  onSelect: (p: string) => void; collapsed: Set<string>; onToggle: (p: string) => void;
  onContextMenu: (e: React.MouseEvent, type: 'folder', path: string) => void;
}) => {
  const { t } = useTranslation();
  const isCollapsed = collapsed.has(node.path);
  const childrenList = Object.values(node.children);
  const hasChildren = childrenList.length > 0;
  
  const isActive = selected === node.path;
  
  const BASE_PADDING = 16;
  const INDENT_STEP = 20;
  const currentPadding = BASE_PADDING + level * INDENT_STEP;

  return (
    <div className="group/folder w-full">
      <button 
        style={{ paddingLeft: `${currentPadding}px` }}
        className={`relative flex items-center justify-between pr-4 py-1.5 border-l-2 transition-all w-full text-left group/item ${
          isActive 
            ? "bg-secondary-container border-primary text-on-secondary-container font-medium"
            : "border-transparent text-on-surface hover:bg-surface-container-high hover:text-primary"
        }`}
        onClick={() => {
          if (node.meta) onSelect(node.path);
          else if (hasChildren) onToggle(node.path);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onContextMenu(e, 'folder', node.path);
        }}
        title={node.name}
      >
        <div className="flex items-center min-w-0 pr-2">
          <div 
            className="mr-2 cursor-pointer shrink-0"
            onClick={hasChildren ? (e) => { e.stopPropagation(); onToggle(node.path); } : undefined}
          >
            {hasChildren && !isCollapsed ? <FolderOpen size={16} className={isActive ? 'text-primary' : 'text-on-surface-variant'} /> : <Folder size={16} className={isActive ? 'text-primary fill-primary/20' : 'text-on-surface-variant'} />}
          </div>
          <span className="truncate text-sm">{node.name}</span>
        </div>
        {node.meta && (
          <span className={`hidden group-hover/item:block text-[10px] font-mono-data opacity-80 shrink-0 ${
            level >= 3 
              ? `absolute left-3 z-10 px-1 rounded ${isActive ? 'bg-secondary-container' : 'bg-surface-container-high'}` 
              : ''
          }`}>
            {node.meta.file_count} {t('items')} · {formatSize(node.meta.total_size)}
          </span>
        )}
        
      </button>

      {!isCollapsed && hasChildren && (
        <div className="flex flex-col relative w-full">
          {/* 垂直对齐的参考线 */}
          <div 
             className="absolute top-0 bottom-0 border-l border-outline-variant/60"
             style={{ left: `${currentPadding + 7.5}px` }}
          />
          {childrenList.map(child => (
            <FolderTreeItem 
              key={child.path} 
              node={child} 
              level={level + 1} 
              selected={selected} 
              onSelect={onSelect} 
              collapsed={collapsed} 
              onToggle={onToggle}
              onContextMenu={onContextMenu}
            />
          ))}
        </div>
      )}
    </div>
  );
};
