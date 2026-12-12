import { MealTemplate } from '../types';

export interface MacroFinisherOption {
  id: string;
  title: string;
  subtitle: string;
  kcal: number;
  p: number;
  f: number;
  c: number;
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

export function suggestMacroFinishers(
  remainProt: number,
  remainKcal: number,
  mealTemplates: MealTemplate[]
): MacroFinisherOption[] {
  if (remainProt <= 5) return [];

  const pool: MacroFinisherOption[] = [
    ...mealTemplates
      .filter((m) => m.p >= 14 && m.kcal > 0)
      .map((m) => ({
        id: `tpl-${m.id}`,
        title: m.name,
        subtitle: m.portionNote || 'Из твоих рецептов',
        kcal: Math.round(m.kcal),
        p: Math.round(m.p),
        f: Math.round(m.f),
        c: Math.round(m.c),
      })),
    ...HIGH_PROTEIN_STAPLES,
  ];

  // Score candidates: reward hitting remainProt closely while staying near or under remainKcal
  const scored = pool.map((opt) => {
    const protDiff = Math.abs(opt.p - remainProt);
    const kcalOver = remainKcal > 0 ? Math.max(0, opt.kcal - remainKcal) : opt.kcal * 0.5;
    const densityBonus = opt.p / Math.max(50, opt.kcal) * 80;
    const score = protDiff * 2.2 + kcalOver * 0.25 - densityBonus;
    return { opt, score };
  });

  // Also synthesize 1 combo if remaining protein is high (>= 40g)
  if (remainProt >= 40) {
    const whey = HIGH_PROTEIN_STAPLES[0];
    const curd = HIGH_PROTEIN_STAPLES[1];
    const combo: MacroFinisherOption = {
      id: 'combo-curd-whey',
      title: 'Творог 5% (200 г) + Протеин (1 скуп)',
      subtitle: 'Мощное закрытие белка за 1 приём',
      kcal: whey.kcal + curd.kcal,
      p: whey.p + curd.p,
      f: whey.f + curd.f,
      c: whey.c + curd.c,
    };
    const protDiff = Math.abs(combo.p - remainProt);
    const kcalOver = remainKcal > 0 ? Math.max(0, combo.kcal - remainKcal) : combo.kcal * 0.5;
    scored.push({ opt: combo, score: protDiff * 2.0 + kcalOver * 0.2 - 14 });
  }

  scored.sort((a, b) => a.score - b.score);

  const unique: MacroFinisherOption[] = [];
  const seen = new Set<string>();
  for (const item of scored) {
    const key = item.opt.title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item.opt);
    if (unique.length >= 3) break;
  }
  return unique;
}
