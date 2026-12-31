import type { Preview } from '@storybook/react-vite';
import '../src/index.css';
import { applyBrandColors } from '@full-saas/ui';

const preview: Preview = {
  globalTypes: {
    theme: { description: 'Color theme', toolbar: { icon: 'paintbrush', items: ['light', 'dark'] } },
  },
  initialGlobals: { theme: 'light' },
  decorators: [(Story, context) => {
    applyBrandColors();
    document.documentElement.dataset.theme = context.globals.theme === 'dark' ? 'dark' : 'light';
    return Story();
  }],
  parameters: { layout: 'centered', a11y: { test: 'error' } },
};

export default preview;
