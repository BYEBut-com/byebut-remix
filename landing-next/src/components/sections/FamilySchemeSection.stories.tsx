import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { FamilySchemeSection } from '@/components/sections/FamilySchemeSection';

const meta: Meta<typeof FamilySchemeSection> = {
  title: 'Components/FamilySchemeSection',
  component: FamilySchemeSection,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof FamilySchemeSection>;

export const Default: Story = {
  args: {},
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
