import StaticToolFrame from 'components/workbench/StaticToolFrame';

export default function MathSketch({ title }: { title: string }) {
  return <StaticToolFrame title={title} entryPath="math-sketch/index.html" />;
}
