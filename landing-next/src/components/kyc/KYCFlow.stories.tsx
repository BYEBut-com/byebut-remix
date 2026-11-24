import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { KYCFlow } from '@/components/kyc/KYCFlow';

const meta: Meta<typeof KYCFlow> = {
  title: 'Components/KYCFlow',
  component: KYCFlow,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof KYCFlow>;

export const Default: Story = {
  args: {
    currentTier: undefined,
    onComplete: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
