import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DigitalWellbeingIcon } from '@/components/ui/DigitalWellbeingIcon';

const meta: Meta<typeof DigitalWellbeingIcon> = {
  title: 'Components/DigitalWellbeingIcon',
  component: DigitalWellbeingIcon,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DigitalWellbeingIcon>;

export const Default: Story = {
  args: {
    className: undefined,
    size: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
