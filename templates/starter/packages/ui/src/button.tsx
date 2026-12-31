import type { ComponentProps } from 'react';

type ButtonProps = ComponentProps<'button'> & { variant?: 'primary' | 'secondary' | 'danger' };
const variants = {
  primary: 'bg-action text-action-foreground hover:bg-action-hover',
  secondary: 'border border-line bg-surface text-ink hover:bg-muted',
  danger: 'bg-negative text-canvas hover:opacity-90',
};
export function Button({ variant = 'primary', className = '', type = 'button', ...props }: ButtonProps) {
  const classes = 'inline-flex items-center justify-center gap-2 rounded-control px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-action';
  return <button type={type} className={classes + ' ' + variants[variant] + ' ' + className} {...props} />;
}
