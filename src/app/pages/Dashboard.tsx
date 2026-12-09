import React, { useState, useEffect } from 'react';
import { Link, Navigate } from 'react-router';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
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
  FIXED_DASHBOARD_REGION,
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
  Scale,
} from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent } from '../components/ui/tooltip';
import { formatSquareMeters } from '../lib/units';
import { toast } from 'sonner';

const emptyFilters: DashboardFilterState = {
  region: FIXED_DASHBOARD_REGION,
  provinceId: '',
  municipalityId: '',
  farmId: '',
  month: '',
  years: [],
  species: [],
};

type ExcelValue = string | number;
type HarvestDetailView = 'available' | 'harvested' | 'estimated';

const calculateFishAgeMonths = (
  stockingDate?: string,
  endDate?: string | Date,
): number | null => {
  if (!stockingDate) return null;
  const start = new Date(stockingDate);
  const end = endDate ? new Date(endDate) : new Date();
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;

  let completedMonths =
    (end.getFullYear() - start.getFullYear()) * 12 +
    end.getMonth() -
    start.getMonth();
  if (end.getDate() < start.getDate()) completedMonths -= 1;
  return Math.max(0, completedMonths);
};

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
  const [isCultureUnitSummaryOpen, setIsCultureUnitSummaryOpen] =
    useState(false);
  const [harvestDetailView, setHarvestDetailView] =
    useState<HarvestDetailView | null>(null);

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

  const getMonth = (value?: string) => {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : String(date.getMonth() + 1);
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
      const cageMonths = new Set(
        [
          getMonth(cage.stockingDate),
          getMonth(cage.harvestDate),
          ...harvestHistory
            .filter((record) => record.cageId === cage.id)
            .flatMap((record) => [
              getMonth(record.harvestDate),
              getMonth(record.timestamp),
            ]),
        ].filter(Boolean) as string[],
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
        (!appliedFilters.month ||
          cageMonths.has(appliedFilters.month)) &&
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

  const monthlyHarvestRecords = React.useMemo(() => {
    const filteredCageIds = new Set(filteredCages.map((cage) => cage.id));
    const now = new Date();
    const targetMonth = appliedFilters.month
      ? Number(appliedFilters.month) - 1
      : now.getMonth();
    return harvestHistory.filter((record) => {
        if (!filteredCageIds.has(record.cageId)) return false;
        const date = new Date(record.harvestDate);
        const matchesYear =
          appliedFilters.years.length > 0
            ? appliedFilters.years.includes(String(date.getFullYear()))
            : date.getFullYear() === now.getFullYear();
        return (
          date.getMonth() === targetMonth && matchesYear
        );
      });
  }, [
    appliedFilters.month,
    appliedFilters.years,
    filteredCages,
    harvestHistory,
  ]);

  const availableForHarvestCages = React.useMemo(
    () => {
      const now = new Date();
      const targetMonth = appliedFilters.month
        ? Number(appliedFilters.month) - 1
        : now.getMonth();

      return filteredCages.filter((cage) => {
        if (
          cage.status !== 'active' ||
          !cage.harvestDate ||
          !cage.currentPopulation
        ) {
          return false;
        }

        const expectedHarvestDate = new Date(cage.harvestDate);
        if (Number.isNaN(expectedHarvestDate.getTime())) return false;

        const matchesMonth = expectedHarvestDate.getMonth() === targetMonth;
        const matchesYear =
          appliedFilters.years.length > 0
            ? appliedFilters.years.includes(
                String(expectedHarvestDate.getFullYear()),
              )
            : expectedHarvestDate.getFullYear() === now.getFullYear();

        return matchesMonth && matchesYear;
      });
    },
    [
      appliedFilters.month,
      appliedFilters.years,
      filteredCages,
    ],
  );

  const stats = React.useMemo(() => {
    const totalHarvest = monthlyHarvestRecords
      .reduce((sum, record) => sum + record.harvestedQuantity, 0);
    const availableHarvest = availableForHarvestCages.reduce(
      (sum, cage) => sum + (cage.currentPopulation || 0),
      0,
    );

    return {
      totalCages: filteredCages.length,
      activeCages: filteredCages.filter((cage) => cage.status === 'active')
        .length,
      totalPondCultureUnits: filteredCages.filter(
        (cage) => cage.type === 'pond',
      ).length,
      totalCageCultureUnits: filteredCages.filter(
        (cage) => cage.type === 'cage',
      ).length,
      totalActivePonds: filteredCages.filter(
        (cage) => cage.type === 'pond' && cage.status === 'active',
      ).length,
      totalActiveCages: filteredCages.filter(
        (cage) => cage.type === 'cage' && cage.status === 'active',
      ).length,
      availableHarvest,
      totalHarvest,
      estimatedMetricTons: (availableHarvest + totalHarvest) / 1000,
    };
  }, [availableForHarvestCages, filteredCages, monthlyHarvestRecords]);

  const harvestDetailRows = React.useMemo(() => {
    const getActiveFishAgeReferenceDate = (cage: Cage) => {
      const now = new Date();
      const expectedHarvestDate = cage.harvestDate
        ? new Date(cage.harvestDate)
        : null;
      const filteredYear =
        appliedFilters.years.length === 1
          ? Number(appliedFilters.years[0])
          : appliedFilters.years.length > 1 &&
              expectedHarvestDate &&
              !Number.isNaN(expectedHarvestDate.getTime())
            ? expectedHarvestDate.getFullYear()
            : now.getFullYear();
      const filteredMonth = appliedFilters.month
        ? Number(appliedFilters.month) - 1
        : now.getMonth();
      const requestedDay = now.getDate();
      const lastDayOfMonth = new Date(
        filteredYear,
        filteredMonth + 1,
        0,
      ).getDate();

      return new Date(
        filteredYear,
        filteredMonth,
        Math.min(requestedDay, lastDayOfMonth),
      );
    };

    const availableRows = availableForHarvestCages.map((cage) => ({
        id: `available-${cage.id}`,
        source: 'Available',
        cultureUnit: cage.name,
        fishType: cage.waterType || 'Not assigned',
        fishName: cage.species || 'Not assigned',
        ageMonths: calculateFishAgeMonths(
          cage.stockingDate,
          getActiveFishAgeReferenceDate(cage),
        ),
        pieces: cage.currentPopulation || 0,
      }));
    const rawHarvestedRows = monthlyHarvestRecords.map((record) => ({
      id: `harvested-${record.id}`,
      source: 'Harvested',
      cultureUnit: record.cageName,
      fishType: record.waterType || 'Not assigned',
      fishName: record.species || 'Not assigned',
      ageMonths: calculateFishAgeMonths(
        record.stockingDate,
        record.harvestDate,
      ),
      pieces: record.harvestedQuantity,
    }));
    const harvestedRows = rawHarvestedRows.reduce<typeof rawHarvestedRows>(
      (rows, row) => {
        const matchingRow = rows.find(
          (item) =>
            item.fishName.toLowerCase() === row.fishName.toLowerCase() &&
            item.ageMonths === row.ageMonths,
        );

        if (matchingRow) {
          matchingRow.pieces += row.pieces;
        } else {
          rows.push({
            ...row,
            id: `harvested-${row.fishName}-${row.ageMonths ?? 'unknown'}`,
            cultureUnit: 'Combined',
          });
        }

        return rows;
      },
      [],
    );
    const estimatedRows = [...availableRows, ...harvestedRows].reduce<
      typeof availableRows
    >((rows, row) => {
      const matchingRow = rows.find(
        (item) =>
          item.fishName.toLowerCase() === row.fishName.toLowerCase() &&
          item.ageMonths === row.ageMonths,
      );

      if (matchingRow) {
        matchingRow.pieces += row.pieces;
      } else {
        rows.push({
          ...row,
          id: `estimated-${row.fishName}-${row.ageMonths ?? 'unknown'}`,
          source: 'Estimated',
          cultureUnit: 'Combined',
        });
      }

      return rows;
    }, []);

    return {
      available: availableRows,
      harvested: harvestedRows,
      estimated: estimatedRows,
    };
  }, [
    appliedFilters.month,
    appliedFilters.years,
    availableForHarvestCages,
    monthlyHarvestRecords,
  ]);

  const getAppliedLabel = (
    key: keyof DashboardFilterState,
    value: string | string[]
  ) => {
    const labels: Record<keyof DashboardFilterState, string> = {
      region: 'Region',
      provinceId: 'Province',
      municipalityId: 'Municipality',
      farmId: 'Farm',
      month: 'Month',
      years: 'Year',
      species: 'Species',
    };
    const optionCollections = {
      provinceId: provinces,
      municipalityId: municipalities,
      farmId: farms,
    };
    let displayValue = Array.isArray(value) ? value.join(', ') : value;
    if (!Array.isArray(value) && key === 'month') {
      displayValue =
        [
          'January',
          'February',
          'March',
          'April',
          'May',
          'June',
          'July',
          'August',
          'September',
          'October',
          'November',
          'December',
        ][Number(value) - 1] || value;
    }
    if (
      !Array.isArray(value) &&
      key !== 'region' &&
      key !== 'month' &&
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

    const cultureUnitRows: ExcelValue[][] = [
      [
        'Municipal',
        'Province/City',
        'Farm Name',
        'Owner',
        "Owner's ID",
        'Culture Unit',
        'Species',
        'Pieces',
        'Stocking Date',
        'Harvest Date',
      ],
      ...filteredCages.map((cage) => {
        const farm = farms.find((item) => item.id === cage.farmId);
        const municipality = municipalities.find(
          (item) => item.id === farm?.municipalityId,
        );
        const province = provinces.find(
          (item) => item.id === municipality?.provinceId,
        );

        return [
          municipality?.name || '',
          province?.name || '',
          farm?.name || '',
          farm?.manager || '',
          farm?.ownerId || '',
          cage.name,
          cage.species || '',
          cage.currentPopulation || 0,
          cage.stockingDate || '',
          cage.harvestDate || '',
        ];
      }),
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
  ${createExcelWorksheet('Culture Units', cultureUnitRows)}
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

  const ownerOverviewRows = React.useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    const hasCultureUnitFilters =
      Boolean(appliedFilters.month) ||
      appliedFilters.years.length > 0 ||
      appliedFilters.species.length > 0;

    return farms.flatMap((farm) => {
      const municipality = municipalities.find(
        (item) => item.id === farm.municipalityId,
      );
      const province = provinces.find(
        (item) => item.id === municipality?.provinceId,
      );
      const matchesLocation =
        (!appliedFilters.region ||
          province?.region === appliedFilters.region) &&
        (!appliedFilters.provinceId ||
          province?.id === appliedFilters.provinceId) &&
        (!appliedFilters.municipalityId ||
          municipality?.id === appliedFilters.municipalityId) &&
        (!appliedFilters.farmId || farm.id === appliedFilters.farmId);
      if (!matchesLocation) return [];

      const farmCages = filteredCages.filter((cage) => cage.farmId === farm.id);
      if (farmCages.length > 0) {
        return farmCages.map((cage) => ({ farm, cage }));
      }

      const matchesFarmSearch =
        !normalizedSearch ||
        [
          farm.name,
          farm.manager,
          farm.ownerId,
          municipality?.name,
          province?.name,
          province?.region,
        ].some((value) => value?.toLowerCase().includes(normalizedSearch));

      return !hasCultureUnitFilters && matchesFarmSearch
        ? [{ farm, cage: null }]
        : [];
    });
  }, [
    appliedFilters,
    farms,
    filteredCages,
    municipalities,
    provinces,
    searchTerm,
  ]);

  // Group culture units and empty farms by owner.
  const groupedByOwner = React.useMemo(() => {
    const groups: Record<string, { cages: Cage[]; farm: Farm }> = {};

    ownerOverviewRows.forEach(({ farm, cage }) => {
      const ownerName = farm.manager;

      if (!groups[ownerName]) {
        groups[ownerName] = { cages: [], farm };
      }
      if (cage) groups[ownerName].cages.push(cage);
    });

    return groups;
  }, [ownerOverviewRows]);

  const ownerOverviewTableRows = React.useMemo(() => {
    const rowsByOwner = new Map<string, typeof ownerOverviewRows>();

    ownerOverviewRows.forEach((row) => {
      const ownerKey = row.farm.ownerId || row.farm.manager;
      const ownerRows = rowsByOwner.get(ownerKey) || [];
      ownerRows.push(row);
      rowsByOwner.set(ownerKey, ownerRows);
    });

    return [...rowsByOwner.values()].flatMap((ownerRows) =>
      ownerRows.map((row, index) => ({
        ...row,
        showOwner: index === 0,
        ownerRowSpan: ownerRows.length,
      })),
    );
  }, [ownerOverviewRows]);

  if (currentUser?.role !== 'admin') {
    return (
      <Navigate
        to={currentUser?.role === 'validator' ? '/validation' : '/my-farms'}
        replace
      />
    );
  }

  return (
    <div className="bg-[#f8fcff]">
      {/* Header */}
      <div className="bg-gradient-to-r from-[#2f7fd5] via-[#126ed0] to-[#0463ca] text-white border-b border-[#d7b75f]/60 [&_p]:text-white/85 [&_a]:text-white/90 py-8 px-4">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-4xl mb-2">Dashboard</h1>
          <p className="text-brand-800">Real-time monitoring overview</p>
        </div>
      </div>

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

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <button
            type="button"
            onClick={() => setIsCultureUnitSummaryOpen(true)}
            className="group rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
            aria-label="View culture unit totals"
          >
            <Card className="h-full cursor-pointer transition-all group-hover:border-brand-300 group-hover:shadow-md">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div className="flex items-center gap-1.5">
                  <CardTitle className="text-sm">Total Culture Units</CardTitle>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      Click to view totals for cages, ponds, and active units
                    </TooltipContent>
                  </Tooltip>
                </div>
                <Database className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl">{stats.totalCages}</div>
                <p className="text-xs text-muted-foreground mt-1">
                  {stats.activeCages} active · View details
                </p>
              </CardContent>
            </Card>
          </button>

          <button
            type="button"
            onClick={() => setHarvestDetailView('available')}
            className="group rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
          >
            <Card className="h-full cursor-pointer transition-all group-hover:border-brand-300 group-hover:shadow-md">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div className="flex items-center gap-1.5">
                  <CardTitle className="text-sm">Available for Harvest in the Month</CardTitle>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      Counts fish whose Expected Harvest Date falls within the
                      selected month, or the current month when no month is
                      selected
                    </TooltipContent>
                  </Tooltip>
                </div>
                <Fish className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl">{stats.availableHarvest.toLocaleString()}</div>
                <p className="text-xs text-muted-foreground mt-1">
                  Across all facilities · View details
                </p>
              </CardContent>
            </Card>
          </button>

          <button
            type="button"
            onClick={() => setHarvestDetailView('harvested')}
            className="group rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
          >
            <Card className="h-full cursor-pointer transition-all group-hover:border-brand-300 group-hover:shadow-md">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div className="flex items-center gap-1.5">
                  <CardTitle className="text-sm">Current Harvest Count of the Month</CardTitle>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      Click to view fish harvested this calendar month
                    </TooltipContent>
                  </Tooltip>
                </div>
                <Package className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl">{stats.totalHarvest.toLocaleString()}</div>
                <p className="text-xs text-muted-foreground mt-1">
                  From production records · View details
                </p>
              </CardContent>
            </Card>
          </button>

          <button
            type="button"
            onClick={() => setHarvestDetailView('estimated')}
            className="group rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
          >
            <Card className="h-full cursor-pointer transition-all group-hover:border-brand-300 group-hover:shadow-md">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div className="flex items-center gap-1.5">
                  <CardTitle className="text-sm">
                    Estimated Metric Tons by the End of the Month
                  </CardTitle>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      Click to view fish included in the month-end estimate
                    </TooltipContent>
                  </Tooltip>
                </div>
                <Scale className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl">
                  {stats.estimatedMetricTons.toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })}{' '}
                  MT
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Projected by month end · View details
                </p>
              </CardContent>
            </Card>
          </button>
        </div>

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
                <CardTitle className="text-2xl">Owners Overview</CardTitle>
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
                          All Owners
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
                {selectedOwner && (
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
                        <th className="text-left py-3 px-4 font-semibold">Municipal</th>
                        <th className="text-left py-3 px-4 font-semibold">Province</th>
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
                              Pieces <Info className="h-3 w-3 text-muted-foreground" />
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
                        <th className="text-left py-3 px-4 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ownerOverviewTableRows.map(({
                        farm,
                        cage,
                        showOwner,
                        ownerRowSpan,
                      }) => {
                        const ownerName = farm.manager || 'Unknown';
                        const ownerId = farm.ownerId || `OID-${farm.id.slice(0, 8)}`;
                        const farmArea = farm.area || 0;
                        const municipality = municipalities.find(
                          (item) => item.id === farm.municipalityId,
                        );
                        const province = provinces.find(
                          (item) => item.id === municipality?.provinceId,
                        );
                        // Get species data by matching the species name
                        const cageSpecies = cage?.species;
                        const species = cageSpecies
                          ? fishSpecies.find(
                              (item) =>
                                item.name.toLowerCase() ===
                                cageSpecies.toLowerCase()
                            )
                          : null;
                        const mortalityRate = species ? species.mortalityRate / 100 : 0.15; // Default to 15% if not found
                        const estimatedHarvest = cage?.currentPopulation ? Math.round(cage.currentPopulation * (1 - mortalityRate)) : 0;
                        const hasCultureUnit = Boolean(cage?.name?.trim());

                        return (
                          <tr key={cage?.id || `empty-${farm.id}`} className="border-b hover:bg-[#f8fcff]">
                            {showOwner && (
                              <>
                                <td
                                  rowSpan={ownerRowSpan}
                                  className="border-b py-3 px-4 align-top"
                                >
                                  {ownerName}
                                </td>
                                <td
                                  rowSpan={ownerRowSpan}
                                  className="border-b py-3 px-4 align-top"
                                >
                                  <span className="text-sm text-gray-600">
                                    {ownerId}
                                  </span>
                                </td>
                              </>
                            )}
                            <td className="py-3 px-4">
                              {municipality?.name || 'Unknown'}
                            </td>
                            <td className="py-3 px-4">
                              {province?.name || 'Unknown'}
                            </td>
                            <td className="py-3 px-4">
                              {hasCultureUnit ? (
                                <div>
                                  <div className="font-medium">{cage?.name}</div>
                                  <div className="text-xs text-muted-foreground">{cage?.location}</div>
                                </div>
                              ) : 'N/A'}
                            </td>
                            <td className="py-3 px-4">
                              {formatSquareMeters(farmArea)}
                            </td>
                            <td className="py-3 px-4">{!hasCultureUnit || cage?.status === 'inactive' ? 'N/A' : (cage?.species || 'N/A')}</td>
                            <td className="py-3 px-4">{!hasCultureUnit || cage?.status === 'inactive' ? 'N/A' : (cage?.currentPopulation?.toLocaleString() || 'N/A')}</td>
                            <td className="py-3 px-4">
                              {!hasCultureUnit ||
                              cage?.status === 'inactive' ||
                              !cage?.species ||
                              !cage.currentPopulation ? (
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
                              {cage ? (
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
                              ) : 'N/A'}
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
                    </>
                  );
                })()}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={isCultureUnitSummaryOpen}
        onOpenChange={setIsCultureUnitSummaryOpen}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Culture Unit Details</DialogTitle>
            <DialogDescription>
              Summary of culture units matching the current Dashboard filters.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 gap-4 py-2 sm:grid-cols-2">
            {[
              {
                label: 'Total of Pond Culture Units',
                value: stats.totalPondCultureUnits,
              },
              {
                label: 'Total of Cage Culture Units',
                value: stats.totalCageCultureUnits,
              },
              {
                label: 'Total Active Ponds',
                value: stats.totalActivePonds,
              },
              {
                label: 'Total Active Cages',
                value: stats.totalActiveCages,
              },
            ].map((item) => (
              <Card key={item.label}>
                <CardContent className="pt-6">
                  <p className="text-3xl font-semibold text-brand-700">
                    {item.value}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {item.label}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
          <DialogFooter>
            <Button
              type="button"
              onClick={() => setIsCultureUnitSummaryOpen(false)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={harvestDetailView !== null}
        onOpenChange={(open) => {
          if (!open) setHarvestDetailView(null);
        }}
      >
        <DialogContent className="max-h-[85vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {harvestDetailView
                ? {
                    available: 'Available for Harvest Details',
                    harvested: 'Current Harvest Count Details',
                    estimated: 'Estimated Month-End Harvest Details',
                  }[harvestDetailView]
                : 'Harvest Details'}
            </DialogTitle>
            <DialogDescription>
              Fish records matching the current Dashboard filters.
            </DialogDescription>
          </DialogHeader>
          {harvestDetailView &&
          harvestDetailRows[harvestDetailView].length > 0 ? (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr className="border-b">
                    <th className="px-4 py-3 text-left text-sm font-semibold">
                      Type of Fish
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold">
                      Name of Fish
                    </th>
                    <th className="px-4 py-3 text-left text-sm font-semibold">
                      Age of Fish (Month)
                    </th>
                    <th className="px-4 py-3 text-right text-sm font-semibold">
                      Pieces
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {harvestDetailRows[harvestDetailView].map((row) => (
                    <tr key={row.id} className="border-b last:border-0">
                      <td className="px-4 py-3 text-sm capitalize">
                        {row.fishType}
                      </td>
                      <td className="px-4 py-3 text-sm">{row.fishName}</td>
                      <td className="px-4 py-3 text-sm">
                        {row.ageMonths === null ? '—' : row.ageMonths}
                      </td>
                      <td className="px-4 py-3 text-right text-sm">
                        {row.pieces.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed py-12 text-center text-sm text-muted-foreground">
              No fish details match the current filters.
            </div>
          )}
          <DialogFooter>
            <Button type="button" onClick={() => setHarvestDetailView(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
