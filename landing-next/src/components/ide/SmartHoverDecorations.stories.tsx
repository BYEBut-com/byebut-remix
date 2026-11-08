import type { Meta, StoryObj } from '@storybook/react';
import { useSmartHover } from '@/components/ide\SmartHoverDecorations.tsx';

const meta: Meta<typeof useSmartHover> = {
  title: 'Components/useSmartHover',
  component: useSmartHover,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof useSmartHover>;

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
