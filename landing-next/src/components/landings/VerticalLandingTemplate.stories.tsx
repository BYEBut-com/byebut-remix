import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { VerticalLandingTemplate } from '@/components/landings/VerticalLandingTemplate';

const meta: Meta<typeof VerticalLandingTemplate> = {
  title: 'Components/VerticalLandingTemplate',
  component: VerticalLandingTemplate,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof VerticalLandingTemplate>;

export const Default: Story = {
  args: {
    segment: undefined,
    hero: undefined,
    title: undefined,
    subtitle: undefined,
    ctaText: undefined,
    ctaLink: undefined,
    gradient: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
