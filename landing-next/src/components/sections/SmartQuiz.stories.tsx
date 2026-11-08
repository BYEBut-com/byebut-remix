import type { Meta, StoryObj } from '@storybook/react';
import { sanitizeQuizOptions } from '@/components/sections\SmartQuiz.tsx';

const meta: Meta<typeof sanitizeQuizOptions> = {
  title: 'Components/sanitizeQuizOptions',
  component: sanitizeQuizOptions,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof sanitizeQuizOptions>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
