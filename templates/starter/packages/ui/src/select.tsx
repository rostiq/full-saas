import type { ComponentProps } from 'react';

// Keep native select semantics and reserve explicit space for the chevron.
export function Select({ className = '', ...props }: ComponentProps<'select'>) {
  return (
    <span className="relative inline-flex min-w-0 max-w-full items-center">
      <select className={'min-h-11 min-w-0 max-w-full appearance-none rounded-control border border-line bg-surface py-2 ps-3 pe-10 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:opacity-60 ' + className} {...props} />
      <span aria-hidden="true" className="pointer-events-none absolute end-4 top-1/2 size-2 -translate-y-3/4 rotate-45 border-b-2 border-e-2 border-subtle" />
    </span>
  );
}
