import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ErrorIllustration } from '@/components/errors/ErrorIllustration';

const meta: Meta<typeof ErrorIllustration> = {
  title: 'Components/ErrorIllustration',
  component: ErrorIllustration,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ErrorIllustration>;

export const Default: Story = {
  args: {
    type: undefined,
    className: undefined,
    width: undefined,
    height: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
