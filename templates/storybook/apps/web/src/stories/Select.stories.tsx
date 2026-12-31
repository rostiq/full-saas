import type { Meta, StoryObj } from '@storybook/react-vite';
import { Select } from '@full-saas/ui';

const meta = {
  title: 'UI/Select',
  component: Select,
  args: { 'aria-label': 'Language', defaultValue: 'uk' },
  render: args => (
    <Select {...args}>
      <option value="en">English</option>
      <option value="uk">Українська</option>
    </Select>
  ),
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;
export const Language: Story = {};
export const Disabled: Story = { args: { disabled: true } };

export const Dark: Story = { globals: { theme: 'dark' } };
