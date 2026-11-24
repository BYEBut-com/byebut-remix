import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SelfieCapture } from '@/components/kyc/SelfieCapture';

const meta: Meta<typeof SelfieCapture> = {
  title: 'Components/SelfieCapture',
  component: SelfieCapture,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SelfieCapture>;

export const Default: Story = {
  args: {
    data: undefined,
    onUpdate: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
