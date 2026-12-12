import { MuscleGroupId } from '../types';
import { matchCatalogExercise, MUSCLE_LABELS_RU } from './exerciseCatalog';

export type SwapEquipmentId = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'smith';

export const SWAP_EQUIPMENT_LABELS: Record<SwapEquipmentId, string> = {
  barbell: 'Штанга',
  dumbbell: 'Гантели',
  machine: 'Тренажёр',
  cable: 'Блок',
  smith: 'Смит',
  bodyweight: 'Свой вес',
};

export interface ExerciseAlternative {
  id: string;
  name: string;
  equipment: SwapEquipmentId;
  matchPct: number;
  tip: string;
  weightFactor?: number; // e.g. 0.85 when switching barbell -> dumbbells
  primaryMuscles: MuscleGroupId[];
}

export interface SubstitutionGroup {
  catalogId: string;
  title: string;
  primaryMuscles: MuscleGroupId[];
  alternatives: ExerciseAlternative[];
}

export const SUBSTITUTION_GROUPS: SubstitutionGroup[] = [
  {
    catalogId: 'bench',
    title: 'Горизонтальный жим (Грудь)',
    primaryMuscles: ['chest', 'triceps', 'front_delts'],
    alternatives: [
      {
        id: 'db_bench',
        name: 'Жим гантелей лёжа',
        equipment: 'dumbbell',
        matchPct: 96,
        tip: 'Больше амплитуда, бережнее к плечевым суставам',
        weightFactor: 0.8,
        primaryMuscles: ['chest', 'triceps', 'front_delts'],
      },
      {
        id: 'chest_press_machine',
        name: 'Жим от груди в тренажёре (Хаммер)',
        equipment: 'machine',
        matchPct: 92,
        tip: 'Стабильная траектория, безопасно работать в отказ без страхующего',
        weightFactor: 1.0,
        primaryMuscles: ['chest', 'triceps', 'front_delts'],
      },
      {
        id: 'smith_bench',
        name: 'Жим лёжа в тренажёре Смита',
        equipment: 'smith',
        matchPct: 90,
        tip: 'Не нужно стабилизировать гриф — фокус строго на грудных',
        weightFactor: 0.95,
        primaryMuscles: ['chest', 'triceps', 'front_delts'],
      },
      {
        id: 'weighted_dips_chest',
        name: 'Отжимания на брусьях (акцент на грудь)',
        equipment: 'bodyweight',
        matchPct: 86,
        tip: 'Корпус наклони слегка вперёд, локти чуть в стороны',
        primaryMuscles: ['chest', 'triceps', 'front_delts'],
      },
      {
        id: 'floor_press_db',
        name: 'Жим гантелей с пола',
        equipment: 'dumbbell',
        matchPct: 84,
        tip: 'Если заняты все скамьи; отлично грузит среднюю и верхнюю фазу',
        weightFactor: 0.75,
        primaryMuscles: ['chest', 'triceps'],
      },
    ],
  },
  {
    catalogId: 'incline_bench',
    title: 'Наклонный жим (Верх груди)',
    primaryMuscles: ['chest', 'front_delts', 'triceps'],
    alternatives: [
      {
        id: 'incline_db_press',
        name: 'Жим гантелей на наклонной скамье 30°',
        equipment: 'dumbbell',
        matchPct: 97,
        tip: 'Оптимальный угол 30° — максимум верха груди, минимум передней дельты',
        weightFactor: 0.8,
        primaryMuscles: ['chest', 'front_delts', 'triceps'],
      },
      {
        id: 'incline_smith',
        name: 'Наклонный жим в Смите 30°',
        equipment: 'smith',
        matchPct: 94,
        tip: 'Идеально для тяжёлой работы на верх груди без страховки',
        weightFactor: 0.95,
        primaryMuscles: ['chest', 'front_delts', 'triceps'],
      },
      {
        id: 'incline_hammer',
        name: 'Наклонный жим в Хаммере',
        equipment: 'machine',
        matchPct: 91,
        tip: 'Сходящаяся траектория отлично прожимает верх грудных',
        weightFactor: 1.0,
        primaryMuscles: ['chest', 'front_delts'],
      },
      {
        id: 'low_to_high_cable',
        name: 'Сведения в кроссовере снизу вверх',
        equipment: 'cable',
        matchPct: 84,
        tip: 'Постоянное натяжение на верх груди; рабочий диапазон 12–15 повт.',
        primaryMuscles: ['chest', 'front_delts'],
      },
    ],
  },
  {
    catalogId: 'chest_flye',
    title: 'Сведения на грудь (Изоляция)',
    primaryMuscles: ['chest'],
    alternatives: [
      {
        id: 'pec_deck',
        name: 'Бабочка (Pec Deck)',
        equipment: 'machine',
        matchPct: 96,
        tip: 'Максимальное сокращение грудных без усталости рук',
        primaryMuscles: ['chest'],
      },
      {
        id: 'cable_flye',
        name: 'Сведения в кроссовере стоя',
        equipment: 'cable',
        matchPct: 95,
        tip: 'Ровная нагрузка по всей амплитуде, лёгкий наклон корпуса вперёд',
        primaryMuscles: ['chest'],
      },
      {
        id: 'db_flye',
        name: 'Разводка гантелей лёжа',
        equipment: 'dumbbell',
        matchPct: 88,
        tip: 'Не опускай локти слишком глубоко, держи мягкий сгиб в локтях',
        primaryMuscles: ['chest'],
      },
    ],
  },
  {
    catalogId: 'squat',
    title: 'Приседания (Квадрицепс и ягодицы)',
    primaryMuscles: ['quads', 'glutes'],
    alternatives: [
      {
        id: 'hack_squat',
        name: 'Гакк-приседания в тренажёре',
        equipment: 'machine',
        matchPct: 95,
        tip: 'Снимает осевую нагрузку с поясницы, мощно грузит квадрицепсы',
        weightFactor: 1.05,
        primaryMuscles: ['quads', 'glutes'],
      },
      {
        id: 'leg_press',
        name: 'Жим ногами в тренажёре',
        equipment: 'machine',
        matchPct: 91,
        tip: 'Постановка стоп ниже — больше квадрицепс, выше — больше ягодицы',
        weightFactor: 1.6,
        primaryMuscles: ['quads', 'glutes'],
      },
      {
        id: 'smith_squat',
        name: 'Приседания в тренажёре Смита',
        equipment: 'smith',
        matchPct: 92,
        tip: 'Вынеси стопы чуть вперёд для вертикальной спины и глубокого седа',
        weightFactor: 0.9,
        primaryMuscles: ['quads', 'glutes'],
      },
      {
        id: 'bulgarian_split',
        name: 'Болгарские выпады с гантелями',
        equipment: 'dumbbell',
        matchPct: 89,
        tip: 'Нужна только скамья и гантели; мощно пробивает ягодицы и квадрицепс',
        weightFactor: 0.35,
        primaryMuscles: ['quads', 'glutes'],
      },
      {
        id: 'goblet_squat',
        name: 'Гоблет-присед с гантелью у груди',
        equipment: 'dumbbell',
        matchPct: 83,
        tip: 'Отличная замена при занятых стойках; легко держать ровную спину',
        primaryMuscles: ['quads', 'glutes', 'core'],
      },
    ],
  },
  {
    catalogId: 'quads_isolation',
    title: 'Квадрицепс (Изоляция / Выпады)',
    primaryMuscles: ['quads', 'glutes'],
    alternatives: [
      {
        id: 'leg_ext',
        name: 'Разгибания ног сидя в тренажёре',
        equipment: 'machine',
        matchPct: 96,
        tip: 'Пауза 1 сек в верхней точке для полного сокращения квадрицепса',
        primaryMuscles: ['quads'],
      },
      {
        id: 'walking_lunges',
        name: 'Выпады с гантелями',
        equipment: 'dumbbell',
        matchPct: 90,
        tip: 'Короткий шаг — больше квадрицепс, длинный шаг — больше ягодицы',
        primaryMuscles: ['quads', 'glutes'],
      },
      {
        id: 'sissy_squat',
        name: 'Сисси-приседания с опорой',
        equipment: 'bodyweight',
        matchPct: 86,
        tip: 'Без оборудования; жёстко изолирует прямую мышцу бедра',
        primaryMuscles: ['quads'],
      },
    ],
  },
  {
    catalogId: 'deadlift',
    title: 'Становая / Задняя цепь',
    primaryMuscles: ['hamstrings', 'glutes', 'lower_back'],
    alternatives: [
      {
        id: 'rdl_db',
        name: 'Румынская тяга с гантелями',
        equipment: 'dumbbell',
        matchPct: 95,
        tip: 'Таз отводи строго назад, гантели скользят вдоль бёдер',
        weightFactor: 0.65,
        primaryMuscles: ['hamstrings', 'glutes', 'lower_back'],
      },
      {
        id: 'rdl_smith',
        name: 'Румынская тяга в Смите',
        equipment: 'smith',
        matchPct: 92,
        tip: 'Удобно, когда помост и грифы заняты',
        weightFactor: 0.85,
        primaryMuscles: ['hamstrings', 'glutes', 'lower_back'],
      },
      {
        id: 'hyperext_weighted',
        name: 'Гиперэкстензия 45° с блином / гантелью',
        equipment: 'bodyweight',
        matchPct: 86,
        tip: 'Округли верх спины, чтобы перевести акцент на ягодицы и бицепс бедра',
        primaryMuscles: ['glutes', 'hamstrings', 'lower_back'],
      },
      {
        id: 'cable_pull_through',
        name: 'Тяга каната между ног в нижнем блоке',
        equipment: 'cable',
        matchPct: 84,
        tip: 'Нулевая нагрузка на поясницу, мощный прожим ягодиц',
        primaryMuscles: ['glutes', 'hamstrings'],
      },
    ],
  },
  {
    catalogId: 'glute_ham_hip',
    title: 'Ягодицы и бицепс бедра',
    primaryMuscles: ['hamstrings', 'glutes'],
    alternatives: [
      {
        id: 'leg_curl_seated',
        name: 'Сгибания ног сидя в тренажёре',
        equipment: 'machine',
        matchPct: 96,
        tip: 'Лучшее растяжение бицепса бедра под нагрузкой',
        primaryMuscles: ['hamstrings'],
      },
      {
        id: 'leg_curl_lying',
        name: 'Сгибания ног лёжа в тренажёре',
        equipment: 'machine',
        matchPct: 93,
        tip: 'Прижми таз к скамье, не отрывай бёдра при подъёме',
        primaryMuscles: ['hamstrings'],
      },
      {
        id: 'hip_thrust_db',
        name: 'Ягодичный мост с гантелью / в Смите',
        equipment: 'dumbbell',
        matchPct: 92,
        tip: 'Пауза 1–2 сек наверху, подбородок слегка прижат к груди',
        primaryMuscles: ['glutes', 'hamstrings'],
      },
    ],
  },
  {
    catalogId: 'pullups',
    title: 'Вертикальная тяга (Широчайшие)',
    primaryMuscles: ['lats', 'upper_back'],
    alternatives: [
      {
        id: 'lat_pulldown',
        name: 'Тяга верхнего блока к груди',
        equipment: 'cable',
        matchPct: 97,
        tip: 'Точный аналог подтягиваний с удобным шагом веса',
        primaryMuscles: ['lats', 'upper_back', 'biceps'],
      },
      {
        id: 'neutral_pulldown',
        name: 'Тяга верхнего блока узким нейтральным хватом',
        equipment: 'cable',
        matchPct: 93,
        tip: 'Максимально растягивает и прожимает низ широчайших',
        primaryMuscles: ['lats', 'biceps'],
      },
      {
        id: 'machine_pulldown',
        name: 'Вертикальная тяга в Хаммере',
        equipment: 'machine',
        matchPct: 91,
        tip: 'Можно тянуть по одной руке для лучшего чувства мышц',
        primaryMuscles: ['lats', 'upper_back'],
      },
      {
        id: 'straight_arm_pulldown',
        name: 'Пуловер стоя в верхнем блоке',
        equipment: 'cable',
        matchPct: 84,
        tip: 'Изолирует широчайшие без включения бицепса',
        primaryMuscles: ['lats'],
      },
    ],
  },
  {
    catalogId: 'pullover_lats',
    title: 'Пуловер (Изоляция широчайших)',
    primaryMuscles: ['lats', 'chest'],
    alternatives: [
      {
        id: 'cable_pullover_rope',
        name: 'Пуловер стоя в верхнем блоке с канатом',
        equipment: 'cable',
        matchPct: 97,
        tip: 'Постоянное натяжение по всей дуге, локти слегка согнуты и зафиксированы',
        primaryMuscles: ['lats'],
      },
      {
        id: 'db_pullover_bench',
        name: 'Пуловер с гантелью лёжа на скамье',
        equipment: 'dumbbell',
        matchPct: 94,
        tip: 'Глубокое растяжение широчайших и грудной клетки в нижней точке',
        primaryMuscles: ['lats', 'chest'],
      },
      {
        id: 'machine_pullover',
        name: 'Пуловер в тренажёре (Наутилус)',
        equipment: 'machine',
        matchPct: 96,
        tip: 'Толкай валики строго локтями — бицепс полностью выключен',
        primaryMuscles: ['lats'],
      },
      {
        id: 'lat_pulldown_close',
        name: 'Тяга верхнего блока узким нейтральным хватом',
        equipment: 'cable',
        matchPct: 86,
        tip: 'Если нет свободного кроссовера — отлично пробивает низ широчайших',
        primaryMuscles: ['lats', 'upper_back'],
      },
    ],
  },
  {
    catalogId: 'rows',
    title: 'Горизонтальная тяга (Толщина спины)',
    primaryMuscles: ['upper_back', 'lats'],
    alternatives: [
      {
        id: 'seated_cable_row',
        name: 'Тяга горизонтального блока к поясу',
        equipment: 'cable',
        matchPct: 96,
        tip: 'Не раскачивай корпус, своди лопатки в конце движения',
        primaryMuscles: ['upper_back', 'lats', 'rear_delts'],
      },
      {
        id: 'one_arm_db_row',
        name: 'Тяга гантели одной рукой в упоре на скамью',
        equipment: 'dumbbell',
        matchPct: 95,
        tip: 'Тяни гантель дугой к тазу, а не строго вверх',
        primaryMuscles: ['lats', 'upper_back'],
      },
      {
        id: 'chest_supported_row',
        name: 'Тяга в тренажёре с упором в грудь',
        equipment: 'machine',
        matchPct: 94,
        tip: 'Полностью разгружает поясницу — идеально после приседа или становой',
        primaryMuscles: ['upper_back', 'lats', 'rear_delts'],
      },
      {
        id: 'incline_db_row',
        name: 'Тяга двух гантелей лёжа грудью на наклонной скамье',
        equipment: 'dumbbell',
        matchPct: 91,
        tip: 'Исключает читинг, отлично пробивает середину спины',
        primaryMuscles: ['upper_back', 'rear_delts'],
      },
    ],
  },
  {
    catalogId: 'ohp',
    title: 'Жим над головой (Плечи)',
    primaryMuscles: ['front_delts', 'side_delts', 'triceps'],
    alternatives: [
      {
        id: 'seated_db_ohp',
        name: 'Жим гантелей сидя',
        equipment: 'dumbbell',
        matchPct: 96,
        tip: 'Локти выведи чуть вперёд (на 30°), чтобы беречь плечевые суставы',
        weightFactor: 0.8,
        primaryMuscles: ['front_delts', 'side_delts', 'triceps'],
      },
      {
        id: 'shoulder_press_machine',
        name: 'Жим на плечи в тренажёре',
        equipment: 'machine',
        matchPct: 93,
        tip: 'Безопасная фиксация спины, удобно делать дроп-сеты',
        primaryMuscles: ['front_delts', 'side_delts', 'triceps'],
      },
      {
        id: 'smith_ohp',
        name: 'Жим сидя в тренажёре Смита',
        equipment: 'smith',
        matchPct: 91,
        tip: 'Опускай гриф до уровня подбородка без отбива',
        weightFactor: 0.95,
        primaryMuscles: ['front_delts', 'triceps'],
      },
    ],
  },
  {
    catalogId: 'lateral_raise',
    title: 'Средняя дельта (Ширина плеч)',
    primaryMuscles: ['side_delts'],
    alternatives: [
      {
        id: 'cable_lateral_raise',
        name: 'Отведение руки в сторону в нижнем блоке',
        equipment: 'cable',
        matchPct: 98,
        tip: 'Нагрузка есть даже в самом низу амплитуды — часто лучше гантелей',
        primaryMuscles: ['side_delts'],
      },
      {
        id: 'machine_lateral_raise',
        name: 'Махи в стороны в тренажёре',
        equipment: 'machine',
        matchPct: 95,
        tip: 'Толкай валики локтями, кисти держи расслабленными',
        primaryMuscles: ['side_delts'],
      },
      {
        id: 'upright_row_db',
        name: 'Тяга гантелей к подбородку широким хватом',
        equipment: 'dumbbell',
        matchPct: 87,
        tip: 'Поднимай до уровня груди, веди движение локтями',
        primaryMuscles: ['side_delts', 'upper_back'],
      },
    ],
  },
  {
    catalogId: 'rear_delts_traps',
    title: 'Задняя дельта и трапеции',
    primaryMuscles: ['rear_delts', 'upper_back'],
    alternatives: [
      {
        id: 'reverse_pec_deck',
        name: 'Обратная бабочка на заднюю дельту',
        equipment: 'machine',
        matchPct: 96,
        tip: 'Не своди лопатки полностью — работай именно плечевым суставом',
        primaryMuscles: ['rear_delts', 'upper_back'],
      },
      {
        id: 'face_pull',
        name: 'Тяга каната к лицу (Face Pull)',
        equipment: 'cable',
        matchPct: 95,
        tip: 'Разводи концы каната в стороны, локти держи высоко',
        primaryMuscles: ['rear_delts', 'upper_back'],
      },
      {
        id: 'bent_over_db_raise',
        name: 'Махи гантелями в наклоне / на наклонной скамье',
        equipment: 'dumbbell',
        matchPct: 92,
        tip: 'Лёжа грудью на скамье проще выключить инерцию корпуса',
        primaryMuscles: ['rear_delts'],
      },
    ],
  },
  {
    catalogId: 'triceps_ext',
    title: 'Трицепс',
    primaryMuscles: ['triceps'],
    alternatives: [
      {
        id: 'cable_pushdown',
        name: 'Разгибания рук на верхнем блоке (канат / рукоять)',
        equipment: 'cable',
        matchPct: 96,
        tip: 'Локти прижаты к корпусу, внизу разводи канат в стороны',
        primaryMuscles: ['triceps'],
      },
      {
        id: 'overhead_cable_ext',
        name: 'Разгибания из-за головы в блоке',
        equipment: 'cable',
        matchPct: 94,
        tip: 'Максимально растягивает длинную головку трицепса',
        primaryMuscles: ['triceps'],
      },
      {
        id: 'french_press_db',
        name: 'Французский жим с гантелями лёжа',
        equipment: 'dumbbell',
        matchPct: 92,
        tip: 'Опускай гантели по бокам головы, бережнее к локтям чем гриф',
        primaryMuscles: ['triceps'],
      },
      {
        id: 'close_grip_bench',
        name: 'Жим узким хватом / Отжимания на брусьях',
        equipment: 'barbell',
        matchPct: 88,
        tip: 'Базовая тяжёлая альтернатива для массы трицепса',
        primaryMuscles: ['triceps', 'chest'],
      },
    ],
  },
  {
    catalogId: 'biceps_curl',
    title: 'Бицепс',
    primaryMuscles: ['biceps'],
    alternatives: [
      {
        id: 'incline_db_curl',
        name: 'Сгибания с гантелями сидя на наклонной скамье',
        equipment: 'dumbbell',
        matchPct: 96,
        tip: 'Отличное растяжение бицепса, невозможно читинговать спиной',
        primaryMuscles: ['biceps'],
      },
      {
        id: 'cable_curl',
        name: 'Сгибания на бицепс в нижнем блоке',
        equipment: 'cable',
        matchPct: 95,
        tip: 'Постоянное напряжение от самого низа до пикового сокращения',
        primaryMuscles: ['biceps'],
      },
      {
        id: 'hammer_curl',
        name: 'Молотки с гантелями',
        equipment: 'dumbbell',
        matchPct: 90,
        tip: 'Хорошо грузит брахиалис и предплечья, безопасно для кистей',
        primaryMuscles: ['biceps'],
      },
      {
        id: 'preacher_machine',
        name: 'Сгибания в тренажёре Скотта',
        equipment: 'machine',
        matchPct: 92,
        tip: 'Жёсткая изоляция без раскачки',
        primaryMuscles: ['biceps'],
      },
    ],
  },
  {
    catalogId: 'calves_raise',
    title: 'Икры',
    primaryMuscles: ['calves'],
    alternatives: [
      {
        id: 'leg_press_calves',
        name: 'Жим носками в тренажёре для жима ногами',
        equipment: 'machine',
        matchPct: 95,
        tip: 'Если нет отдельного тренажёра на икры; пауза 1 сек внизу',
        primaryMuscles: ['calves'],
      },
      {
        id: 'smith_calves',
        name: 'Подъём на носки стоя в Смите на подставке',
        equipment: 'smith',
        matchPct: 93,
        tip: 'Полное растяжение в нижней точке без пружины',
        primaryMuscles: ['calves'],
      },
      {
        id: 'single_leg_db_calf',
        name: 'Подъём на носок на одной ноге с гантелью',
        equipment: 'dumbbell',
        matchPct: 90,
        tip: 'Нужен только блин/ступенька и одна гантель',
        primaryMuscles: ['calves'],
      },
    ],
  },
  {
    catalogId: 'core_abs',
    title: 'Пресс и кор',
    primaryMuscles: ['core'],
    alternatives: [
      {
        id: 'cable_crunch',
        name: 'Скручивания на коленях в верхнем блоке (Молитва)',
        equipment: 'cable',
        matchPct: 96,
        tip: 'Легко прогрессировать весом; скручивай грудной отдел к тазу',
        primaryMuscles: ['core'],
      },
      {
        id: 'hanging_leg_raise',
        name: 'Подъём ног в висе / в упоре на локтях',
        equipment: 'bodyweight',
        matchPct: 94,
        tip: 'Подкручивай таз вверх, а не просто махай ногами',
        primaryMuscles: ['core'],
      },
      {
        id: 'ab_wheel',
        name: 'Ролик для пресса / Планка с утяжелением',
        equipment: 'bodyweight',
        matchPct: 89,
        tip: 'Держи поясницу без прогиба, напрягай ягодицы',
        primaryMuscles: ['core'],
      },
    ],
  },
];

