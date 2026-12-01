import { useTranslation } from '../../i18n/TranslationContext';

interface ConfirmModalProps {
  title: string;
  message?: string;
  onConfirm: () => void;
  onCancel: () => void;
  showDontAskAgain?: boolean;
  dontAskAgain?: boolean;
  onDontAskAgainChange?: (checked: boolean) => void;
}

export const ConfirmModal = ({ title, message, onConfirm, onCancel, showDontAskAgain, dontAskAgain, onDontAskAgainChange }: ConfirmModalProps) => {
  const { t } = useTranslation();

  return (
    <div 
      className="fixed inset-0 z-[200] bg-black/60 flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div 
        className="bg-surface border border-outline-variant/30 shadow-2xl p-12 max-w-md w-full text-center flex flex-col items-center"
        onClick={e => e.stopPropagation()}
      >
        <h3 className="font-headline-md text-xl tracking-tight mb-4 text-on-surface">{title}</h3>
        {message && <p className="font-body-md text-on-surface-variant mb-8 text-sm opacity-80">{message}</p>}
        {showDontAskAgain && (
          <div className="flex items-center space-x-2 mb-6 cursor-pointer" onClick={() => onDontAskAgainChange?.(!dontAskAgain)}>
            <div className={`w-4 h-4 border rounded-sm flex items-center justify-center transition-colors ${dontAskAgain ? 'bg-primary border-primary' : 'border-outline-variant/50'}`}>
              {dontAskAgain && <svg className="w-3 h-3 text-on-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
            </div>
            <span className="text-sm font-medium text-on-surface-variant">{(t as any)('dontAskAgainScan') || '本次扫描不再提醒'}</span>
          </div>
        )}
        <div className="flex space-x-6 w-full justify-center mt-2">
          <button 
            className="px-8 py-2.5 border border-outline-variant/50 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors font-label-caps text-xs tracking-[0.2em] uppercase"
            onClick={onCancel}
          >
            {(t as any)('cancel') || 'Cancel'}
          </button>
          <button 
            className="px-8 py-2.5 bg-danger text-white hover:bg-danger/80 transition-colors font-label-caps text-xs tracking-[0.2em] uppercase"
            onClick={onConfirm}
          >
            {(t as any)('confirm') || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};
