import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { OnboardingPaywall } from '@/components/onboarding/OnboardingPaywall';

const meta: Meta<typeof OnboardingPaywall> = {
  title: 'Components/OnboardingPaywall',
  component: OnboardingPaywall,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof OnboardingPaywall>;

export const Default: Story = {
  args: {
    onUpgrade: undefined,
    onSkip: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
