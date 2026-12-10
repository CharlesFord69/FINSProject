import { useState, useEffect } from 'react';
import { Navigate } from 'react-router';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { loadFishSpecies, addFishSpecies, updateFishSpecies, deleteFishSpecies, getCurrentUser } from '../lib/storage';
import { FishSpecies } from '../types';
import { Fish, Plus, Edit, Trash2, Droplets } from 'lucide-react';
import { toast } from 'sonner';

export function FishManagement() {
  const currentUser = getCurrentUser();
  const [species, setSpecies] = useState<FishSpecies[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingSpecies, setEditingSpecies] = useState<FishSpecies | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    waterType: 'freshwater' as 'brackish' | 'freshwater',
    mortalityRate: '',
    maxGrowth: '1',
    notes: '',
  });
  const [priceLevels, setPriceLevels] = useState<string[]>(['']);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = () => {
    setSpecies(loadFishSpecies());
  };

  const resetForm = () => {
    setFormData({
      name: '',
      waterType: 'freshwater',
      mortalityRate: '',
      maxGrowth: '1',
      notes: '',
    });
    setPriceLevels(['']);
    setEditingSpecies(null);
  };

  const handleOpenDialog = (speciesData?: FishSpecies) => {
    if (speciesData) {
      setEditingSpecies(speciesData);
      setFormData({
        name: speciesData.name,
        waterType: speciesData.waterType,
        mortalityRate: speciesData.mortalityRate.toString(),
        maxGrowth: speciesData.maxGrowth.toString(),
        notes: speciesData.notes || '',
      });
      const maxGrowthCount = speciesData.maxGrowth;
      const prices = speciesData.priceLevels || [];
      const initialPrices = Array.from({ length: maxGrowthCount }, (_, i) =>
        prices[i]?.toString() || ''
      );
      setPriceLevels(initialPrices);
    } else {
      resetForm();
    }
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setTimeout(resetForm, 200);
  };

  const handlePriceLevelChange = (index: number, value: string) => {
    const newPriceLevels = [...priceLevels];
    newPriceLevels[index] = value;
    setPriceLevels(newPriceLevels);
  };

  const handleMaxGrowthChange = (value: string) => {
    setFormData({ ...formData, maxGrowth: value });
    const maxGrowthNum = parseInt(value);
    // Reset price levels array to match max growth count
    const newPriceLevels = Array.from({ length: maxGrowthNum }, (_, i) =>
      priceLevels[i] || ''
    );
    setPriceLevels(newPriceLevels);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name || !formData.mortalityRate || !formData.maxGrowth) {
      toast.error('Please fill in all required fields');
      return;
    }

    const normalizedName = formData.name.trim().toLocaleLowerCase();
    const duplicateSpecies = species.find(
      (item) =>
        item.id !== editingSpecies?.id &&
        item.name.trim().toLocaleLowerCase() === normalizedName,
    );
    if (duplicateSpecies) {
      toast.warning(
        `${duplicateSpecies.name} already exists and cannot be added again.`,
      );
      return;
    }

    const validPrices = priceLevels
      .filter(p => p.trim() !== '' && !isNaN(parseFloat(p)))
      .map(p => parseFloat(p));

    const speciesData: Omit<FishSpecies, 'id' | 'createdAt'> = {
      name: formData.name.trim(),
      waterType: formData.waterType,
      mortalityRate: parseFloat(formData.mortalityRate),
      maxGrowth: parseInt(formData.maxGrowth),
      priceLevels: validPrices.length > 0 ? validPrices : undefined,
      notes: formData.notes || undefined,
    };

    if (editingSpecies) {
      updateFishSpecies(editingSpecies.id, speciesData);
      toast.success(`${formData.name} updated successfully`);
    } else {
      addFishSpecies(speciesData);
      toast.success(`${formData.name} added successfully`);
    }

    loadData();
    handleCloseDialog();
  };

  const handleDelete = async (id: string, name: string) => {
    if (confirm(`Are you sure you want to delete ${name}?`)) {
      try {
        const deleted = await deleteFishSpecies(id);
        if (!deleted) {
          toast.error(`${name} could not be found`);
          return;
        }
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : `Could not delete ${name}`,
        );
        return;
      }
      toast.success(`${name} deleted successfully`);
      loadData();
    }
  };

  const getWaterTypeColor = (waterType: string) => {
    switch (waterType) {
      case 'brackish':
        return 'bg-brand-500';
      case 'freshwater':
        return 'bg-green-500';
      default:
        return 'bg-[#f8fcff]0';
    }
  };

  if (currentUser?.role !== 'encoder') {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="bg-[#f8fcff]">
      <div className="bg-gradient-to-r from-[#2f7fd5] via-[#126ed0] to-[#0463ca] text-white border-b border-[#d7b75f]/60 [&_p]:text-white/85 [&_a]:text-white/90 py-8 px-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <Fish className="h-10 w-10" />
              <h1 className="text-4xl">Fish Species Management</h1>
            </div>
            <p className="text-brand-800">Manage fish species database for your aquaculture system</p>
          </div>
          <Button
            onClick={() => handleOpenDialog()}
            size="lg"
            className="border border-[#c6a448] bg-[#e8c66a] text-[#3f3212] shadow-sm hover:bg-[#dfb94f]"
          >
            <Plus className="h-5 w-5 mr-2" />
            Add Species
          </Button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm text-gray-600">Total Species</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl">{species.length}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm text-gray-600">Brackish</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl">{species.filter((s) => s.waterType === 'brackish').length}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm text-gray-600">Freshwater</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl">{species.filter((s) => s.waterType === 'freshwater').length}</p>
            </CardContent>
          </Card>
        </div>

        {/* Species List */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {species.map((spec) => (
            <Card key={spec.id} className="hover:shadow-lg transition-shadow">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="mb-1">{spec.name}</CardTitle>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleOpenDialog(spec)}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDelete(spec.id, spec.name)}
                    >
                      <Trash2 className="h-4 w-4 text-rose-500" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center gap-2">
                  <Droplets className="h-4 w-4 text-gray-400" />
                  <Badge className={`${getWaterTypeColor(spec.waterType)} text-white`}>
                    {spec.waterType}
                  </Badge>
                  <Badge className="bg-purple-100 text-purple-800">
                    {spec.maxGrowth} month{spec.maxGrowth > 1 ? 's' : ''}
                  </Badge>
                </div>

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Mortality Rate:</span>
                    <span className="font-semibold">{spec.mortalityRate}%</span>
                  </div>

                  {spec.priceLevels && spec.priceLevels.length > 0 && (
                    <div className="pt-2 border-t">
                      <p className="text-gray-600 mb-2">Price Levels (per month):</p>
                      <div className="space-y-1">
                        {spec.priceLevels.map((price, idx) => (
                          <div key={idx} className="flex justify-between">
                            <span className="text-xs text-gray-600">Month {idx + 1}:</span>
                            <span className="text-xs font-medium">₱{price.toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {spec.notes && (
                    <div className="pt-2 border-t">
                      <p className="text-xs text-gray-600">{spec.notes}</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {species.length === 0 && (
          <Card>
            <CardContent className="py-12 text-center text-gray-500">
              <Fish className="h-12 w-12 mx-auto mb-4 text-gray-300" />
              <p>No fish species added yet. Click "Add Species" to get started.</p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={handleCloseDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingSpecies ? 'Edit Fish Species' : 'Add New Fish Species'}</DialogTitle>
            <DialogDescription>
              {editingSpecies
                ? 'Update the details of the fish species'
                : 'Enter the details of the new fish species'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit}>
            <div className="grid gap-4 py-4">
              <div>
                <Label htmlFor="name">
                  Name <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g., Tilapia"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="waterType">
                    Water Type <span className="text-rose-500">*</span>
                  </Label>
                  <Select
                    value={formData.waterType}
                    onValueChange={(value) =>
                      setFormData({ ...formData, waterType: value as 'brackish' | 'freshwater' })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="brackish">Brackish Water</SelectItem>
                      <SelectItem value="freshwater">Freshwater</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="mortalityRate">
                    Mortality Rate (%) <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="mortalityRate"
                    type="number"
                    step="0.1"
                    value={formData.mortalityRate}
                    onChange={(e) => setFormData({ ...formData, mortalityRate: e.target.value })}
                    placeholder="e.g., 2.5"
                    required
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="maxGrowth">
                  Max Growth (months) <span className="text-rose-500">*</span>
                </Label>
                <Select
                  value={formData.maxGrowth}
                  onValueChange={handleMaxGrowthChange}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 Month</SelectItem>
                    <SelectItem value="2">2 Months</SelectItem>
                    <SelectItem value="3">3 Months</SelectItem>
                    <SelectItem value="4">4 Months</SelectItem>
                    <SelectItem value="5">5 Months</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Price Levels (per month, based on max growth)</Label>
                <div className="space-y-3 mt-2">
                  {priceLevels.map((price, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <span className="text-sm text-gray-600 w-20">Month {index + 1}:</span>
                      <Input
                        type="number"
                        step="0.01"
                        value={price}
                        onChange={(e) => handlePriceLevelChange(index, e.target.value)}
                        placeholder={`₱ Price for month ${index + 1}`}
                        className="flex-1"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Additional information about this species..."
                  rows={3}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={handleCloseDialog}>
                Cancel
              </Button>
              <Button type="submit">{editingSpecies ? 'Update' : 'Add'} Species</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
