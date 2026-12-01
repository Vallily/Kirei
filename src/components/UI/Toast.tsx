import { createContext, useContext, useState, useCallback } from 'react';
import type { ReactNode } from 'react';
import { Info, CheckCircle2, AlertCircle } from 'lucide-react';

export type ToastType = 'info' | 'success' | 'error';

interface Toast {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[9999] flex flex-col gap-2 pointer-events-none">
        {toasts.map(toast => (
          <div
            key={toast.id}
            className={`flex items-center gap-3 px-5 py-3 rounded-full shadow-lg border backdrop-blur-md text-sm tracking-widest animate-in fade-in slide-in-from-bottom-4 duration-300 ${
              toast.type === 'error' 
                ? 'bg-danger/10 border-danger/20 text-danger' 
                : toast.type === 'success'
                ? 'bg-primary/10 border-primary/20 text-primary'
                : 'bg-surface/80 border-outline-variant text-on-surface'
            }`}
          >
            {toast.type === 'error' && <AlertCircle size={16} />}
            {toast.type === 'success' && <CheckCircle2 size={16} />}
            {toast.type === 'info' && <Info size={16} />}
            <span>{toast.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
