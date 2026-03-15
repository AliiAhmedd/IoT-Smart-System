import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Redirect } from "expo-router";
import { useDomain } from "@/contexts/DomainContext";
import "@/data/config";

export default function StaffLayout() {
  const { isAuthenticated, role, isLoading } = useAuth();
  const { domain } = useDomain();
  const isReceptionRole = role === "reception" || role === "staff_reception";
  const isZooDomain = domain === "zoo";
  if (isLoading) {
    return null;
  }

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/signin" />;
  }

  if (!isReceptionRole && role !== "monitor") {
    return <Redirect href="/(auth)/signin" />;
  }

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarIcon: ({ focused, size, color }) => {
          let iconName: keyof typeof Ionicons.glyphMap;
          switch (route.name) {
            case "reception":
              iconName = focused ? "clipboard" : "clipboard-outline";
              break;
            case "monitor":
              iconName = focused ? "eye" : "eye-outline";
              break;
            case "emergency":
              iconName = focused ? "alert" : "alert-circle-outline";
              break;
            case "expectedAppointments":
              iconName = focused ? "calendar" : "calendar-outline";
              break;
            default:
              iconName = "ellipse-outline";
          }
          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      {isReceptionRole ? (
        <Tabs.Screen
          name="reception"
          options={{
            title: "Reception",
          }}
        />
      ) : (
        <Tabs.Screen
          name="monitor"
          options={{
            title: "Monitor",
          }}
        />
      )}
      <Tabs.Screen
        name="emergency"
        options={{
          title: "Emergency",
        }}
      />
      <Tabs.Screen
        name="expectedAppointments"
        options={{
          title: isZooDomain ? "Photography Sessions" : "Expected Appointments",
        }}
      />
    </Tabs>
  );
}
