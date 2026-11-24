import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { VolumetricCTAButton } from '@/components/ui/VolumetricCTAButton';

const meta: Meta<typeof VolumetricCTAButton> = {
  title: 'Components/VolumetricCTAButton',
  component: VolumetricCTAButton,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof VolumetricCTAButton>;

export const Default: Story = {
  args: {
    href: undefined,
    children: undefined,
    pulse: undefined,
    className: undefined,
    variant: undefined,
    onClick: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
