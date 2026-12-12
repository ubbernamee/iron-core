import { MealTemplate } from '../types';
import { getCloudAccessToken } from './cloudSync';

async function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve({ base64, mimeType: file.type || 'image/jpeg' });
    };
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
}

export async function analyzeFoodPhotoAI(file: File): Promise<{ meal?: MealTemplate; error?: string }> {
  try {
    const [{ base64, mimeType }, token] = await Promise.all([fileToBase64(file), getCloudAccessToken(true)]);
    const res = await fetch('/api/ai-vision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ mode: 'food', imageBase64: base64, mimeType }),
    });
    const data = await res.json();
    if (!res.ok) return { error: data.error || 'Сервер распознавания недоступен' };
    const m = data.meal;
    return {
      meal: {
        id: `ai-${Date.now()}`,
        category: 'Обед',
        name: m.name || 'Блюдо по фото',
        kcal: Number(m.kcal) || 0,
        p: Number(m.p) || 0,
        f: Number(m.f) || 0,
        c: Number(m.c) || 0,
        portionNote: m.portionNote || 'Оценка по фото',
        ingredients: m.ingredients || '',
        steps: 'Состав и КБЖУ определены по фото.',
      },
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Не удалось распознать фото. Проверь интернет и попробуй снова.' };
  }
}

export async function analyzeProgramPhotoAI(file: File): Promise<{ text?: string; error?: string }> {
  try {
    const [{ base64, mimeType }, token] = await Promise.all([fileToBase64(file), getCloudAccessToken(true)]);
    const res = await fetch('/api/ai-vision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ mode: 'program', imageBase64: base64, mimeType }),
    });
    const data = await res.json();
    if (!res.ok) return { error: data.error || 'Сервер распознавания недоступен' };
    return { text: data.text || '' };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Не удалось распознать фото. Проверь интернет и попробуй снова.' };
  }
}
