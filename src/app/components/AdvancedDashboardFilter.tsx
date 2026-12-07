import { type ReactNode, useMemo, useState } from 'react';
import { ListFilter, Search, Tag, X } from 'lucide-react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Checkbox } from './ui/checkbox';
import { Input } from './ui/input';
import { Label } from './ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from './ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';

export interface DashboardFilterState {
  region: string;
  provinceId: string;
  municipalityId: string;
  farmId: string;
  month: string;
  years: string[];
  species: string[];
}

interface FilterOption {
  value: string;
  label: string;
}

interface AdvancedDashboardFilterProps {
  searchControl: ReactNode;
  draft: DashboardFilterState;
  applied: DashboardFilterState;
  regions: FilterOption[];
  provinces: FilterOption[];
  municipalities: FilterOption[];
  farms: FilterOption[];
  years: string[];
  species: string[];
  onDraftChange: (filters: DashboardFilterState) => void;
  onApply: () => void;
  onReset: () => void;
  onRemove: (key: keyof DashboardFilterState) => void;
  getAppliedLabel: (
    key: keyof DashboardFilterState,
    value: string | string[],
  ) => string;
}

function SearchableCheckboxList({
  label,
  values,
  selected,
  search,
  onSearchChange,
  onToggle,
  emptyLabel,
}: {
  label: string;
  values: string[];
  selected: string[];
  search: string;
  onSearchChange: (value: string) => void;
  onToggle: (value: string) => void;
  emptyLabel: string;
}) {
  const visibleValues = values.filter((value) =>
    value.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder={`Search ${label.toLowerCase()}...`}
          className="pl-9"
        />
      </div>
      <div className="max-h-32 space-y-1 overflow-y-auto rounded-md border p-2">
        {visibleValues.length === 0 ? (
          <p className="py-3 text-center text-xs text-muted-foreground">
            {values.length === 0 ? emptyLabel : 'No matches found'}
          </p>
        ) : (
          visibleValues.map((value) => (
            <Label
              key={value}
              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent"
            >
              <Checkbox
                checked={selected.includes(value)}
                onCheckedChange={() => onToggle(value)}
              />
              <span className="text-sm font-normal">{value}</span>
            </Label>
          ))
        )}
      </div>
    </div>
  );
}

export function AdvancedDashboardFilter({
  searchControl,
  draft,
  applied,
  regions,
  provinces,
  municipalities,
  farms,
  years,
  species,
  onDraftChange,
  onApply,
  onReset,
  onRemove,
  getAppliedLabel,
}: AdvancedDashboardFilterProps) {
  const [open, setOpen] = useState(false);
  const [yearSearch, setYearSearch] = useState('');
  const [speciesSearch, setSpeciesSearch] = useState('');

  const activeFilters = useMemo(
    () =>
      (Object.entries(applied) as Array<
        [keyof DashboardFilterState, string | string[]]
      >).filter(([, value]) =>
        Array.isArray(value) ? value.length > 0 : Boolean(value),
      ),
    [applied],
  );

  const toggleValue = (key: 'years' | 'species', value: string) => {
    const selected = draft[key];
    onDraftChange({
      ...draft,
      [key]: selected.includes(value)
        ? selected.filter((item) => item !== value)
        : [...selected, value],
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        {searchControl}
        <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" className="shrink-0">
            <ListFilter className="mr-2 h-4 w-4" />
            Filter
            {activeFilters.length > 0 && (
              <Badge variant="secondary" className="ml-2">
                {activeFilters.length}
              </Badge>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          side="bottom"
          collisionPadding={16}
          className="flex max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-2rem)] flex-col overflow-hidden p-0 sm:w-96"
        >
          <div className="shrink-0 border-b p-4">
            <p className="font-semibold">Filter dashboard</p>
            <p className="text-xs text-muted-foreground">
              Combine location, year, and species filters.
            </p>
          </div>

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
            <div className="space-y-3">
              <div>
                <p className="text-sm font-semibold">Location</p>
                <p className="text-xs text-muted-foreground">
                  Narrow results from region down to a fish farm.
                </p>
              </div>

              <div className="space-y-2">
                <Label>Region</Label>
                <Select
                  value={draft.region || 'all'}
                  onValueChange={(value) =>
                    onDraftChange({
                      ...draft,
                      region: value === 'all' ? '' : value,
                      provinceId: '',
                      municipalityId: '',
                      farmId: '',
                    })
                  }
                  disabled={regions.length === 0}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All regions" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All regions</SelectItem>
                    {regions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Province</Label>
                <Select
                  value={draft.provinceId || 'all'}
                  onValueChange={(value) =>
                    onDraftChange({
                      ...draft,
                      provinceId: value === 'all' ? '' : value,
                      municipalityId: '',
                      farmId: '',
                    })
                  }
                  disabled={provinces.length === 0}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All provinces" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All provinces</SelectItem>
                    {provinces.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Municipality / City</Label>
                <Select
                  value={draft.municipalityId || 'all'}
                  onValueChange={(value) =>
                    onDraftChange({
                      ...draft,
                      municipalityId: value === 'all' ? '' : value,
                      farmId: '',
                    })
                  }
                  disabled={municipalities.length === 0}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All municipalities" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All municipalities</SelectItem>
                    {municipalities.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Fish Farm</Label>
                <Select
                  value={draft.farmId || 'all'}
                  onValueChange={(value) =>
                    onDraftChange({
                      ...draft,
                      farmId: value === 'all' ? '' : value,
                    })
                  }
                  disabled={farms.length === 0}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All fish farms" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All fish farms</SelectItem>
                    {farms.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="border-t pt-4">
              <SearchableCheckboxList
                label="Year"
                values={years}
                selected={draft.years}
                search={yearSearch}
                onSearchChange={setYearSearch}
                onToggle={(value) => toggleValue('years', value)}
                emptyLabel="No years are available"
              />
            </div>

            <div className="border-t pt-4">
              <div className="space-y-2">
                <Label>Month</Label>
                <Select
                  value={draft.month || 'all'}
                  onValueChange={(value) =>
                    onDraftChange({
                      ...draft,
                      month: value === 'all' ? '' : value,
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All months" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All months</SelectItem>
                    {[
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
                    ].map((month, index) => (
                      <SelectItem key={month} value={String(index + 1)}>
                        {month}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="border-t pt-4">
              <SearchableCheckboxList
                label="Species"
                values={species}
                selected={draft.species}
                search={speciesSearch}
                onSearchChange={setSpeciesSearch}
                onToggle={(value) => toggleValue('species', value)}
                emptyLabel="No fish species are available"
              />
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-between gap-2 border-t p-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                onReset();
                setYearSearch('');
                setSpeciesSearch('');
                setOpen(false);
              }}
            >
              Reset
            </Button>
            <Button
              type="button"
              onClick={() => {
                onApply();
                setOpen(false);
              }}
            >
              Apply Filters
            </Button>
          </div>
        </PopoverContent>
        </Popover>
      </div>

      {activeFilters.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {activeFilters.map(([key, value]) => (
            <Badge
              key={key}
              variant="outline"
              className="gap-1 border-border bg-background py-1"
            >
              <Tag className="h-3 w-3" />
              {getAppliedLabel(key, value)}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="ml-1 h-4 w-4 rounded-full p-0"
                onClick={() => onRemove(key)}
                aria-label={`Remove ${getAppliedLabel(key, value)} filter`}
              >
                <X className="h-3 w-3" />
              </Button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
