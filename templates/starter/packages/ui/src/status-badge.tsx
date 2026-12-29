const states = {
  up: { label: 'Operational', style: 'bg-positive-soft text-positive' },
  down: { label: 'Unavailable', style: 'bg-negative-soft text-negative' },
  unknown: { label: 'Not checked', style: 'bg-muted text-subtle' },
};
export function StatusBadge({ status }: { status: keyof typeof states }) {
  const state = states[status];
  return <span className={'inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ' + state.style}>{state.label}</span>;
}
