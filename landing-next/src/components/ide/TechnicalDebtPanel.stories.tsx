import type { Meta, StoryObj } from '@storybook/react';
import { TechnicalDebtPanel } from '@/components/ide\TechnicalDebtPanel.tsx';

const meta: Meta<typeof TechnicalDebtPanel> = {
  title: 'Components/TechnicalDebtPanel',
  component: TechnicalDebtPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof TechnicalDebtPanel>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
