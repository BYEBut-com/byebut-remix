import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { slider } from '@/components/ui/slider';

const meta: Meta<typeof slider> = {
  title: 'Components/slider',
  component: slider,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof slider>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
