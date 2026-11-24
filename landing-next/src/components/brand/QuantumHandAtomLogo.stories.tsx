import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { QuantumHandAtomLogo } from '@/components/brand/QuantumHandAtomLogo';

const meta: Meta<typeof QuantumHandAtomLogo> = {
  title: 'Components/QuantumHandAtomLogo',
  component: QuantumHandAtomLogo,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof QuantumHandAtomLogo>;

export const Default: Story = {
  args: {
    size: undefined,
    className: undefined,
    variant: undefined,
    showText: undefined,
    slogan: undefined,
    glow: undefined,
    onClick: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
