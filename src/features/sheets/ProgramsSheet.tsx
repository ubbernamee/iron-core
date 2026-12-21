import React, { useEffect, useRef, useState } from 'react';
import { BottomSheet } from '../../components/BottomSheet';
import { CameraIcon, FileTextIcon, MoreHorizontalIcon, PencilIcon, ShareIcon, TrashIcon } from '../../components/Icons';
import { ProgramStudio } from '../../components/ProgramStudio';
import { QUICK_PROGRAM_PRESETS } from '../../data/defaults';
import { NativeiOSBridge } from '../../engine/iosBridge';
import { ExerciseConfig, IOSSettings, ProgramPosition, TrainingProgram } from '../../types';
import { decodeProgramShareCode, encodeProgramShareCode } from '../../utils/security';

function splitBadgeLines(badge: string): [string, string | null] {
  const clean = (badge || '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return [parts[0], parts.slice(1).join(' ')];
  }
  return [clean || 'ЦКЛ', null];
}

const CycleBadge: React.FC<{ badge: string; active?: boolean }> = ({ badge, active = false }) => {
  const [line1, line2] = splitBadgeLines(badge);
  return (
    <div
      className={`w-12 h-12 px-1 py-1.5 rounded-xl flex flex-col items-center justify-center leading-tight font-mono tabular shrink-0 text-center ${
        active
          ? 'bg-[var(--ic-accent-soft)] border border-[var(--ic-accent-border)] text-[var(--ic-ink)]'
          : 'bg-[var(--ic-card-bg)] text-[var(--ic-ink)]'
      }`}
    >
      <span className="text-[11px] font-bold tracking-tight uppercase max-w-full truncate">{line1}</span>
      {line2 && (
        <span className="text-[9px] font-semibold opacity-75 uppercase mt-0.5 max-w-full truncate">{line2}</span>
      )}
    </div>
  );
};

