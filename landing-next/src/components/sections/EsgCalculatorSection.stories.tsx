import type { Meta, StoryObj } from '@storybook/react';
import { API_URL } from '@/components/sections\EsgCalculatorSection.tsx';

const meta: Meta<typeof API_URL> = {
  title: 'Components/API_URL',
  component: API_URL,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof API_URL>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
