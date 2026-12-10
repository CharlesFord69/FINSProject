import * as React from 'react';
import { useState, useEffect } from 'react';
import { Navigate } from 'react-router';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Combobox, type ComboboxOption } from '../components/ui/combobox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import {
  loadUsers,
  addUser,
  updateUser,
  deleteUser,
  loadFarms,
  loadMunicipalities,
  loadProvinces,
  getAssignedProvinceIds,
  getProvinceAssignmentToken,
  getAssignedMunicipalityIds,
  getMunicipalityAssignmentToken,
  getCurrentUser,
} from '../lib/storage';
import { User, Farm, Municipality, Province } from '../types';
import { UserPlus, Edit, Trash2, Users, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import { hashPassword } from '../lib/crypto';

export function UserManagement() {
  const currentUser = getCurrentUser();
  const managedRole = currentUser?.role === 'admin' ? 'validator' : 'encoder';
  const [users, setUsers] = useState<User[]>([]);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userToDelete, setUserToDelete] = useState<User | null>(null);
  const [selectedFarmIds, setSelectedFarmIds] = useState<string[]>([]);
  const [selectedProvince, setSelectedProvince] = useState<string>('');
  const [selectedMunicipality, setSelectedMunicipality] = useState<string>('');
  const [formData, setFormData] = useState({
    username: '',
    password: '',
    confirmPassword: '',
    role: managedRole as 'encoder' | 'validator',
    twoFactorEnabled: false,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = () => {
    setUsers(loadUsers());
    setFarms(loadFarms());
    setMunicipalities(loadMunicipalities());
    setProvinces(loadProvinces());
  };

  const resetForm = () => {
    setFormData({
      username: '',
      password: '',
      confirmPassword: '',
      role: managedRole,
      twoFactorEnabled: false,
    });
    setSelectedFarmIds([]);
    setSelectedProvince('');
    setSelectedMunicipality('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setEditingUser(null);
  };

  const handleOpenDialog = (user?: User) => {
    if (user) {
      const adminResettingEncoder =
        currentUser?.role === 'admin' && user.role === 'encoder';
      if (user.role !== managedRole && !adminResettingEncoder) {
        toast.error(`You can only manage ${managedRole} accounts`);
        return;
      }
      setEditingUser(user);
      setFormData({
        username: user.username,
        password: '', // Don't show password for security
        confirmPassword: '',
        role: user.role === 'admin' ? managedRole : user.role,
        twoFactorEnabled: user.twoFactorEnabled,
      });
      setSelectedFarmIds(user.assignedFarmIds);

      if (user.role === 'validator') {
        setSelectedProvince(
          getAssignedProvinceIds(user, farms, municipalities)[0] || '',
        );
        setSelectedMunicipality('');
      } else {
        const fullySelectedMunicipality = getAssignedMunicipalityIds(user, farms)[0];
        setSelectedMunicipality(fullySelectedMunicipality || '');
        setSelectedProvince(
          currentUser?.role === 'validator'
            ? getAssignedProvinceIds(currentUser, farms, municipalities)[0] || ''
            : municipalities.find((item) => item.id === fullySelectedMunicipality)
                ?.provinceId || '',
        );
      }
    } else {
      resetForm();
      if (currentUser?.role === 'validator') {
        setSelectedProvince(
          getAssignedProvinceIds(currentUser, farms, municipalities)[0] || '',
        );
        setSelectedMunicipality('');
        setSelectedFarmIds([]);
      }
    }
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setTimeout(resetForm, 200);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetRole = managedRole;
    const adminResettingEncoder =
      currentUser?.role === 'admin' && editingUser?.role === 'encoder';

    if (!currentUser || !['admin', 'validator'].includes(currentUser.role)) {
      toast.error('You do not have permission to manage users');
      return;
    }

    if (
      editingUser &&
      editingUser.role !== targetRole &&
      !adminResettingEncoder
    ) {
      toast.error(`You can only manage ${targetRole} accounts`);
      return;
    }

    if (adminResettingEncoder) {
      if (!formData.password) {
        toast.error('Enter a new password for the Encoder');
        return;
      }
      if (formData.password !== formData.confirmPassword) {
        toast.error('Passwords do not match');
        return;
      }
      const hashed = await hashPassword(formData.password);
      try {
        await updateUser(editingUser!.id, { password: hashed });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Could not update user');
        return;
      }
      toast.success(`Password updated for ${editingUser!.username}`);
      loadData();
      handleCloseDialog();
      return;
    }

    if (!formData.username) {
      toast.error('Full Name is required');
      return;
    }

    if (!editingUser && !formData.password) {
      toast.error('Password is required for new users');
      return;
    }

    if (!editingUser && !formData.confirmPassword) {
      toast.error('Please confirm your password');
      return;
    }

    // Validate password confirmation for new users or when changing password
    if (formData.password && !formData.confirmPassword) {
      toast.error('Please confirm your password');
      return;
    }

    if (formData.password && formData.password !== formData.confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    // Check if username already exists (for new users or when changing username)
    const existingUser = loadUsers().find(
      (u) => u.username === formData.username && u.id !== editingUser?.id
    );
    if (existingUser) {
      toast.error('Full Name already exists');
      return;
    }

    if (targetRole === 'validator' && !selectedProvince) {
      toast.error('Please assign a province to the Validator');
      return;
    }

    if (targetRole === 'encoder' && !selectedMunicipality) {
      toast.error('Please assign a municipality to the Encoder');
      return;
    }

    const geographicAssignments =
      targetRole === 'validator'
        ? [getProvinceAssignmentToken(selectedProvince)]
        : [
            getMunicipalityAssignmentToken(selectedMunicipality),
            ...farms
              .filter((farm) => farm.municipalityId === selectedMunicipality)
              .map((farm) => farm.id),
          ];

    if (editingUser) {
      const updates: Partial<User> = {
        username: formData.username,
        role: targetRole,
        twoFactorEnabled: formData.twoFactorEnabled,
        assignedFarmIds: geographicAssignments,
      };

      if (formData.password) {
        const hashed = await hashPassword(formData.password);
        try {
          await updateUser(editingUser.id, { ...updates, password: hashed });
        } catch (error) {
          toast.error(error instanceof Error ? error.message : 'Could not update user');
          return;
        }
      } else {
        try {
          await updateUser(editingUser.id, updates);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : 'Could not update user');
          return;
        }
      }
      toast.success(`User ${formData.username} updated successfully`);
    } else {
      const hashed = await hashPassword(formData.password);
      try {
        await addUser({
          username: formData.username,
          password: hashed,
          role: targetRole,
          assignedFarmIds: geographicAssignments,
          twoFactorEnabled: formData.twoFactorEnabled,
        });
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Could not create user');
        return;
      }
      toast.success(`User ${formData.username} created successfully`);
    }

    loadData();
    handleCloseDialog();
  };

  const handleDeleteClick = (user: User) => {
    if (user.role !== managedRole) {
      toast.error(`You can only delete ${managedRole} accounts`);
      return;
    }

    setUserToDelete(user);
    setIsDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (userToDelete) {
      if (userToDelete.role !== managedRole) {
        toast.error(`You can only delete ${managedRole} accounts`);
        setIsDeleteDialogOpen(false);
        setUserToDelete(null);
        return;
      }
      try {
        if (!(await deleteUser(userToDelete.id))) {
          toast.error('Admin accounts cannot be deleted');
          setIsDeleteDialogOpen(false);
          setUserToDelete(null);
          return;
        }
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Could not delete user');
        setIsDeleteDialogOpen(false);
        setUserToDelete(null);
        return;
      }

      toast.success(`User ${userToDelete.username} deleted successfully`);
      loadData();
      setIsDeleteDialogOpen(false);
      setUserToDelete(null);
    }
  };

  // Create province options for combobox
  const provinceOptions: ComboboxOption[] = React.useMemo(() => {
    return provinces.map((province) => ({
      value: province.id,
      label: province.name,
    }));
  }, [provinces]);

  // Create municipality options based on selected province
  const municipalityOptions: ComboboxOption[] = React.useMemo(() => {
    const filteredMunicipalities = selectedProvince
      ? municipalities.filter((m) => m.provinceId === selectedProvince)
      : municipalities;

    return filteredMunicipalities.map((municipality) => {
      const province = provinces.find((p) => p.id === municipality.provinceId);
      const farmCount = farms.filter((f) => f.municipalityId === municipality.id).length;

      return {
        value: municipality.id,
        label: `${municipality.name} (${farmCount} farms)`,
        group: province?.name,
      };
    });
  }, [municipalities, provinces, selectedProvince, farms]);

  // Handle province selection
  const handleProvinceChange = (provinceIds: string[]) => {
    const provinceId = provinceIds[0] || '';
    setSelectedProvince(provinceId);

    // Clear municipality if province changes
    setSelectedMunicipality('');
    setSelectedFarmIds([]);
  };

  // Handle municipality selection
  const handleMunicipalityChange = (municipalityIds: string[]) => {
    const municipalityId = municipalityIds[0] || '';
    setSelectedMunicipality(municipalityId);

    // Update selected farms based on municipality
    if (municipalityId) {
      const farmIds = farms
        .filter((farm) => farm.municipalityId === municipalityId)
        .map((farm) => farm.id);
      setSelectedFarmIds([
        getMunicipalityAssignmentToken(municipalityId),
        ...farmIds,
      ]);
    } else {
      setSelectedFarmIds([]);
    }
  };

  if (!currentUser || currentUser.role === 'encoder') {
    return <Navigate to="/" replace />;
  }

  const assignedMunicipalityIds = getAssignedMunicipalityIds(currentUser, farms);
  const visibleUsers = users.filter((user) => {
    if (currentUser.role === 'admin') return user.role !== 'admin';
    if (user.role !== managedRole) return false;
    return getAssignedMunicipalityIds(user, farms).some((municipalityId) =>
      assignedMunicipalityIds.includes(municipalityId)
    );
  });

  return (
    <div className="bg-[#f8fcff]">
      <div className="bg-gradient-to-r from-[#2f7fd5] via-[#126ed0] to-[#0463ca] text-white border-b border-[#d7b75f]/60 [&_p]:text-white/85 [&_a]:text-white/90 py-8 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl mb-2">User Management</h1>
              <p className="text-brand-800">
                {currentUser.role === 'admin'
                  ? 'Manage Validators and reset user passwords'
                  : 'Create and manage Encoders within your assigned province'}
              </p>
            </div>
            <Button
              onClick={() => handleOpenDialog()}
              size="lg"
              className="border border-[#c6a448] bg-[#e8c66a] text-[#3f3212] shadow-sm hover:bg-[#dfb94f]"
            >
              <UserPlus className="h-5 w-5 mr-2" />
              Add {managedRole === 'validator' ? 'Validator' : 'Encoder'}
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleUsers.map((user) => {
            const assignedProvince = provinces.find((province) =>
              getAssignedProvinceIds(user, farms, municipalities).includes(
                province.id,
              ),
            );
            const assignedMunicipality = municipalities.find((municipality) =>
              getAssignedMunicipalityIds(user, farms).includes(municipality.id),
            );

            return (
              <Card key={user.id} className="hover:shadow-lg transition-shadow">
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <CardTitle className="flex items-center gap-2 mb-1">
                        <Users className="h-5 w-5 text-brand-500" />
                        {user.username}
                      </CardTitle>
                      <Badge variant={user.role === 'admin' ? 'default' : 'secondary'}>
                        {user.role === 'admin'
                          ? 'Admin'
                          : user.role === 'validator'
                          ? 'Validator'
                          : 'Encoder'}
                      </Badge>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleOpenDialog(user)}
                        className="h-8 w-8 p-0"
                        title={
                          currentUser.role === 'admin' && user.role === 'encoder'
                            ? 'Reset Encoder password'
                            : `Edit ${user.role}`
                        }
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDeleteClick(user)}
                        className="h-8 w-8 p-0"
                        disabled={user.role !== managedRole}
                        title={
                          user.role === managedRole
                            ? `Delete ${user.role}`
                            : 'The assigned Validator manages this Encoder account'
                        }
                      >
                        <Trash2
                          className={`h-4 w-4 ${
                            user.role === managedRole
                              ? 'text-rose-500'
                              : 'text-gray-300'
                          }`}
                        />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="text-sm">
                    <p className="text-gray-600">Created</p>
                    <p>{new Date(user.createdAt).toLocaleDateString('en-US')}</p>
                  </div>
                  {user.lastLogin && (
                    <div className="text-sm">
                      <p className="text-gray-600">Last Login</p>
                      <p>{new Date(user.lastLogin).toLocaleDateString('en-US')}</p>
                    </div>
                  )}
                  {user.role !== 'admin' && (
                    <div className="text-sm pt-2 border-t">
                      <p className="text-gray-600">
                        Assigned {user.role === 'validator' ? 'Province' : 'Municipality'}
                      </p>
                      <p className="font-medium">
                        {user.role === 'validator'
                          ? assignedProvince?.name || 'Not assigned'
                          : assignedMunicipality?.name || 'Not assigned'}
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        {visibleUsers.length === 0 && (
          <Card>
            <CardContent className="py-12 text-center text-gray-500">
              No {managedRole} accounts found. Use the button above to create one.
            </CardContent>
          </Card>
        )}
      </div>

      {/* Add/Edit User Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={handleCloseDialog}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {currentUser.role === 'admin' && editingUser?.role === 'encoder'
                ? 'Reset Encoder Password'
                : editingUser
                ? `Edit ${managedRole === 'validator' ? 'Validator' : 'Encoder'}`
                : `Add ${managedRole === 'validator' ? 'Validator' : 'Encoder'}`}
            </DialogTitle>
            <DialogDescription>
              {currentUser.role === 'admin' && editingUser?.role === 'encoder'
                ? `Set a new password for ${editingUser.username}`
                : editingUser
                ? 'Update user details and permissions'
                : 'Create a new user account'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit}>
            <div className="grid gap-4 py-4">
              {currentUser.role === 'admin' && editingUser?.role === 'encoder' ? (
                <div>
                  <Label>Encoder</Label>
                  <div className="mt-1 rounded-md border bg-slate-50 px-3 py-2 text-sm font-medium">
                    {editingUser.username}
                  </div>
                </div>
              ) : (
              <div>
                <Label htmlFor="username">
                  Full Name <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="username"
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  placeholder="Enter full name"
                  required
                />
              </div>
              )}

              <div>
                <Label>User Role</Label>
                <div className="mt-1 rounded-md border bg-slate-50 px-3 py-2 text-sm font-medium capitalize">
                  {editingUser?.role || managedRole}
                </div>
              </div>

              {(!editingUser || currentUser.role === 'admin') && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="password">
                    Password {!editingUser && <span className="text-rose-500">*</span>}
                  </Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      placeholder={editingUser ? 'Leave blank to keep current' : 'Enter password'}
                      className="pr-10"
                      required={!editingUser}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                      onClick={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4 text-gray-400" />
                      ) : (
                        <Eye className="h-4 w-4 text-gray-400" />
                      )}
                    </Button>
                  </div>
                </div>

                <div>
                  <Label htmlFor="confirmPassword">
                    Confirm Password {!editingUser && <span className="text-rose-500">*</span>}
                  </Label>
                  <div className="relative">
                    <Input
                      id="confirmPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={formData.confirmPassword}
                      onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                      placeholder={editingUser ? 'Leave blank to keep current' : 'Confirm password'}
                      className="pr-10"
                      required={!editingUser}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4 text-gray-400" />
                      ) : (
                        <Eye className="h-4 w-4 text-gray-400" />
                      )}
                    </Button>
                  </div>
                </div>
              </div>
              )}

              {currentUser.role === 'admin' && editingUser?.role !== 'encoder' ? (
                <div>
                  <div>
                    <Label className="mb-2 block">
                      Assigned Province
                    </Label>
                    <Combobox
                      options={provinceOptions}
                      value={selectedProvince ? [selectedProvince] : []}
                      onChange={handleProvinceChange}
                      placeholder="Select a province..."
                      searchPlaceholder="Search provinces..."
                      emptyText="No provinces found."
                      multiple={false}
                    />
                  </div>
                </div>
              ) : currentUser.role === 'validator' ? (
                <div className="space-y-4">
                  <div>
                    <Label>Assigned Province</Label>
                    <div className="mt-1 rounded-md border bg-slate-50 px-3 py-2 text-sm font-medium">
                      {provinces.find((province) => province.id === selectedProvince)
                        ?.name || 'No province assigned'}
                    </div>
                  </div>
                  <div>
                    <Label className="mb-2 block">Assigned Municipality/City</Label>
                    <Combobox
                      options={municipalityOptions}
                      value={selectedMunicipality ? [selectedMunicipality] : []}
                      onChange={handleMunicipalityChange}
                      placeholder="Select a municipality or city..."
                      searchPlaceholder="Search municipalities and cities..."
                      emptyText="No municipalities or cities found in your province."
                      multiple={false}
                    />
                  </div>
                </div>
              ) : null}
            </div>

            <DialogFooter>
                <Button type="button" variant="outline" onClick={handleCloseDialog}>
                  Cancel
                </Button>
                <Button type="submit">
                  {currentUser.role === 'admin' && editingUser?.role === 'encoder'
                    ? 'Reset Password'
                    : `${editingUser ? 'Update' : 'Create'} User`}
                </Button>
              </DialogFooter>
            </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Confirm Delete</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete user "{userToDelete?.username}"? This action cannot be
              undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              <Trash2 className="w-4 h-4 mr-2" />
              Delete User
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
