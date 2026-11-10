import type { Meta, StoryObj } from '@storybook/react';
import { FamilyAgreementsSystem } from '@/components/dashboard/dashboard/FamilyAgreementsSystem';

const meta: Meta<typeof FamilyAgreementsSystem> = {
  title: 'Components/FamilyAgreementsSystem',
  component: FamilyAgreementsSystem,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FamilyAgreementsSystem>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
