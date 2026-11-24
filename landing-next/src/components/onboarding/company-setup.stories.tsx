import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CompanySetup } from '@/components/onboarding/company-setup';

const meta: Meta<typeof CompanySetup> = {
  title: 'Components/CompanySetup',
  component: CompanySetup,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CompanySetup>;

export const Default: Story = {
  args: {
    userType: undefined,
    onComplete: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
