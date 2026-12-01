import React, { useState, useEffect } from 'react';
import { Link } from 'react-router';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import {
  loadCages,
  loadProduction,
  getCurrentUser,
  loadFarms,
  loadMunicipalities,
  loadProvinces,
  loadFishSpecies,
  loadHarvestHistory,
  getAssignedMunicipalityIds,
} from '../lib/storage';
import { Cage, Farm, Municipality, Province, FishSpecies } from '../types';
import {
  Database,
  Fish,
  Package,
  Search,
  ChevronRight,
  Home,
  Waves,
  ArrowLeft,
  List,
  Grid,
  Info,
} from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent } from '../components/ui/tooltip';

export function Dashboard() {
  const currentUser = getCurrentUser();
  const [cages, setCages] = useState<Cage[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [fishSpecies, setFishSpecies] = useState<FishSpecies[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [stats, setStats] = useState({
    totalCages: 0,
    activeCages: 0,
    availableHarvest: 0,
    totalHarvest: 0,
  });

  // Navigation state
  const [selectedOwner, setSelectedOwner] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  useEffect(() => {
    const currentUser = getCurrentUser();
    const allCages = loadCages();
    const harvestHistory = loadHarvestHistory();
    const farmsData = loadFarms();
    const municipalitiesData = loadMunicipalities();
    const provincesData = loadProvinces();
    const speciesData = loadFishSpecies();

    // Filter cages based on user role
    let cagesData = allCages;
    let visibleFarmIds: string[] = [];
    if (currentUser && currentUser.role !== 'admin') {
      const assignedMunicipalityIds = getAssignedMunicipalityIds(currentUser, farmsData);
      visibleFarmIds = farmsData
        .filter(farm => assignedMunicipalityIds.includes(farm.municipalityId))
        .map(farm => farm.id);
      cagesData = allCages.filter(cage => visibleFarmIds.includes(cage.farmId));
    } else {
      // Admin sees all farms
      visibleFarmIds = farmsData.map(f => f.id);
    }

    setCages(cagesData);
    setFarms(farmsData);
    setMunicipalities(municipalitiesData);
    setProvinces(provincesData);
    setFishSpecies(speciesData);

    const activeCages = cagesData.filter((c) => c.status === 'active');
    const availableHarvest = cagesData.reduce((sum, c) => sum + (c.currentPopulation || 0), 0);

    // Calculate total harvest for the current month from harvest history
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    const totalHarvest = harvestHistory
      .filter(h => {
        // Filter by visible farms
        if (!visibleFarmIds.includes(h.farmId)) return false;

        // Filter by current month
        const harvestDate = new Date(h.harvestDate);
        return harvestDate.getMonth() === currentMonth && harvestDate.getFullYear() === currentYear;
      })
      .reduce((sum, h) => sum + h.harvestedQuantity, 0);

    setStats({
      totalCages: cagesData.length,
      activeCages: activeCages.length,
      availableHarvest,
      totalHarvest,
    });
  }, []);

  // Navigation handlers
  const handleOwnerClick = (ownerName: string) => {
    setSelectedOwner(ownerName);
  };

  const handleBackToOwners = () => {
    setSelectedOwner(null);
  };

  const getLocationInfo = (cage: Cage) => {
    const farm = farms.find(f => f.id === cage.farmId);
    if (!farm) return { farm: 'Unknown', municipality: 'Unknown', province: 'Unknown' };

    const municipality = municipalities.find(m => m.id === farm.municipalityId);
    if (!municipality) return { farm: farm.name, municipality: 'Unknown', province: 'Unknown' };

    const province = provinces.find(p => p.id === municipality.provinceId);
    return {
      farm: farm.name,
      municipality: municipality.name,
      province: province?.name || 'Unknown'
    };
  };

  const filteredCages = cages.filter((cage) => {
    const locationInfo = getLocationInfo(cage);
    const matchesSearch = searchTerm === '' ||
                         cage.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (cage.species && cage.species.toLowerCase().includes(searchTerm.toLowerCase())) ||
                         locationInfo.province.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         locationInfo.municipality.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         locationInfo.farm.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  // Group cages by Owner
  const groupedByOwner = React.useMemo(() => {
    const groups: Record<string, { cages: Cage[]; farm: Farm }> = {};

    filteredCages.forEach((cage) => {
      const farm = farms.find(f => f.id === cage.farmId);
      if (!farm) return;

      const ownerName = farm.manager;

      if (!groups[ownerName]) {
        groups[ownerName] = { cages: [], farm };
      }
      groups[ownerName].cages.push(cage);
    });

    return groups;
  }, [filteredCages, farms]);

  return (
    <div className="bg-gray-50">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 text-white py-8 px-4">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-4xl mb-2">Dashboard</h1>
          <p className="text-blue-100">Real-time monitoring overview</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div className="flex items-center gap-1.5">
                <CardTitle className="text-sm">Total Culture Units</CardTitle>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    Total number of cages and ponds registered across all farms
                  </TooltipContent>
                </Tooltip>
              </div>
              <Database className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl">{stats.totalCages}</div>
              <p className="text-xs text-muted-foreground mt-1">
                {stats.activeCages} active
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div className="flex items-center gap-1.5">
                <CardTitle className="text-sm">Available Monthly Harvest</CardTitle>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    Total live fish count across all active culture units currently ready for harvest
                  </TooltipContent>
                </Tooltip>
              </div>
              <Fish className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl">{stats.availableHarvest.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground mt-1">
                Across all facilities
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div className="flex items-center gap-1.5">
                <CardTitle className="text-sm">Total Harvested of the Month</CardTitle>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                  </TooltipTrigger>
                  <TooltipContent side="top">
                    Total fish harvested this calendar month based on harvest history records
                  </TooltipContent>
                </Tooltip>
              </div>
              <Package className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl">{stats.totalHarvest.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground mt-1">
                From production records
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Search */}
        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <Input
                placeholder="Search by name, province, municipality, farm, or species..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </CardContent>
        </Card>

        {/* Owners Overview */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {/* Back Button */}
                {selectedOwner && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleBackToOwners}
                  >
                    <ArrowLeft className="h-4 w-4 mr-1" />
                    Back
                  </Button>
                )}
                <CardTitle>Owners Overview</CardTitle>
              </div>
              <div className="flex items-center gap-4">
                {/* View Mode Toggle - only show when not viewing a specific owner */}
                {!selectedOwner && (
                  <div className="flex items-center gap-2 border rounded-lg p-1">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant={viewMode === 'cards' ? 'default' : 'ghost'}
                          size="sm"
                          onClick={() => setViewMode('cards')}
                        >
                          <Grid className="h-4 w-4 mr-1" />
                          Cards
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Switch to card view grouped by owner</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant={viewMode === 'table' ? 'default' : 'ghost'}
                          size="sm"
                          onClick={() => setViewMode('table')}
                        >
                          <List className="h-4 w-4 mr-1" />
                          Table
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>Switch to table view of all culture units</TooltipContent>
                    </Tooltip>
                  </div>
                )}
                {/* Navigation Label */}
                {!selectedOwner ? (
                  <div className="flex items-center gap-2 text-blue-600">
                    <Home className="h-4 w-4" />
                    <span className="font-semibold">All Owners</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-blue-600">
                    <Home className="h-4 w-4" />
                    <span className="font-semibold">{selectedOwner}</span>
                  </div>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {Object.keys(groupedByOwner).length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Waves className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No owners found</p>
              </div>
            ) : !selectedOwner ? (
              viewMode === 'table' ? (
                /* Table View - All Culture Units */
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b">
                        <th className="text-left py-3 px-4 font-semibold">Owner</th>
                        <th className="text-left py-3 px-4 font-semibold">Owner's ID</th>
                        <th className="text-left py-3 px-4 font-semibold">
                          <Tooltip>
                            <TooltipTrigger className="flex items-center gap-1 cursor-help">
                              Culture Unit <Info className="h-3 w-3 text-muted-foreground" />
                            </TooltipTrigger>
                            <TooltipContent>Name of the cage or pond</TooltipContent>
                          </Tooltip>
                        </th>
                        <th className="text-left py-3 px-4 font-semibold">
                          <Tooltip>
                            <TooltipTrigger className="flex items-center gap-1 cursor-help">
                              Area (sqm) <Info className="h-3 w-3 text-muted-foreground" />
                            </TooltipTrigger>
                            <TooltipContent>Farm area in square meters</TooltipContent>
                          </Tooltip>
                        </th>
                        <th className="text-left py-3 px-4 font-semibold">Species</th>
                        <th className="text-left py-3 px-4 font-semibold">
                          <Tooltip>
                            <TooltipTrigger className="flex items-center gap-1 cursor-help">
                              # of Fingerlings <Info className="h-3 w-3 text-muted-foreground" />
                            </TooltipTrigger>
                            <TooltipContent>Current live fish count stocked in this culture unit</TooltipContent>
                          </Tooltip>
                        </th>
                        <th className="text-left py-3 px-4 font-semibold">
                          <Tooltip>
                            <TooltipTrigger className="flex items-center gap-1 cursor-help">
                              Estimated Total Harvest <Info className="h-3 w-3 text-muted-foreground" />
                            </TooltipTrigger>
                            <TooltipContent>Projected harvest count after applying the species mortality rate</TooltipContent>
                          </Tooltip>
                        </th>
                        <th className="text-left py-3 px-4 font-semibold">Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCages.slice(0, 10).map((cage) => {
                        const farm = farms.find(f => f.id === cage.farmId);
                        const ownerName = farm?.manager || 'Unknown';
                        const ownerId = farm?.ownerId || `OID-${farm?.id.slice(0, 8)}`;
                        const farmArea = farm?.area || 0;
                        // Get species data by matching the species name
                        const species = cage.species ? fishSpecies.find(s => s.name.toLowerCase() === cage.species.toLowerCase()) : null;
                        const mortalityRate = species ? species.mortalityRate / 100 : 0.15; // Default to 15% if not found
                        const estimatedHarvest = cage.currentPopulation ? Math.round(cage.currentPopulation * (1 - mortalityRate)) : 0;

                        return (
                          <tr key={cage.id} className="border-b hover:bg-gray-50">
                            <td className="py-3 px-4">{ownerName}</td>
                            <td className="py-3 px-4">
                              <span className="text-sm text-gray-600">{ownerId}</span>
                            </td>
                            <td className="py-3 px-4">
                              <div>
                                <div className="font-medium">{cage.name}</div>
                                <div className="text-xs text-muted-foreground">{cage.location}</div>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              {Math.round(farmArea > 1000 ? farmArea : farmArea * 10000).toLocaleString()}
                            </td>
                            <td className="py-3 px-4">{cage.status === 'inactive' ? 'N/A' : (cage.species || 'N/A')}</td>
                            <td className="py-3 px-4">{cage.status === 'inactive' ? 'N/A' : (cage.currentPopulation?.toLocaleString() || 'N/A')}</td>
                            <td className="py-3 px-4">
                              {cage.status === 'inactive' ? (
                                <div className="font-medium">N/A</div>
                              ) : (
                                <div>
                                  <div className="font-medium">{estimatedHarvest.toLocaleString()}</div>
                                  <div className="text-xs text-muted-foreground">
                                    ({species ? species.mortalityRate : 15}% mortality)
                                  </div>
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <Badge
                                variant={
                                  cage.status === 'active'
                                    ? 'default'
                                    : cage.status === 'maintenance'
                                    ? 'secondary'
                                    : 'outline'
                                }
                              >
                                {cage.status}
                              </Badge>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                /* Cards View - All Owners List */
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Object.entries(groupedByOwner).slice(0, 6).map(([ownerName, data]) => {
                    const totalUnits = data.cages.length;
                    const activeUnits = data.cages.filter(c => c.status === 'active').length;
                    const farm = data.farm;
                    const municipality = municipalities.find(m => m.id === farm.municipalityId);
                    const province = provinces.find(p => p.id === municipality?.provinceId);

                    return (
                      <div
                        key={ownerName}
                        className="border-2 border-blue-500 rounded-lg p-4 hover:shadow-lg transition-shadow cursor-pointer"
                        onClick={() => handleOwnerClick(ownerName)}
                      >
                        <div className="flex items-center justify-between mb-3">
                          <h3 className="text-lg font-semibold text-blue-900">{ownerName}</h3>
                          <ChevronRight className="h-5 w-5 text-gray-400" />
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {totalUnits} Culture {totalUnits === 1 ? 'Unit' : 'Units'}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {activeUnits} Active
                        </p>
                        <p className="text-xs text-muted-foreground mt-2">
                          {province?.name} - {municipality?.name}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              /* Owner Details */
              <div className="space-y-6">
                {(() => {
                  const ownerData = groupedByOwner[selectedOwner];
                  if (!ownerData) return null;

                  const totalUnits = ownerData.cages.length;
                  const activeUnits = ownerData.cages.filter(c => c.status === 'active').length;
                  const inactiveUnits = ownerData.cages.filter(c => c.status === 'inactive').length;
                  const maintenanceUnits = ownerData.cages.filter(c => c.status === 'maintenance').length;

                  // Count by species (excluding inactive cages)
                  const speciesCount: Record<string, number> = {};
                  ownerData.cages.forEach(cage => {
                    if (cage.status !== 'inactive' && cage.species && cage.currentPopulation) {
                      speciesCount[cage.species] = (speciesCount[cage.species] || 0) + cage.currentPopulation;
                    }
                  });

                  return (
                    <>
                      {/* Statistics Cards */}
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <Card>
                          <CardContent className="pt-6">
                            <div className="text-2xl font-bold">{totalUnits}</div>
                            <p className="text-sm text-muted-foreground">Total Culture Units</p>
                          </CardContent>
                        </Card>
                        <Card>
                          <CardContent className="pt-6">
                            <div className="text-2xl font-bold text-green-600">{activeUnits}</div>
                            <p className="text-sm text-muted-foreground">Active Units</p>
                          </CardContent>
                        </Card>
                        <Card>
                          <CardContent className="pt-6">
                            <div className="text-2xl font-bold text-red-600">{inactiveUnits}</div>
                            <p className="text-sm text-muted-foreground">Inactive Units</p>
                          </CardContent>
                        </Card>
                        <Card>
                          <CardContent className="pt-6">
                            <div className="text-2xl font-bold text-yellow-600">{maintenanceUnits}</div>
                            <p className="text-sm text-muted-foreground">Maintenance Units</p>
                          </CardContent>
                        </Card>
                      </div>

                      {/* Species Breakdown */}
                      <Card>
                        <CardHeader>
                          <CardTitle>Fish Species Breakdown</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {Object.entries(speciesCount).map(([species, count]) => (
                              <div key={species} className="border rounded-lg p-4">
                                <h4 className="font-semibold text-blue-900">{species}</h4>
                                <p className="text-2xl font-bold mt-2">{count.toLocaleString()}</p>
                                <p className="text-sm text-muted-foreground">Total Fingerlings</p>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>
                    </>
                  );
                })()}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
