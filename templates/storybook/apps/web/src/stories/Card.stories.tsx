import type { Meta, StoryObj } from '@storybook/react-vite';
import { Card } from '@full-saas/ui';

const meta = {
  title: 'UI/Card',
  component: Card,
  args: { children: 'Workspace information', 'aria-label': 'Example card' },
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
