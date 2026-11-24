import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { BenefitsPremium } from '@/components/sections/BenefitsPremium';

const meta: Meta<typeof BenefitsPremium> = {
  title: 'Components/BenefitsPremium',
  component: BenefitsPremium,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof BenefitsPremium>;

export const Default: Story = {
  args: {
    segment: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
