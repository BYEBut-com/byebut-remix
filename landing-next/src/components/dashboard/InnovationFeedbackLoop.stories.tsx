import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { InnovationFeedbackLoop } from '@/components/dashboard/InnovationFeedbackLoop';

const meta: Meta<typeof InnovationFeedbackLoop> = {
  title: 'Components/InnovationFeedbackLoop',
  component: InnovationFeedbackLoop,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof InnovationFeedbackLoop>;

export const Default: Story = {
  args: {
    engine: undefined,
    results: undefined,
    onClose: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