const CLASSIFICATION_RULES: Array<{ catalogId: string | null; pattern: RegExp }> = [
  // 1. Non-standard / optional items -> open full directory
  { catalogId: null, pattern: /медитация|съ[её]м штанги со стоек|сгибание\s*\/\s*разгибание шеи/i },
  // 2. Calves
  { catalogId: 'calves_raise', pattern: /икр|на носк/i },
  // 3. Core / Abs (before curls/pullups)
  { catalogId: 'core_abs', pattern: /пресс|планк|под[ъь]?[её]м ног|велосипед|v sit-up|скручивания с поднятыми ногами/i },
  // 4. Rear delts & Traps (before chest_flye, lateral_raise, incline_bench, rows)
  { catalogId: 'rear_delts_traps', pattern: /задн[а-яёa-z]*\s*дельт|face pull|лицев[а-яёa-z]*\s*тяг|шраг|разведен[а-яёa-z]*.*наклон|разведен[а-яёa-z]*.*резинк/i },
  // 5. Lateral raise / Side delts / Upright row (before rows & incline_bench)
  { catalogId: 'lateral_raise', pattern: /мах[иа]|средн[а-яёa-z]*\s*дельт|тяга к подбородку|upright row|перед собой/i },
  // 6. Triceps (before bench: catches Французский жим, Жим узким хватом, Разгибания рук на блоке)
  { catalogId: 'triceps_ext', pattern: /трицепс|французск|разгибан[а-яёa-z]*\s*рук|узким хватом.*жим|жим.*узким хватом/i },
  // 7. Glutes & Hamstrings (before biceps_curl for "бицепс бедра" & "GHR", before incline_bench for "45°")
  { catalogId: 'glute_ham_hip', pattern: /бицепс[а-яёa-z]*\s*бедр|ghr|ягодич|сгибан[а-яёa-z]*\s*ног|гиперэкстенз|нордическ|отведен[а-яёa-z]*\s*бедр|разгибан[а-яёa-z]*\s*бедр|pull-through|протяжка каната/i },
  // 8. Biceps & Forearms (before incline_bench for "сгибания на наклонной")
  { catalogId: 'biceps_curl', pattern: /бицепс|молотк|сгибан[а-яёa-z]*\s*(?:рук|штанги|на наклонной|кист)|концентрированн/i },
  // 9. Pullover (lats)
  { catalogId: 'pullover_lats', pattern: /пуловер/i },
  // 10. Quads isolation & Squats (before bench for "Жим ногами")
  { catalogId: 'quads_isolation', pattern: /разгибан[а-яёa-z]*\s*ног|выпад|болгарск|сплит-присед/i },
  { catalogId: 'squat', pattern: /присед|жим ногами/i },
  // 11. Deadlift / Hinge (Good Morning, RDL)
  { catalogId: 'deadlift', pattern: /станов|румынск|мертв[а-яёa-z]*\s*тяг|good morning|наклоны со штангой/i },
  // 12. Overhead Press (before bench for "Жим стоя", "Жим сидя", "Жим Арнольда")
  { catalogId: 'ohp', pattern: /армейск|жим\s*(?:арнольда|стоя|сидя)|жим\s+(?:штанги|гантелей)\s+(?:стоя|сидя)|швунг/i },
  // 13. Chest Flye (before incline_bench for "Разводка гантелей на скамье 30°")
  { catalogId: 'chest_flye', pattern: /разводк|сведен[а-яёa-z]*\s*рук|бабочк|pec flye|кроссовер/i },
  // 14. Vertical Pull (before rows)
  { catalogId: 'pullups', pattern: /подтягиван|верхн[а-яёa-z]*\s*блок|вертикальн[а-яёa-z]*\s*тяг/i },
  // 15. Horizontal Pull (before incline_bench for "Тяга в наклоне" & "Helms Row")
  { catalogId: 'rows', pattern: /тяга|горизонтальн[а-яёa-z]*\s*блок|нижн[а-яёa-z]*\s*блок|helms row|пендли|т-гриф/i },
  // 16. Incline Bench
  { catalogId: 'incline_bench', pattern: /жим.*(?:наклон|30°|45°)/i },
  // 17. Horizontal Bench / Dips / Pushups
  { catalogId: 'bench', pattern: /жим|отжимания|брусь/i },
];

