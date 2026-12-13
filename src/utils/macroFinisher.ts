import { MealTemplate } from '../types';

export interface MacroFinisherOption {
  id: string;
  title: string;
  subtitle: string;
  kcal: number;
  p: number;
  f: number;
  c: number;
  fromFridge?: boolean;
}

const HIGH_PROTEIN_STAPLES: MacroFinisherOption[] = [
  {
    id: 'staple-whey',
    title: 'Сывороточный протеин (1 скуп)',
    subtitle: 'Быстрый белок без лишних калорий',
    kcal: 120,
    p: 24,
    f: 1,
    c: 3,
  },
  {
    id: 'staple-curd',
    title: 'Творог 5% (200 г)',
    subtitle: 'Казеин на вечер',
    kcal: 242,
    p: 32,
    f: 10,
    c: 6,
  },
  {
    id: 'staple-chicken',
    title: 'Куриное филе (150 г)',
    subtitle: 'Чистый белок',
    kcal: 170,
    p: 35,
    f: 3,
    c: 0,
  },
  {
    id: 'staple-eggs',
    title: 'Белковый омлет (4 белка + 1 яйцо)',
    subtitle: 'Лёгкий ужин',
    kcal: 145,
    p: 22,
    f: 5,
    c: 2,
  },
  {
    id: 'staple-greek',
    title: 'Греческий йогурт 2% (250 г)',
    subtitle: 'Перекус с белком',
    kcal: 165,
    p: 20,
    f: 5,
    c: 10,
  },
  {
    id: 'staple-tuna',
    title: 'Тунец в собственном соку (1 банка)',
    subtitle: 'Максимум белка на минимум ккал',
    kcal: 135,
    p: 30,
    f: 1,
    c: 0,
  },
];

interface FridgeComboSpec {
  id: string;
  requires: string[];
  title: string;
  subtitle: string;
  kcal: number;
  p: number;
  f: number;
  c: number;
}

const FRIDGE_COMBO_SPECS: FridgeComboSpec[] = [
  {
    id: 'fridge-curd-banana',
    requires: ['творог'],
    title: 'Творог 5% (180 г) + Банан (100 г)',
    subtitle: 'Из твоей Базы · казеин + мягкие углеводы',
    kcal: 295,
    p: 31,
    f: 9,
    c: 26,
  },
  {
    id: 'fridge-curd-pure',
    requires: ['творог'],
    title: 'Творог 5% (180 г) + Йогурт',
    subtitle: 'Из твоей Базы · чистый вечерний белок',
    kcal: 225,
    p: 32,
    f: 9,
    c: 6,
  },
  {
    id: 'fridge-chicken-rice',
    requires: ['курин'],
    title: 'Куриная грудка (150 г) + Гарнир (80 г)',
    subtitle: 'Из твоей Базы · идеальный ужин после зала',
    kcal: 270,
    p: 36,
    f: 4,
    c: 22,
  },
  {
    id: 'fridge-eggs-cheese',
    requires: ['яйц'],
    title: 'Омлет из 3 яиц + Сыр (25 г)',
    subtitle: 'Из твоей Базы · быстро за 5 минут',
    kcal: 305,
    p: 25,
    f: 21,
    c: 3,
  },
  {
    id: 'fridge-tuna-veg',
    requires: ['тунец'],
    title: 'Тунец (1 банка) + Свежий салат (150 г)',
    subtitle: 'Из твоей Базы · минимум калорий',
    kcal: 165,
    p: 31,
    f: 2,
    c: 5,
  },
  {
    id: 'fridge-oats-whey',
    requires: ['овсян'],
    title: 'Овсянка (50 г) + Протеин (1 скуп)',
    subtitle: 'Из твоей Базы · сытный добор Б/У',
    kcal: 300,
    p: 30,
    f: 4,
    c: 35,
  },
];

export function suggestMacroFinishers(
  remainProt: number,
  remainKcal: number,
  mealTemplates: MealTemplate[],
  selectedFridgeItems: string[] = []
): MacroFinisherOption[] {
  if (remainProt <= 5) return [];

  const normFridge = selectedFridgeItems.map((f) => f.toLowerCase());
  const fridgeCombos: MacroFinisherOption[] = FRIDGE_COMBO_SPECS.filter((spec) =>
    spec.requires.every((req) => normFridge.some((f) => f.includes(req)))
  ).map((spec) => ({
    id: spec.id,
    title: spec.title,
    subtitle: spec.subtitle,
    kcal: spec.kcal,
    p: spec.p,
    f: spec.f,
    c: spec.c,
    fromFridge: true,
  }));

  const pool: MacroFinisherOption[] = [
    ...fridgeCombos,
    ...mealTemplates
      .filter((m) => m.p >= 14 && m.kcal > 0)
      .map((m) => {
        const hay = `${m.name} ${m.ingredients || ''}`.toLowerCase();
        const fromFridge = normFridge.length > 0 && normFridge.some((f) => f.length >= 3 && hay.includes(f));
        return {
          id: `tpl-${m.id}`,
          title: m.name,
          subtitle: fromFridge ? 'Из твоей Базы и рецептов' : m.portionNote || 'Из твоих рецептов',
          kcal: Math.round(m.kcal),
          p: Math.round(m.p),
          f: Math.round(m.f),
          c: Math.round(m.c),
          fromFridge,
        };
      }),
    ...HIGH_PROTEIN_STAPLES,
  ];

  // Score candidates: reward hitting remainProt closely, staying under remainKcal, and matching Fridge ("База")
  const scored = pool.map((opt) => {
    const protDiff = Math.abs(opt.p - remainProt);
    const kcalOver = remainKcal > 0 ? Math.max(0, opt.kcal - remainKcal - 80) : 0;
    const fridgeBonus = opt.fromFridge ? -18 : 0;
    const score = protDiff * 2.2 + kcalOver * 0.14 + fridgeBonus;
    return { opt, score };
  });

  scored.sort((a, b) => a.score - b.score);

  const picked: MacroFinisherOption[] = [];
  const seenTitles = new Set<string>();
  for (const { opt } of scored) {
    const key = opt.title.toLowerCase();
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);
    picked.push(opt);
    if (picked.length >= 3) break;
  }

  return picked;
}
