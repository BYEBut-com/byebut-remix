import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { NeuralStudioSovereign } from '@/components/video/NeuralStudioSovereign';

const meta: Meta<typeof NeuralStudioSovereign> = {
  title: 'Components/NeuralStudioSovereign',
  component: NeuralStudioSovereign,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof NeuralStudioSovereign>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
