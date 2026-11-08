import type { Meta, StoryObj } from '@storybook/react';
import { LoadingState } from '@/components/ui\LoadingStates.tsx';

const meta: Meta<typeof LoadingState> = {
  title: 'Components/LoadingState',
  component: LoadingState,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof LoadingState>;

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
