export function classifyProbe(text: string): string {
  if (text.includes('todos')) {
    return 'deduccion';
  }
  if (text.includes('falsificador')) {
    return 'abduccion';
  }
  return 'induccion';
}
