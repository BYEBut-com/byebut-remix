import type { Meta, StoryObj } from '@storybook/react';
import { Features } from '@/components/archived\Features.tsx';

const meta: Meta<typeof Features> = {
  title: 'Components/Features',
  component: Features,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Features>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
