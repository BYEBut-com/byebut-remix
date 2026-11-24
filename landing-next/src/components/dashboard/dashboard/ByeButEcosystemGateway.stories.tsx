import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ByeButEcosystemGateway } from '@/components/dashboard/dashboard/ByeButEcosystemGateway';

const meta: Meta<typeof ByeButEcosystemGateway> = {
  title: 'Components/ByeButEcosystemGateway',
  component: ByeButEcosystemGateway,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ByeButEcosystemGateway>;

export const Default: Story = {
  args: {
    userName: undefined,
    tenantId: undefined,
    onNavigateToPanel: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
