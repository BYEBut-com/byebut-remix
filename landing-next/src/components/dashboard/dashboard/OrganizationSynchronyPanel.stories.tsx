import type { Meta, StoryObj } from '@storybook/react';
import { OrganizationSynchronyPanel } from '@/components/dashboard/dashboard/OrganizationSynchronyPanel';

const meta: Meta<typeof OrganizationSynchronyPanel> = {
  title: 'Components/OrganizationSynchronyPanel',
  component: OrganizationSynchronyPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof OrganizationSynchronyPanel>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
