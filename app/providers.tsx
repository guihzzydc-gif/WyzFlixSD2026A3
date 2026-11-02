'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { ThemeProvider } from '@/components/theme-provider';
import { AuthProvider } from '@/hooks/use-auth';
import { DiscordActivityProvider } from '@/contexts/discord-activity-context';

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 10 * 60 * 1000, // 10 minutes cache
            gcTime: 60 * 60 * 1000, // 1 hour garbage collection
            refetchOnWindowFocus: false,
            refetchOnMount: false,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <DiscordActivityProvider>
        <AuthProvider><ThemeProvider>{children}</ThemeProvider></AuthProvider>
      </DiscordActivityProvider>
    </QueryClientProvider>
  );
}

