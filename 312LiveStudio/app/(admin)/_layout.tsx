import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Redirect } from 'expo-router';

// #region agent log
fetch('http://127.0.0.1:7244/ingest/37080959-a594-4f3b-9fe6-b6a5a1882d53',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'app/(admin)/_layout.tsx:8',message:'AdminLayout module loaded',data:{moduleLoaded:true},timestamp:Date.now(),sessionId:'debug-session',runId:'pre-fix',hypothesisId:'H3'})}).catch(()=>{});
// #endregion agent log

export default function AdminLayout() {
  const { isAuthenticated, role } = useAuth();
  const mapCreatorOptions = {
    title: "Map Creator",
    tabBarButton: () => null,
  };

  // #region agent log
  fetch('http://127.0.0.1:7244/ingest/37080959-a594-4f3b-9fe6-b6a5a1882d53',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'app/(admin)/_layout.tsx:18',message:'AdminLayout render',data:{isAuthenticated,role,mapCreatorHasHref:Object.prototype.hasOwnProperty.call(mapCreatorOptions,'href'),mapCreatorHrefValue:mapCreatorOptions.href,mapCreatorHasTabBarButton:typeof mapCreatorOptions.tabBarButton === 'function',mapCreatorOptionsKeys:Object.keys(mapCreatorOptions)},timestamp:Date.now(),sessionId:'debug-session',runId:'pre-fix',hypothesisId:'H1'})}).catch(()=>{});
  // #endregion agent log

  // #region agent log
  fetch('http://127.0.0.1:7244/ingest/37080959-a594-4f3b-9fe6-b6a5a1882d53',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'app/(admin)/_layout.tsx:20',message:'AdminLayout options prepared',data:{mapCreatorOptionsType:typeof mapCreatorOptions,mapCreatorHasTabBarButton:typeof mapCreatorOptions.tabBarButton === 'function',mapCreatorHrefValue:mapCreatorOptions.href},timestamp:Date.now(),sessionId:'debug-session',runId:'pre-fix',hypothesisId:'H2'})}).catch(()=>{});
  // #endregion agent log

  if (!isAuthenticated || role !== 'admin') {
    return <Redirect href="/(auth)/signin" />;
  }

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarIcon: ({ focused, size, color }) => {
          let iconName: keyof typeof Ionicons.glyphMap;
          switch (route.name) {
            case 'dashboard':
              iconName = focused ? 'grid' : 'grid-outline';
              break;
            case 'staff':
              iconName = focused ? 'people' : 'people-outline';
              break;
            case 'logs':
              iconName = focused ? 'list' : 'list-outline';
              break;
            case 'map':
              iconName = focused ? 'map' : 'map-outline';
              break;
            case 'mapcreator':
              iconName = focused ? 'create' : 'create-outline';
              break;
            case 'emergency':
              iconName = focused ? 'alert' : 'alert-circle-outline';
              break;
            default:
              iconName = 'ellipse-outline';
          }
          return <Ionicons name={iconName} size={size} color={color} />;
        },
      })}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'Dashboard',
        }}
      />
      <Tabs.Screen
        name="staff"
        options={{
          title: 'HR',
        }}
      />
      <Tabs.Screen
        name="logs"
        options={{
          title: 'Logs',
        }}
      />
      <Tabs.Screen
        name="map"
        options={{
          title: 'Map',
        }}
      />
      <Tabs.Screen
        name="mapcreator"
        options={{
          href:null,
          //...mapCreatorOptions,
        }}
      />
      <Tabs.Screen
        name="expectedAppointments"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="staffWorkingHours"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="emergency"
        options={{
          title: 'Emergency',
        }}
      />
    </Tabs>
  );
}
