import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { loadCages, saveCages, loadFarms, loadFishSpecies, getCurrentUser, loadMunicipalities, loadProvinces, getAssignedMunicipalityIds } from '../lib/storage';
import { Cage, Farm, FishSpecies, Municipality, Province } from '../types';
import { Plus, Edit, Trash2, Waves, Search, ChevronRight, Home, ArrowLeft, List, Grid } from 'lucide-react';
import { toast } from 'sonner';
import { formatSquareMeters } from '../lib/units';

export function PondsCagesManagement() {
  const currentUser = getCurrentUser();
  const [cages, setCages] = useState<Cage[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [fishSpecies, setFishSpecies] = useState<FishSpecies[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'cage' | 'pond'>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'maintenance' | 'inactive'>('all');
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isInputDialogOpen, setIsInputDialogOpen] = useState(false);
  const [editingCage, setEditingCage] = useState<Cage | null>(null);
  const [inputCage, setInputCage] = useState<Cage | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    type: 'pond' as 'cage' | 'pond',
    farmId: '',
    capacity: '',
    length: '',
    width: '',
  });
  const [inputFormData, setInputFormData] = useState({
    waterType: 'freshwater' as 'brackish' | 'freshwater',
    speciesId: '',
    status: 'active' as 'active' | 'maintenance' | 'inactive',
    currentPopulation: '',
    stockingDate: '',
    harvestDate: '',
  });

  // Navigation state
  const [selectedOwner, setSelectedOwner] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = () => {
    const currentUser = getCurrentUser();
    const allCages = loadCages();
    const farmsData = loadFarms();
    const municipalitiesData = loadMunicipalities();
    const provincesData = loadProvinces();
    const speciesData = loadFishSpecies();

    // Filter cages based on user role
    let cagesData = allCages;
    if (currentUser && currentUser.role !== 'admin') {
      const assignedMunicipalityIds = getAssignedMunicipalityIds(currentUser, farmsData);
      const visibleFarmIds = farmsData
        .filter(farm => assignedMunicipalityIds.includes(farm.municipalityId))
        .map(farm => farm.id);
      cagesData = allCages.filter(cage => visibleFarmIds.includes(cage.farmId));
    }

    setCages(cagesData);
    setFarms(farmsData);
    setMunicipalities(municipalitiesData);
    setProvinces(provincesData);
    setFishSpecies(speciesData);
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

  const resetForm = () => {
    setFormData({
      name: '',
      type: 'pond',
      farmId: '',
      capacity: '',
      length: '',
      width: '',
    });
  };

  const resetInputForm = () => {
    setInputFormData({
      waterType: 'freshwater',
      speciesId: '',
      status: 'active',
      currentPopulation: '',
      stockingDate: '',
      harvestDate: '',
    });
  };

  const handleAdd = () => {
    if (!formData.name || !formData.farmId || !formData.capacity || !formData.length || !formData.width) {
      toast.error('Please fill in all required fields');
      return;
    }

    const farm = farms.find(f => f.id === formData.farmId);

    if (!farm) {
      toast.error('Invalid farm');
      return;
    }

    const newCage: Cage = {
      id: Date.now().toString(),
      name: formData.name,
      type: formData.type,
      farmId: formData.farmId,
      capacity: parseInt(formData.capacity),
      dimensions: {
        length: parseFloat(formData.length),
        width: parseFloat(formData.width),
      },
      location: farm.name,
      lastUpdated: new Date().toISOString(),
    };

    const updatedCages = [...cages, newCage];
    saveCages(updatedCages);
    setCages(updatedCages);
    setIsAddDialogOpen(false);
    resetForm();
    toast.success('Culture unit added successfully');
  };

  const handleEdit = () => {
    if (!editingCage || !formData.name || !formData.farmId || !formData.capacity || !formData.length || !formData.width) {
      toast.error('Please fill in all required fields');
      return;
    }

    const farm = farms.find(f => f.id === formData.farmId);

    if (!farm) {
      toast.error('Invalid farm');
      return;
    }

    const updatedCages = cages.map((cage) =>
      cage.id === editingCage.id
        ? {
            ...cage,
            name: formData.name,
            type: formData.type,
            farmId: formData.farmId,
            location: farm.name,
            capacity: parseInt(formData.capacity),
            dimensions: {
              length: parseFloat(formData.length),
              width: parseFloat(formData.width),
            },
            lastUpdated: new Date().toISOString(),
          }
        : cage
    );

    saveCages(updatedCages);
    setCages(updatedCages);
    setIsEditDialogOpen(false);
    setEditingCage(null);
    resetForm();
    toast.success('Culture unit updated successfully');
  };

  const handleInput = () => {
    if (!inputCage || !inputFormData.speciesId) {
      toast.error('Please select a species');
      return;
    }

    const species = fishSpecies.find(s => s.id === inputFormData.speciesId);

    if (!species) {
      toast.error('Invalid species');
      return;
    }

    const population = parseInt(inputFormData.currentPopulation) || 0;

    if (population > inputCage.capacity) {
      toast.error(`Current population cannot exceed capacity of ${inputCage.capacity.toLocaleString()}`);
      return;
    }

    const updatedCages = cages.map((cage) =>
      cage.id === inputCage.id
        ? {
            ...cage,
            waterType: inputFormData.waterType,
            species: species.name,
            speciesId: inputFormData.speciesId,
            status: inputFormData.status,
            currentPopulation: population,
            stockingDate: inputFormData.stockingDate || undefined,
            harvestDate: inputFormData.harvestDate || undefined,
            lastUpdated: new Date().toISOString(),
          }
        : cage
    );

    saveCages(updatedCages);
    setCages(updatedCages);
    setIsInputDialogOpen(false);
    setInputCage(null);
    resetInputForm();
    toast.success('Culture unit input data saved successfully');
    loadData();
  };

  const handleDelete = (id: string) => {
    if (!confirm('Are you sure you want to delete this culture unit?')) return;
    
    const updatedCages = cages.filter((cage) => cage.id !== id);
    saveCages(updatedCages);
    setCages(updatedCages);
    toast.success('Culture unit deleted successfully');
  };

  const openEditDialog = (cage: Cage) => {
    setEditingCage(cage);
    setFormData({
      name: cage.name,
      type: cage.type,
      farmId: cage.farmId,
      capacity: cage.capacity.toString(),
      length: cage.dimensions.length.toString(),
      width: cage.dimensions.width.toString(),
    });
    setIsEditDialogOpen(true);
  };

  const openInputDialog = (cage: Cage) => {
    setInputCage(cage);
    setInputFormData({
      waterType: cage.waterType || 'freshwater',
      speciesId: cage.speciesId || '',
      status: cage.status || 'active',
      currentPopulation: cage.currentPopulation?.toString() || '',
      stockingDate: cage.stockingDate || '',
      harvestDate: cage.harvestDate || '',
    });
    setIsInputDialogOpen(true);
  };

  const filteredCages = cages.filter((cage) => {
    const locationInfo = getLocationInfo(cage);
    const matchesSearch = searchTerm === '' ||
                         cage.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (cage.species && cage.species.toLowerCase().includes(searchTerm.toLowerCase())) ||
                         locationInfo.province.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         locationInfo.municipality.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         locationInfo.farm.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = filterType === 'all' || cage.type === filterType;
    const matchesStatus = filterStatus === 'all' || cage.status === filterStatus;
    return matchesSearch && matchesType && matchesStatus;
  });

  const availableSpecies = fishSpecies.filter(
    species => species.waterType === inputFormData.waterType
  );

  // Navigation handlers
  const handleOwnerClick = (ownerName: string) => {
    setSelectedOwner(ownerName);
  };

  const handleBackToOwners = () => {
    setSelectedOwner(null);
  };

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
  }, [filteredCages, farms, fishSpecies]);

  return (
    <div className="bg-[#f8fcff] min-h-screen">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#2f7fd5] via-[#126ed0] to-[#0463ca] text-white border-b border-[#d7b75f]/60 [&_p]:text-white/85 [&_a]:text-white/90 py-8 px-4">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-4xl mb-2">Ponds/Cages Management</h1>
          <p className="text-brand-800">Manage all cages and ponds across facilities</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Search Only */}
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
                    <Button
                      variant={viewMode === 'cards' ? 'default' : 'ghost'}
                      size="sm"
                      onClick={() => setViewMode('cards')}
                    >
                      <Grid className="h-4 w-4 mr-1" />
                      Cards
                    </Button>
                    <Button
                      variant={viewMode === 'table' ? 'default' : 'ghost'}
                      size="sm"
                      onClick={() => setViewMode('table')}
                    >
                      <List className="h-4 w-4 mr-1" />
                      Table
                    </Button>
                  </div>
                )}
                {/* Navigation Label */}
                {!selectedOwner ? (
                  <div className="flex items-center gap-2 text-brand-600">
                    <Home className="h-4 w-4" />
                    <span className="font-semibold">All Owners</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-brand-600">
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
                        <th className="text-left py-3 px-4 font-semibold">Culture Unit</th>
                        <th className="text-left py-3 px-4 font-semibold">Area (sqm)</th>
                        <th className="text-left py-3 px-4 font-semibold">Species</th>
                        <th className="text-left py-3 px-4 font-semibold"># of Fingerlings</th>
                        <th className="text-left py-3 px-4 font-semibold">Estimated Total Harvest</th>
                        <th className="text-left py-3 px-4 font-semibold">Remarks</th>
                        {currentUser?.role === 'admin' && (
                          <th className="text-left py-3 px-4 font-semibold">Actions</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCages.map((cage) => {
                        const farm = farms.find(f => f.id === cage.farmId);
                        const ownerName = farm?.manager || 'Unknown';
                        const ownerId = farm?.ownerId || `OID-${farm?.id.slice(0, 8)}`;
                        const farmArea = farm?.area || 0;
                        // Get species data by matching the species name
                        const species = cage.species ? fishSpecies.find(s => s.name.toLowerCase() === cage.species.toLowerCase()) : null;
                        const mortalityRate = species ? species.mortalityRate / 100 : 0.15; // Default to 15% if not found
                        const estimatedHarvest = cage.currentPopulation ? Math.round(cage.currentPopulation * (1 - mortalityRate)) : 0;

                        return (
                          <tr key={cage.id} className="border-b hover:bg-[#f8fcff]">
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
                              {formatSquareMeters(farmArea)}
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
                            <td className="py-3 px-4">
                              <div className="flex gap-2">
                                <Button
                                  variant="default"
                                  size="sm"
                                  onClick={() => openInputDialog(cage)}
                                >
                                  Input
                                </Button>
                                {currentUser?.role === 'admin' && (
                                  <>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => openEditDialog(cage)}
                                    >
                                      <Edit className="h-3 w-3" />
                                    </Button>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="text-rose-600 hover:text-rose-700"
                                      onClick={() => handleDelete(cage.id)}
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </Button>
                                  </>
                                )}
                              </div>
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
                  {Object.entries(groupedByOwner).map(([ownerName, data]) => {
                    const totalUnits = data.cages.length;
                    const activeUnits = data.cages.filter(c => c.status === 'active').length;
                    const farm = data.farm;
                    const municipality = municipalities.find(m => m.id === farm.municipalityId);
                    const province = provinces.find(p => p.id === municipality?.provinceId);

                    return (
                      <div
                        key={ownerName}
                        className="border-2 border-brand-500 rounded-lg p-4 hover:shadow-lg transition-shadow cursor-pointer"
                        onClick={() => handleOwnerClick(ownerName)}
                      >
                        <div className="flex items-center justify-between mb-3">
                          <h3 className="text-lg font-semibold text-brand-900">{ownerName}</h3>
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
                            <div className="text-2xl font-bold text-rose-600">{inactiveUnits}</div>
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
                                <h4 className="font-semibold text-brand-900">{species}</h4>
                                <p className="text-2xl font-bold mt-2">{count.toLocaleString()}</p>
                                <p className="text-sm text-muted-foreground">Total Fingerlings</p>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>

                      {/* Culture Units List */}
                      <Card>
                        <CardHeader>
                          <CardTitle>Culture Units</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {ownerData.cages.map((cage) => {
                              const utilizationRate = (cage.currentPopulation || 0) / cage.capacity * 100;
                              return (
                                <Card key={cage.id} className="hover:shadow-md transition-shadow">
                                  <CardHeader>
                                    <CardTitle className="flex items-center justify-between">
                                      <div>
                                        <h5 className="font-semibold">{cage.name}</h5>
                                        <p className="text-xs text-muted-foreground font-normal">
                                          {cage.status === 'inactive' ? 'N/A' : (cage.species || 'N/A')}
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-2">
                                        <Badge variant={cage.type === 'cage' ? 'default' : 'secondary'} className="text-xs">
                                          {cage.type}
                                        </Badge>
                                      </div>
                                    </CardTitle>
                                  </CardHeader>
                                  <CardContent className="space-y-3">
                                    <div className="flex items-center justify-between">
                                      <Badge
                                        variant={
                                          cage.status === 'active'
                                            ? 'default'
                                            : cage.status === 'maintenance'
                                            ? 'secondary'
                                            : 'outline'
                                        }
                                        className="text-xs"
                                      >
                                        {cage.status}
                                      </Badge>
                                      <span className="text-xs text-muted-foreground capitalize">
                                        {cage.status === 'inactive' ? 'N/A' : (cage.waterType || 'N/A')}
                                      </span>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2 text-sm">
                                      <div>
                                        <span className="text-muted-foreground">Population:</span>
                                        <p className="font-medium">
                                          {cage.status === 'inactive' ? 'N/A' : (cage.currentPopulation?.toLocaleString() || 'N/A')}
                                        </p>
                                      </div>
                                      <div>
                                        <span className="text-muted-foreground">Capacity:</span>
                                        <p className="font-medium">{cage.capacity.toLocaleString()}</p>
                                      </div>
                                    </div>

                                    <div>
                                      {cage.status === 'inactive' ? (
                                        <div className="text-sm text-muted-foreground">Utilization: N/A</div>
                                      ) : (
                                        <>
                                          <div className="flex items-center justify-between mb-1">
                                            <span className="text-xs text-muted-foreground">Utilization</span>
                                            <span className="text-xs font-medium">{utilizationRate.toFixed(1)}%</span>
                                          </div>
                                          <div className="w-full bg-gray-200 rounded-full h-2">
                                            <div
                                              className={`h-2 rounded-full transition-all ${
                                                utilizationRate > 90
                                                  ? 'bg-rose-500'
                                                  : utilizationRate > 75
                                                  ? 'bg-yellow-500'
                                                  : 'bg-green-500'
                                              }`}
                                              style={{ width: `${Math.min(utilizationRate, 100)}%` }}
                                            />
                                          </div>
                                        </>
                                      )}
                                    </div>

                                    <div className="flex gap-2 pt-2 border-t">
                                      <Button
                                        variant="default"
                                        size="sm"
                                        className="flex-1"
                                        onClick={() => openInputDialog(cage)}
                                      >
                                        Input
                                      </Button>
                                      {currentUser?.role === 'admin' && (
                                        <>
                                          <Button
                                            variant="outline"
                                            size="sm"
                                            className="flex-1"
                                            onClick={() => openEditDialog(cage)}
                                          >
                                            <Edit className="h-3 w-3 mr-1" />
                                            Edit
                                          </Button>
                                          <Button
                                            variant="outline"
                                            size="sm"
                                            className="flex-1 text-rose-600 hover:text-rose-700"
                                            onClick={() => handleDelete(cage.id)}
                                          >
                                            <Trash2 className="h-3 w-3 mr-1" />
                                            Delete
                                          </Button>
                                        </>
                                      )}
                                    </div>
                                  </CardContent>
                                </Card>
                              );
                            })}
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

      {/* Add Dialog */}
      <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add New Culture Unit</DialogTitle>
            <DialogDescription>
              Create a new cage or pond facility
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="name">Name *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g., Pond A1"
                />
              </div>
              <div>
                <Label htmlFor="type">Type *</Label>
                <Select
                  value={formData.type}
                  onValueChange={(value: 'cage' | 'pond') =>
                    setFormData({ ...formData, type: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pond">Pond</SelectItem>
                    <SelectItem value="cage">Cage</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="farm">Farm Location *</Label>
              <Select
                value={formData.farmId}
                onValueChange={(value) => setFormData({ ...formData, farmId: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select farm" />
                </SelectTrigger>
                <SelectContent>
                  {farms.map((farm) => (
                    <SelectItem key={farm.id} value={farm.id}>
                      {farm.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="capacity">Capacity *</Label>
              <Input
                id="capacity"
                type="number"
                value={formData.capacity}
                onChange={(e) => setFormData({ ...formData, capacity: e.target.value })}
                placeholder="e.g., 10000"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="length">Length (m) *</Label>
                <Input
                  id="length"
                  type="number"
                  step="0.01"
                  value={formData.length}
                  onChange={(e) => setFormData({ ...formData, length: e.target.value })}
                  placeholder="e.g., 50"
                />
              </div>
              <div>
                <Label htmlFor="width">Width (m) *</Label>
                <Input
                  id="width"
                  type="number"
                  step="0.01"
                  value={formData.width}
                  onChange={(e) => setFormData({ ...formData, width: e.target.value })}
                  placeholder="e.g., 30"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setIsAddDialogOpen(false);
              resetForm();
            }}>
              Cancel
            </Button>
            <Button onClick={handleAdd}>Add Culture Unit</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Culture Unit</DialogTitle>
            <DialogDescription>
              Update cage or pond details
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="edit-name">Name *</Label>
                <Input
                  id="edit-name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g., Pond A1"
                />
              </div>
              <div>
                <Label htmlFor="edit-type">Type *</Label>
                <Select
                  value={formData.type}
                  onValueChange={(value: 'cage' | 'pond') =>
                    setFormData({ ...formData, type: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pond">Pond</SelectItem>
                    <SelectItem value="cage">Cage</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="edit-farm">Farm Location *</Label>
              <Select
                value={formData.farmId}
                onValueChange={(value) => setFormData({ ...formData, farmId: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select farm" />
                </SelectTrigger>
                <SelectContent>
                  {farms.map((farm) => (
                    <SelectItem key={farm.id} value={farm.id}>
                      {farm.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="edit-capacity">Capacity *</Label>
              <Input
                id="edit-capacity"
                type="number"
                value={formData.capacity}
                onChange={(e) => setFormData({ ...formData, capacity: e.target.value })}
                placeholder="e.g., 10000"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="edit-length">Length (m) *</Label>
                <Input
                  id="edit-length"
                  type="number"
                  step="0.01"
                  value={formData.length}
                  onChange={(e) => setFormData({ ...formData, length: e.target.value })}
                  placeholder="e.g., 50"
                />
              </div>
              <div>
                <Label htmlFor="edit-width">Width (m) *</Label>
                <Input
                  id="edit-width"
                  type="number"
                  step="0.01"
                  value={formData.width}
                  onChange={(e) => setFormData({ ...formData, width: e.target.value })}
                  placeholder="e.g., 30"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setIsEditDialogOpen(false);
              setEditingCage(null);
              resetForm();
            }}>
              Cancel
            </Button>
            <Button onClick={handleEdit}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Input Dialog */}
      <Dialog open={isInputDialogOpen} onOpenChange={setIsInputDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Input Culture Unit Data</DialogTitle>
            <DialogDescription>
              Enter detailed information for {inputCage?.name}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div>
              <Label htmlFor="input-waterType">Water Type *</Label>
              <Select
                value={inputFormData.waterType}
                onValueChange={(value: 'brackish' | 'freshwater') =>
                  setInputFormData({ ...inputFormData, waterType: value, speciesId: '' })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="freshwater">Freshwater</SelectItem>
                  <SelectItem value="brackish">Brackish Water</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="input-species">Species *</Label>
              <Select
                value={inputFormData.speciesId}
                onValueChange={(value) => setInputFormData({ ...inputFormData, speciesId: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select species" />
                </SelectTrigger>
                <SelectContent>
                  {availableSpecies.length === 0 ? (
                    <div className="p-2 text-sm text-muted-foreground">
                      No {inputFormData.waterType} species available
                    </div>
                  ) : (
                    availableSpecies.map((species) => (
                      <SelectItem key={species.id} value={species.id}>
                        {species.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="input-status">Status *</Label>
              <Select
                value={inputFormData.status}
                onValueChange={(value: 'active' | 'maintenance' | 'inactive') =>
                  setInputFormData({ ...inputFormData, status: value })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="maintenance">Maintenance</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="input-currentPopulation">Current Population</Label>
              <Input
                id="input-currentPopulation"
                type="number"
                value={inputFormData.currentPopulation}
                onChange={(e) => setInputFormData({ ...inputFormData, currentPopulation: e.target.value })}
                placeholder="e.g., 5000"
                max={inputCage?.capacity}
              />
              {inputCage && (
                <p className="text-xs text-gray-500 mt-1">
                  Maximum capacity: {inputCage.capacity.toLocaleString()}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="input-stockingDate">Stocking Date</Label>
                <Input
                  id="input-stockingDate"
                  type="date"
                  value={inputFormData.stockingDate}
                  onChange={(e) => setInputFormData({ ...inputFormData, stockingDate: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="input-harvestDate">Expected Harvest Date</Label>
                <Input
                  id="input-harvestDate"
                  type="date"
                  value={inputFormData.harvestDate}
                  onChange={(e) => setInputFormData({ ...inputFormData, harvestDate: e.target.value })}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setIsInputDialogOpen(false);
              setInputCage(null);
              resetInputForm();
            }}>
              Cancel
            </Button>
            <Button onClick={handleInput}>Save Input Data</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
