import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SmartQuiz } from '@/components/sections/SmartQuiz';

const meta: Meta<typeof SmartQuiz> = {
  title: 'Components/sanitizeQuizOptions',
  component: SmartQuiz,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SmartQuiz>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
