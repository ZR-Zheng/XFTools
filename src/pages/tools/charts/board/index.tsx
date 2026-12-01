import StaticToolFrame from 'components/workbench/StaticToolFrame';

export default function ChartBoard({ title }: { title: string }) {
  return (
    <StaticToolFrame title={title} entryPath="line-chart-assistant/index.html" />
  );
}
