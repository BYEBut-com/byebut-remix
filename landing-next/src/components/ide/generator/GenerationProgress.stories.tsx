import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { GenerationProgress } from '@/components/ide/generator/GenerationProgress';

const meta: Meta<typeof GenerationProgress> = {
  title: 'Components/GenerationProgress',
  component: GenerationProgress,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof GenerationProgress>;

export const Default: Story = {
  args: {
    appId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
