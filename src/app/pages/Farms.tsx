import { useState, useEffect } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { getMunicipalityById, getFarmsByMunicipality, getCagesByFarm, getProvinceById, getCurrentUser, getAssignedMunicipalityIds } from '../lib/storage';
import { Municipality, Farm } from '../types';
import { ArrowLeft, Warehouse, ChevronRight, AlertCircle, CheckCircle } from 'lucide-react';
import { Tooltip, TooltipTrigger, TooltipContent } from '../components/ui/tooltip';
import { formatSquareMeters } from '../lib/units';

export function Farms() {
  const { municipalityId } = useParams<{ municipalityId: string }>();
  const currentUser = getCurrentUser();
  const [municipality, setMunicipality] = useState<Municipality | null>(null);
  const [provinceName, setProvinceName] = useState<string>('');
  const [farms, setFarms] = useState<Farm[]>([]);

  useEffect(() => {
    if (municipalityId) {
      const mun = getMunicipalityById(municipalityId);
      setMunicipality(mun);
      if (mun) {
        const prov = getProvinceById(mun.provinceId);
        setProvinceName(prov?.name || '');
        loadFarmsData();
      }
    }
  }, [municipalityId]);

  if (currentUser?.role !== 'admin') {
    return <Navigate to="/my-farms" replace />;
  }

  const loadFarmsData = () => {
    if (municipalityId) {
      const currentUser = getCurrentUser();
      let allFarms = getFarmsByMunicipality(municipalityId);

      // Filter farms based on user role
      if (currentUser && currentUser.role !== 'admin') {
        const assignedMunicipalityIds = getAssignedMunicipalityIds(currentUser);
        if (!assignedMunicipalityIds.includes(municipalityId)) {
          allFarms = [];
        }
      }

      setFarms(allFarms);
    }
  };

  if (!municipality) {
    return <div className="p-8 text-center">Municipality not found</div>;
  }

  return (
    <div className="bg-[#f8fcff]">
      <div className="bg-gradient-to-r from-[#2f7fd5] via-[#126ed0] to-[#0463ca] text-white border-b border-[#d7b75f]/60 [&_p]:text-white/85 [&_a]:text-white/90 py-8 px-4">
        <div className="max-w-7xl mx-auto">
          <Link to={`/farms/province/${municipality.provinceId}`} className="inline-flex items-center gap-2 text-brand-800 hover:text-brand-950 mb-4">
            <ArrowLeft className="w-4 h-4" />
            Back to {provinceName}
          </Link>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl mb-2">{municipality.name} Farms</h1>
              <p className="text-brand-800">
                {currentUser?.role === 'admin'
                  ? 'Select a farm to view details'
                  : 'Your assigned farms'}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {farms.map((farm) => {
            const cageCount = getCagesByFarm(farm.id).length;
            
            return (
              <Link key={farm.id} to={`/farms/farm/${farm.id}`}>
                <Card className={`hover:shadow-lg transition-shadow cursor-pointer h-full ${
                  farm.calamityStatus?.isAffected && !farm.calamityStatus?.resolutionStatus
                    ? 'border-rose-300'
                    : ''
                }`}>
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Warehouse className="h-5 w-5 text-orange-500" />
                        {farm.name}
                      </div>
                      <div className="flex items-center gap-2">
                        {farm.calamityStatus?.isAffected && (
                          farm.calamityStatus.resolutionStatus === 'resolved' ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <CheckCircle className="h-5 w-5 text-green-500" />
                              </TooltipTrigger>
                              <TooltipContent>Calamity resolved — farm is back to normal operations</TooltipContent>
                            </Tooltip>
                          ) : (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <AlertCircle className={`h-5 w-5 ${
                                  farm.calamityStatus.resolutionStatus === 'restocked'
                                    ? 'text-brand-500'
                                    : 'text-rose-500'
                                }`} />
                              </TooltipTrigger>
                              <TooltipContent>
                                {farm.calamityStatus.resolutionStatus === 'restocked'
                                  ? 'Farm restocked after calamity — monitoring recovery'
                                  : `Calamity alert: ${farm.calamityStatus.calamityType || 'Affected'} — action required`}
                              </TooltipContent>
                            </Tooltip>
                          )
                        )}
                        <ChevronRight className="h-5 w-5 text-gray-400" />
                      </div>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <p className="text-sm text-gray-600">{farm.location}</p>
                    <div className="flex gap-2 flex-wrap">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Badge variant="outline">Area: {formatSquareMeters(farm.area)} sqm</Badge>
                        </TooltipTrigger>
                        <TooltipContent>Total farm area in square meters</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Badge variant="secondary">{cageCount} Culture Units</Badge>
                        </TooltipTrigger>
                        <TooltipContent>Number of registered cages and ponds in this farm</TooltipContent>
                      </Tooltip>
                      {farm.calamityStatus?.isAffected && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Badge variant={
                              farm.calamityStatus.resolutionStatus === 'resolved'
                                ? 'default'
                                : farm.calamityStatus.resolutionStatus === 'restocked'
                                ? 'secondary'
                                : 'destructive'
                            }>
                              {farm.calamityStatus.resolutionStatus ?? 'Calamity'}
                            </Badge>
                          </TooltipTrigger>
                          <TooltipContent>
                            {farm.calamityStatus.resolutionStatus === 'resolved'
                              ? 'Calamity fully resolved'
                              : farm.calamityStatus.resolutionStatus === 'restocked'
                              ? 'Restocked after calamity — in recovery'
                              : 'Active calamity event — requires LGU attention'}
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">Owner: {farm.manager}</p>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>

    </div>
  );
}
