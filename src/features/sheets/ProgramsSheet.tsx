import React, { useRef } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { CameraIcon, FileTextIcon, TrashIcon } from '../../components/Icons';
import { QUICK_PROGRAM_PRESETS } from '../../data/defaults';
import { NativeiOSBridge } from '../../engine/iosBridge';
import { IOSSettings, ProgramPosition, TrainingProgram } from '../../types';

export interface ProgramsSheetProps {
  isProgramsSheetOpen: boolean;
  setIsProgramsSheetOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSheetDragRatio: React.Dispatch<React.SetStateAction<number>>;
  programs: TrainingProgram[];
  activeProgram: TrainingProgram;
  programPositions: Record<string, ProgramPosition>;
  programsSheetMode: 'list' | 'add';
  setProgramsSheetMode: React.Dispatch<React.SetStateAction<'list' | 'add'>>;
  newProgTitle: string;
  setNewProgTitle: React.Dispatch<React.SetStateAction<string>>;
  newProgBadge: string;
  setNewProgBadge: React.Dispatch<React.SetStateAction<string>>;
  newProgRawText: string;
  setNewProgRawText: React.Dispatch<React.SetStateAction<string>>;
  pdfImportStatus: string;
  setPdfImportStatus: React.Dispatch<React.SetStateAction<string>>;
  parsedNewStats: { wCount: number; dCount: number; exCount: number };
  handleSwitchProgram: (progId: string) => void;
  handleDeleteProgram: (progId: string) => void;
  handlePdfProgramUpload: (file?: File) => Promise<void>;
  handleProgramPhotoUpload: (file?: File) => Promise<void>;
  handleSaveNewProgram: () => Promise<void>;
  iosSettings: IOSSettings;
}

