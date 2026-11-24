import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { EcosystemShowcase } from '@/components/sections/EcosystemShowcase';

const meta: Meta<typeof EcosystemShowcase> = {
  title: 'Components/EcosystemShowcase',
  component: EcosystemShowcase,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof EcosystemShowcase>;

export const Default: Story = {
  args: {
    segment: undefined,
    metrics: undefined,
    isRealTime: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
