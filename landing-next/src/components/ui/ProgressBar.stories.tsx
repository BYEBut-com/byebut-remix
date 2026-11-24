import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ProgressBar } from '@/components/ui/ProgressBar';

const meta: Meta<typeof ProgressBar> = {
  title: 'Components/ProgressBar',
  component: ProgressBar,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ProgressBar>;

export const Default: Story = {
  args: {
    progress: undefined,
    className: undefined,
    showLabel: undefined,
    size: undefined,
    color: undefined,
    animated: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
