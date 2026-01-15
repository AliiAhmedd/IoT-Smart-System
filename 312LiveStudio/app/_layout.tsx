import { Stack } from "expo-router";
import { useEffect, useState } from 'react';
import { initializeDatabase } from '../db/db';

export default function RootLayout() {
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    async function setupDatabase() {
      try {
        await initializeDatabase();
        setDbReady(true);
        console.log('✅ Database initialized');
      } catch (error) {
        console.error('❌ Database initialization failed:', error);
      }
    }
    setupDatabase();
  }, []);

  if (!dbReady) {
    return null; // Show nothing while database initializes
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
    </Stack>
  );
}
