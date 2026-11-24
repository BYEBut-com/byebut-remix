import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { KnowledgeGraph } from '@/components/ide/KnowledgeSynthesizerPanel/KnowledgeGraph';

const meta: Meta<typeof KnowledgeGraph> = {
  title: 'Components/KnowledgeGraph',
  component: KnowledgeGraph,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
  },
};

export default meta;
type Story = StoryObj<typeof KnowledgeGraph>;

export const Default: Story = {
  args: {
    publications: undefined,
    protocols: undefined,
    category: undefined,
  },
};

export const Interactive: Story = {
  args: {
    ...Default.args,
  },
};
