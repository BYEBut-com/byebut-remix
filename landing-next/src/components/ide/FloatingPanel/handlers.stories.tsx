import type { Meta, StoryObj } from '@storybook/react';
import { handlers } from '@/components/ide/FloatingPanel/handlers';

const meta: Meta<typeof handlers> = {
  title: 'Components/handleFABClick',
  component: handlers,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof handlers>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
