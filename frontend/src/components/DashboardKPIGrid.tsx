import React from 'react';
import { Card, CardHeader, CardContent, CardTitle } from '@/components/ui/card';

interface Props {
  metrics: {
    total: number;
    openCount: number;
    closedWonCount: number;
    closedLostCount: number;
    pipelineValue: string;
    closedWonValue: string;
  } | null;
}

const DashboardKPIGrid: React.FC<Props> = ({ metrics }) => {
  if (!metrics) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <Card className="dark:bg-gray-800 dark:border-gray-700">
        <CardHeader>
          <CardTitle className="text-sm font-medium text-gray-600 dark:text-gray-400">Total Opportunities</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-gray-900 dark:text-white">{metrics.total}</div>
          <div className="text-sm text-gray-500 dark:text-gray-400">Open: {metrics.openCount} • Won: {metrics.closedWonCount} • Lost: {metrics.closedLostCount}</div>
        </CardContent>
      </Card>

      <Card className="dark:bg-gray-800 dark:border-gray-700">
        <CardHeader>
          <CardTitle className="text-sm font-medium text-gray-600 dark:text-gray-400">Pipeline Value</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-gray-900 dark:text-white">${Number(metrics.pipelineValue).toLocaleString()}</div>
          <div className="text-sm text-gray-500 dark:text-gray-400">Estimated pipeline (excl. lost)</div>
        </CardContent>
      </Card>

      <Card className="dark:bg-gray-800 dark:border-gray-700">
        <CardHeader>
          <CardTitle className="text-sm font-medium text-gray-600 dark:text-gray-400">Closed Won Value</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold text-gray-900 dark:text-white">${Number(metrics.closedWonValue).toLocaleString()}</div>
          <div className="text-sm text-gray-500 dark:text-gray-400">Value of deals closed won</div>
        </CardContent>
      </Card>
    </div>
  );
};

export default DashboardKPIGrid;
