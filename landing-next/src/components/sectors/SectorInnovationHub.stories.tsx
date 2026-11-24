import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { SectorInnovationHub } from '@/components/sectors/SectorInnovationHub';

const meta: Meta<typeof SectorInnovationHub> = {
  title: 'Components/SectorInnovationHub',
  component: SectorInnovationHub,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof SectorInnovationHub>;

export const Default: Story = {
  args: {
    segment: undefined,
    title: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
