export function triggerWinterSnowball(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ironcore:throw-snowball'));
  }
}

export function triggerNewYearFirework(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('ironcore:ny-firework'));
  }
}
