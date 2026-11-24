import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { GenerationComplete } from '@/components/ide/generator/GenerationComplete';

const meta: Meta<typeof GenerationComplete> = {
  title: 'Components/GenerationComplete',
  component: GenerationComplete,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof GenerationComplete>;

export const Default: Story = {
  args: {
    appId: undefined,
    onNewApp: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
