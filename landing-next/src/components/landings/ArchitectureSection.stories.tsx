import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ArchitectureSection } from '@/components/landings/ArchitectureSection';

const meta: Meta<typeof ArchitectureSection> = {
  title: 'Components/ArchitectureSection',
  component: ArchitectureSection,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof ArchitectureSection>;

export const Default: Story = {
  args: {
    gradient: undefined,
    cloudFirst: undefined,
    onPrem: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
