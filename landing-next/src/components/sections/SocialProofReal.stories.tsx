import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SocialProofReal } from '@/components/sections/SocialProofReal';

const meta: Meta<typeof SocialProofReal> = {
  title: 'Components/SocialProofReal',
  component: SocialProofReal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SocialProofReal>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
