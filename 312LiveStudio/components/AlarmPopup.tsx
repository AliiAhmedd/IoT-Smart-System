import { useSocket } from "@/contexts/SocketContext";
import { Modal, Pressable, Text, View } from "react-native";

function AlarmPopup() {
  const { activeAlarm, acknowledgeAlarm } = useSocket();

  return (
    <Modal
      visible={!!activeAlarm}
      transparent
      animationType="fade"
      onRequestClose={acknowledgeAlarm}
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
            Alarm Triggered in Cage {activeAlarm?.roomName}
          </Text>

          <Text style={{ fontSize: 16, marginBottom: 16 }}>
            Cage:{" "}
            <Text style={{ fontWeight: "700" }}>{activeAlarm?.roomID}</Text>
          </Text>
          <Text style={{ fontSize: 16, marginBottom: 16 }}>Closest Staff:</Text>
          {activeAlarm?.closestStaff.map((staff) => (
            <Text
              key={staff.staffID}
              style={{ fontSize: 14, marginBottom: 8, marginLeft: 12 }}
            >
              - {staff.name} ({staff.staffType}) - {staff.distance.toFixed(2)}{" "}
              grids away.
            </Text>
          ))}

          <Pressable
            onPress={acknowledgeAlarm}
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
import { useDomain } from "@/contexts/DomainContext";
export default AlarmPopup;

