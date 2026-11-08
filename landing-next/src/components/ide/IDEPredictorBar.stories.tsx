import type { Meta, StoryObj } from '@storybook/react';
import { RefreshIcon } from '@/components/ide\IDEPredictorBar.tsx';

const meta: Meta<typeof RefreshIcon> = {
  title: 'Components/RefreshIcon',
  component: RefreshIcon,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof RefreshIcon>;

export const Default: Story = {
  args: {
    state: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
