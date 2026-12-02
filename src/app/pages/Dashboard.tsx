import React, { useState, useEffect } from 'react';
import { Link, Navigate } from 'react-router';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import {
  loadCages,
  getCurrentUser,
  loadFarms,
  loadMunicipalities,
  loadProvinces,
  loadFishSpecies,
  loadHarvestHistory,
  getAssignedMunicipalityIds,
} from '../lib/storage';
import { Cage, Farm, Municipality, Province, FishSpecies, HarvestHistory } from '../types';
import {
  AdvancedDashboardFilter,
  type DashboardFilterState,
} from '../components/AdvancedDashboardFilter';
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
  Download,
} from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent } from '../components/ui/tooltip';
import { formatSquareMeters } from '../lib/units';
import { toast } from 'sonner';

const emptyFilters: DashboardFilterState = {
  region: '',
  provinceId: '',
  municipalityId: '',
  farmId: '',
  years: [],
  species: [],
};

type ExcelValue = string | number;

const escapeExcelXml = (value: ExcelValue): string =>
  String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const createExcelWorksheet = (
  name: string,
  rows: ExcelValue[][],
): string => `
  <Worksheet ss:Name="${escapeExcelXml(name)}">
    <Table>
      ${rows
        .map(
          (row, rowIndex) => `
        <Row>
          ${row
            .map(
              (value) => `
            <Cell${rowIndex === 0 ? ' ss:StyleID="Header"' : ''}>
              <Data ss:Type="${typeof value === 'number' ? 'Number' : 'String'}">${escapeExcelXml(value)}</Data>
            </Cell>`,
            )
            .join('')}
        </Row>`,
        )
        .join('')}
    </Table>
  </Worksheet>`;

