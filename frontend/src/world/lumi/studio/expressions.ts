import type { ExpressionState } from '../expressions';
export * from '../expressions';

export const previewSequences: ReadonlyArray<{ label: string; states: readonly ExpressionState[] }> = [
  { label: 'Curiosity and greeting', states: ['idle', 'curious', 'greeting', 'idle'] },
  { label: 'Analyzing and thinking', states: ['idle', 'analyzing', 'thinking', 'idle'] },
  { label: 'Thinking to confusion', states: ['thinking', 'confused', 'idle'] },
  { label: 'Approval preview', states: ['idle', 'blessing', 'idle'] },
  { label: 'Approval, delivery and celebration', states: ['blessing', 'delivering', 'celebrating', 'idle'] },
  { label: 'Delivery to concern', states: ['delivering', 'concerned', 'idle'] },
  { label: 'Sleep and wake', states: ['idle', 'sleeping', 'idle'] },
];
