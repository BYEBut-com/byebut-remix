import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CTAPremium } from '@/components/sections/CTAPremium';

const meta: Meta<typeof CTAPremium> = {
  title: 'Components/CTAPremium',
  component: CTAPremium,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CTAPremium>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
