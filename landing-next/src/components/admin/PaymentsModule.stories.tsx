import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { PaymentsModule } from '@/components/admin/PaymentsModule';

const meta: Meta<typeof PaymentsModule> = {
  title: 'Components/PaymentsModule',
  component: PaymentsModule,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof PaymentsModule>;

export const Default: Story = {
  args: {
    title: undefined,
    value: undefined,
    icon: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
