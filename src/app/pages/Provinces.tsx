import { useState, useEffect } from 'react';
import { Link, Navigate } from 'react-router';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { loadProvinces, getMunicipalitiesByProvince, getCurrentUser } from '../lib/storage';
import { Province } from '../types';
import { MapPin, ChevronRight } from 'lucide-react';

export function Provinces() {
  const [provinces, setProvinces] = useState<Province[]>([]);

  useEffect(() => {
    setProvinces(loadProvinces());
  }, []);

  if (getCurrentUser()?.role !== 'admin') {
    return <Navigate to="/my-farms" replace />;
  }

  return (
    <div className="bg-[#f8fcff]">
      <div className="bg-gradient-to-r from-[#2f7fd5] via-[#126ed0] to-[#0463ca] text-white border-b border-[#d7b75f]/60 [&_p]:text-white/85 [&_a]:text-white/90 py-8 px-4">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-4xl mb-2">Farms by Province</h1>
          <p className="text-brand-800">Select a province to view municipalities</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {provinces.map((province) => {
            const municipalityCount = getMunicipalitiesByProvince(province.id).length;
            
            return (
              <Link key={province.id} to={`/farms/province/${province.id}`}>
                <Card className="hover:shadow-lg transition-shadow cursor-pointer h-full">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-5 w-5 text-brand-500" />
                        {province.name}
                      </div>
                      <ChevronRight className="h-5 w-5 text-gray-400" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-gray-600 mb-3">{province.region}</p>
                    <Badge variant="secondary">
                      {municipalityCount} {municipalityCount === 1 ? 'Municipality' : 'Municipalities'}
                    </Badge>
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
