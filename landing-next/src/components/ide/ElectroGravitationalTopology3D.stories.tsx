import type { Meta, StoryObj } from '@storybook/react';
import { ElectroGravitationalTopology3D } from '@/components/ide\ElectroGravitationalTopology3D.tsx';

const meta: Meta<typeof ElectroGravitationalTopology3D> = {
  title: 'Components/ElectroGravitationalTopology3D',
  component: ElectroGravitationalTopology3D,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ElectroGravitationalTopology3D>;

export const Default: Story = {
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
