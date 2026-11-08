import type { Meta, StoryObj } from '@storybook/react';
import { ComplianceConfigWizard } from '@/components/security\ComplianceConfigWizard.tsx';

const meta: Meta<typeof ComplianceConfigWizard> = {
  title: 'Components/ComplianceConfigWizard',
  component: ComplianceConfigWizard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ComplianceConfigWizard>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
