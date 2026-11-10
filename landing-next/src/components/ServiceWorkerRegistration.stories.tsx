import type { Meta, StoryObj } from '@storybook/react';
import { ServiceWorkerRegistration } from '@/components/ServiceWorkerRegistration';

const meta: Meta<typeof ServiceWorkerRegistration> = {
  title: 'Components/ServiceWorkerRegistration',
  component: ServiceWorkerRegistration,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ServiceWorkerRegistration>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
