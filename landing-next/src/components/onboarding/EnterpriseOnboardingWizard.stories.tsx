import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { EnterpriseOnboardingWizard } from '@/components/onboarding/EnterpriseOnboardingWizard';

const meta: Meta<typeof EnterpriseOnboardingWizard> = {
  title: 'Components/EnterpriseOnboardingWizard',
  component: EnterpriseOnboardingWizard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof EnterpriseOnboardingWizard>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
