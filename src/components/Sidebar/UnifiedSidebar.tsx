import { useState } from 'react';
import type { TreeNode } from "../../types";
import { FolderTreeItem } from './FolderTreeItem';
import { useTranslation } from '../../i18n/TranslationContext';

interface UnifiedSidebarProps {
  isSettingsOpen: boolean;
  settingsTab: 'theme' | 'tasks' | 'cache' | 'extensions';
  onSettingsTabChange: (tab: 'theme' | 'tasks' | 'cache' | 'extensions') => void;
  treeRoot: TreeNode;
  selectedFolder: string | null;
  onSelectFolder: (path: string) => void;
  onContextMenu: (e: React.MouseEvent, type: 'folder', path: string) => void;
}

export const UnifiedSidebar = ({
  isSettingsOpen,
  settingsTab,
  onSettingsTabChange,
  treeRoot,
  selectedFolder,
  onSelectFolder,
  onContextMenu,
}: UnifiedSidebarProps) => {
  const { t } = useTranslation();
  const [collapsedPaths, setCollapsedPaths] = useState<Set<string>>(() => new Set<string>());

  const handleToggle = (p: string) => {
    setCollapsedPaths(prev => {
      const next = new Set(prev);
      if (next.has(p)) {
        next.delete(p);
      } else {
        next.add(p);
        
        // 递归折叠所有子节点
        const collapseDescendants = (node: TreeNode) => {
          Object.values(node.children).forEach(child => {
            next.add(child.path);
            collapseDescendants(child);
          });
        };
        
        const findNode = (node: TreeNode, targetPath: string): TreeNode | null => {
          if (node.path === targetPath) return node;
          for (const child of Object.values(node.children)) {
            const found = findNode(child, targetPath);
            if (found) return found;
          }
          return null;
        };
        
        const targetNode = findNode(treeRoot, p);
        if (targetNode) {
          collapseDescendants(targetNode);
        }
      }
      return next;
    });
  };

  return (
    <aside className="w-72 border-r border-outline-variant bg-surface flex flex-col shrink-0 h-full relative z-10 transition-transform duration-300">
      {!isSettingsOpen ? (
        <div className="flex-1 flex flex-col fade-in overflow-hidden">
          <div className="p-md pb-xs">
            <h2 className="font-label-caps text-[10px] text-outline font-bold tracking-widest opacity-70">{t('explorer')}</h2>
          </div>
          <div className="flex-1 overflow-y-auto px-xs py-xs space-y-1">
            <FolderTreeItem
              node={treeRoot} 
              level={0}
              selected={selectedFolder} 
              onSelect={onSelectFolder}
              collapsed={collapsedPaths} 
              onToggle={handleToggle}
              onContextMenu={onContextMenu}
            />
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col fade-in">
          <div className="p-md pb-xs">
            <h2 className="font-label-caps text-[10px] text-outline font-bold tracking-widest opacity-70">{t('settings')}</h2>
          </div>
          <nav className="mt-md px-md space-y-xs">
            <button
              className={`w-full text-left px-md py-sm transition-colors flex items-center group ${settingsTab === 'theme' ? 'bg-secondary-container text-primary font-medium' : 'text-on-surface hover:bg-surface-container-high'}`}
              onClick={() => onSettingsTabChange('theme')}
            >
              <span className={`w-1 h-4 mr-sm ${settingsTab === 'theme' ? 'bg-primary' : 'bg-transparent'}`}></span>
              <span className="font-body-md text-sm">{t('general')}</span>
            </button>
            <button
              className={`w-full text-left px-md py-sm transition-colors flex items-center group ${settingsTab === 'tasks' ? 'bg-secondary-container text-primary font-medium' : 'text-on-surface hover:bg-surface-container-high'}`}
              onClick={() => onSettingsTabChange('tasks')}
            >
              <span className={`w-1 h-4 mr-sm ${settingsTab === 'tasks' ? 'bg-primary' : 'bg-transparent'}`}></span>
              <span className="font-body-md text-sm">{t('taskList')}</span>
            </button>
            <button
              className={`w-full text-left px-md py-sm transition-colors flex items-center group ${settingsTab === 'cache' ? 'bg-secondary-container text-primary font-medium' : 'text-on-surface hover:bg-surface-container-high'}`}
              onClick={() => onSettingsTabChange('cache')}
            >
              <span className={`w-1 h-4 mr-sm ${settingsTab === 'cache' ? 'bg-primary' : 'bg-transparent'}`}></span>
              <span className="font-body-md text-sm">缓存管理</span>
            </button>
            <button
              className={`w-full text-left px-md py-sm transition-colors flex items-center group ${settingsTab === 'extensions' ? 'bg-secondary-container text-primary font-medium' : 'text-on-surface hover:bg-surface-container-high'}`}
              onClick={() => onSettingsTabChange('extensions')}
            >
              <span className={`w-1 h-4 mr-sm ${settingsTab === 'extensions' ? 'bg-primary' : 'bg-transparent'}`}></span>
              <span className="font-body-md text-sm">扩展</span>
            </button>
          </nav>
        </div>
      )}
    </aside>
  );
};
