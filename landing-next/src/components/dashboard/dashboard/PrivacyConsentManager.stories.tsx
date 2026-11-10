import type { Meta, StoryObj } from '@storybook/react';
import { PrivacyConsentManager } from '@/components/dashboard/dashboard/PrivacyConsentManager';

const meta: Meta<typeof PrivacyConsentManager> = {
  title: 'Components/PrivacyConsentManager',
  component: PrivacyConsentManager,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PrivacyConsentManager>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
