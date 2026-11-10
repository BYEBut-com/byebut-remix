import type { Meta, StoryObj } from '@storybook/react';
import { ScreenTimeWidget } from '@/components/dashboard/widgets/ScreenTimeWidget';

const meta: Meta<typeof ScreenTimeWidget> = {
  title: 'Components/ScreenTimeWidget',
  component: ScreenTimeWidget,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ScreenTimeWidget>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
