import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { LandingComponents } from '@/components/ui/landing-components';

const meta: Meta<typeof LandingComponents> = {
  title: 'Components/DashboardMockup',
  component: LandingComponents,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof LandingComponents>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
