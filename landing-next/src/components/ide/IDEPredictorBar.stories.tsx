import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { IDEPredictorBar } from '@/components/ide/IDEPredictorBar';

const meta: Meta<typeof IDEPredictorBar> = {
  title: 'Components/RefreshIcon',
  component: IDEPredictorBar,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof IDEPredictorBar>;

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
