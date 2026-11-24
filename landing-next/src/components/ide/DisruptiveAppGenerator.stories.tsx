import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { DisruptiveAppGenerator } from '@/components/ide/DisruptiveAppGenerator';

const meta: Meta<typeof DisruptiveAppGenerator> = {
  title: 'Components/DisruptiveAppGenerator',
  component: DisruptiveAppGenerator,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof DisruptiveAppGenerator>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