function normalizeRu(text: string): string {
  return text.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function isSameExercise(currentNorm: string, altName: string): boolean {
  const altNorm = normalizeRu(altName);
  if (!currentNorm || !altNorm) return false;
  if (currentNorm === altNorm) return true;
  if (currentNorm.includes(altNorm) || altNorm.includes(currentNorm)) return true;
  // Also catch "жим ногами (широкая постановка)" vs "жим ногами в тренажере"
  const curWords = currentNorm.split(' ').slice(0, 2).join(' ');
  const altWords = altNorm.split(' ').slice(0, 2).join(' ');
  if (curWords.length >= 9 && curWords === altWords) return true;
  return false;
}

export function classifySubstitutionGroupId(exerciseName: string): string | null {
  const norm = exerciseName.toLowerCase().trim();
  for (const rule of CLASSIFICATION_RULES) {
    if (rule.pattern.test(norm)) {
      return rule.catalogId;
    }
  }
  const matched = matchCatalogExercise(exerciseName);
  return matched ? matched.id : null;
}

export function findSubstitutionsForExercise(exerciseName: string): {
  group: SubstitutionGroup | null;
  alternatives: ExerciseAlternative[];
  muscleLabels: string[];
} {
  const catalogId = classifySubstitutionGroupId(exerciseName);
  const group = catalogId
    ? SUBSTITUTION_GROUPS.find((g) => g.catalogId === catalogId) || null
    : null;

  if (!group) {
    return { group: null, alternatives: [], muscleLabels: [] };
  }

  const currentNorm = normalizeRu(exerciseName);
  const alternatives = group.alternatives.filter(
    (alt) => !isSameExercise(currentNorm, alt.name)
  );
  const muscleLabels = group.primaryMuscles.map((m) => MUSCLE_LABELS_RU[m] || m);

  return { group, alternatives, muscleLabels };
}