export function Dashboard() {
  const currentUser = getCurrentUser();
  const [cages, setCages] = useState<Cage[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [fishSpecies, setFishSpecies] = useState<FishSpecies[]>([]);
  const [harvestHistory, setHarvestHistory] = useState<HarvestHistory[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [draftFilters, setDraftFilters] =
    useState<DashboardFilterState>(emptyFilters);
  const [appliedFilters, setAppliedFilters] =
    useState<DashboardFilterState>(emptyFilters);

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

    const visibleFarms = farmsData.filter((farm) =>
      visibleFarmIds.includes(farm.id)
    );

    setCages(cagesData);
    setFarms(visibleFarms);
    setMunicipalities(municipalitiesData);
    setProvinces(provincesData);
    setFishSpecies(speciesData);
    setHarvestHistory(
      harvestHistory.filter((record) => visibleFarmIds.includes(record.farmId))
    );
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

  const getYear = (value?: string) => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : String(date.getFullYear());
  };

  const locationOptions = React.useMemo(() => {
    const farmMunicipalityIds = new Set(farms.map((farm) => farm.municipalityId));
    const availableMunicipalities = municipalities.filter((municipality) =>
      farmMunicipalityIds.has(municipality.id)
    );
    const availableProvinceIds = new Set(
      availableMunicipalities.map((municipality) => municipality.provinceId)
    );
    const availableProvinces = provinces.filter((province) =>
      availableProvinceIds.has(province.id)
    );
    const regions = [...new Set(availableProvinces.map((province) => province.region))]
      .sort()
      .map((region) => ({ value: region, label: region }));
    const filteredProvinces = availableProvinces
      .filter(
        (province) =>
          !draftFilters.region || province.region === draftFilters.region
      )
      .sort((a, b) => a.name.localeCompare(b.name));
    const filteredMunicipalities = availableMunicipalities
      .filter((municipality) => {
        const province = availableProvinces.find(
          (item) => item.id === municipality.provinceId
        );
        if (
          draftFilters.region &&
          province?.region !== draftFilters.region
        ) {
          return false;
        }
        return (
          !draftFilters.provinceId ||
          municipality.provinceId === draftFilters.provinceId
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    const filteredFarms = farms
      .filter((farm) => {
        const municipality = municipalities.find(
          (item) => item.id === farm.municipalityId
        );
        const province = provinces.find(
          (item) => item.id === municipality?.provinceId
        );
        if (draftFilters.region && province?.region !== draftFilters.region) {
          return false;
        }
        if (
          draftFilters.provinceId &&
          municipality?.provinceId !== draftFilters.provinceId
        ) {
          return false;
        }
        return (
          !draftFilters.municipalityId ||
          farm.municipalityId === draftFilters.municipalityId
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      regions,
      provinces: filteredProvinces.map((province) => ({
        value: province.id,
        label: province.name,
      })),
      municipalities: filteredMunicipalities.map((municipality) => ({
        value: municipality.id,
        label: municipality.name,
      })),
      farms: filteredFarms.map((farm) => ({
        value: farm.id,
        label: farm.name,
      })),
    };
  }, [farms, municipalities, provinces, draftFilters]);

  const availableYears = React.useMemo(() => {
    const values = new Set<string>();
    farms.forEach((farm) => {
      const year = getYear(farm.established);
      if (year) values.add(year);
    });
    cages.forEach((cage) => {
      [getYear(cage.stockingDate), getYear(cage.harvestDate)].forEach(
        (year) => year && values.add(year)
      );
    });
    harvestHistory.forEach((record) => {
      [getYear(record.harvestDate), getYear(record.timestamp)].forEach(
        (year) => year && values.add(year)
      );
    });
    return [...values].sort((a, b) => Number(b) - Number(a));
  }, [cages, farms, harvestHistory]);

  const availableSpecies = React.useMemo(
    () =>
      [
        ...new Set([
          ...fishSpecies.map((item) => item.name),
          ...cages.flatMap((cage) => (cage.species ? [cage.species] : [])),
        ]),
      ].sort((a, b) => a.localeCompare(b)),
    [cages, fishSpecies]
  );

  const filteredCages = React.useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();

    return cages.filter((cage) => {
      const farm = farms.find((item) => item.id === cage.farmId);
      if (!farm) return false;
      const municipality = municipalities.find(
        (item) => item.id === farm.municipalityId
      );
      const province = provinces.find(
        (item) => item.id === municipality?.provinceId
      );
      const cageYears = new Set(
        [
          getYear(cage.stockingDate),
          getYear(cage.harvestDate),
          getYear(farm.established),
          ...harvestHistory
            .filter((record) => record.cageId === cage.id)
            .flatMap((record) => [
              getYear(record.harvestDate),
              getYear(record.timestamp),
            ]),
        ].filter(Boolean) as string[]
      );

      const matchesSearch =
        !normalizedSearch ||
        [
          cage.name,
          cage.species,
          farm.name,
          farm.manager,
          municipality?.name,
          province?.name,
          province?.region,
        ].some((value) => value?.toLowerCase().includes(normalizedSearch));

      return (
        matchesSearch &&
        (!appliedFilters.region ||
          province?.region === appliedFilters.region) &&
        (!appliedFilters.provinceId ||
          province?.id === appliedFilters.provinceId) &&
        (!appliedFilters.municipalityId ||
          municipality?.id === appliedFilters.municipalityId) &&
        (!appliedFilters.farmId || farm.id === appliedFilters.farmId) &&
        (appliedFilters.years.length === 0 ||
          appliedFilters.years.some((year) => cageYears.has(year))) &&
        (appliedFilters.species.length === 0 ||
          Boolean(cage.species && appliedFilters.species.includes(cage.species)))
      );
    });
  }, [
    appliedFilters,
    cages,
    farms,
    harvestHistory,
    municipalities,
    provinces,
    searchTerm,
  ]);

  const stats = React.useMemo(() => {
    const filteredCageIds = new Set(filteredCages.map((cage) => cage.id));
    const now = new Date();
    const totalHarvest = harvestHistory
      .filter((record) => {
        if (!filteredCageIds.has(record.cageId)) return false;
        const date = new Date(record.harvestDate);
        return (
          date.getMonth() === now.getMonth() &&
          date.getFullYear() === now.getFullYear()
        );
      })
      .reduce((sum, record) => sum + record.harvestedQuantity, 0);

    return {
      totalCages: filteredCages.length,
      activeCages: filteredCages.filter((cage) => cage.status === 'active')
        .length,
      availableHarvest: filteredCages.reduce(
        (sum, cage) => sum + (cage.currentPopulation || 0),
        0
      ),
      totalHarvest,
    };
  }, [filteredCages, harvestHistory]);

  const getAppliedLabel = (
    key: keyof DashboardFilterState,
    value: string | string[]
  ) => {
    const labels: Record<keyof DashboardFilterState, string> = {
      region: 'Region',
      provinceId: 'Province',
      municipalityId: 'Municipality',
      farmId: 'Farm',
      years: 'Year',
      species: 'Species',
    };
    const optionCollections = {
      provinceId: provinces,
      municipalityId: municipalities,
      farmId: farms,
    };
    let displayValue = Array.isArray(value) ? value.join(', ') : value;
    if (
      !Array.isArray(value) &&
      key !== 'region' &&
      key !== 'years' &&
      key !== 'species'
    ) {
      displayValue =
        optionCollections[key].find((item) => item.id === value)?.name || value;
    }
    return `${labels[key]}: ${displayValue}`;
  };

  const removeAppliedFilter = (key: keyof DashboardFilterState) => {
    const clearedValue = key === 'years' || key === 'species' ? [] : '';
    setAppliedFilters((current) => ({ ...current, [key]: clearedValue }));
    setDraftFilters((current) => ({ ...current, [key]: clearedValue }));
  };

  const handleExportExcel = () => {
    if (filteredCages.length === 0) {
      toast.warning('There is no data matching the current filters to export');
      return;
    }

    const filteredCageIds = new Set(filteredCages.map((cage) => cage.id));
    const exportedHarvestHistory = harvestHistory.filter((record) =>
      filteredCageIds.has(record.cageId),
    );
    const cultureUnitRows: ExcelValue[][] = [
      [
        'Region',
        'Province',
        'Municipality / City',
        'Farm',
        'Farm Location',
        'Farm Area (sqm)',
        'Established',
        'Manager',
        'Owner Phone',
        'Culture Unit',
        'Type',
        'Status',
        'Maximum Capacity (Pieces)',
        'Current Pieces',
        'Estimated Harvest Pieces',
        'Utilization (%)',
        'Length',
        'Width',
        'Water Type',
        'Species',
        'Stocking Date',
        'Expected Harvest Date',
        'Total Harvested',
        'Last Harvest Date',
      ],
      ...filteredCages.map((cage) => {
        const farm = farms.find((item) => item.id === cage.farmId);
        const municipality = municipalities.find(
          (item) => item.id === farm?.municipalityId,
        );
        const province = provinces.find(
          (item) => item.id === municipality?.provinceId,
        );
        const cageHarvests = exportedHarvestHistory.filter(
          (record) => record.cageId === cage.id,
        );
        const latestHarvest = [...cageHarvests].sort(
          (a, b) =>
            new Date(b.harvestDate).getTime() -
            new Date(a.harvestDate).getTime(),
        )[0];

        return [
          province?.region || '',
          province?.name || '',
          municipality?.name || '',
          farm?.name || '',
          farm?.location || '',
          farm?.area || 0,
          farm?.established || '',
          farm?.manager || '',
          farm?.ownerPhone || '',
          cage.name,
          cage.type,
          cage.status || '',
          cage.capacity,
          cage.currentPopulation || 0,
          cage.estimatedLivestockCount || 0,
          cage.capacity
            ? Number(
                (((cage.currentPopulation || 0) / cage.capacity) * 100).toFixed(
                  2,
                ),
              )
            : 0,
          cage.dimensions?.length || 0,
          cage.dimensions?.width || 0,
          cage.waterType || '',
          cage.species || '',
          cage.stockingDate || '',
          cage.harvestDate || '',
          cageHarvests.reduce(
            (total, record) => total + record.harvestedQuantity,
            0,
          ),
          latestHarvest?.harvestDate || '',
        ];
      }),
    ];

    const appliedFilterRows = (
      Object.entries(appliedFilters) as Array<
        [keyof DashboardFilterState, string | string[]]
      >
    )
      .filter(([, value]) =>
        Array.isArray(value) ? value.length > 0 : Boolean(value),
      )
      .map(([key, value]) => [
        getAppliedLabel(key, value).split(': ')[0],
        getAppliedLabel(key, value).split(': ').slice(1).join(': '),
      ]);
    const filterRows: ExcelValue[][] = [
      ['Filter', 'Applied Value'],
      ['Generated At', new Date().toLocaleString('en-US')],
      ['Search', searchTerm.trim() || 'All'],
      ...(appliedFilterRows.length > 0
        ? appliedFilterRows
        : [['Dashboard Filters', 'All']]),
      ['Exported Culture Units', filteredCages.length],
    ];
    const harvestRows: ExcelValue[][] = [
      [
        'Farm',
        'Culture Unit',
        'Species',
        'Water Type',
        'Harvested Pieces',
        'Stocking Date',
        'Harvest Date',
        'Recorded By',
        'Recorded At',
      ],
      ...exportedHarvestHistory.map((record) => [
        record.farmName,
        record.cageName,
        record.species,
        record.waterType || '',
        record.harvestedQuantity,
        record.stockingDate || '',
        record.harvestDate,
        record.recordedBy,
        record.timestamp,
      ]),
    ];

    const workbook = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Header">
      <Font ss:Bold="1"/>
      <Interior ss:Color="#DCE6F1" ss:Pattern="Solid"/>
    </Style>
  </Styles>
  ${createExcelWorksheet('Filter Summary', filterRows)}
  ${createExcelWorksheet('Culture Units', cultureUnitRows)}
  ${createExcelWorksheet('Harvest History', harvestRows)}
</Workbook>`;
    const blob = new Blob([workbook], {
      type: 'application/vnd.ms-excel;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fins-data-${new Date().toISOString().split('T')[0]}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(
      `${filteredCages.length} culture unit${filteredCages.length === 1 ? '' : 's'} exported to Excel`,
    );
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
  }, [filteredCages, farms]);

  if (currentUser?.role !== 'admin') {
    return <Navigate to="/my-farms" replace />;
  }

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
            <AdvancedDashboardFilter
              searchControl={
                <>
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Search by name, province, municipality, farm, or species..."
                      value={searchTerm}
                      onChange={(event) => setSearchTerm(event.target.value)}
                      className="pl-10"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleExportExcel}
                    className="shrink-0"
                  >
                    <Download className="mr-2 h-4 w-4" />
                    Export Excel
                  </Button>
                </>
              }
              draft={draftFilters}
              applied={appliedFilters}
              regions={locationOptions.regions}
              provinces={locationOptions.provinces}
              municipalities={locationOptions.municipalities}
              farms={locationOptions.farms}
              years={availableYears}
              species={availableSpecies}
              onDraftChange={setDraftFilters}
              onApply={() =>
                setAppliedFilters({
                  ...draftFilters,
                  years: [...draftFilters.years],
                  species: [...draftFilters.species],
                })
              }
              onReset={() => {
                setDraftFilters(emptyFilters);
                setAppliedFilters(emptyFilters);
              }}
              onRemove={removeAppliedFilter}
              getAppliedLabel={getAppliedLabel}
            />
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
                        const cageSpecies = cage.species;
                        const species = cageSpecies
                          ? fishSpecies.find(
                              (item) =>
                                item.name.toLowerCase() ===
                                cageSpecies.toLowerCase()
                            )
                          : null;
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
