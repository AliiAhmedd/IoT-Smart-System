import { AuthProvider } from "@/contexts/AuthContext";
import AppointmentProvider from "@/contexts/AppointmentContext";
import BranchProvider from "@/contexts/BranchContext";
import { EmergencyProvider } from "@/contexts/EmergencyContext";
import { RoomProvider } from "@/contexts/RoomContext";
import SocketProvider from "@/contexts/SocketContext";
import { StaffProvider } from "@/contexts/StaffContext";
import { VisitorProvider } from "@/contexts/VisitorContext";
import { WorkingHoursProvider } from "@/contexts/WorkingHoursContext";
import { Stack } from "expo-router";
import type { ReactNode } from "react";
import { DomainProvider } from "@/contexts/DomainContext";

type DebugStackMarkerProps = {
  id: string;
  children: ReactNode;
};

function DebugStackMarker({ id, children }: DebugStackMarkerProps) {
  // #region agent log
  //fetch('http://127.0.0.1:7244/ingest/37080959-a594-4f3b-9fe6-b6a5a1882d53',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'app/_layout.tsx:16',message:'DebugStackMarker render',data:{id},timestamp:Date.now(),sessionId:'debug-session',runId:'pre-fix',hypothesisId:'H1'})}).catch(()=>{});
  // #endregion agent log
  //return <>{children}</>;
}

export default function RootLayout() {
  // #region agent log
  //fetch('http://127.0.0.1:7244/ingest/37080959-a594-4f3b-9fe6-b6a5a1882d53',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'app/_layout.tsx:28',message:'RootLayout render providers',data:{stackCount:2,visitorProviderCount:2,authProviderType:typeof AuthProvider,branchProviderType:typeof BranchProvider,roomProviderType:typeof RoomProvider,visitorProviderType:typeof VisitorProvider,stackType:typeof Stack,stackScreenType:typeof Stack?.Screen},timestamp:Date.now(),sessionId:'debug-session',runId:'pre-fix',hypothesisId:'H2'})}).catch(()=>{});
  // #endregion agent log
  /* const [dbReady, setDbReady] = useState(false);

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
  } */

  return (
    <DomainProvider>
      <StaffProvider>
        <AuthProvider>
          <BranchProvider>
            <EmergencyProvider>
              <RoomProvider>
                <SocketProvider>
                  <AppointmentProvider>
                    <VisitorProvider>
                      <WorkingHoursProvider>
                        {/* <DebugStackMarker id="root-stack-1"> */}
                        <Stack screenOptions={{ headerShown: false }}>
                          <Stack.Screen name="index" />
                          <Stack.Screen name="(auth)/signin" />
                          <Stack.Screen name="(admin)" />
                          <Stack.Screen name="(staff)" />
                          <Stack.Screen name="(tabs)" />
                        </Stack>
                        {/* </DebugStackMarker> */}
                      </WorkingHoursProvider>
                    </VisitorProvider>
                  </AppointmentProvider>
                </SocketProvider>
                {/*               <VisitorProvider>
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="index" />
                  <Stack.Screen name="(auth)/signin" />
                  <Stack.Screen name="(admin)" />
                  <Stack.Screen name="(staff)" />
                  <Stack.Screen name="(tabs)" />
                </Stack>
              </VisitorProvider> */}
              </RoomProvider>
            </EmergencyProvider>
          </BranchProvider>
        </AuthProvider>
      </StaffProvider>
    </DomainProvider>
  );
}