export interface ProgramsSheetProps {
  isProgramsSheetOpen: boolean;
  setIsProgramsSheetOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSheetDragRatio?: (ratio: number) => void;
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
  exercises: ExerciseConfig[];
  onCreateStructuredProgram: (prog: TrainingProgram) => void;
  showToast: (msg: string, ms?: number) => void;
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
  exercises,
  onCreateStructuredProgram,
  showToast,
  iosSettings,
}) => {
  const [addSubMode, setAddSubMode] = useState<'studio' | 'import'>('studio');
  const [shareCodeInput, setShareCodeInput] = useState<string>('');
  const [editingProgram, setEditingProgram] = useState<TrainingProgram | null>(null);
  const [openMenuProgId, setOpenMenuProgId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const [prevIsOpen, setPrevIsOpen] = useState<boolean>(isProgramsSheetOpen);
  if (isProgramsSheetOpen !== prevIsOpen) {
    setPrevIsOpen(isProgramsSheetOpen);
    if (isProgramsSheetOpen) {
      setEditingProgram(null);
      setShareCodeInput('');
      setAddSubMode('studio');
      setOpenMenuProgId(null);
    }
  }
  useEffect(() => {
    if (!openMenuProgId) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuProgId(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [openMenuProgId]);
  const pdfFileInputRef = useRef<HTMLInputElement | null>(null);
  const progPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const exportProgramCode = (prog: TrainingProgram) => {
    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
    try {
      const encoded = encodeProgramShareCode(prog);
      void navigator.clipboard?.writeText(encoded).catch(() => {});
      showToast('Код программы скопирован', 2500);
    } catch {
      showToast('Не удалось скопировать код', 2500);
    }
  };

  const activePos = programPositions[activeProgram.id] || { week: 1, dayIdx: 0 };
  const activeTotalWeeks = Math.max(1, activeProgram.weeks.length);
  const activeClampedWeek = Math.min(Math.max(1, activePos.week), activeTotalWeeks);
  const activeWeekObj = activeProgram.weeks[activeClampedWeek - 1] || activeProgram.weeks[0];
  const activeTotalDays = Math.max(1, activeWeekObj?.days.length || 1);
  const activeClampedDay = Math.min(Math.max(1, (activePos.dayIdx || 0) + 1), activeTotalDays);
  const activeProgressPct = Math.round(
    (((activeClampedWeek - 1) + (activeClampedDay - 1) / activeTotalDays) / activeTotalWeeks) * 100
  );
  const otherPrograms = programs.filter((p) => p.id !== activeProgram.id);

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
            <div className="w-full h-full rounded-lg luma-primary-btn shadow-sm" />
          </div>
          <button
            onClick={() => {
              NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
              setEditingProgram(null);
              setProgramsSheetMode('list');
            }}
            className={`relative z-10 py-2 rounded-lg text-xs font-semibold transition-colors ${
              programsSheetMode === 'list' ? 'text-[var(--ic-accent-fg)]' : 'luma-muted'
            }`}
          >
            Список ({programs.length})
          </button>
          <button
            onClick={() => {
              NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
              setEditingProgram(null);
              setProgramsSheetMode('add');
            }}
            className={`relative z-10 py-2 rounded-lg text-xs font-semibold transition-colors ${
              programsSheetMode === 'add' ? 'text-[var(--ic-accent-fg)]' : 'luma-muted'
            }`}
          >
            + Добавить новую
          </button>
        </div>

        {programsSheetMode === 'list' ? (
          <div className="mt-2 space-y-4">
            {/* Active Program Hero Block */}
            <div className="rounded-2xl slate-well border border-[var(--ic-accent-border)] p-4 space-y-3">
              <div className="flex items-start gap-3">
                <CycleBadge badge={activeProgram.badge} active />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.12em] ic-signal-text font-semibold">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--ic-accent)]" />
                      Активная программа
                    </span>
                  </div>
                  <div className="text-[15px] font-bold luma-title mt-0.5 leading-snug">
                    {activeProgram.title}
                  </div>
                  <div className="text-[12px] luma-muted mt-1 leading-relaxed">
                    {activeProgram.description}
                  </div>
                </div>
              </div>

              {/* Progress bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono tabular">
                  <span className="luma-title font-semibold">
                    Нед {activeClampedWeek} из {activeTotalWeeks} · День {activeClampedDay}/{activeTotalDays}
                  </span>
                  <span className="luma-muted">{activeProgressPct}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--ic-card-bg)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--ic-accent)] transition-transform origin-left"
                    style={{ transform: `scaleX(${Math.max(0.03, Math.min(1, activeProgressPct / 100))})` }}
                  />
                </div>
              </div>

              {/* Quick Actions */}
              <div className="flex items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                    setOpenMenuProgId(null);
                    setEditingProgram(activeProgram);
                    setAddSubMode('studio');
                    setProgramsSheetMode('add');
                  }}
                  className="ic-tactile flex-1 min-h-[44px] px-3 rounded-xl bg-[var(--ic-card-bg)] text-[12px] font-semibold luma-title inline-flex items-center justify-center gap-1.5"
                >
                  <PencilIcon className="w-3.5 h-3.5" />
                  <span>{activeProgram.isBuiltIn ? 'Копия' : 'Изменить'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportProgramCode(activeProgram)}
                  className="ic-tactile flex-1 min-h-[44px] px-3 rounded-xl bg-[var(--ic-card-bg)] text-[12px] font-semibold luma-title inline-flex items-center justify-center gap-1.5"
                >
                  <ShareIcon className="w-3.5 h-3.5" />
                  <span>Экспорт</span>
                </button>
                {!activeProgram.isBuiltIn && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenuProgId(null);
                      void handleDeleteProgram(activeProgram.id);
                    }}
                    title="Удалить программу"
                    aria-label="Удалить программу"
                    className="ic-tactile min-w-[44px] min-h-[44px] rounded-xl bg-[var(--ic-card-bg)] text-[var(--ic-status-danger-ink)] flex items-center justify-center shrink-0"
                  >
                    <TrashIcon className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Other Programs List */}
            {otherPrograms.length > 0 && (
              <div>
                <div className="ic-grouped-label">Другие циклы</div>
                <div className="rounded-2xl slate-well divide-y divide-[var(--ic-divider)]">
                  {otherPrograms.map((prog) => {
                    const pos = programPositions[prog.id] || { week: 1, dayIdx: 0 };
                    const totalW = Math.max(1, prog.weeks.length);
                    const isMenuOpen = openMenuProgId === prog.id;
                    return (
                      <div
                        key={prog.id}
                        ref={isMenuOpen ? menuContainerRef : undefined}
                        onClick={() => {
                          setOpenMenuProgId(null);
                          handleSwitchProgram(prog.id);
                        }}
                        className="relative px-3.5 py-3 cursor-pointer hover:bg-[var(--ic-accent-soft)]/30 transition-colors flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <CycleBadge badge={prog.badge} />
                          <div className="min-w-0 flex-1">
                            <div className="text-[13px] font-semibold luma-title leading-snug">{prog.title}</div>
                            <div className="text-[11px] luma-muted mt-0.5 leading-snug">
                              {prog.description} · <span className="font-mono tabular">Нед {Math.min(Math.max(1, pos.week), totalW)}/{totalW}</span>
                            </div>
                          </div>
                        </div>

                        <div className="relative shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                              setOpenMenuProgId((cur) => (cur === prog.id ? null : prog.id));
                            }}
                            aria-expanded={isMenuOpen}
                            aria-haspopup="menu"
                            aria-label={`Действия для ${prog.title}`}
                            className="ic-tactile min-w-[44px] min-h-[44px] rounded-xl bg-[var(--ic-card-bg)] flex items-center justify-center luma-title"
                          >
                            <MoreHorizontalIcon className="w-4 h-4" />
                          </button>

                          {isMenuOpen && (
                            <div
                              role="menu"
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-0 top-[calc(100%+6px)] z-40 w-44 rounded-2xl bg-[var(--ic-card-solid)] border border-[var(--ic-card-border)] shadow-xl py-1 overflow-hidden divide-y divide-[var(--ic-divider)]"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuProgId(null);
                                  handleSwitchProgram(prog.id);
                                }}
                                className="w-full min-h-[44px] px-3.5 flex items-center gap-2 text-left text-[13px] font-semibold luma-title hover:bg-[var(--ic-accent-soft)] transition-colors"
                              >
                                <span>Активировать</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                                  setOpenMenuProgId(null);
                                  setEditingProgram(prog);
                                  setAddSubMode('studio');
                                  setProgramsSheetMode('add');
                                }}
                                className="w-full min-h-[44px] px-3.5 flex items-center gap-2 text-left text-[13px] font-medium luma-title hover:bg-[var(--ic-accent-soft)] transition-colors"
                              >
                                <span>{prog.isBuiltIn ? 'Копия в конструктор' : 'Изменить'}</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuProgId(null);
                                  exportProgramCode(prog);
                                }}
                                className="w-full min-h-[44px] px-3.5 flex items-center gap-2 text-left text-[13px] font-medium luma-title hover:bg-[var(--ic-accent-soft)] transition-colors"
                              >
                                <span>Экспорт</span>
                              </button>
                              {!prog.isBuiltIn && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuProgId(null);
                                    void handleDeleteProgram(prog.id);
                                  }}
                                  className="w-full min-h-[44px] px-3.5 flex items-center gap-2 text-left text-[13px] font-medium text-[var(--ic-status-danger-ink)] hover:bg-[var(--ic-status-danger-bg)] transition-colors"
                                >
                                  <span>Удалить</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3 mt-2 text-xs">
            {/* Minimalist Underline Tabs: Studio vs Import (no conflict with top segmented pill) */}
            <div className="flex items-center gap-5 border-b border-[var(--ic-divider)]">
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  setAddSubMode('studio');
                }}
                className={`relative pb-2.5 pt-1 text-[13px] font-semibold transition-colors ${
                  addSubMode === 'studio' ? 'luma-title' : 'luma-muted'
                }`}
              >
                Конструктор
                {addSubMode === 'studio' && (
                  <span className="absolute left-0 right-0 -bottom-px h-[2px] rounded-full bg-[var(--ic-accent)]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  NativeiOSBridge.haptic('light', iosSettings.hapticsEnabled);
                  setAddSubMode('import');
                }}
                className={`relative pb-2.5 pt-1 text-[13px] font-semibold transition-colors ${
                  addSubMode === 'import' ? 'luma-title' : 'luma-muted'
                }`}
              >
                Текст / PDF / Код
                {addSubMode === 'import' && (
                  <span className="absolute left-0 right-0 -bottom-px h-[2px] rounded-full bg-[var(--ic-accent)]" />
                )}
              </button>
            </div>

            {addSubMode === 'studio' ? (
              <ProgramStudio
                exercises={exercises}
                hapticsEnabled={iosSettings.hapticsEnabled}
                initialProgram={editingProgram}
                onCancelEdit={() => {
                  setEditingProgram(null);
                  setProgramsSheetMode('list');
                }}
                onCreateProgram={(prog) => {
                  onCreateStructuredProgram(prog);
                  setEditingProgram(null);
                  setProgramsSheetMode('list');
                }}
              />
            ) : (
              <div className="space-y-3">
                {/* 1-tap Share Code Import */}
                <div className="slate-well rounded-xl p-2.5 flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Вставь код друга (IRON-PROG:...)"
                    value={shareCodeInput}
                    onChange={(e) => setShareCodeInput(e.target.value)}
                    className="flex-1 bg-transparent text-[16px] luma-title placeholder:opacity-50 focus:outline-none font-mono"
                  />
                  <button
                    type="button"
                    disabled={!shareCodeInput.trim()}
                    onClick={() => {
                      const imported = decodeProgramShareCode(shareCodeInput);
                      if (!imported) {
                        showToast('Неверный или повреждённый код программы', 2500);
                        return;
                      }
                      onCreateStructuredProgram(imported);
                      setShareCodeInput('');
                      setProgramsSheetMode('list');
                    }}
                    className="luma-primary-btn px-3 py-1.5 rounded-lg text-[11px] font-semibold disabled:opacity-40"
                  >
                    Импорт
                  </button>
                </div>
            <div>
              <div className="text-[11px] luma-muted mb-1.5">Быстрые шаблоны (нажми для примера):</div>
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
                    className="px-2.5 py-1.5 rounded-lg slate-well hover:opacity-90 text-[11px] luma-title font-medium active:scale-95"
                  >
                    {pr.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="text-[11px] luma-muted block mb-1">Название программы:</label>
                <input
                  type="text"
                  placeholder="Напр. Русский цикл 6 нед"
                  value={newProgTitle}
                  onChange={(e) => setNewProgTitle(e.target.value)}
                  className="w-full slate-well rounded-xl px-3 py-2 text-[16px] luma-title focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] luma-muted block mb-1">Бейдж:</label>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="5×5"
                  value={newProgBadge}
                  onChange={(e) => setNewProgBadge(e.target.value)}
                  className="w-full slate-well rounded-xl px-3 py-2 font-mono text-[16px] luma-title uppercase focus:outline-none"
                />
              </div>
            </div>

            <div
              onClick={() => pdfFileInputRef.current?.click()}
              className="slate-well rounded-xl p-3 text-center cursor-pointer hover:opacity-90 transition-colors"
            >
              <input
                ref={pdfFileInputRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => void handlePdfProgramUpload(e.target.files?.[0])}
              />
              <div className="flex items-center justify-center gap-3">
                <span className="text-xs font-medium luma-title inline-flex items-center gap-1.5"><FileTextIcon className="w-3.5 h-3.5 luma-title" /><span>Загрузить PDF</span></span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    progPhotoInputRef.current?.click();
                  }}
                  className="px-2.5 py-1 rounded-lg ic-mono-btn text-[11px] font-bold"
                >
                  <span className="inline-flex items-center gap-1"><CameraIcon className="w-3.5 h-3.5" /><span>С фото</span></span>
                </button>
                <input
                  ref={progPhotoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleProgramPhotoUpload(e.target.files?.[0])}
                />
              </div>
              <div className="text-[10px] luma-muted mt-0.5">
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
                className="w-full slate-well rounded-xl p-3 text-xs luma-title leading-relaxed focus:outline-none"
              />
            </div>

            <div className="p-3 rounded-xl slate-well flex items-center justify-between">
              <span className="text-[11px] luma-muted">Распознано парсером:</span>
              {parsedNewStats.wCount > 0 ? (
                <span className="text-xs font-semibold luma-title">
                  {parsedNewStats.wCount} нед · {parsedNewStats.dCount} дн · {parsedNewStats.exCount} упр
                </span>
              ) : (
                <span className="text-xs luma-muted">Жду текст программы...</span>
              )}
            </div>

            <button
              disabled={parsedNewStats.wCount === 0}
              onClick={() => void handleSaveNewProgram()}
              className={`w-full min-h-[48px] py-3.5 rounded-xl text-[13px] font-extrabold transition-transform active:scale-95 ${
                parsedNewStats.wCount > 0
                  ? 'luma-primary-btn'
                  : 'luma-surface-tile luma-muted opacity-45 cursor-not-allowed'
              }`}
            >
              Сохранить программу
            </button>
              </div>
            )}
          </div>
        )}
      </BottomSheet>

  );
};
