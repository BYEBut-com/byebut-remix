import type { Meta, StoryObj } from '@storybook/react';
import { TemplatesTab } from '@/components/ide/NeuralMediaStudioPanel/TemplatesTab';

const meta: Meta<typeof TemplatesTab> = {
  title: 'Components/TemplatesTab',
  component: TemplatesTab,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof TemplatesTab>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
