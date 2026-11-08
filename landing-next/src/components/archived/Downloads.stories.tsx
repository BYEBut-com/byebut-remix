import type { Meta, StoryObj } from '@storybook/react';
import { Downloads } from '@/components/archived\Downloads.tsx';

const meta: Meta<typeof Downloads> = {
  title: 'Components/Downloads',
  component: Downloads,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Downloads>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
