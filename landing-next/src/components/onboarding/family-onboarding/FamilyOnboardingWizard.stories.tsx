import type { Meta, StoryObj } from '@storybook/react';
import { FamilyOnboardingWizard } from '@/components/onboarding/family-onboarding/FamilyOnboardingWizard';

const meta: Meta<typeof FamilyOnboardingWizard> = {
  title: 'Components/FamilyOnboardingWizard',
  component: FamilyOnboardingWizard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FamilyOnboardingWizard>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
