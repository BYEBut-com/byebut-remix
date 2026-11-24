import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CodeInspectionPanel } from '@/components/agent/CodeInspectionPanel';

const meta: Meta<typeof CodeInspectionPanel> = {
  title: 'Components/CodeInspectionPanel',
  component: CodeInspectionPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CodeInspectionPanel>;

export const Default: Story = {
  args: {
    report: undefined,
    isLoading: undefined,
    onApplyFix: undefined,
    onApplyAll: undefined,
    onClose: undefined,
    appliedFixes: undefined,
    isKillSwitchActive: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
