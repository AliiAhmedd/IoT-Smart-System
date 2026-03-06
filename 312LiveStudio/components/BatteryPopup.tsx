import { View, Text, Modal, Pressable } from "react-native";
import { useSocket } from "@/contexts/SocketContext";

function BatteryPopup() {
  const { activeBatteryAlert, acknowledgeBatteryAlert } = useSocket();

  if (!activeBatteryAlert) return null;

  return (
    <Modal
      visible={!!activeBatteryAlert}
      transparent
      animationType="fade"
      onRequestClose={acknowledgeBatteryAlert}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(0,0,0,0.55)",
          justifyContent: "center",
          alignItems: "center",
          padding: 16,
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: 420,
            borderRadius: 14,
            padding: 16,
            backgroundColor: "white",
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 8 }}>
            🔋 Battery Low
          </Text>

          <Text style={{ fontSize: 16, marginBottom: 16 }}>
            {activeBatteryAlert.description}
          </Text>

          <Pressable
            onPress={acknowledgeBatteryAlert}
            style={{
              backgroundColor: "#111",
              paddingVertical: 12,
              borderRadius: 10,
              alignItems: "center",
            }}
          >
            <Text style={{ color: "white", fontSize: 16, fontWeight: "600" }}>
              Acknowledge
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
export default BatteryPopup;
