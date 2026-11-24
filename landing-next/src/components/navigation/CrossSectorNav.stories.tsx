import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { CrossSectorNav } from '@/components/navigation/CrossSectorNav';

const meta: Meta<typeof CrossSectorNav> = {
  title: 'Components/CrossSectorNav',
  component: CrossSectorNav,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof CrossSectorNav>;

export const Default: Story = {
  args: {
    currentSector: undefined,
    showDashboardLinks: undefined,
    className: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
