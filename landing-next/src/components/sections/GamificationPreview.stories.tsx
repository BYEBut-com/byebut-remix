import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { GamificationPreview } from '@/components/sections/GamificationPreview';

const meta: Meta<typeof GamificationPreview> = {
  title: 'Components/GamificationPreview',
  component: GamificationPreview,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof GamificationPreview>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
