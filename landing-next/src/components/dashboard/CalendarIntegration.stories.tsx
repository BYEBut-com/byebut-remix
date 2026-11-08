import type { Meta, StoryObj } from '@storybook/react';
import { CalendarIntegration } from '@/components/dashboard\CalendarIntegration.tsx';

const meta: Meta<typeof CalendarIntegration> = {
  title: 'Components/CalendarIntegration',
  component: CalendarIntegration,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CalendarIntegration>;

export const Default: Story = {
  args: {
    tenantId: undefined,
    onCalendarEvent: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