export const ProgramsSheet: React.FC<ProgramsSheetProps> = ({
  isProgramsSheetOpen,
  setIsProgramsSheetOpen,
  setSheetDragRatio,
  programs,
  activeProgram,
  programPositions,
  programsSheetMode,
  setProgramsSheetMode,
  newProgTitle,
  setNewProgTitle,
  newProgBadge,
  setNewProgBadge,
  newProgRawText,
  setNewProgRawText,
  pdfImportStatus,
  setPdfImportStatus,
  parsedNewStats,
  handleSwitchProgram,
  handleDeleteProgram,
  handlePdfProgramUpload,
  handleProgramPhotoUpload,
  handleSaveNewProgram,
  iosSettings,
}) => {
  const pdfFileInputRef = useRef<HTMLInputElement | null>(null);
  const progPhotoInputRef = useRef<HTMLInputElement | null>(null);

  return (
      <BottomSheet
        isOpen={isProgramsSheetOpen}
        onClose={() => setIsProgramsSheetOpen(false)}
        onDragProgress={setSheetDragRatio}
        title={programsSheetMode === 'list' ? 'Мои программы тренировок' : 'Добавить новую программу'}
        subtitle="Мульти-цикл · Автопересчет от 1ПМ"
        hapticsEnabled={iosSettings.hapticsEnabled}
      >
        <div className="relative grid grid-cols-2 p-1 slate-well rounded-xl my-3">
          <div
            style={{
              width: '50%',
              transform: `translateX(${programsSheetMode === 'list' ? 0 : 100}%)`,
            }}
            className="magnetic-pill absolute top-1 bottom-1 left-0 px-1 pointer-events-none"
          >
            <div className="w-full h-full rounded-lg bg-slate-800 shadow" />
          </div>
          <button
            onClick={() => {
              NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
              setProgramsSheetMode('list');
            }}
            className={`relative z-10 py-2 rounded-lg text-xs font-semibold transition-colors ${
              programsSheetMode === 'list' ? 'text-slate-50' : 'text-slate-400'
            }`}
          >
            Список ({programs.length})
          </button>
          <button
            onClick={() => {
              NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
              setProgramsSheetMode('add');
            }}
            className={`relative z-10 py-2 rounded-lg text-xs font-semibold transition-colors ${
              programsSheetMode === 'add' ? 'text-slate-50' : 'text-slate-400'
            }`}
          >
            + Добавить новую
          </button>
        </div>

        {programsSheetMode === 'list' ? (
          <div className="mt-2">
            <div className="ic-grouped-label">Доступные циклы</div>
            <div className="ic-grouped-section">
              {programs.map((prog) => {
                const isActive = prog.id === activeProgram.id;
                const pos = programPositions[prog.id] || { week: 1, dayIdx: 0 };
                return (
                  <div
                    key={prog.id}
                    onClick={() => handleSwitchProgram(prog.id)}
                    className={`ic-grouped-row ic-tactile cursor-pointer transition-colors flex items-center justify-between gap-3 ${
                      isActive ? 'bg-white/[0.04]' : 'hover:bg-white/[0.025]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono text-[11px] font-semibold shrink-0 ${
                          isActive ? 'luma-primary-btn' : 'luma-surface-tile'
                        }`}
                      >
                        {prog.badge}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold luma-title truncate">{prog.title}</div>
                        <div className="text-[11px] luma-muted mt-0.5 truncate">
                          {prog.description} · Нед. {pos.week}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isActive && (
                        <span className="luma-primary-btn px-2.5 py-0.5 rounded-full text-[10px] font-semibold">
                          Активна
                        </span>
                      )}
                      {!prog.isBuiltIn && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDeleteProgram(prog.id);
                          }}
                          className="w-8 h-8 rounded-lg luma-surface-tile flex items-center justify-center"
                          title="Удалить программу"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-3 mt-2 text-xs">
            <div>
              <div className="text-[11px] text-slate-400 mb-1.5">Быстрые шаблоны (нажми для примера):</div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROGRAM_PRESETS.map((pr, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                      setNewProgTitle(pr.title);
                      setNewProgBadge(pr.badge);
                      setNewProgRawText(pr.text);
                      setPdfImportStatus('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg slate-well hover:bg-slate-900 text-[11px] luma-title font-medium active:scale-95"
                  >
                    {pr.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="text-[11px] text-slate-400 block mb-1">Название программы:</label>
                <input
                  type="text"
                  placeholder="Напр. Русский цикл 6 нед"
                  value={newProgTitle}
                  onChange={(e) => setNewProgTitle(e.target.value)}
                  className="w-full slate-well rounded-xl px-3 py-2 text-xs text-slate-50 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Бейдж:</label>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="5×5"
                  value={newProgBadge}
                  onChange={(e) => setNewProgBadge(e.target.value)}
                  className="w-full slate-well rounded-xl px-3 py-2 font-mono text-xs luma-title uppercase focus:outline-none"
                />
              </div>
            </div>

            <div
              onClick={() => pdfFileInputRef.current?.click()}
              className="slate-well rounded-xl p-3 text-center cursor-pointer hover:bg-slate-900/80 transition-colors"
            >
              <input
                ref={pdfFileInputRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => void handlePdfProgramUpload(e.target.files?.[0])}
              />
              <div className="flex items-center justify-center gap-3">
                <span className="text-xs font-medium text-slate-100 inline-flex items-center gap-1.5"><FileTextIcon className="w-3.5 h-3.5 luma-title" /><span>Загрузить PDF</span></span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    progPhotoInputRef.current?.click();
                  }}
                  className="px-2.5 py-1 rounded-lg bg-sky-400/20 border border-sky-400/35 text-sky-200 text-[11px] font-bold"
                >
                  <span className="inline-flex items-center gap-1"><CameraIcon className="w-3.5 h-3.5" /><span>Фото (AI)</span></span>
                </button>
                <input
                  ref={progPhotoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleProgramPhotoUpload(e.target.files?.[0])}
                />
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Или вставь текст в любом формате: «Жим 5х5 @ 80%» или «Жим 75х3х5»
              </div>
              {pdfImportStatus && <div className="mt-1.5 text-[11px] font-mono luma-title">{pdfImportStatus}</div>}
            </div>

            <div>
              <textarea
                rows={7}
                value={newProgRawText}
                onChange={(e) => setNewProgRawText(e.target.value)}
                placeholder={`Неделя 1
Пн
Присед 4х6 @ 77.5%
Жим лежа 5х5 @ 80%
Подтягивания 4х10
Ср
Становая тяга 4х4 @ 82.5%`}
                className="w-full slate-well rounded-xl p-3 text-xs text-slate-100 leading-relaxed focus:outline-none"
              />
            </div>

            <div className="p-3 rounded-xl slate-well flex items-center justify-between">
              <span className="text-[11px] text-slate-400">Распознано парсером:</span>
              {parsedNewStats.wCount > 0 ? (
                <span className="text-xs font-semibold luma-title">
                  {parsedNewStats.wCount} нед · {parsedNewStats.dCount} дн · {parsedNewStats.exCount} упр
                </span>
              ) : (
                <span className="text-xs text-slate-500">Жду текст программы...</span>
              )}
            </div>

            <button
              disabled={parsedNewStats.wCount === 0}
              onClick={() => void handleSaveNewProgram()}
              className={`w-full py-3.5 rounded-xl text-xs font-extrabold transition-all active:scale-95 ${
                parsedNewStats.wCount > 0
                  ? 'bg-sky-400 hover:bg-sky-300 text-slate-950 shadow-lg shadow-sky-400/25'
                  : 'bg-slate-900 text-slate-500 cursor-not-allowed'
              }`}
            >
              Сохранить и переключиться на программу ✓
            </button>
          </div>
        )}
      </BottomSheet>

  );
};
