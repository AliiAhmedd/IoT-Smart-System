import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Redirect } from 'expo-router';

export default function StaffLayout() {
  const { isAuthenticated, role } = useAuth();

  if (!isAuthenticated || role !== 'staff') {
    return <Redirect href="/(auth)/signin" />;
  }

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarIcon: ({ focused, size, color }) => {
          let iconName: keyof typeof Ionicons.glyphMap;
          switch (route.name) {
            case 'reception':
              iconName = focused ? 'clipboard' : 'clipboard-outline';
              break;
            case 'monitor':
              iconName = focused ? 'eye' : 'eye-outline';
              break;
            default:
              iconName = 'ellipse-outline';
          }
          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tabs.Screen
        name="reception"
        options={{
          title: 'Reception',
        }}
      />
      <Tabs.Screen
        name="monitor"
        options={{
          title: 'Monitor',
        }}
      />
    </Tabs>
  );
}
