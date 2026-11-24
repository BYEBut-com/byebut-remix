import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ByeButIcons } from '@/components/brand/icons/ByeButIcons';

const meta: Meta<typeof ByeButIcons> = {
  title: 'Components/BrandIcon',
  component: ByeButIcons,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ByeButIcons>;

export const Default: Story = {
  args: {
    icon: undefined,
    size: undefined,
    color: undefined,
    className: undefined,
    variant: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
