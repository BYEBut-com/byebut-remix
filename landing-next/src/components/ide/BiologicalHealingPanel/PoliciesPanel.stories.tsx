import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PoliciesPanel } from '@/components/ide/BiologicalHealingPanel/PoliciesPanel';

const meta: Meta<typeof PoliciesPanel> = {
  title: 'Components/Toast',
  component: PoliciesPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PoliciesPanel>;

export const Default: Story = {
  args: {
    deviceId: undefined,
    enabled: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
