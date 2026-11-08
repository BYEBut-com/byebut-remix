import type { Meta, StoryObj } from '@storybook/react';
import { Select } from '@/components/ui\select.tsx';

const meta: Meta<typeof Select> = {
  title: 'Components/select',
  component: select,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Select>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
