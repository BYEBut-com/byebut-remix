import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Logo } from '@/components/brand/brand/Logo';

const meta: Meta<typeof Logo> = {
  title: 'Components/OFFICIAL_LOGO_CONCEPT',
  component: Logo_LOGO_CONCEPT,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof Logo>;

export const Default: Story = {
  args: {
    variant: undefined,
    size: undefined,
    theme: undefined,
    concept: undefined,
    className: undefined,
    onClick: undefined,
    ariaLabel: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
