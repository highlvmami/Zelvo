// J1: recorded steps and the rules for keeping and replaying them.
export interface Step { type: 'click' | 'input' | 'enter'; host: string; selector: string; value?: string }
export interface Macro { id: string; name: string; startUrl: string; steps: Step[]; createdAt: number }

export const MAX_STEPS = 200;

/** Validates a step reported by a page. Returns null for anything unexpected. */
export function cleanStep(raw: unknown, host: string): Step | null {
  const s = raw as Partial<Step> | null;
  if (!s || !['click', 'input', 'enter'].includes(s.type as string)) return null;
  if (typeof s.selector !== 'string' || !s.selector || s.selector.length > 500) return null;
  const step: Step = { type: s.type!, host, selector: s.selector };
  if (s.type === 'input') step.value = String(s.value ?? '').slice(0, 2000);
  return step;
}

/** Appends a step; typing again into the same field replaces the earlier value. */
export function addStep(steps: Step[], step: Step): Step[] {
  const last = steps[steps.length - 1];
  if (step.type === 'input' && last?.type === 'input' && last.selector === step.selector && last.host === step.host) return [...steps.slice(0, -1), step];
  // Browsers fire "change" again after Enter; that repeat would run on the next page and fail.
  const before = steps[steps.length - 2];
  if (step.type === 'input' && last?.type === 'enter' && before?.selector === step.selector && before.host === step.host && before.value === step.value) return steps;
  return steps.length >= MAX_STEPS ? steps : [...steps, step];
}
