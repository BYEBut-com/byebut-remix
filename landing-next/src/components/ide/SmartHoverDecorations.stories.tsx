import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SmartHoverDecorations } from '@/components/ide/SmartHoverDecorations';

const meta: Meta<typeof SmartHoverDecorations> = {
  title: 'Components/useSmartHover',
  component: SmartHoverDecorations,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SmartHoverDecorations>;

export const Default: Story = {
  args: {
    info: undefined,
    onClose: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
