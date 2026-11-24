import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { LocalRustPanel } from '@/components/ide/LocalRustPanel';

const meta: Meta<typeof LocalRustPanel> = {
  title: 'Components/LocalRustPanel',
  component: LocalRustPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof LocalRustPanel>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
