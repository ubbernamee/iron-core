import { describe, expect, it } from 'vitest';
import {
  classifySubstitutionGroupId,
  findSubstitutionsForExercise,
} from '../data/exerciseSubstitutions';

describe('Exercise Substitution Classifier', () => {
  it('routes tricky exercises to exact biomechanics group without false positives', () => {
    expect(classifySubstitutionGroupId('Французский жим лёжа со штангой')).toBe('triceps_ext');
    expect(classifySubstitutionGroupId('Жим штанги лёжа узким хватом')).toBe('triceps_ext');
    expect(classifySubstitutionGroupId('Жим ногами (широкая постановка ног)')).toBe('squat');
    expect(classifySubstitutionGroupId('Жим гантелей сидя')).toBe('ohp');
    expect(classifySubstitutionGroupId('Жим Арнольда стоя')).toBe('ohp');
    expect(classifySubstitutionGroupId('Жим гантелей на наклонной скамье 30°')).toBe('incline_bench');
    expect(classifySubstitutionGroupId('Разводка гантелей на скамье 30°')).toBe('chest_flye');
    expect(classifySubstitutionGroupId('Тяга штанги в наклоне')).toBe('rows');
    expect(classifySubstitutionGroupId('Тяга гантелей на наклонной скамье (Helms Row)')).toBe('rows');
    expect(classifySubstitutionGroupId('Тяга Пендли')).toBe('rows');
    expect(classifySubstitutionGroupId('Вертикальная тяга блока к груди')).toBe('pullups');
    expect(classifySubstitutionGroupId('Бицепс бедра')).toBe('glute_ham_hip');
    expect(classifySubstitutionGroupId('Ягодично-бицепсный тренажёр (GHR)')).toBe('glute_ham_hip');
    expect(classifySubstitutionGroupId('А1. Шраги на наклонной скамье')).toBe('rear_delts_traps');
    expect(classifySubstitutionGroupId('Отведения в кроссовере на заднюю дельту')).toBe('rear_delts_traps');
    expect(classifySubstitutionGroupId('А2. Тяга к подбородку (Upright Row)')).toBe('lateral_raise');
    expect(classifySubstitutionGroupId('Пуловер с косичкой в блоке')).toBe('pullover_lats');
  });

  it('excludes the same exercise from suggested alternatives', () => {
    const res = findSubstitutionsForExercise('Жим гантелей лежа');
    expect(res.group?.catalogId).toBe('bench');
    expect(res.alternatives.some((a) => a.id === 'db_bench')).toBe(false);
    expect(res.alternatives.length).toBeGreaterThan(0);
  });
});
