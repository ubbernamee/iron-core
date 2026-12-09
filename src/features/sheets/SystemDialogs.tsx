import React from 'react';
import { BottomSheet } from '../../components/BottomSheet';

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

export interface PromptDialogState {
  title: string;
  placeholder: string;
  confirmLabel: string;
  value: string;
  onSubmit: (val: string) => void;
}

export interface SystemDialogsProps {
  confirmDialog: ConfirmDialogState | null;
  setConfirmDialog: React.Dispatch<React.SetStateAction<ConfirmDialogState | null>>;
  promptDialog: PromptDialogState | null;
  setPromptDialog: React.Dispatch<React.SetStateAction<PromptDialogState | null>>;
  setSheetDragRatio: React.Dispatch<React.SetStateAction<number>>;
  hapticsEnabled: boolean;
}

export const SystemDialogs: React.FC<SystemDialogsProps> = ({
  confirmDialog,
  setConfirmDialog,
  promptDialog,
  setPromptDialog,
  setSheetDragRatio,
  hapticsEnabled,
}) => {
  return (
    <>
      <BottomSheet
        isOpen={Boolean(confirmDialog)}
        onClose={() => setConfirmDialog(null)}
        onDragProgress={setSheetDragRatio}
        title={confirmDialog?.title || ''}
        subtitle="Подтверди"
        hapticsEnabled={hapticsEnabled}
      >
        {confirmDialog && (
          <div className="space-y-4 mt-2">
            <p className="text-xs luma-muted leading-relaxed">{confirmDialog.message}</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="py-3 rounded-xl slate-well text-xs font-semibold luma-title active:scale-95"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={confirmDialog.onConfirm}
                className={`py-3 rounded-xl text-xs font-semibold active:scale-95 ${
                  confirmDialog.danger
                    ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/25'
                    : 'luma-primary-btn'
                }`}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      <BottomSheet
        isOpen={Boolean(promptDialog)}
        onClose={() => setPromptDialog(null)}
        onDragProgress={setSheetDragRatio}
        title={promptDialog?.title || ''}
        subtitle="Введи название"
        hapticsEnabled={hapticsEnabled}
      >
        {promptDialog && (
          <div className="space-y-3 mt-2">
            <input
              type="text"
              autoFocus
              placeholder={promptDialog.placeholder}
              value={promptDialog.value}
              onChange={(e) =>
                setPromptDialog((prev) => (prev ? { ...prev, value: e.target.value } : null))
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter') promptDialog.onSubmit(promptDialog.value);
              }}
              className="w-full slate-well rounded-xl px-3.5 py-3 text-sm luma-title focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPromptDialog(null)}
                className="py-3 rounded-xl slate-well text-xs font-semibold luma-title active:scale-95"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => promptDialog.onSubmit(promptDialog.value)}
                className="py-3 rounded-xl luma-primary-btn text-xs font-semibold active:scale-95"
              >
                {promptDialog.confirmLabel}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>
    </>
  );
};
