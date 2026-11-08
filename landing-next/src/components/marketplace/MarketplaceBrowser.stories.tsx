import type { Meta, StoryObj } from '@storybook/react';
import { Start } from '@/components/marketplace\MarketplaceBrowser.tsx';

const meta: Meta<typeof Start> = {
  title: 'Components/start',
  component: start,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Start>;

export const Default: Story = {
  args: {
    memberId: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
