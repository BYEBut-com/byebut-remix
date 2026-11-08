import type { Meta, StoryObj } from '@storybook/react';
import { DisruptiveAppGenerator } from '@/components/ide\DisruptiveAppGenerator.tsx';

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
  args: {
    
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
