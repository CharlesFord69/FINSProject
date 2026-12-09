import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { loadHarvestHistory, getCurrentUser, loadFarms, getAssignedMunicipalityIds } from '../lib/storage';
import { HarvestHistory as HarvestHistoryType, Farm } from '../types';
import { CheckCircle, Calendar, Fish } from 'lucide-react';

export function HarvestHistory() {
  const currentUser = getCurrentUser();
  const [history, setHistory] = useState<HarvestHistoryType[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = () => {
    const allHistory = loadHarvestHistory();
    const farmsData = loadFarms();
    setFarms(farmsData);

    // Filter history based on user role
    if (currentUser && currentUser.role !== 'admin') {
      const assignedMunicipalityIds = getAssignedMunicipalityIds(currentUser, farmsData);
      const visibleFarmIds = farmsData
        .filter((farm) => assignedMunicipalityIds.includes(farm.municipalityId))
        .map((farm) => farm.id);
      const filteredHistory = allHistory.filter((record) =>
        visibleFarmIds.includes(record.farmId)
      );
      setHistory(filteredHistory);
    } else {
      // Admins see all history
      setHistory(allHistory);
    }
  };

  const sortedHistory = [...history].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  return (
    <div className="bg-[#f8fcff] min-h-screen">
      <div className="bg-gradient-to-r from-[#2f7fd5] via-[#126ed0] to-[#0463ca] text-white border-b border-[#d7b75f]/60 [&_p]:text-white/85 [&_a]:text-white/90 py-8 px-4">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-4xl mb-2">Harvest History</h1>
          <p className="text-green-100">View all submitted harvests</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-gray-600">Total Harvests</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl">{history.length}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-gray-600">Total Fish Harvested</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl">
                {history.reduce((sum, h) => sum + h.harvestedQuantity, 0).toLocaleString()}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-gray-600">Farms Harvested</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl">
                {new Set(history.map((h) => h.farmId)).size}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* History Table */}
        <Card>
          <CardHeader>
            <CardTitle>Harvest Records</CardTitle>
          </CardHeader>
          <CardContent>
            {sortedHistory.length === 0 ? (
              <div className="py-12 text-center">
                <CheckCircle className="w-12 h-12 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">No harvest records found</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-3 px-4 font-semibold">Date</th>
                      <th className="text-left py-3 px-4 font-semibold">Farm</th>
                      <th className="text-left py-3 px-4 font-semibold">Culture Unit</th>
                      <th className="text-left py-3 px-4 font-semibold">Species</th>
                      <th className="text-left py-3 px-4 font-semibold">Water Type</th>
                      <th className="text-left py-3 px-4 font-semibold">Quantity</th>
                      <th className="text-left py-3 px-4 font-semibold">Stocking Date</th>
                      <th className="text-left py-3 px-4 font-semibold">Recorded By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedHistory.map((record) => (
                      <tr key={record.id} className="border-b hover:bg-[#f8fcff]">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-gray-400" />
                            <span>{new Date(record.harvestDate).toLocaleDateString('en-US')}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">{record.farmName}</td>
                        <td className="py-3 px-4">{record.cageName}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <Fish className="h-4 w-4 text-brand-500" />
                            <span>{record.species}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {record.waterType ? (
                            <Badge variant={record.waterType === 'brackish' ? 'default' : 'secondary'}>
                              {record.waterType}
                            </Badge>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-medium">{record.harvestedQuantity.toLocaleString()}</span>
                        </td>
                        <td className="py-3 px-4">
                          {record.stockingDate ? (
                            new Date(record.stockingDate).toLocaleDateString('en-US')
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-600">{record.recordedBy}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
