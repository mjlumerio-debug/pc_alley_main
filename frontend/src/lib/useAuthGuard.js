import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getToken, getUser, clearSession } from '@/lib/auth';

/**
 * useAuthGuard
 * 
 * Protects authenticated pages by checking for a valid token and user
 * in localStorage. If missing, immediately redirects to the login page.
 * 
 * @returns {{ user: object|null, token: string|null, isChecking: boolean }}
 */
export function useAuthGuard() {
  const router = useRouter();
  const [user, setUser]         = useState(null);
  const [token, setToken]       = useState(null);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    const storedToken = getToken();
    const parsed = getUser();

    if (!storedToken || !parsed) {
      // No session in this tab — send to login
      router.replace('/');
      return;
    }

    try {
      setToken(storedToken);
      setUser(parsed);
    } catch {
      // Corrupted data — clear and redirect
      clearSession();
      router.replace('/');
    } finally {
      setIsChecking(false);
    }
  }, [router]);

  return { user, token, isChecking };
}
