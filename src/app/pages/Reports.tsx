import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import {
  loadCages,
  loadWaterQuality,
  loadFishHealth,
  loadFeeding,
  loadProduction,
  loadAlerts,
} from '../lib/storage';
import { Cage } from '../types';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Download, FileText, TrendingUp, Activity } from 'lucide-react';
import { toast } from 'sonner';

export function Reports() {
  const [cages, setCages] = useState<Cage[]>([]);
  const [selectedCageId, setSelectedCageId] = useState<string>('all');
  const [reportType, setReportType] = useState<'overview' | 'water-quality' | 'production' | 'health'>('overview');
  const [dateRange, setDateRange] = useState<'7days' | '30days' | '90days'>('30days');

  useEffect(() => {
    setCages(loadCages());
  }, []);

  const getDaysAgo = (days: number) => {
    const date = new Date();
    date.setDate(date.getDate() - days);
    return date;
  };

  const filterByDateRange = (timestamp: string) => {
    const date = new Date(timestamp);
    const days = dateRange === '7days' ? 7 : dateRange === '30days' ? 30 : 90;
    return date >= getDaysAgo(days);
  };

  // Generate report data
  const generateOverviewData = () => {
    const activeCages = cages.filter((c) => c.status === 'active');
    const totalPopulation = cages.reduce((sum, c) => sum + (c.currentPopulation || 0), 0);
    const totalCapacity = cages.reduce((sum, c) => sum + c.capacity, 0);
    const alerts = loadAlerts().filter((a) => filterByDateRange(a.timestamp));
    const criticalAlerts = alerts.filter((a) => a.severity === 'critical');

    return {
      totalCages: cages.length,
      activeCages: activeCages.length,
      totalPopulation,
      averageUtilization: (totalPopulation / totalCapacity) * 100,
      totalAlerts: alerts.length,
      criticalAlerts: criticalAlerts.length,
    };
  };

  const generateWaterQualityData = () => {
    const wqData = loadWaterQuality().filter((wq) => {
      const matchesDate = filterByDateRange(wq.timestamp);
      const matchesCage = selectedCageId === 'all' || wq.cageId === selectedCageId;
      return matchesDate && matchesCage;
    });

    // Group by date
    const dailyAverages = wqData.reduce((acc, wq) => {
      const date = new Date(wq.timestamp).toLocaleDateString('en-US');
      if (!acc[date]) {
        acc[date] = { temp: [], ph: [], oxygen: [], ammonia: [] };
      }
      acc[date].temp.push(wq.temperature);
      acc[date].ph.push(wq.ph);
      acc[date].oxygen.push(wq.dissolvedOxygen);
      acc[date].ammonia.push(wq.ammonia);
      return acc;
    }, {} as any);

    return Object.entries(dailyAverages).map(([date, values]: [string, any], index) => ({
      date,
      temperature: (values.temp.reduce((a: number, b: number) => a + b, 0) / values.temp.length).toFixed(1),
      ph: (values.ph.reduce((a: number, b: number) => a + b, 0) / values.ph.length).toFixed(1),
      oxygen: (values.oxygen.reduce((a: number, b: number) => a + b, 0) / values.oxygen.length).toFixed(1),
      ammonia: (values.ammonia.reduce((a: number, b: number) => a + b, 0) / values.ammonia.length).toFixed(2),
      key: `wq-avg-${index}`, // Add unique key
    }));
  };

  const generateProductionData = () => {
    const prodData = loadProduction().filter((p) => {
      const matchesDate = filterByDateRange(p.timestamp);
      const matchesCage = selectedCageId === 'all' || p.cageId === selectedCageId;
      return matchesDate && matchesCage;
    });

    return prodData.map((p, index) => {
      const cage = cages.find((c) => c.id === p.cageId);
      return {
        date: new Date(p.timestamp).toLocaleDateString('en-US'),
        cageName: cage?.name || 'Unknown',
        biomass: p.totalBiomass,
        growthRate: p.growthRate,
        survivalRate: p.survivalRate,
        averageWeight: p.averageWeight,
        key: `prod-${index}`, // Add unique key
      };
    });
  };

  const generateHealthData = () => {
    const healthData = loadFishHealth().filter((fh) => {
      const matchesDate = filterByDateRange(fh.timestamp);
      const matchesCage = selectedCageId === 'all' || fh.cageId === selectedCageId;
      return matchesDate && matchesCage;
    });

    const statusCounts = healthData.reduce((acc, fh) => {
      acc[fh.healthStatus] = (acc[fh.healthStatus] || 0) + 1;
      return acc;
    }, {} as any);

    const pieData = Object.entries(statusCounts).map(([status, count], index) => ({
      name: status,
      value: count,
      key: `health-${index}`, // Add unique key
    }));

    const totalMortality = healthData.reduce((sum, fh) => sum + fh.mortalityCount, 0);

    return { pieData, totalMortality, totalObservations: healthData.length };
  };

  const handleExport = () => {
    const data = {
      reportType,
      dateRange,
      generatedAt: new Date().toISOString(),
      cage: selectedCageId === 'all' ? 'All Cages' : cages.find((c) => c.id === selectedCageId)?.name,
      data: reportType === 'overview' ? generateOverviewData() : {},
    };

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aquaculture-report-${reportType}-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    toast.success('Report exported successfully');
  };

  const overviewData = generateOverviewData();
  const waterQualityData = generateWaterQualityData();
  const productionData = generateProductionData();
  const healthData = generateHealthData();

  const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6'];

  return (
    <div className="min-h-screen bg-[#f8fcff]">
      <div className="bg-gradient-to-r from-[#2f7fd5] via-[#126ed0] to-[#0463ca] text-white border-b border-[#d7b75f]/60 [&_p]:text-white/85 [&_a]:text-white/90 py-8 px-4">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-4xl mb-2">Reports & Analytics</h1>
          <p className="text-brand-800">Generate comprehensive reports and insights</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Controls */}
        <Card className="mb-8">
          <CardContent className="pt-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="text-sm text-gray-600 mb-1 block">Report Type</label>
                <select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value as any)}
                  className="w-full px-3 py-2 border rounded-md bg-white"
                >
                  <option value="overview">Overview</option>
                  <option value="water-quality">Water Quality</option>
                  <option value="production">Production</option>
                  <option value="health">Fish Health</option>
                </select>
              </div>
              <div>
                <label className="text-sm text-gray-600 mb-1 block">Culture Unit</label>
                <select
                  value={selectedCageId}
                  onChange={(e) => setSelectedCageId(e.target.value)}
                  className="w-full px-3 py-2 border rounded-md bg-white"
                >
                  <option value="all">All Facilities</option>
                  {cages.map((cage) => (
                    <option key={cage.id} value={cage.id}>
                      {cage.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm text-gray-600 mb-1 block">Date Range</label>
                <select
                  value={dateRange}
                  onChange={(e) => setDateRange(e.target.value as any)}
                  className="w-full px-3 py-2 border rounded-md bg-white"
                >
                  <option value="7days">Last 7 Days</option>
                  <option value="30days">Last 30 Days</option>
                  <option value="90days">Last 90 Days</option>
                </select>
              </div>
              <div className="flex items-end">
                <Button onClick={handleExport} className="w-full gap-2">
                  <Download className="w-4 h-4" />
                  Export Report
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Overview Report */}
        {reportType === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Facility Status</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm">Total Facilities:</span>
                      <Badge>{overviewData.totalCages}</Badge>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm">Active:</span>
                      <Badge variant="default">{overviewData.activeCages}</Badge>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm">Total Population:</span>
                      <Badge variant="secondary">{overviewData.totalPopulation.toLocaleString()}</Badge>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm">Avg Utilization:</span>
                      <Badge>{overviewData.averageUtilization.toFixed(1)}%</Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Alert Summary</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm">Total Alerts:</span>
                      <Badge variant="outline">{overviewData.totalAlerts}</Badge>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm">Critical:</span>
                      <Badge variant="destructive">{overviewData.criticalAlerts}</Badge>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm">Period:</span>
                      <Badge variant="secondary">
                        {dateRange === '7days' ? '7 Days' : dateRange === '30days' ? '30 Days' : '90 Days'}
                      </Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Capacity by Facility</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {cages.slice(0, 4).map((cage) => {
                      const utilization = ((cage.currentPopulation || 0) / cage.capacity) * 100;
                      return (
                        <div key={cage.id}>
                          <div className="flex justify-between text-xs mb-1">
                            <span>{cage.name}</span>
                            <span>{cage.status === 'inactive' ? 'N/A' : `${utilization.toFixed(0)}%`}</span>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-2">
                            <div
                              className={`h-2 rounded-full ${
                                utilization > 90 ? 'bg-rose-500' : utilization > 75 ? 'bg-yellow-500' : 'bg-green-500'
                              }`}
                              style={{ width: `${cage.status === 'inactive' ? 0 : Math.min(utilization, 100)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* Water Quality Report */}
        {reportType === 'water-quality' && (
          <Card>
            <CardHeader>
              <CardTitle>Water Quality Trends</CardTitle>
            </CardHeader>
            <CardContent>
              {waterQualityData.length > 0 ? (
                <ResponsiveContainer width="100%" height={400}>
                  <LineChart data={waterQualityData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="temperature" stroke="#ef4444" name="Temp (°C)" />
                    <Line type="monotone" dataKey="ph" stroke="#3b82f6" name="pH" />
                    <Line type="monotone" dataKey="oxygen" stroke="#10b981" name="DO (mg/L)" />
                    <Line type="monotone" dataKey="ammonia" stroke="#f59e0b" name="Ammonia (mg/L)" />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <p className="text-center text-gray-500 py-12">No water quality data available for selected criteria</p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Production Report */}
        {reportType === 'production' && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Biomass & Growth Trends</CardTitle>
              </CardHeader>
              <CardContent>
                {productionData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={400}>
                    <BarChart data={productionData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="biomass" fill="#3b82f6" name="Biomass (kg)" />
                      <Bar dataKey="growthRate" fill="#10b981" name="Growth Rate (g/day)" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-center text-gray-500 py-12">No production data available for selected criteria</p>
                )}
              </CardContent>
            </Card>

            {productionData.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Production Summary</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {productionData.map((p, index) => (
                      <div key={index} className="p-4 bg-[#f8fcff] rounded-lg">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                          <div>
                            <span className="text-gray-600">Date:</span> {p.date}
                          </div>
                          <div>
                            <span className="text-gray-600">Cage:</span> {p.cageName}
                          </div>
                          <div>
                            <span className="text-gray-600">Biomass:</span> {p.biomass} kg
                          </div>
                          <div>
                            <span className="text-gray-600">Survival:</span> {p.survivalRate}%
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {/* Health Report */}
        {reportType === 'health' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Health Status Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                {healthData.pieData.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={healthData.pieData}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={(entry) => `${entry.name}: ${entry.value}`}
                        outerRadius={100}
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {healthData.pieData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-center text-gray-500 py-12">No health data available for selected criteria</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Health Metrics</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="p-4 bg-brand-50 rounded-lg">
                    <div className="flex items-center gap-3">
                      <Activity className="w-8 h-8 text-brand-600" />
                      <div>
                        <p className="text-sm text-gray-600">Total Observations</p>
                        <p className="text-2xl">{healthData.totalObservations}</p>
                      </div>
                    </div>
                  </div>
                  <div className="p-4 bg-rose-50 rounded-lg">
                    <div className="flex items-center gap-3">
                      <TrendingUp className="w-8 h-8 text-rose-600" />
                      <div>
                        <p className="text-sm text-gray-600">Total Mortality</p>
                        <p className="text-2xl">{healthData.totalMortality}</p>
                      </div>
                    </div>
                  </div>
                  <div className="p-4 bg-green-50 rounded-lg">
                    <div className="flex items-center gap-3">
                      <FileText className="w-8 h-8 text-green-600" />
                      <div>
                        <p className="text-sm text-gray-600">Period</p>
                        <p className="text-xl">
                          {dateRange === '7days' ? 'Last 7 Days' : dateRange === '30days' ? 'Last 30 Days' : 'Last 90 Days'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}