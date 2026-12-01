import { getCurrentWindow } from '@tauri-apps/api/window';
import { Minus, Square, X } from 'lucide-react';

export const TitleBar = () => {
  const appWindow = getCurrentWindow();

  return (
    <div className="flex h-full items-center pointer-events-auto">
      <button 
        className="h-full px-4 hover:bg-surface-container-high text-on-surface transition-colors flex items-center justify-center"
        onClick={() => appWindow.minimize()}
        title="Minimize"
      >
        <Minus size={16} strokeWidth={1.5} />
      </button>
      <button 
        className="h-full px-4 hover:bg-surface-container-high text-on-surface transition-colors flex items-center justify-center"
        onClick={() => appWindow.toggleMaximize()}
        title="Maximize"
      >
        <Square size={14} strokeWidth={1.5} />
      </button>
      <button 
        className="h-full px-4 hover:bg-danger hover:text-white text-on-surface transition-colors flex items-center justify-center"
        onClick={() => appWindow.close()}
        title="Close"
      >
        <X size={16} strokeWidth={1.5} />
      </button>
    </div>
  );
};
