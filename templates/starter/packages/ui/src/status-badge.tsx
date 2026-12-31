const states = {
  up: { label: 'Operational', style: 'bg-positive-soft text-positive' },
  down: { label: 'Unavailable', style: 'bg-negative-soft text-negative' },
  unknown: { label: 'Not checked', style: 'bg-muted text-subtle' },
};
export function StatusBadge({ status, label }: { status: keyof typeof states; label?: string }) {
  const state = states[status];
  return <span className={'inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ' + state.style}>{label ?? state.label}</span>;
}
