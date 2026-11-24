import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AlertToast } from '@/components/ide/BiologicalHealingPanel/AlertToast';

const meta: Meta<typeof AlertToast> = {
  title: 'Components/AlertToast',
  component: AlertToast,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AlertToast>;

export const Default: Story = {
  args: {
    alerts: undefined,
    onDismiss: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
