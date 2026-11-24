import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { LoadingStates } from '@/components/ui/LoadingStates';

const meta: Meta<typeof LoadingStates> = {
  title: 'Components/LoadingState',
  component: LoadingStates,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof LoadingStates>;

export const Default: Story = {
  args: {
    variant: undefined,
    message: undefined,
    progress: undefined,
    size: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
