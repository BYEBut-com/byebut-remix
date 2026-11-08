import type { Meta, StoryObj } from '@storybook/react';
import { CTAFinal } from '@/components/archived\CTAFinal.tsx';

const meta: Meta<typeof CTAFinal> = {
  title: 'Components/CTAFinal',
  component: CTAFinal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CTAFinal>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
