import type { Meta, StoryObj } from '@storybook/react';
import { DisruptiveStatCard } from '@/components/dashboard\DisruptiveStatCard.tsx';

const meta: Meta<typeof DisruptiveStatCard> = {
  title: 'Components/DisruptiveStatCard',
  component: DisruptiveStatCard,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DisruptiveStatCard>;

export const Default: Story = {
  args: {
    icon: undefined,
    title: undefined,
    value: undefined,
    description: undefined,
    trend: undefined,
    color: undefined,
    delay: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
