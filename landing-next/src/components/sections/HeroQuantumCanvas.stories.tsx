import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { HeroQuantumCanvas } from '@/components/sections/HeroQuantumCanvas';

const meta: Meta<typeof HeroQuantumCanvas> = {
  title: 'Components/HeroQuantumCanvas',
  component: HeroQuantumCanvas,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof HeroQuantumCanvas>;

export const Default: Story = {
  args: {
    segment: undefined,
    scrollDepth: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
