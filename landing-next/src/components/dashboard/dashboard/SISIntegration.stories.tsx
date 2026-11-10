import type { Meta, StoryObj } from '@storybook/react';
import { SISIntegration } from '@/components/dashboard/dashboard/SISIntegration';

const meta: Meta<typeof SISIntegration> = {
  title: 'Components/SISIntegration',
  component: SISIntegration,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SISIntegration>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
