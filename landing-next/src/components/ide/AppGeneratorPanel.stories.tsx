import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { AppGeneratorPanel } from '@/components/ide/AppGeneratorPanel';

const meta: Meta<typeof AppGeneratorPanel> = {
  title: 'Components/AppGeneratorPanel',
  component: AppGeneratorPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof AppGeneratorPanel>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
