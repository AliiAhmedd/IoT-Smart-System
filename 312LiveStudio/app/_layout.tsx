import { AuthProvider } from "@/contexts/AuthContext";
import { RoomProvider } from "@/contexts/RoomContext";
import { VisitorProvider } from "@/contexts/VisitorContext";
import { Stack } from "expo-router";
import { useEffect, useState } from 'react';
import { Platform } from "react-native";
import { initializeDatabase } from '../db/db';
if (Platform.OS !== "web") {
  require("../db/db"); // only loads on native
}

export default function RootLayout() {
  const [dbReady, setDbReady] = useState(false);

  useEffect(() => {
    async function setupDatabase() {
      try {
        await initializeDatabase();
        setDbReady(true);
        console.log('Database initialized');
      } catch (error) {
        console.error('Database initialization failed:', error);
      }
    }
    setupDatabase();
  }, []);

  if (!dbReady) {
    return null; // Show nothing while database initializes
  }

  return (
    <AuthProvider>
      <RoomProvider>
        <VisitorProvider>
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="index" />
            <Stack.Screen name="(auth)/signin" />
            <Stack.Screen name="(admin)" />
            <Stack.Screen name="(staff)" />
            <Stack.Screen name="(tabs)" />
          </Stack>
        </VisitorProvider>
      </RoomProvider>
    </AuthProvider>
  );
}
