import React from 'react';
import { CheckIcon, CloseIcon, PlusIcon } from '../../../components/Icons';
import { NativeiOSBridge } from '../../../engine/iosBridge';
import type { ShoppingItem } from '../../../types';

export interface ShoppingSubTabProps {
  shoppingList: ShoppingItem[];
  setShoppingList: React.Dispatch<React.SetStateAction<ShoppingItem[]>>;
  newShoppingInput: string;
  setNewShoppingInput: React.Dispatch<React.SetStateAction<string>>;
  handleAddManualShoppingItem: () => void;
  hapticsEnabled: boolean;
  animClass: string;
}

export const ShoppingSubTab: React.FC<ShoppingSubTabProps> = React.memo(({
  shoppingList,
  setShoppingList,
  newShoppingInput,
  setNewShoppingInput,
  handleAddManualShoppingItem,
  hapticsEnabled,
  animClass,
}) => {
  const pendingCount = shoppingList.filter((i) => !i.done).length;

  return (
    <div key="shopping" className={`slate-card rounded-[20px] p-4 space-y-3.5 ${animClass}`}>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold luma-title">
          Список покупок <span className="font-mono tabular">({pendingCount})</span>
        </h3>
        {shoppingList.some((i) => i.done) && (
          <button
            type="button"
            onClick={() => {
              NativeiOSBridge.haptic('light', hapticsEnabled);
              setShoppingList((prev) => prev.filter((i) => !i.done));
            }}
            className="text-xs luma-muted hover:opacity-100 underline"
          >
            Убрать купленное
          </button>
        )}
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          placeholder="Добавить продукт..."
          value={newShoppingInput}
          onChange={(e) => setNewShoppingInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleAddManualShoppingItem()}
          className="flex-1 slate-well rounded-xl px-3 py-2 text-[16px] leading-snug luma-title placeholder:opacity-50 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleAddManualShoppingItem}
          aria-label="Добавить"
          className="ic-press-sm luma-primary-btn w-11 min-h-[44px] rounded-xl flex items-center justify-center shrink-0"
        >
          <PlusIcon className="w-4 h-4" />
        </button>
      </div>

      {shoppingList.length === 0 ? (
        <div className="py-8 px-4 text-center text-xs luma-muted">Список пуст</div>
      ) : (
        <div className="ic-grouped-section">
          {[...shoppingList]
            .sort((a, b) => Number(a.done) - Number(b.done))
            .map((item) => (
              <div
                key={item.id}
                onClick={() => {
                  NativeiOSBridge.haptic('light', hapticsEnabled);
                  setShoppingList((prev) =>
                    prev.map((it) => (it.id === item.id ? { ...it, done: !it.done } : it))
                  );
                }}
                className={`ic-grouped-row ic-tactile text-xs flex items-center justify-between gap-2.5 cursor-pointer transition-opacity duration-300 ${
                  item.done ? 'opacity-45' : 'opacity-100'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 ${
                      item.done
                        ? 'bg-[var(--ic-accent)] text-[var(--ic-accent-fg)]'
                        : 'border border-[var(--ic-card-active-border)]'
                    }`}
                  >
                    {item.done && <CheckIcon className="w-2.5 h-2.5" />}
                  </span>
                  <div className="min-w-0">
                    <span className={`ic-strike-text luma-title truncate block ${item.done ? 'is-done' : ''}`}>
                      {item.text}
                    </span>
                    {item.recipeName && (
                      <span className="text-[10px] luma-muted truncate block">{item.recipeName}</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShoppingList((prev) => prev.filter((it) => it.id !== item.id));
                  }}
                  aria-label="Удалить"
                  className="w-7 h-7 rounded-full hover:bg-[var(--ic-pill-hover)] luma-muted flex items-center justify-center shrink-0"
                >
                  <CloseIcon className="w-3 h-3" />
                </button>
              </div>
            ))}
        </div>
      )}
    </div>
  );
});
