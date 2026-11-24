import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ExitIntentModal } from '@/components/ui/ExitIntentModal';

const meta: Meta<typeof ExitIntentModal> = {
  title: 'Components/ExitIntentModal',
  component: ExitIntentModal,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ExitIntentModal>;

export const Default: Story = {
  args: {
    isOpen: undefined,
    onClose: undefined,
    onOffer: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
