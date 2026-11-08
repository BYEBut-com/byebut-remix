import type { Meta, StoryObj } from '@storybook/react';
import { UseCases } from '@/components/archived\UseCases.tsx';

const meta: Meta<typeof UseCases> = {
  title: 'Components/UseCases',
  component: UseCases,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof UseCases>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
