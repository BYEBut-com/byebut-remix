import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { FooterPremium } from '@/components/sections/FooterPremium';

const meta: Meta<typeof FooterPremium> = {
  title: 'Components/FooterPremium',
  component: FooterPremium,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FooterPremium>;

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
