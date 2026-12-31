import type { Meta, StoryObj } from '@storybook/react-vite';
import { StatusBadge } from '@full-saas/ui';

const meta = {
  title: 'UI/StatusBadge',
  component: StatusBadge,
} satisfies Meta<typeof StatusBadge>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Operational: Story = { args: { status: 'up' } };
export const Unavailable: Story = { args: { status: 'down' } };
export const Unknown: Story = { args: { status: 'unknown' } };
