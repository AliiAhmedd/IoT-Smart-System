import { Stack } from "expo-router";
import { AuthProvider } from "@/contexts/AuthContext";
import { VisitorProvider } from "@/contexts/VisitorContext";
import { RoomProvider } from "@/contexts/RoomContext";

export default function RootLayout() {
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
