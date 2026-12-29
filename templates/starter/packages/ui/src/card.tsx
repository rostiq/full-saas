import type { ComponentProps } from 'react';
export function Card({ className = '', ...props }: ComponentProps<'section'>) {
  return <section className={'rounded-panel border border-line bg-surface p-6 shadow-sm ' + className} {...props} />;
}
