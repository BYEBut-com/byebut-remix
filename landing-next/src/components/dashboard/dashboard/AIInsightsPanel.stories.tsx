import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AIInsightsPanel } from '@/components/dashboard/dashboard/AIInsightsPanel';

const meta: Meta<typeof AIInsightsPanel> = {
  title: 'Components/AIInsightsPanel',
  component: AIInsightsPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AIInsightsPanel>;

export const Default: Story = {
  args: {
    contextType: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
