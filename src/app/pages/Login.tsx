import { useState, FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Button } from '../components/ui/button';
import { setCurrentUser } from '../lib/storage';
import { authenticateUser, initFromDB } from '../lib/db';
import { toast } from 'sonner';
import { Eye, EyeOff } from 'lucide-react';
import logoImage from 'figma:asset/01132dc76441486a9bb1848753657ca515e38521.png';

const getLandingPath = (role: 'admin' | 'validator' | 'encoder') =>
  role === 'admin' ? '/' : role === 'validator' ? '/validation' : '/my-farms';

export function Login() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'credentials' | 'twoFactor'>('credentials');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [pendingUser, setPendingUser] = useState<any>(null);
  const [generatedCode, setGeneratedCode] = useState<string>('');

  const completeLogin = async (user: any) => {
    const signedInUser = { ...user, lastLogin: new Date().toISOString() };
    setCurrentUser(signedInUser);
    try {
      await initFromDB();
    } catch (error) {
      setCurrentUser(null);
      toast.error(
        error instanceof Error
          ? error.message
          : 'Could not load FINS data after signing in',
      );
      return;
    }
    toast.success(`Welcome, ${user.username}!`);
    navigate(getLandingPath(user.role));
  };

  const handleCredentialsSubmit = async (e: FormEvent) => {
    e.preventDefault();

    let user;
    try {
      user = await authenticateUser(username, password);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Could not connect to FINS',
      );
      return;
    }
    if (!user) {
      toast.error('Invalid username or password');
      return;
    }

    if (user.twoFactorEnabled) {
      const code = Math.floor(100000 + Math.random() * 900000).toString();
      setGeneratedCode(code);
      setPendingUser(user);
      setStep('twoFactor');
      toast.success(`2FA Code: ${code}`, {
        duration: 10000,
        description: 'In production, this would be sent to your device',
      });
    } else {
      await completeLogin(user);
    }
  };

  const handleTwoFactorSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (twoFactorCode === generatedCode) {
      await completeLogin(pendingUser);
    } else {
      toast.error('Invalid 2FA code');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f8fcff] via-[#bfdbfe] to-[#0463ca] flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="flex items-center justify-center mb-4">
            <img src={logoImage} alt="FINS Logo" className="w-20 h-20 object-contain" />
          </div>
          <CardTitle className="text-2xl font-bold">FINS</CardTitle>
          <CardDescription>
            {step === 'credentials'
              ? 'Sign in to your account'
              : 'Enter your 2FA code'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {step === 'credentials' ? (
            <form onSubmit={handleCredentialsSubmit} className="space-y-4">
              <div>
                <Label htmlFor="username">Username</Label>
                <Input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username"
                  required
                  autoFocus
                />
              </div>
              <div>
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="pr-10"
                    required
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
              <Button type="submit" className="w-full">
                Sign In
              </Button>
            </form>
          ) : (
            <form onSubmit={handleTwoFactorSubmit} className="space-y-4">
              <div>
                <Label htmlFor="twoFactorCode">2FA Code</Label>
                <Input
                  id="twoFactorCode"
                  type="text"
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value)}
                  placeholder="Enter 6-digit code"
                  maxLength={6}
                  required
                  autoFocus
                />
              </div>
              <Button type="submit" className="w-full">
                Verify
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  setStep('credentials');
                  setTwoFactorCode('');
                  setPendingUser(null);
                }}
              >
                Back to Login
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
