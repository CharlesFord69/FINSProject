import { useState, useEffect } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { getProvinceById, getMunicipalitiesByProvince, getFarmsByMunicipality, getCurrentUser } from '../lib/storage';
import { Province, Municipality } from '../types';
import { ArrowLeft, Building2, ChevronRight } from 'lucide-react';

export function Municipalities() {
  const { provinceId } = useParams<{ provinceId: string }>();
  const [province, setProvince] = useState<Province | null>(null);
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);

  useEffect(() => {
    if (provinceId) {
      setProvince(getProvinceById(provinceId));
      setMunicipalities(getMunicipalitiesByProvince(provinceId));
    }
  }, [provinceId]);

  if (getCurrentUser()?.role !== 'admin') {
    return <Navigate to="/my-farms" replace />;
  }

  if (!province) {
    return <div className="p-8 text-center">Province not found</div>;
  }

  return (
    <div className="bg-[#f8fcff]">
      <div className="bg-gradient-to-r from-[#2f7fd5] via-[#126ed0] to-[#0463ca] text-white border-b border-[#d7b75f]/60 [&_p]:text-white/85 [&_a]:text-white/90 py-8 px-4">
        <div className="max-w-7xl mx-auto">
          <Link to="/farms" className="inline-flex items-center gap-2 text-brand-800 hover:text-brand-950 mb-4">
            <ArrowLeft className="w-4 h-4" />
            Back to Provinces
          </Link>
          <h1 className="text-4xl mb-2">{province.name}</h1>
          <p className="text-brand-800">{province.region}</p>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {municipalities.map((municipality) => {
            const farmCount = getFarmsByMunicipality(municipality.id).length;
            
            return (
              <Link key={municipality.id} to={`/farms/municipality/${municipality.id}`}>
                <Card className="hover:shadow-lg transition-shadow cursor-pointer h-full">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Building2 className="h-5 w-5 text-green-500" />
                        {municipality.name}
                      </div>
                      <ChevronRight className="h-5 w-5 text-gray-400" />
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Badge variant="secondary">
                      {farmCount} {farmCount === 1 ? 'Farm' : 'Farms'}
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
